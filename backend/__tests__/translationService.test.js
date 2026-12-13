jest.mock('../src/models/TranslationCache', () => ({
  findOneAndUpdate: jest.fn(),
  updateOne: jest.fn()
}));
jest.mock('../src/config/database', () => ({ isDatabaseConnected: jest.fn(() => true) }));

const TranslationCache = require('../src/models/TranslationCache');
const { isDatabaseConnected } = require('../src/config/database');
const { translateStory, buildCacheKey, getTranslationProvider } = require('../src/services/translationService');
const { translateStoryContent } = require('../src/services/newsIngestionService');

const LANGS = { sourceLanguage: 'en', targetLanguage: 'kn', sourceLabel: 'English', targetLabel: 'Kannada' };
const STORY = { title: 'Metro line opens', summary: 'The new line connects two suburbs.', source: 'Example' };

function llmResponse(content, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => ({ choices: [{ message: { content } }] }) };
}

function cacheMiss() {
  TranslationCache.findOneAndUpdate.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
}

describe('translationService', () => {
  const env = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.LLM_API_KEY = 'test-key';
    delete process.env.TRANSLATION_PROVIDER;
    isDatabaseConnected.mockReturnValue(true);
    TranslationCache.updateOne.mockResolvedValue({});
    cacheMiss();
  });

  afterAll(() => {
    process.env = env;
    global.fetch = originalFetch;
  });

  it('translates with the LLM provider and caches the result', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      llmResponse(JSON.stringify({ title: 'ಮೆಟ್ರೋ ಮಾರ್ಗ ಆರಂಭ', summary: 'ಹೊಸ ಮಾರ್ಗ ಎರಡು ಉಪನಗರಗಳನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ.' }))
    );

    const result = await translateStory(STORY, LANGS);

    expect(result).toMatchObject({ translated: true, title: 'ಮೆಟ್ರೋ ಮಾರ್ಗ ಆರಂಭ', cached: false, provider: 'llm', fallbackReason: null });
    const [, init] = global.fetch.mock.calls[0];
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body).messages[1].content).toContain('from English to Kannada');
    expect(TranslationCache.updateOne).toHaveBeenCalledWith(
      { key: buildCacheKey(getTranslationProvider(), 'en', 'kn', STORY.title, STORY.summary) },
      { $setOnInsert: expect.objectContaining({ title: 'ಮೆಟ್ರೋ ಮಾರ್ಗ ಆರಂಭ', targetLanguage: 'kn', provider: 'llm' }) },
      { upsert: true }
    );
  });

  it('serves cached translations without calling the provider', async () => {
    TranslationCache.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ title: 'cached title', summary: 'cached summary' })
    });
    global.fetch = jest.fn();

    const result = await translateStory(STORY, LANGS);

    expect(result).toMatchObject({ translated: true, cached: true, title: 'cached title' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('accepts JSON wrapped in a code fence', async () => {
    global.fetch = jest.fn().mockResolvedValue(llmResponse('```json\n{"title":"T","summary":"S"}\n```'));
    expect(await translateStory(STORY, LANGS)).toMatchObject({ translated: true, title: 'T', summary: 'S' });
  });

  it.each([
    ['provider HTTP error', () => llmResponse('', { ok: false, status: 429 }), 'provider_unavailable'],
    ['non-JSON reply', () => llmResponse('Sorry, I cannot help.'), 'invalid_provider_payload'],
    ['missing summary', () => llmResponse('{"title":"only title"}'), 'invalid_provider_payload']
  ])('returns the original text on %s', async (_label, makeResponse, reason) => {
    global.fetch = jest.fn().mockResolvedValue(makeResponse());

    const result = await translateStory(STORY, LANGS);

    expect(result).toMatchObject({ translated: false, title: STORY.title, summary: STORY.summary, fallbackReason: reason });
    expect(TranslationCache.updateOne).not.toHaveBeenCalled();
  });

  it('returns the original text when the provider cannot be reached', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('ETIMEDOUT'));
    expect(await translateStory(STORY, LANGS)).toMatchObject({ translated: false, fallbackReason: 'provider_unavailable' });
  });

  it('never calls any free translation endpoint when no key is configured', async () => {
    delete process.env.LLM_API_KEY;
    global.fetch = jest.fn();

    expect(await translateStory(STORY, LANGS)).toMatchObject({ translated: false, fallbackReason: 'provider_not_configured' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('can be switched off with TRANSLATION_PROVIDER=none', async () => {
    process.env.TRANSLATION_PROVIDER = 'none';
    global.fetch = jest.fn();

    expect(await translateStory(STORY, LANGS)).toMatchObject({ translated: false, fallbackReason: 'provider_disabled', provider: 'none' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('still translates without a database, just without caching', async () => {
    isDatabaseConnected.mockReturnValue(false);
    global.fetch = jest.fn().mockResolvedValue(llmResponse('{"title":"T","summary":"S"}'));

    expect(await translateStory(STORY, LANGS)).toMatchObject({ translated: true, cached: false });
    expect(TranslationCache.findOneAndUpdate).not.toHaveBeenCalled();
    expect(TranslationCache.updateOne).not.toHaveBeenCalled();
  });

  it('cache keys differ by language, text and model', () => {
    const p = getTranslationProvider();
    const base = buildCacheKey(p, 'en', 'kn', 'a', 'b');
    expect(buildCacheKey(p, 'en', 'hi', 'a', 'b')).not.toBe(base);
    expect(buildCacheKey(p, 'en', 'kn', 'a', 'c')).not.toBe(base);
    process.env.LLM_MODEL = 'another-model';
    expect(buildCacheKey(p, 'en', 'kn', 'a', 'b')).not.toBe(base);
    delete process.env.LLM_MODEL;
  });
});

describe('translateStoryContent', () => {
  it('skips translation when source and target language match', async () => {
    global.fetch = jest.fn();
    const result = await translateStoryContent(STORY, 'kannada', 'kn');
    expect(result).toMatchObject({ translated: false, fallbackReason: 'already_in_target_language', language: 'kn' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('reports the target language only when translation succeeded', async () => {
    process.env.LLM_API_KEY = 'k';
    cacheMiss();
    TranslationCache.updateOne.mockResolvedValue({});
    global.fetch = jest.fn().mockResolvedValue(llmResponse('{"title":"शीर्षक","summary":"सार"}'));
    expect(await translateStoryContent(STORY, 'en', 'hi')).toMatchObject({ translated: true, language: 'hi', title: 'शीर्षक' });

    global.fetch = jest.fn().mockResolvedValue(llmResponse('', { ok: false, status: 500 }));
    TranslationCache.findOneAndUpdate.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
    expect(await translateStoryContent({ ...STORY, title: 'Different title' }, 'en', 'hi')).toMatchObject({
      translated: false,
      language: 'en',
      fallbackReason: 'provider_unavailable'
    });
  });
});
