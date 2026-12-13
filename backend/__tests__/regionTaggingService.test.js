const { detectRegions } = require('../src/services/regionTaggingService');
const { STATES, DISTRICTS } = require('../src/constants/regions');

describe('regionTaggingService.detectRegions', () => {
  it.each([
    ['Bengaluru metro Purple line extension opens to Whitefield', ['KA'], ['bengaluru-urban']],
    ['ಬೆಂಗಳೂರಿನಲ್ಲಿ ಭಾರೀ ಮಳೆ, ಮೈಸೂರಿಗೂ ಎಚ್ಚರಿಕೆ', ['KA'], ['bengaluru-urban', 'mysuru']],
    ['ಕರ್ನಾಟಕದಲ್ಲಿ ಹೊಸ ಯೋಜನೆ ಜಾರಿ', ['KA'], []],
    ['बेंगलुरु में भारी बारिश, असम में बाढ़', ['AS', 'KA'], ['bengaluru-urban']],
    ['ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡ ಮಹಾನಗರ ಪಾಲಿಕೆ ಚುನಾವಣೆ', ['KA'], ['dharwad']],
    ['ಛತ್ತೀಸ್‌ಗಢದಲ್ಲಿ ಎನ್‌ಕೌಂಟರ್', ['CT'], []],
    ['Mumbai local trains disrupted; Pune also hit', ['MH'], []],
    ['Floods in Hassan district', ['KA'], ['hassan']],
    ['Heavy rain in Tamil Nadu and New Delhi', ['DL', 'TN'], []]
  ])('tags "%s"', (title, regions, districts) => {
    expect(detectRegions({ title })).toEqual({ regions, districts });
  });

  it.each([
    'सरकार असमर्थ रही', // "असम" inside another Hindi word
    'Hassan Nasrallah speech draws reaction', // personal name
    'Sensex closes higher on IT gains',
    ''
  ])('does not tag "%s"', (title) => {
    expect(detectRegions({ title })).toEqual({ regions: [], districts: [] });
  });

  it('reads the summary and AI summary too', () => {
    expect(detectRegions({ title: 'Rain alert', aiSummary: 'Udupi and Kodagu on orange alert.' })).toEqual({
      regions: ['KA'],
      districts: ['kodagu', 'udupi']
    });
  });

  it('has 36 states and union territories and 31 Karnataka districts with unique ids', () => {
    expect(new Set(STATES.map((s) => s.code)).size).toBe(36);
    expect(new Set(DISTRICTS.map((d) => d.id)).size).toBe(31);
    for (const place of [...STATES, ...DISTRICTS]) {
      expect(place.en && place.hi && place.kn).toBeTruthy();
    }
  });
});
