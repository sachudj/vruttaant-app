const { evaluateSummary, scriptShare, unsupportedNumbers, longestCopiedRun } = require('../src/services/summaryQualityService');

const words = (n, word = 'word') => Array.from({ length: n }, (_, i) => `${word}${i}`).join(' ');

describe('summaryQualityService', () => {
  it('approves a clean summary', () => {
    const card = { language: 'en', title: 'Metro opens', summary: 'The metro opened on Monday with 12 stations.', aiSummary: words(60) };
    expect(evaluateSummary(card)).toEqual({ status: 'auto_approved', reasons: [] });
  });

  it('flags a missing summary', () => {
    expect(evaluateSummary({ language: 'en', aiSummary: '' })).toEqual({ status: 'pending', reasons: ['missing_ai_summary'] });
  });

  it('flags summaries in the wrong script', () => {
    expect(scriptShare('ಬೆಂಗಳೂರು ಮೆಟ್ರೋ', 'kn')).toBe(1);
    expect(scriptShare('Bengaluru metro', 'kn')).toBe(0);
    const result = evaluateSummary({ language: 'kn', aiSummary: words(60) });
    expect(result.reasons).toContain('wrong_language_script');
  });

  it('flags numbers that are not in the source, including Indic digits', () => {
    expect(unsupportedNumbers('Toll rose to 120', 'Toll rose to 12')).toEqual(['120']);
    expect(unsupportedNumbers('२०२६ में ೧೨ ಜನ', 'In 2026, 12 people')).toEqual([]);
    // Numbers inside names and codes are not standalone figures.
    expect(unsupportedNumbers('G20 summit, 4G rollout, COVID-19', 'Leaders met')).toEqual([]);
    const card = { language: 'en', title: 'Fire', summary: 'Twelve people were hurt.', aiSummary: `${words(55)} 340 people hurt` };
    expect(evaluateSummary(card).reasons).toContain('unsupported_numbers');
  });

  it('flags summaries copied from the publisher', () => {
    const source = words(30, 'copy');
    expect(longestCopiedRun(source, source)).toBe(30);
    const card = { language: 'en', title: 't', summary: source, aiSummary: `${source} ${words(30)}` };
    expect(evaluateSummary(card).reasons).toContain('copied_from_source');
  });

  it('flags sensational tone and out-of-range length', () => {
    expect(evaluateSummary({ language: 'en', aiSummary: `${words(55)} shocking scenes!` }).reasons).toContain('non_neutral_tone');
    expect(evaluateSummary({ language: 'en', aiSummary: words(10) }).reasons).toContain('length_out_of_range');
  });
});
