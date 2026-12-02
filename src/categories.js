// Aisle-style groups. Items are sorted into these automatically by name,
// in English, transliterated Hindi/Tamil/etc., or Indian scripts.
// Anyone can change an item's group later.
export const CATEGORIES = [
  { id: 'veg', label: 'Fruits & Vegetables' },
  { id: 'dairy', label: 'Dairy & Eggs' },
  { id: 'grains', label: 'Rice, Atta & Dal' },
  { id: 'spices', label: 'Oil, Spices & Sauces' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'meat', label: 'Meat & Fish' },
  { id: 'snacks', label: 'Snacks & Dry Fruits' },
  { id: 'drinks', label: 'Beverages' },
  { id: 'frozen', label: 'Frozen' },
  { id: 'household', label: 'Household' },
  { id: 'care', label: 'Personal Care' },
  { id: 'other', label: 'Other' },
];

// English and common romanised Indian words.
const KEYWORDS = {
  veg: 'apple banana onion tomato potato carrot spinach palak coriander dhaniya chilli chili ginger garlic lemon lime mango orange grape cucumber capsicum cabbage cauliflower beans peas brinjal eggplant okra bhindi methi mint pudina lettuce avocado berry strawberry blueberry pear papaya watermelon melon pomegranate coconut vegetable fruit mushroom beetroot radish pumpkin gourd drumstick corn guava kiwi pineapple broccoli zucchini celery aloo pyaz pyaaz kanda tamatar adrak lahsun lehsun mirchi nimbu kela seb sabzi sabji gajar kheera baingan vengayam thakkali inji poondu milagai kothamalli keerai ullipaya',
  dairy: 'milk curd yogurt yoghurt paneer cheese butter ghee cream egg dahi buttermilk lassi khoa doodh dudh anda ande makhan chaas paal thayir mosaru perugu',
  grains: 'rice atta flour maida dal daal lentil rava sooji suji semolina poha oats wheat besan rajma chana moong toor tur urad masoor millet ragi jowar bajra pasta noodles quinoa cereal cornflakes vermicelli sabudana chawal chaval arisi akki biyyam paruppu pappu gehun',
  spices: 'salt sugar jaggery gur masala turmeric haldi cumin jeera mustard pepper cardamom elaichi clove cinnamon hing asafoetida spice oil vinegar sauce ketchup pickle achar honey tamarind imli mayonnaise jam namak cheeni shakkar tel rai uppu ennai sakkarai manjal kadugu puli vellam bellam',
  bakery: 'bread bun cake biscuit cookie rusk pav croissant muffin bagel tortilla roti naan',
  meat: 'chicken mutton fish prawn shrimp meat beef pork lamb turkey bacon sausage ham salmon tuna crab machli macchi murgi gosht kozhi meen',
  snacks: 'chips namkeen chocolate snack nuts almond badam cashew kaju raisin kishmish dates khajur popcorn mixture crackers peanut walnut pistachio makhana',
  drinks: 'tea chai coffee juice soda water cola drink horlicks bournvita boost milo paani pani kaapi',
  frozen: 'frozen ice',
  household: 'detergent dishwash cleaner tissue toilet garbage foil cling phenyl broom mop sponge bulb battery matchbox agarbatti napkin scrubber surf vim harpic lizol jhadu sabun',
  care: 'shampoo toothpaste toothbrush conditioner lotion deodorant razor sanitary pads diaper sunscreen medicine soap bandage cotton',
};

// Common item words in Indian scripts. Matched at the start of a word,
// so endings the language adds (e.g. பாலை, ఉల్లిపాయలు) still match.
const NATIVE = {
  dairy: [
    'दूध', 'दुध', 'दही', 'घी', 'घिउ', 'मक्खन', 'पनीर', 'अंडा', 'अंडे', 'अण्डा', 'अंडी', 'छाछ', 'लस्सी', 'तूप', 'लोणी',
    'দুধ', 'দই', 'ঘি', 'মাখন', 'পনির', 'ডিম', 'গাখীৰ', 'কণী', 'দৈ',
    'பால்', 'தயிர்', 'நெய்', 'வெண்ணெய்', 'பனீர்', 'முட்டை', 'மோர்',
    'పాలు', 'పెరుగు', 'నెయ్యి', 'వెన్న', 'పనీర్', 'గుడ్డు', 'గుడ్లు', 'మజ్జిగ',
    'ಹಾಲು', 'ಮೊಸರು', 'ತುಪ್ಪ', 'ಬೆಣ್ಣೆ', 'ಪನೀರ್', 'ಮೊಟ್ಟೆ', 'ಮಜ್ಜಿಗೆ',
    'പാൽ', 'തൈര്', 'നെയ്യ്', 'വെണ്ണ', 'മുട്ട', 'മോര്',
    'દૂધ', 'દહીં', 'ઘી', 'માખણ', 'પનીર', 'ઈંડા', 'ઇંડા', 'છાશ',
    'ਦੁੱਧ', 'ਦਹੀਂ', 'ਘਿਓ', 'ਮੱਖਣ', 'ਪਨੀਰ', 'ਆਂਡੇ', 'ਆਂਡਾ', 'ਲੱਸੀ',
    'କ୍ଷୀର', 'ଦହି', 'ଘିଅ', 'ଲହୁଣୀ', 'ପନିର', 'ଅଣ୍ଡା',
    'دودھ', 'دہی', 'گھی', 'مکھن', 'پنیر', 'انڈے', 'انڈا', 'کير', 'ڏهي',
    'ᱫᱩᱫᱷ', 'ᱵᱤᱞᱤ', 'ꯁꯉ꯭ꯒꯣꯝ', 'ꯌꯦꯔꯨꯝ',
  ],
  grains: [
    'चावल', 'आटा', 'दाल', 'गेहूँ', 'गेहूं', 'मैदा', 'सूजी', 'बेसन', 'पोहा', 'चना', 'राजमा', 'तांदूळ', 'डाळ', 'चामल', 'पिठो', 'रवा',
    'চাল', 'আটা', 'ডাল', 'ময়দা', 'সুজি', 'চাউল', 'দাইল', 'চিড়া',
    'அரிசி', 'மாவு', 'பருப்பு', 'கோதுமை', 'ரவை', 'அவல்',
    'బియ్యం', 'పిండి', 'పప్పు', 'గోధుమ', 'రవ్వ', 'అటుకులు',
    'ಅಕ್ಕಿ', 'ಹಿಟ್ಟು', 'ಬೇಳೆ', 'ಗೋಧಿ', 'ರವೆ', 'ಅವಲಕ್ಕಿ',
    'അരി', 'ആട്ട', 'മാവ്', 'പരിപ്പ്', 'ഗോതമ്പ്', 'റവ', 'അവൽ',
    'ચોખા', 'લોટ', 'દાળ', 'ઘઉં', 'મેંદો', 'સોજી', 'બેસન', 'પૌંઆ',
    'ਚੌਲ', 'ਆਟਾ', 'ਦਾਲ', 'ਕਣਕ', 'ਮੈਦਾ', 'ਛੋਲੇ', 'ਰਾਜਮਾਂਹ',
    'ଚାଉଳ', 'ଅଟା', 'ଡାଲି', 'ଗହମ', 'ସୁଜି', 'ଚୁଡ଼ା',
    'چاول', 'آٹا', 'دال', 'گندم', 'میدہ', 'بیسن', 'چانور', 'اٽو',
    'ᱪᱟᱩᱞᱤ', 'ꯆꯦꯡ',
  ],
  veg: [
    'प्याज', 'आलू', 'आलु', 'टमाटर', 'अदरक', 'लहसुन', 'मिर्च', 'धनिया', 'पालक', 'गोभी', 'भिंडी', 'बैंगन', 'खीरा', 'गाजर', 'केला', 'सेब', 'संतरा', 'नींबू', 'सब्ज़ी', 'सब्जी', 'कांदा', 'बटाटा', 'टोमॅटो', 'लसूण', 'मिरची', 'कोथिंबीर', 'केळी', 'भाजी', 'गोलभेडा', 'खुर्सानी', 'तरकारी', 'मेथी', 'नारियल',
    'পেঁয়াজ', 'পিঁয়াজ', 'আলু', 'টমেটো', 'আদা', 'রসুন', 'লঙ্কা', 'মরিচ', 'ধনে', 'কলা', 'আপেল', 'সবজি', 'লেবু', 'নহৰু', 'বিলাহী', 'শাক',
    'வெங்காயம்', 'உருளை', 'தக்காளி', 'இஞ்சி', 'பூண்டு', 'மிளகாய்', 'கொத்தமல்லி', 'வாழைப்பழம்', 'ஆப்பிள்', 'காய்கறி', 'பழம்', 'எலுமிச்சை', 'கீரை', 'கேரட்', 'கத்தரிக்காய்', 'வெண்டைக்காய்', 'தேங்காய்',
    'ఉల్లి', 'బంగాళా', 'టమాటా', 'టమోటా', 'అల్లం', 'వెల్లుల్లి', 'మిర్చి', 'మిరపకాయ', 'కొత్తిమీర', 'అరటి', 'ఆపిల్', 'కూరగాయ', 'పండ్లు', 'నిమ్మ', 'ఆకుకూర', 'వంకాయ', 'బెండకాయ', 'కొబ్బరి',
    'ಈರುಳ್ಳಿ', 'ಆಲೂಗಡ್ಡೆ', 'ಟೊಮೆಟೊ', 'ಟೊಮ್ಯಾಟೊ', 'ಶುಂಠಿ', 'ಬೆಳ್ಳುಳ್ಳಿ', 'ಮೆಣಸಿನಕಾಯಿ', 'ಕೊತ್ತಂಬರಿ', 'ಬಾಳೆಹಣ್ಣು', 'ಸೇಬು', 'ತರಕಾರಿ', 'ಹಣ್ಣು', 'ನಿಂಬೆ', 'ಸೊಪ್ಪು', 'ಬದನೆ', 'ತೆಂಗಿನಕಾಯಿ',
    'ഉള്ളി', 'സവാള', 'ഉരുളക്കിഴങ്ങ്', 'തക്കാളി', 'ഇഞ്ചി', 'വെളുത്തുള്ളി', 'പച്ചമുളക്', 'മല്ലിയില', 'പഴം', 'ആപ്പിൾ', 'പച്ചക്കറി', 'നാരങ്ങ', 'ചീര', 'വെണ്ടയ്ക്ക', 'തേങ്ങ',
    'ડુંગળી', 'બટાકા', 'બટેટા', 'ટામેટા', 'આદુ', 'લસણ', 'મરચાં', 'કોથમીર', 'કેળા', 'સફરજન', 'શાક', 'લીંબુ', 'રીંગણ',
    'ਪਿਆਜ਼', 'ਪਿਆਜ', 'ਆਲੂ', 'ਟਮਾਟਰ', 'ਅਦਰਕ', 'ਲਸਣ', 'ਮਿਰਚ', 'ਧਨੀਆ', 'ਕੇਲਾ', 'ਸੇਬ', 'ਸਬਜ਼ੀ', 'ਨਿੰਬੂ', 'ਪਾਲਕ',
    'ପିଆଜ', 'ଆଳୁ', 'ଟମାଟୋ', 'ଅଦା', 'ରସୁଣ', 'ଲଙ୍କା', 'ଧନିଆ', 'କଦଳୀ', 'ସେଓ', 'ପରିବା', 'ଲେମ୍ବୁ', 'ଶାଗ', 'ବାଇଗଣ',
    'پیاز', 'آلو', 'ٹماٹر', 'ادرک', 'لہسن', 'مرچ', 'دھنیا', 'کیلا', 'سیب', 'سبزی', 'پھل', 'لیموں', 'پالک', 'بصر', 'ٽماٽا',
  ],
  spices: [
    'तेल', 'नमक', 'चीनी', 'शक्कर', 'हल्दी', 'जीरा', 'मसाला', 'राई', 'सरसों', 'गुड़', 'मीठ', 'साखर', 'हळद', 'नुन', 'चिनी', 'बेसार', 'इमली', 'अचार', 'दालचीनी', 'काली मिर्च', 'इलायची', 'लौंग',
    'তেল', 'নুন', 'লবণ', 'চিনি', 'হলুদ', 'মশলা', 'জিরা', 'গুড়', 'নিমখ', 'তেঁতুল', 'আচাৰ', 'আচার',
    'எண்ணெய்', 'உப்பு', 'சர்க்கரை', 'மஞ்சள்', 'சீரகம்', 'மசாலா', 'கடுகு', 'வெல்லம்', 'புளி', 'மிளகு', 'ஊறுகாய்',
    'నూనె', 'ఉప్పు', 'చక్కెర', 'పంచదార', 'పసుపు', 'జీలకర్ర', 'మసాలా', 'ఆవాలు', 'బెల్లం', 'చింతపండు', 'మిరియాలు', 'పచ్చడి',
    'ಎಣ್ಣೆ', 'ಉಪ್ಪು', 'ಸಕ್ಕರೆ', 'ಅರಿಶಿನ', 'ಜೀರಿಗೆ', 'ಮಸಾಲೆ', 'ಸಾಸಿವೆ', 'ಬೆಲ್ಲ', 'ಹುಣಸೆ', 'ಉಪ್ಪಿನಕಾಯಿ',
    'എണ്ണ', 'വെളിച്ചെണ്ണ', 'ഉപ്പ്', 'പഞ്ചസാര', 'മഞ്ഞൾ', 'ജീരകം', 'മസാല', 'കടുക്', 'ശർക്കര', 'പുളി', 'കുരുമുളക്', 'അച്ചാർ',
    'તેલ', 'મીઠું', 'ખાંડ', 'હળદર', 'જીરું', 'મસાલો', 'રાઈ', 'ગોળ', 'અથાણું',
    'ਤੇਲ', 'ਲੂਣ', 'ਨਮਕ', 'ਖੰਡ', 'ਚੀਨੀ', 'ਹਲਦੀ', 'ਜੀਰਾ', 'ਮਸਾਲਾ', 'ਗੁੜ', 'ਅਚਾਰ',
    'ତେଲ', 'ଲୁଣ', 'ଚିନି', 'ହଳଦୀ', 'ଜିରା', 'ମସଲା', 'ସୋରିଷ', 'ଗୁଡ଼', 'ଆଚାର',
    'تیل', 'نمک', 'چینی', 'شکر', 'ہلدی', 'زیرہ', 'مسالہ', 'گڑ', 'اچار', 'لوڻ', 'تيل',
  ],
  bakery: ['ब्रेड', 'डबलरोटी', 'बिस्कुट', 'पाउरोटी', 'পাউরুটি', 'বিস্কুট', 'ரொட்டி', 'பிஸ்கட்', 'బ్రెడ్', 'బిస్కెట్', 'ಬ್ರೆಡ್', 'ಬಿಸ್ಕತ್ತು', 'ബ്രെഡ്', 'ബിസ്കറ്റ്', 'બ્રેડ', 'બિસ્કિટ', 'ਬ੍ਰੈੱਡ', 'ਬਿਸਕੁਟ', 'ପାଉଁରୁଟି', 'ବିସ୍କୁଟ', 'بسکٹ', 'ᱨᱩᱴᱤ'],
  meat: ['चिकन', 'मुर्गा', 'मुर्गी', 'मछली', 'मटन', 'मांस', 'गोश्त', 'मासे', 'कोंबडी', 'माछा', 'मासु', 'कुखुरा', 'মুরগি', 'মাছ', 'মাংস', 'কুকুৰা', 'கோழி', 'சிக்கன்', 'மீன்', 'இறைச்சி', 'ஆட்டுக்கறி', 'చికెన్', 'కోడి', 'చేప', 'మాంసం', 'మటన్', 'ಕೋಳಿ', 'ಚಿಕನ್', 'ಮೀನು', 'ಮಾಂಸ', 'ചിക്കൻ', 'കോഴി', 'മീൻ', 'ഇറച്ചി', 'ચિકન', 'માછલી', 'મટન', 'ਚਿਕਨ', 'ਮੱਛੀ', 'ਮੀਟ', 'ଚିକେନ', 'କୁକୁଡ଼ା', 'ମାଛ', 'ମାଂସ', 'چکن', 'مرغی', 'مچھلی', 'گوشت', 'مڇي', 'ᱦᱟᱠᱩ', 'ᱡᱤᱞ', 'ꯉꯥ'],
  snacks: ['नमकीन', 'चॉकलेट', 'बादाम', 'काजू', 'किशमिश', 'खजूर', 'मखाना', 'বাদাম', 'சாக்லேட்', 'முந்திரி', 'பாதாம்', 'చాక్లెట్', 'జీడిపప్పు', 'బాదం', 'ಚಾಕೊಲೇಟ್', 'ಗೋಡಂಬಿ', 'ಬಾದಾಮಿ', 'ചോക്ലേറ്റ്', 'കശുവണ്ടി', 'ബദാം', 'ચોકલેટ', 'બદામ', 'કાજુ', 'ਬਦਾਮ', 'ਕਾਜੂ', 'ବାଦାମ', 'କାଜୁ', 'بادام', 'کاجو', 'نمکین'],
  drinks: ['चाय', 'चहा', 'चिया', 'कॉफी', 'कॉफ़ी', 'पानी', 'जूस', 'शरबत', 'কফি', 'জুস', 'டீ', 'தேநீர்', 'காபி', 'தண்ணீர்', 'జ్యూస్', 'కాఫీ', 'నీళ్లు', 'ಚಹಾ', 'ಕಾಫಿ', 'ನೀರು', 'ചായ', 'കാപ്പി', 'വെള്ളം', 'કોફી', 'પાણી', 'ਚਾਹ', 'ਕੌਫ਼ੀ', 'ਪਾਣੀ', 'କଫି', 'ପାଣି', 'چائے', 'کافی', 'پانی', 'جوس', 'چانهه'],
  frozen: ['आइसक्रीम', 'আইসক্রিম', 'ஐஸ்கிரீம்', 'ఐస్‌క్రీమ్', 'ಐಸ್‌ಕ್ರೀಮ್', 'ഐസ്ക്രീം', 'આઈસ્ક્રીમ', 'ਆਈਸਕ੍ਰੀਮ', 'ଆଇସକ୍ରିମ', 'آئس کریم'],
  household: ['साबुन', 'सर्फ', 'झाड़ू', 'पोछा', 'डिटर्जेंट', 'माचिस', 'अगरबत्ती', 'साबण', 'সাবান', 'ঝাড়ু', 'சோப்பு', 'சோப்', 'துடைப்பம்', 'సబ్బు', 'చీపురు', 'ಸೋಪು', 'ಸಾಬೂನು', 'ಪೊರಕೆ', 'സോപ്പ്', 'ചൂല്', 'સાબુ', 'સાવરણી', 'ਸਾਬਣ', 'ਝਾੜੂ', 'ସାବୁନ', 'ଝାଡୁ', 'صابن', 'جھاڑو'],
  care: ['शैम्पू', 'टूथपेस्ट', 'मंजन', 'শ্যাম্পু', 'টুথপেস্ট', 'ஷாம்பு', 'பற்பசை', 'షాంపూ', 'ಶಾಂಪೂ', 'ഷാംപൂ', 'શેમ્પૂ', 'ટૂથપેસ્ટ', 'ਸ਼ੈਂਪੂ', 'ଶାମ୍ପୁ', 'شیمپو'],
};

const OIL = ['तेल', 'তেল', 'எண்ணெய்', 'నూనె', 'ಎಣ್ಣೆ', 'എണ്ണ', 'വെളിച്ചെണ്ണ', 'તેલ', 'ਤੇਲ', 'ତେଲ', 'تیل', 'تيل'].map((w) => w.normalize('NFC'));
const PATTERNS = Object.entries(KEYWORDS).flatMap(([cat, words]) => words.split(' ').filter(Boolean).map((w) => [cat, w]));
const NATIVE_PATTERNS = Object.entries(NATIVE)
  .flatMap(([cat, words]) => words.map((w) => [cat, w.normalize('NFC')]))
  .sort((a, b) => b[1].length - a[1].length); // longer words first

// Two-word phrases are checked first, so "chilli powder" beats "chilli".
const PHRASES = [
  ['spices', 'chilli powder'], ['spices', 'garam masala'], ['spices', 'olive oil'], ['spices', 'soy sauce'],
  ['spices', 'peanut butter'], ['spices', 'coconut oil'], ['veg', 'curry leaves'], ['veg', 'spring onion'], ['veg', 'sweet potato'],
  ['frozen', 'ice cream'], ['drinks', 'coconut water'], ['household', 'toilet paper'], ['household', 'garbage bag'],
  ['household', 'dish soap'], ['household', 'dishwash bar'], ['care', 'face wash'], ['care', 'body wash'], ['care', 'hair oil'],
];

// Many Indian words end in a virama (், ्, ್…) that disappears when an ending is added:
// பால் (milk) → பாலை. So also accept the word without its virama when a vowel sign follows,
// but not when another letter follows (பாலக் is spinach, not milk).
const VIRAMA = /[्্੍્୍்్್്]$/u;
function startsWithWord(word, w) {
  if (word.startsWith(w)) return true;
  if (!VIRAMA.test(w)) return false;
  const base = w.slice(0, -1);
  return word.startsWith(base) && /^\p{M}/u.test(word.slice(base.length));
}

/** Lower-cased, Unicode-normalised name: used for sorting and spotting duplicates in any script. */
export const normName = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

export function guessCategory(name) {
  const clean = normName(name);
  const latin = ` ${clean.replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ')} `;
  for (const [cat, p] of PHRASES) if (latin.includes(` ${p} `) || latin.includes(` ${p}s `)) return cat;
  // Words in any script: split on spaces/punctuation, keep letters, vowel signs and digits.
  const words = clean.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  // "Oil" in any script wins over what it's made from (नारियल तेल = coconut oil);
  // otherwise the longest matching word wins (नमकीन = snacks, not नमक = salt).
  if (words.some((word) => OIL.some((o) => startsWithWord(word, o)))) return 'spices';
  const hit = NATIVE_PATTERNS.find(([, w]) => words.some((word) => startsWithWord(word, w)));
  if (hit) return hit[0];
  for (const [cat, w] of PATTERNS) {
    const plurals = [`${w}s`, `${w}es`, w.endsWith('y') ? `${w.slice(0, -1)}ies` : null].filter(Boolean);
    if ([w, ...plurals].some((f) => latin.includes(` ${f} `))) return cat;
  }
  return 'other';
}

export const categoryById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES.at(-1);
