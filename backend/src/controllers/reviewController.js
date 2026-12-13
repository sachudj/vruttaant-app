const NewsCard = require('../models/NewsCard');
const { AppError } = require('../middleware/errorHandler');
const { isDatabaseConnected } = require('../config/database');
const { cacheInvalidatePattern } = require('../services/cacheService');
const isValidObjectId = require('../utils/isValidObjectId');

const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'auto_approved'];
const LIST_FIELDS = 'title summary aiSummary category url imageUrl source language publishedAt scrapedAt storyId isPrimary relatedSources review';

async function invalidateFeeds() {
  await Promise.all([
    cacheInvalidatePattern('news:cards:*'),
    cacheInvalidatePattern('news:recommended:*'),
    cacheInvalidatePattern('analytics:trending:*')
  ]);
}

/**
 * GET /admin/review?status=pending&language=kn&page=1&limit=20
 * Cards waiting for (or past) editorial review, newest first.
 */
async function listReviewQueue(req, res, next) {
  try {
    if (!isDatabaseConnected()) throw new AppError(503, 'Database is not connected.');

    const status = String(req.query.status || 'pending').trim();
    if (!REVIEW_STATUSES.includes(status)) {
      throw new AppError(400, `status must be one of: ${REVIEW_STATUSES.join(', ')}.`);
    }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

    const filter = { 'review.status': status };
    if (req.query.language) filter.language = String(req.query.language).trim().toLowerCase();

    const [cards, total] = await Promise.all([
      NewsCard.find(filter).select(LIST_FIELDS).sort({ scrapedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      NewsCard.countDocuments(filter)
    ]);

    res.status(200).json({ success: true, data: { cards, total, page, limit, hasMore: page * limit < total } });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /admin/review/:cardId
 * Body: { action: 'approve' | 'reject', aiSummary?: string, note?: string }
 *
 * Approve (optionally with an edited summary) or reject a card. Rejecting is
 * also the takedown path: the card leaves every feed, and if it was the
 * story's primary card another card of the story takes its place.
 */
async function reviewCard(req, res, next) {
  try {
    if (!isDatabaseConnected()) throw new AppError(503, 'Database is not connected.');

    const { cardId } = req.params;
    if (!isValidObjectId(cardId)) throw new AppError(400, 'Invalid card id.');

    const body = req.body || {};
    const action = String(body.action || '').trim();
    if (!['approve', 'reject'].includes(action)) {
      throw new AppError(400, "action must be 'approve' or 'reject'.");
    }

    const set = {
      'review.status': action === 'approve' ? 'approved' : 'rejected',
      'review.reviewedBy': String(req.user?.id || ''),
      'review.reviewedAt': new Date(),
      'review.note': String(body.note || '').trim().slice(0, 500)
    };

    if (body.aiSummary !== undefined) {
      if (action !== 'approve') throw new AppError(400, 'aiSummary can only be edited when approving.');
      const edited = String(body.aiSummary || '').trim();
      if (!edited || edited.length > 2000) throw new AppError(400, 'aiSummary must be 1-2000 characters.');
      set.aiSummary = edited;
    }

    const card = await NewsCard.findByIdAndUpdate(cardId, { $set: set }, { returnDocument: 'after' }).lean();
    if (!card) throw new AppError(404, 'News card not found.');

    let promotedCardId = null;
    if (action === 'reject' && card.isPrimary !== false && card.storyId) {
      await NewsCard.updateOne({ _id: card._id }, { $set: { isPrimary: false } });
      const replacement = await NewsCard.findOneAndUpdate(
        { storyId: card.storyId, _id: { $ne: card._id }, 'review.status': { $ne: 'rejected' } },
        { $set: { isPrimary: true, relatedSources: (card.relatedSources || []).filter((r) => r.url !== card.url) } },
        { sort: { scrapedAt: 1 }, returnDocument: 'after' }
      ).lean();
      promotedCardId = replacement ? replacement._id : null;
    }

    await invalidateFeeds();
    res.status(200).json({ success: true, data: { card, promotedCardId } });
  } catch (error) {
    next(error);
  }
}

module.exports = { listReviewQueue, reviewCard };
