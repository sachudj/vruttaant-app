/**
 * Indian states and union territories (ISO 3166-2:IN codes) with the place
 * names used to tag news cards, in English, Hindi and Kannada.
 *
 * `places` are cities or districts that identify the state on their own.
 * Districts are listed for Karnataka (the launch region for Kannada); each
 * district has an id so readers can pick it as their home district.
 */

const STATES = [
  { code: 'AP', en: 'Andhra Pradesh', hi: 'आंध्र प्रदेश', kn: 'ಆಂಧ್ರ ಪ್ರದೇಶ', places: ['Visakhapatnam', 'Vizag', 'Vijayawada', 'Tirupati', 'Guntur', 'विशाखापत्तनम', 'तिरुपति', 'ವಿಶಾಖಪಟ್ಟಣ', 'ತಿರುಪತಿ'] },
  { code: 'AR', en: 'Arunachal Pradesh', hi: 'अरुणाचल प्रदेश', kn: 'ಅರುಣಾಚಲ ಪ್ರದೇಶ', places: ['Itanagar', 'Tawang'] },
  { code: 'AS', en: 'Assam', hi: 'असम', kn: 'ಅಸ್ಸಾಂ', places: ['Guwahati', 'Dibrugarh', 'Silchar', 'गुवाहाटी', 'ಗುವಾಹಟಿ'] },
  { code: 'BR', en: 'Bihar', hi: 'बिहार', kn: 'ಬಿಹಾರ', places: ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur', 'पटना', 'ಪಾಟ್ನಾ'] },
  { code: 'CT', en: 'Chhattisgarh', hi: 'छत्तीसगढ़', kn: 'ಛತ್ತೀಸ್‌ಗಢ', places: ['Raipur', 'Bilaspur', 'Bastar', 'रायपुर', 'ರಾಯ್‌ಪುರ'] },
  { code: 'GA', en: 'Goa', hi: 'गोवा', kn: 'ಗೋವಾ', places: ['Panaji', 'Margao', 'पणजी', 'ಪಣಜಿ'] },
  { code: 'GJ', en: 'Gujarat', hi: 'गुजरात', kn: 'ಗುಜರಾತ್', places: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Gandhinagar', 'अहमदाबाद', 'सूरत', 'ಅಹಮದಾಬಾದ್'] },
  { code: 'HR', en: 'Haryana', hi: 'हरियाणा', kn: 'ಹರಿಯಾಣ', places: ['Gurugram', 'Gurgaon', 'Faridabad', 'Panipat', 'Rohtak', 'गुरुग्राम', 'ಗುರುಗ್ರಾಮ'] },
  { code: 'HP', en: 'Himachal Pradesh', hi: 'हिमाचल प्रदेश', kn: 'ಹಿಮಾಚಲ ಪ್ರದೇಶ', places: ['Shimla', 'Manali', 'Dharamshala', 'शिमला', 'ಶಿಮ್ಲಾ'] },
  { code: 'JH', en: 'Jharkhand', hi: 'झारखंड', kn: 'ಜಾರ್ಖಂಡ್', places: ['Ranchi', 'Jamshedpur', 'Dhanbad', 'रांची', 'ರಾಂಚಿ'] },
  { code: 'KA', en: 'Karnataka', hi: 'कर्नाटक', kn: 'ಕರ್ನಾಟಕ', places: ['Bangalore', 'Bengaluru', 'Bangaluru', 'Mysore', 'Mangalore', 'Hubli', 'बेंगलुरु', 'बेंगलूरु', 'बंगलौर', 'बेंगलौर', 'मैसूर', 'मैसूरु', 'मंगलुरु', 'मंगलौर', 'हुबली'] },
  { code: 'KL', en: 'Kerala', hi: 'केरल', kn: 'ಕೇರಳ', places: ['Thiruvananthapuram', 'Trivandrum', 'Kochi', 'Cochin', 'Kozhikode', 'Thrissur', 'तिरुवनंतपुरम', 'कोच्चि', 'ತಿರುವನಂತಪುರ', 'ಕೊಚ್ಚಿ'] },
  { code: 'MP', en: 'Madhya Pradesh', hi: 'मध्य प्रदेश', kn: 'ಮಧ್ಯ ಪ್ರದೇಶ', places: ['Bhopal', 'Indore', 'Gwalior', 'Jabalpur', 'Ujjain', 'भोपाल', 'इंदौर', 'ग्वालियर', 'ಭೋಪಾಲ್', 'ಇಂದೋರ್'] },
  { code: 'MH', en: 'Maharashtra', hi: 'महाराष्ट्र', kn: 'ಮಹಾರಾಷ್ಟ್ರ', places: ['Mumbai', 'Bombay', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Aurangabad', 'मुंबई', 'पुणे', 'नागपुर', 'नासिक', 'ಮುಂಬೈ', 'ಪುಣೆ', 'ನಾಗಪುರ'] },
  { code: 'MN', en: 'Manipur', hi: 'मणिपुर', kn: 'ಮಣಿಪುರ', places: ['Imphal', 'इंफाल', 'ಇಂಫಾಲ'] },
  { code: 'ML', en: 'Meghalaya', hi: 'मेघालय', kn: 'ಮೇಘಾಲಯ', places: ['Shillong', 'शिलांग'] },
  { code: 'MZ', en: 'Mizoram', hi: 'मिजोरम', kn: 'ಮಿಜೋರಾಂ', places: ['Aizawl', 'मिज़ोरम'] },
  { code: 'NL', en: 'Nagaland', hi: 'नगालैंड', kn: 'ನಾಗಾಲ್ಯಾಂಡ್', places: ['Kohima', 'Dimapur', 'नागालैंड'] },
  { code: 'OR', en: 'Odisha', hi: 'ओडिशा', kn: 'ಒಡಿಶಾ', places: ['Orissa', 'Bhubaneswar', 'Cuttack', 'Puri', 'भुवनेश्वर', 'ओडिशा', 'ಭುವನೇಶ್ವರ'] },
  { code: 'PB', en: 'Punjab', hi: 'पंजाब', kn: 'ಪಂಜಾಬ್', places: ['Amritsar', 'Ludhiana', 'Jalandhar', 'Patiala', 'अमृतसर', 'लुधियाना', 'ಅಮೃತಸರ'] },
  { code: 'RJ', en: 'Rajasthan', hi: 'राजस्थान', kn: 'ರಾಜಸ್ಥಾನ', places: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner', 'जयपुर', 'जोधपुर', 'उदयपुर', 'ಜೈಪುರ'] },
  { code: 'SK', en: 'Sikkim', hi: 'सिक्किम', kn: 'ಸಿಕ್ಕಿಂ', places: ['Gangtok', 'गंगटोक'] },
  { code: 'TN', en: 'Tamil Nadu', hi: 'तमिलनाडु', kn: 'ತಮಿಳುನಾಡು', places: ['Chennai', 'Madras', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'चेन्नई', 'कोयंबटूर', 'मदुरै', 'ಚೆನ್ನೈ', 'ಕೊಯಮತ್ತೂರು', 'ತಮಿಳು ನಾಡು', 'तमिल नाडु'] },
  { code: 'TG', en: 'Telangana', hi: 'तेलंगाना', kn: 'ತೆಲಂಗಾಣ', places: ['Hyderabad', 'Secunderabad', 'Warangal', 'हैदराबाद', 'ಹೈದರಾಬಾದ್'] },
  { code: 'TR', en: 'Tripura', hi: 'त्रिपुरा', kn: 'ತ್ರಿಪುರಾ', places: ['Agartala', 'अगरतला'] },
  { code: 'UP', en: 'Uttar Pradesh', hi: 'उत्तर प्रदेश', kn: 'ಉತ್ತರ ಪ್ರದೇಶ', places: ['Lucknow', 'Kanpur', 'Varanasi', 'Noida', 'Ghaziabad', 'Agra', 'Prayagraj', 'Allahabad', 'Ayodhya', 'Meerut', 'Gorakhpur', 'लखनऊ', 'कानपुर', 'वाराणसी', 'नोएडा', 'गाजियाबाद', 'आगरा', 'प्रयागराज', 'अयोध्या', 'ಲಖನೌ', 'ವಾರಾಣಸಿ', 'ಅಯೋಧ್ಯೆ'] },
  { code: 'UK', en: 'Uttarakhand', hi: 'उत्तराखंड', kn: 'ಉತ್ತರಾಖಂಡ', places: ['Dehradun', 'Haridwar', 'Rishikesh', 'Nainital', 'देहरादून', 'हरिद्वार', 'ಡೆಹ್ರಾಡೂನ್'] },
  { code: 'WB', en: 'West Bengal', hi: 'पश्चिम बंगाल', kn: 'ಪಶ್ಚಿಮ ಬಂಗಾಳ', places: ['Kolkata', 'Calcutta', 'Howrah', 'Siliguri', 'Darjeeling', 'कोलकाता', 'ಕೋಲ್ಕತ್ತಾ', 'ಕೋಲ್ಕತಾ'] },
  { code: 'AN', en: 'Andaman and Nicobar Islands', hi: 'अंडमान और निकोबार', kn: 'ಅಂಡಮಾನ್ ಮತ್ತು ನಿಕೋಬಾರ್', places: ['Andaman', 'Port Blair', 'अंडमान', 'ಅಂಡಮಾನ್'] },
  { code: 'CH', en: 'Chandigarh', hi: 'चंडीगढ़', kn: 'ಚಂಡೀಗಢ', places: [] },
  { code: 'DH', en: 'Dadra and Nagar Haveli and Daman and Diu', hi: 'दादरा और नगर हवेली और दमन और दीव', kn: 'ದಾದ್ರಾ ಮತ್ತು ನಗರ ಹವೇಲಿ ಮತ್ತು ದಮನ್ ಮತ್ತು ದಿಯು', places: ['Silvassa', 'Daman'] },
  { code: 'DL', en: 'Delhi', hi: 'दिल्ली', kn: 'ದೆಹಲಿ', places: ['New Delhi', 'नई दिल्ली', 'ನವದೆಹಲಿ'] },
  { code: 'JK', en: 'Jammu and Kashmir', hi: 'जम्मू-कश्मीर', kn: 'ಜಮ್ಮು ಮತ್ತು ಕಾಶ್ಮೀರ', places: ['Jammu', 'Kashmir', 'Srinagar', 'जम्मू', 'कश्मीर', 'श्रीनगर', 'ಜಮ್ಮು', 'ಕಾಶ್ಮೀರ', 'ಶ್ರೀನಗರ'] },
  { code: 'LA', en: 'Ladakh', hi: 'लद्दाख', kn: 'ಲಡಾಖ್', places: ['Leh', 'Kargil', 'लेह', 'ಲೇಹ್'] },
  { code: 'LD', en: 'Lakshadweep', hi: 'लक्षद्वीप', kn: 'ಲಕ್ಷದ್ವೀಪ', places: ['Kavaratti'] },
  { code: 'PY', en: 'Puducherry', hi: 'पुडुचेरी', kn: 'ಪುದುಚೇರಿ', places: ['Pondicherry', 'पांडिचेरी'] }
];

/** Karnataka districts. `names` are extra spellings and the main towns. */
const DISTRICTS = [
  { id: 'bagalkot', state: 'KA', en: 'Bagalkot', hi: 'बागलकोट', kn: 'ಬಾಗಲಕೋಟೆ', names: ['Bagalkote', 'ಬಾಗಲಕೋಟ'] },
  { id: 'ballari', state: 'KA', en: 'Ballari', hi: 'बल्लारी', kn: 'ಬಳ್ಳಾರಿ', names: ['Bellary', 'बेल्लारी'] },
  { id: 'belagavi', state: 'KA', en: 'Belagavi', hi: 'बेलगावी', kn: 'ಬೆಳಗಾವಿ', names: ['Belgaum', 'बेलगाम'] },
  { id: 'bengaluru-rural', state: 'KA', en: 'Bengaluru Rural', hi: 'बेंगलुरु ग्रामीण', kn: 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ', names: ['Doddaballapur', 'Devanahalli', 'ದೊಡ್ಡಬಳ್ಳಾಪುರ', 'ದೇವನಹಳ್ಳಿ'] },
  { id: 'bengaluru-urban', state: 'KA', en: 'Bengaluru', hi: 'बेंगलुरु', kn: 'ಬೆಂಗಳೂರು', names: ['Bangalore', 'Bengaluru Urban', 'Bangaluru', 'Whitefield', 'Electronic City', 'बेंगलूरु', 'बंगलौर', 'बेंगलौर'] },
  { id: 'bidar', state: 'KA', en: 'Bidar', hi: 'बीदर', kn: 'ಬೀದರ್', names: [] },
  { id: 'chamarajanagar', state: 'KA', en: 'Chamarajanagar', hi: 'चामराजनगर', kn: 'ಚಾಮರಾಜನಗರ', names: ['Chamarajanagara'] },
  { id: 'chikkaballapur', state: 'KA', en: 'Chikkaballapur', hi: 'चिक्कबल्लापुर', kn: 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ', names: ['Chikkaballapura'] },
  { id: 'chikkamagaluru', state: 'KA', en: 'Chikkamagaluru', hi: 'चिकमगलूर', kn: 'ಚಿಕ್ಕಮಗಳೂರು', names: ['Chikmagalur'] },
  { id: 'chitradurga', state: 'KA', en: 'Chitradurga', hi: 'चित्रदुर्ग', kn: 'ಚಿತ್ರದುರ್ಗ', names: [] },
  { id: 'dakshina-kannada', state: 'KA', en: 'Dakshina Kannada', hi: 'दक्षिण कन्नड़', kn: 'ದಕ್ಷಿಣ ಕನ್ನಡ', names: ['Mangaluru', 'Mangalore', 'Puttur', 'मंगलुरु', 'मंगलौर', 'ಮಂಗಳೂರು', 'ಪುತ್ತೂರು'] },
  { id: 'davanagere', state: 'KA', en: 'Davanagere', hi: 'दावणगेरे', kn: 'ದಾವಣಗೆರೆ', names: ['Davangere'] },
  { id: 'dharwad', state: 'KA', en: 'Dharwad', hi: 'धारवाड़', kn: 'ಧಾರವಾಡ', names: ['Hubballi', 'Hubli', 'हुबली', 'ಹುಬ್ಬಳ್ಳಿ'] },
  { id: 'gadag', state: 'KA', en: 'Gadag', hi: 'गदग', kn: 'ಗದಗ', names: [] },
  { id: 'hassan', state: 'KA', en: 'Hassan', hi: 'हासन', kn: 'ಹಾಸನ', names: [] },
  { id: 'haveri', state: 'KA', en: 'Haveri', hi: 'हावेरी', kn: 'ಹಾವೇರಿ', names: [] },
  { id: 'kalaburagi', state: 'KA', en: 'Kalaburagi', hi: 'कलबुर्गी', kn: 'ಕಲಬುರಗಿ', names: ['Gulbarga', 'गुलबर्गा'] },
  { id: 'kodagu', state: 'KA', en: 'Kodagu', hi: 'कोडागु', kn: 'ಕೊಡಗು', names: ['Coorg', 'Madikeri', 'ಮಡಿಕೇರಿ'] },
  { id: 'kolar', state: 'KA', en: 'Kolar', hi: 'कोलार', kn: 'ಕೋಲಾರ', names: [] },
  { id: 'koppal', state: 'KA', en: 'Koppal', hi: 'कोप्पल', kn: 'ಕೊಪ್ಪಳ', names: [] },
  { id: 'mandya', state: 'KA', en: 'Mandya', hi: 'मंड्या', kn: 'ಮಂಡ್ಯ', names: [] },
  { id: 'mysuru', state: 'KA', en: 'Mysuru', hi: 'मैसूरु', kn: 'ಮೈಸೂರು', names: ['Mysore', 'मैसूर'] },
  { id: 'raichur', state: 'KA', en: 'Raichur', hi: 'रायचूर', kn: 'ರಾಯಚೂರು', names: [] },
  { id: 'ramanagara', state: 'KA', en: 'Ramanagara', hi: 'रामनगर', kn: 'ರಾಮನಗರ', names: ['Ramanagaram'] },
  { id: 'shivamogga', state: 'KA', en: 'Shivamogga', hi: 'शिवमोग्गा', kn: 'ಶಿವಮೊಗ್ಗ', names: ['Shimoga'] },
  { id: 'tumakuru', state: 'KA', en: 'Tumakuru', hi: 'तुमकुरु', kn: 'ತುಮಕೂರು', names: ['Tumkur'] },
  { id: 'udupi', state: 'KA', en: 'Udupi', hi: 'उडुपी', kn: 'ಉಡುಪಿ', names: ['Manipal', 'ಮಣಿಪಾಲ'] },
  { id: 'uttara-kannada', state: 'KA', en: 'Uttara Kannada', hi: 'उत्तर कन्नड़', kn: 'ಉತ್ತರ ಕನ್ನಡ', names: ['Karwar', 'Sirsi', 'ಕಾರವಾರ', 'ಶಿರಸಿ'] },
  { id: 'vijayanagara', state: 'KA', en: 'Vijayanagara', hi: 'विजयनगर', kn: 'ವಿಜಯನಗರ', names: ['Hosapete', 'Hospet', 'Hampi', 'ಹೊಸಪೇಟೆ', 'ಹಂಪಿ'] },
  { id: 'vijayapura', state: 'KA', en: 'Vijayapura', hi: 'विजयपुरा', kn: 'ವಿಜಯಪುರ', names: ['Bijapur', 'बीजापुर'] },
  { id: 'yadgir', state: 'KA', en: 'Yadgir', hi: 'यादगीर', kn: 'ಯಾದಗಿರಿ', names: ['Yadagiri'] }
];

const STATE_CODES = new Set(STATES.map((s) => s.code));
const DISTRICT_IDS = new Set(DISTRICTS.map((d) => d.id));

module.exports = {
  STATES,
  DISTRICTS,
  STATE_CODES,
  DISTRICT_IDS
};
