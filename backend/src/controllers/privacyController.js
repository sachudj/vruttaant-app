const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const { CURRENT_POLICY_VERSION, deleteAccount, exportAccount } = require('../services/accountPrivacyService');

/**
 * DELETE /api/v1/user/account
 * Body: { confirm: "DELETE", password? }. Accounts with a password must give it.
 */
async function deleteMyAccount(req, res, next) {
  try {
    const { confirm, password } = req.body || {};
    if (confirm !== 'DELETE') {
      throw new AppError(400, 'To delete your account, send confirm: "DELETE".');
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError(404, 'User not found.');
    }

    const hasPassword = Boolean(user.passwordHash) && user.authProviders?.password !== false;
    if (hasPassword) {
      const ok = typeof password === 'string' && password.length > 0 && (await bcrypt.compare(password, user.passwordHash));
      if (!ok) {
        throw new AppError(401, 'Password is incorrect.');
      }
    }

    const deleted = await deleteAccount(user._id);
    return res.status(200).json({
      success: true,
      message: 'Your account and personal data have been deleted.',
      deleted
    });
  } catch (error) {
    return next(error);
  }
}

/** GET /api/v1/user/export: a JSON file of the reader's data. */
async function exportMyData(req, res, next) {
  try {
    const data = await exportAccount(req.user.id);
    if (!data) {
      throw new AppError(404, 'User not found.');
    }
    res.set('Content-Disposition', 'attachment; filename="vruttaant-my-data.json"');
    res.set('Cache-Control', 'no-store');
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

function consentView(user) {
  const consent = user.consent || {};
  return {
    currentPolicyVersion: CURRENT_POLICY_VERSION,
    policyVersion: consent.policyVersion || '',
    acceptedAt: consent.acceptedAt || null,
    needsAcceptance: consent.policyVersion !== CURRENT_POLICY_VERSION,
    personalization: consent.personalization !== false
  };
}

/** GET /api/v1/user/consent */
async function getConsent(req, res, next) {
  try {
    const user = await User.findById(req.user.id, 'consent').lean();
    if (!user) {
      throw new AppError(404, 'User not found.');
    }
    return res.status(200).json({ success: true, consent: consentView(user) });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/v1/user/consent
 * Body: { policyVersion?: string (must be the current one), personalization?: boolean }
 */
async function updateConsent(req, res, next) {
  try {
    const { policyVersion, personalization } = req.body || {};
    if (policyVersion !== undefined && policyVersion !== CURRENT_POLICY_VERSION) {
      throw new AppError(400, `policyVersion must be the current version (${CURRENT_POLICY_VERSION}).`);
    }
    if (personalization !== undefined && typeof personalization !== 'boolean') {
      throw new AppError(400, 'personalization must be true or false.');
    }
    if (policyVersion === undefined && personalization === undefined) {
      throw new AppError(400, 'Send policyVersion and/or personalization.');
    }

    const now = new Date();
    const update = { 'consent.updatedAt': now };
    if (policyVersion !== undefined) {
      update['consent.policyVersion'] = policyVersion;
      update['consent.acceptedAt'] = now;
    }
    if (personalization !== undefined) {
      update['consent.personalization'] = personalization;
    }

    const user = await User.findByIdAndUpdate(req.user.id, { $set: update }, { returnDocument: 'after' })
      .select('consent')
      .lean();
    if (!user) {
      throw new AppError(404, 'User not found.');
    }
    return res.status(200).json({ success: true, consent: consentView(user) });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  deleteMyAccount,
  exportMyData,
  getConsent,
  updateConsent,
  consentView
};
