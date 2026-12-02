// Display language. Only the app's own words change; items stay exactly as typed.
import en from './i18n/en.js';

export const LANGS = [
  { code: 'en', name: 'English' },
  { code: 'as', name: 'অসমীয়া', en: 'Assamese' },
  { code: 'bn', name: 'বাংলা', en: 'Bengali' },
  { code: 'brx', name: 'बड़ो', en: 'Bodo' },
  { code: 'doi', name: 'डोगरी', en: 'Dogri' },
  { code: 'gu', name: 'ગુજરાતી', en: 'Gujarati' },
  { code: 'hi', name: 'हिन्दी', en: 'Hindi' },
  { code: 'kn', name: 'ಕನ್ನಡ', en: 'Kannada' },
  { code: 'ks', name: 'کٲشُر', en: 'Kashmiri', rtl: true },
  { code: 'kok', name: 'कोंकणी', en: 'Konkani' },
  { code: 'mai', name: 'मैथिली', en: 'Maithili' },
  { code: 'ml', name: 'മലയാളം', en: 'Malayalam' },
  { code: 'mni', name: 'ꯃꯩꯇꯩꯂꯣꯟ', en: 'Manipuri', font: 'Noto+Sans+Meetei+Mayek' },
  { code: 'mr', name: 'मराठी', en: 'Marathi' },
  { code: 'ne', name: 'नेपाली', en: 'Nepali' },
  { code: 'or', name: 'ଓଡ଼ିଆ', en: 'Odia' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', en: 'Punjabi' },
  { code: 'sa', name: 'संस्कृतम्', en: 'Sanskrit' },
  { code: 'sat', name: 'ᱥᱟᱱᱛᱟᱲᱤ', en: 'Santali', font: 'Noto+Sans+Ol+Chiki' },
  { code: 'sd', name: 'سنڌي', en: 'Sindhi', rtl: true },
  { code: 'ta', name: 'தமிழ்', en: 'Tamil' },
  { code: 'te', name: 'తెలుగు', en: 'Telugu' },
  { code: 'ur', name: 'اردو', en: 'Urdu', rtl: true },
];

const loaders = import.meta.glob('./i18n/*.js');
let dict = en;
export let lang = 'en';

export function fmt(str, vars = {}) {
  return String(str).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}
/** Translate a key. Falls back to English if a translation is missing. */
export const t = (key, vars) => fmt(dict[key] ?? en[key] ?? key, vars);

function pickInitial() {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch { /* private mode */ }
  if (saved && LANGS.some((l) => l.code === saved)) return saved;
  for (const pref of navigator.languages || [navigator.language]) {
    const base = String(pref).toLowerCase().split('-')[0];
    if (LANGS.some((l) => l.code === base)) return base;
  }
  return 'en';
}

export async function setLang(code, { save = true } = {}) {
  const meta = LANGS.find((l) => l.code === code) || LANGS[0];
  dict = meta.code === 'en' ? en : (await loaders[`./i18n/${meta.code}.js`]?.())?.default || en;
  lang = meta.code;
  document.documentElement.lang = lang;
  document.documentElement.dir = meta.rtl ? 'rtl' : 'ltr';
  // Santali (Ol Chiki) and Manipuri (Meetei Mayek) scripts are missing on some phones.
  if (meta.font && !document.querySelector(`link[data-font="${meta.code}"]`)) {
    const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${meta.font}&display=swap` });
    l.dataset.font = meta.code;
    document.head.append(l);
  }
  if (save) {
    try { localStorage.setItem('lang', lang); } catch { /* private mode */ }
    // Let the service worker show notifications in this language.
    caches.open('fb-settings').then((c) => c.put('/__lang', new Response(lang))).catch(() => {});
  }
}

export const initLang = () => setLang(pickInitial());
export const locale = () => (lang === 'en' ? undefined : `${lang}-IN`);
