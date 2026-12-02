import './style.css';
import { registerSW } from 'virtual:pwa-register';
import QRCode from 'qrcode';
import { initFirebase, auth, db } from './firebase.js';
import {
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut,
  signInAnonymously, linkWithPopup, linkWithRedirect, linkWithCredential, EmailAuthProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile,
} from 'firebase/auth';
import {
  doc, collection, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, writeBatch, serverTimestamp, deleteField,
} from 'firebase/firestore';
import { CATEGORIES, categoryById, guessCategory, normName } from './categories.js';
import { toCSV, toJSON, toText, parseImport, saveFile } from './transfer.js';
import { t, LANGS, lang, setLang, initLang, locale } from './i18n.js';
import * as push from './push.js';
import * as tr from './item-translate.js';
import { icon } from './icons.js';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const appEl = $('#app'), sheetEl = $('#sheet'), toastEl = $('#toast');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Translated text with user data safely escaped. */
const te = (key, vars = {}) => esc(t(key, vars));
const ms = (t) => (t?.toMillis ? t.toMillis() : typeof t === 'number' ? t : Date.now());
const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 2800);
}
const fail = (e) => { console.error(e); toast(friendly(e)); };
/** Turns any error (Firebase, push server, browser) into a short message in the user's language. */
function friendly(e) {
  const c = String(e?.code || e?.name || '');
  if (!navigator.onLine || /unavailable|network|failed-to-fetch|deadline-exceeded|push\/offline/.test(c)) return t('err_offline');
  if (/permission-denied|push\/403/.test(c)) return t('err_no_access');
  if (/resource-exhausted|quota-exceeded|QuotaExceededError/.test(c)) return t('err_quota');
  if (/unauthenticated|user-token-expired|requires-recent-login|user-disabled|push\/401/.test(c)) return t('err_session');
  if (/not-found/.test(c)) return t('err_gone');
  if (/push\/404/.test(c)) return t('err_no_device');
  if (/push\/denied|NotAllowedError/.test(c)) return t('push_denied');
  if (/push\/(429|5\d\d)/.test(c)) return t('err_server');
  if (/^file\/empty$/.test(c)) return t('err_file_empty');
  if (/^file\//.test(c)) return t('err_file_type');
  return t('err_generic');
}
// Last line of defence: nothing should ever leave the user looking at a frozen screen.
let lastGlobalError = 0;
function globalError(err) {
  const msg = String(err?.message || err || '');
  if (/ResizeObserver|Script error|AbortError|cancelled-popup|popup-closed/.test(msg + (err?.code || ''))) return;
  console.error(err);
  if (Date.now() - lastGlobalError > 4000) { lastGlobalError = Date.now(); toast(friendly(err)); }
}
window.addEventListener('error', (e) => globalError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => globalError(e.reason));

/** Cleans text people type: removes invisible/control characters, tidies spaces, limits length safely for any script. */
function cleanText(s, max) {
  const text = String(s ?? '').normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (ch) => (ch === '\u200D' || ch === '\u200C' ? ch : ' ')) // keep joiners used in Indic scripts
    .replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  // Cut on whole characters (not halfway through an emoji or a vowel sign).
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter().segment(text)].map((x) => x.segment) : Array.from(text);
  let out = '';
  for (const g of seg) { if ((out + g).length > max) break; out += g; }
  return out.trim();
}
const catLabel = (id) => t(`cat_${categoryById(id).id}`);

const ICON = {
  bell: icon('bell'), people: icon('people'), more: icon('more'), plus: icon('plus'),
  share: icon('share', 'inline'), globe: icon('globe', 'sm'),
  google: '<svg class="g-logo" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
};

/* ---------- state ---------- */
const S = {
  user: null, familyId: null, family: null, me: null,
  members: [], lists: [], items: [], reminders: [],
  listId: store.get('listId'), unsubs: [], sheet: null, sheetArg: null, installEvt: null,
  rerender: null, pushRefreshed: false,
};
const myName = () => S.me?.name || auth.currentUser?.displayName || S.guestName || (auth.currentUser?.email || t('someone')).split('@')[0];
const isGuest = () => !!auth.currentUser?.isAnonymous;
const isOwner = () => S.family?.ownerId === S.user?.uid;
const famCol = (...p) => collection(db, 'families', S.familyId, ...p);
const famDoc = (...p) => doc(db, 'families', S.familyId, ...p);
const currentList = () => S.lists.find((l) => l.id === S.listId);
const DEFAULT_NOTIFY = { items: true, shopping: true, reminders: true };
const myPrefs = () => ({ ...DEFAULT_NOTIFY, ...(S.me?.notify || {}) });
/** Language items are translated into (hover / press and hold). Defaults to the app language. */
function itemLang() {
  const saved = store.get('itemLang') || S.me?.itemLang;
  if (saved && (saved === 'off' || LANGS.some((l) => l.code === saved))) return saved;
  return lang === 'en' ? 'off' : lang;
}
const applyItemLang = () => tr.configure(S.familyId, itemLang());

/* ---------- invites ---------- */
const inviteLink = () =>
  `${location.origin}/?join=${S.familyId}.${S.family?.inviteCode}&n=${encodeURIComponent(S.family?.name || '')}`;
function parseInvite(text) {
  try {
    const u = new URL(String(text).trim(), location.origin);
    const j = u.searchParams.get('join');
    if (!j || !j.includes('.')) return null;
    const [fid, code] = j.split('.');
    return fid && code ? { fid, code, name: u.searchParams.get('n') || '' } : null;
  } catch { return null; }
}
function captureInviteFromUrl() {
  const p = parseInvite(location.href);
  if (p) {
    store.set('pendingJoin', JSON.stringify(p));
    history.replaceState(null, '', '/');
  }
}
const getPending = () => { try { return JSON.parse(store.get('pendingJoin')); } catch { return null; } };
const randomCode = () => {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % abc.length]).join('');
};

/* ---------- boot ---------- */
async function boot() {
  registerSW({ immediate: true });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; paintBanner(); });
  window.addEventListener('appinstalled', () => { S.installEvt = null; paintBanner(); toast(t('installed')); });
  window.addEventListener('online', paintHeader);
  window.addEventListener('offline', paintHeader);
  captureInviteFromUrl();
  await initLang().catch((e) => console.warn('language load failed', e));
  try { await initFirebase(); } catch (e) {
    console.error(e);
    appEl.innerHTML = `<div class="screen"><div class="brand"><img src="/icon-192.png" alt=""><h1>Family Basket</h1></div>
      <div class="card stack"><p class="muted" style="margin:0">${te('err_load')}</p>
      <button class="btn primary big" onclick="location.reload()">${te('retry')}</button></div></div>`;
    window.addEventListener('online', () => location.reload(), { once: true });
    return;
  }
  getRedirectResult(auth)
    .then((r) => { if (r?.operationType === 'link') setTimeout(() => accountSaved(r.user), 1500); })
    .catch((e) => { const m = authMsg(e); if (m) toast(m); });
  onAuthStateChanged(auth, (u) => onUser(u).catch((e) => { fail(e); if (u) renderSetup(); else renderAuth(); }),
    (e) => { fail(e); renderAuth(); });
}

async function onUser(user) {
  stopFamily();
  S.user = user;
  if (!user) return renderAuth();
  appEl.innerHTML = '<div class="splash"><img src="/icon-192.png" alt="" width="72" height="72"></div>';
  let profile = {};
  try { const s = await getDoc(doc(db, 'users', user.uid)); profile = s.exists() ? s.data() : {}; } catch (e) { console.warn(e); }
  const pending = getPending();
  if (pending) {
    renderJoin(pending, profile.familyId);
    if (S.autoJoin) { S.autoJoin = false; joinFamily(pending); }
    return;
  }
  if (profile.familyId) return startFamily(profile.familyId);
  renderSetup();
}

const langButton = () =>
  `<div style="display:flex;justify-content:flex-end"><button class="btn small" data-action="open" data-sheet="language" aria-label="${te('language')}">${ICON.globe} ${esc(LANGS.find((l) => l.code === lang)?.name)}</button></div>`;

/* ---------- sign in ---------- */
function authMsg(e) {
  const c = e?.code || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return t('err_credentials');
  if (c.includes('email-already-in-use')) return t('err_email_used');
  if (c.includes('weak-password')) return t('err_weak_pw');
  if (c.includes('invalid-email')) return t('err_bad_email');
  if (c.includes('network')) return t('err_offline');
  if (c.includes('too-many-requests')) return t('err_too_many');
  if (c.includes('account-exists-with-different-credential') || c.includes('credential-already-in-use')) return t('err_use_google');
  if (c.includes('popup-closed') || c.includes('cancelled-popup') || c.includes('no-auth-event') || c.includes('redirect-cancelled')) return '';
  if (c.includes('user-disabled') || c.includes('token-expired')) return t('err_session');
  if (c.includes('missing-password') || c.includes('missing-email')) return t('err_bad_email');
  return t('err_signin');
}
function renderAuth() {
  S.rerender = renderAuth;
  const p = getPending();
  appEl.innerHTML = `
  <div class="screen">
    ${langButton()}
    <div class="brand"><img src="/icon-192.png" alt=""><h1>Family Basket</h1><p>${te('app_tagline')}</p></div>
    ${p ? `<div class="notice">${te('invited', { name: p.name || t('a_family_list') })}</div>
    <form id="guestForm" class="card stack">
      <input class="field" name="gname" placeholder="${te('guest_name')}" autocomplete="name" maxlength="60" required>
      <button class="btn primary big">${te('guest_join')}</button>
      <p class="small-text" style="margin:0">${te('guest_note')}</p>
    </form>
    <div class="divider">${te('signin_more')}</div>` : ''}
    <button class="btn big" data-action="google">${ICON.google} ${te('google')}</button>
    <div class="divider">${te('or_email')}</div>
    <form id="emailForm" class="stack">
      <input class="field" name="name" placeholder="${te('ph_name_new')}" autocomplete="name" maxlength="60">
      <input class="field" name="email" type="email" placeholder="${te('ph_email')}" autocomplete="email" required dir="ltr">
      <input class="field" name="password" type="password" placeholder="${te('ph_password')}" autocomplete="current-password" minlength="6" required dir="ltr">
      <div class="row">
        <button class="btn primary" name="mode" value="signin">${te('sign_in')}</button>
        <button class="btn" name="mode" value="signup">${te('create_account')}</button>
      </div>
      <button type="button" class="link" data-action="reset-pw">${te('forgot_pw')}</button>
    </form>
    ${p ? '' : `<div class="divider">${te('or')}</div>
    <form id="guestForm" class="card stack">
      <h2>${te('have_invite')}</h2>
      <input class="field" name="link" placeholder="${te('ph_invite')}" required dir="ltr">
      <input class="field" name="gname" placeholder="${te('guest_name')}" autocomplete="name" maxlength="60" required>
      <button class="btn big">${te('guest_join')}</button>
      <p class="small-text" style="margin:0">${te('guest_note')}</p>
    </form>`}
  </div>`;
}
async function guestJoin(f) {
  const name = cleanText(f.gname.value, 60);
  if (!name) return toast(t('need_name'));
  if (f.link) {
    const inv = parseInvite(f.link.value);
    if (!inv) return toast(t('bad_invite'));
    store.set('pendingJoin', JSON.stringify(inv));
  }
  if (!navigator.onLine) return toast(t('need_net_join'));
  const btn = f.querySelector('button'); btn.disabled = true;
  S.guestName = name; S.autoJoin = true;
  try {
    const cred = await signInAnonymously(auth);
    await updateProfile(cred.user, { displayName: name }).catch(() => {});
  } catch (e) {
    S.autoJoin = false; btn.disabled = false;
    toast(authMsg(e) || t('err_signin'));
  }
}
async function googleSignIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // Home-screen apps on iPhone can't use pop-ups, so go via a full-page redirect.
  if (push.isIOS() && push.isStandalone()) return signInWithRedirect(auth, provider);
  try { await signInWithPopup(auth, provider); } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) {
      return signInWithRedirect(auth, provider);
    }
    const m = authMsg(e); if (m) toast(m);
  }
}
async function emailAuth(f, submitter) {
  const email = f.email.value.trim(), pw = f.password.value, name = cleanText(f.name.value, 60);
  try {
    if (submitter?.value === 'signup') {
      const cred = await createUserWithEmailAndPassword(auth, email, pw);
      await updateProfile(cred.user, { displayName: name || email.split('@')[0] });
    } else {
      await signInWithEmailAndPassword(auth, email, pw);
    }
  } catch (e) { toast(authMsg(e)); }
}

function accountSaved(user) {
  toast(t('account_saved'));
  closeSheet();
  if (S.familyId && user?.email) updateDoc(famDoc('members', user.uid), { email: user.email }).catch(() => {});
}

/* ---------- setup / join ---------- */
function renderSetup(messageKey) {
  S.rerender = () => renderSetup(messageKey);
  const first = myName().split(' ')[0];
  appEl.innerHTML = `
  <div class="screen">
    ${langButton()}
    <div class="brand"><img src="/icon-192.png" alt=""><h1>${te('hi', { name: first })}</h1><p>${te('setup_sub')}</p></div>
    ${messageKey ? `<div class="notice">${te(messageKey)}</div>` : ''}
    <form class="card stack" id="createForm">
      <h2>${te('start_title')}</h2>
      <p class="muted" style="margin:0">${te('start_sub')}</p>
      <input class="field" name="fname" maxlength="60" required value="${te('family_default', { name: first })}" aria-label="${te('family_name')}">
      <button class="btn primary big">${te('create_family')}</button>
    </form>
    <div class="divider">${te('or')}</div>
    <form class="card stack" id="pasteForm">
      <h2>${te('join_title')}</h2>
      <p class="muted" style="margin:0">${te('join_sub')}</p>
      <input class="field" name="link" placeholder="${te('ph_invite')}" required dir="ltr">
      <button class="btn big">${te('join')}</button>
    </form>
    <p style="text-align:center"><button class="link" data-action="signout">${te('sign_out_as', { email: S.user.email || '' })}</button></p>
  </div>`;
}
async function createFamily(f) {
  const name = cleanText(f.fname.value, 60);
  if (!name) return;
  const btn = f.querySelector('button'); btn.disabled = true;
  try {
    const uid = S.user.uid, code = randomCode();
    const fRef = doc(collection(db, 'families'));
    const b = writeBatch(db);
    b.set(fRef, { name, ownerId: uid, inviteCode: code, createdAt: serverTimestamp() });
    b.set(doc(db, 'families', fRef.id, 'members', uid), {
      name: myName(), email: S.user.email || '', role: 'owner', code, joinedAt: serverTimestamp(), notify: DEFAULT_NOTIFY,
    });
    b.set(doc(db, 'users', uid), { familyId: fRef.id }, { merge: true });
    await b.commit();
    const listRef = doc(collection(db, 'families', fRef.id, 'lists'));
    await setDoc(listRef, { name: t('default_list'), createdAt: serverTimestamp(), createdBy: uid });
    S.listId = listRef.id; store.set('listId', listRef.id);
    startFamily(fRef.id);
    setTimeout(() => openSheet('family'), 400);
  } catch (e) { btn.disabled = false; fail(e); }
}
function renderJoin(p, currentFid) {
  S.rerender = () => renderJoin(p, currentFid);
  const switching = currentFid && currentFid !== p.fid;
  appEl.innerHTML = `
  <div class="screen">
    ${langButton()}
    <div class="brand"><img src="/icon-192.png" alt=""><h1>${te('youre_invited')}</h1></div>
    <div class="card stack">
      <h2>${te('join_q', { name: p.name || t('this_family') })}</h2>
      <p class="muted" style="margin:0">${te('signed_in_as', { email: S.user.email || myName() })}</p>
      ${switching ? `<div class="notice" style="margin:0">${te('switch_warn')}</div>` : ''}
      <button class="btn primary big" data-action="join">${te('join_family')}</button>
      <button class="btn big" data-action="skip-join">${te('not_now')}</button>
    </div>
  </div>`;
  S.pendingCurrent = currentFid || null;
}
async function joinFamily(p) {
  if (!navigator.onLine) return toast(t('need_net_join'));
  const uid = S.user.uid;
  try {
    const mRef = doc(db, 'families', p.fid, 'members', uid);
    const existing = await getDoc(mRef).catch(() => null);
    if (!existing?.exists()) {
      await setDoc(mRef, {
        name: myName(), email: S.user.email || '', role: 'member', code: p.code, joinedAt: serverTimestamp(), notify: DEFAULT_NOTIFY,
      });
    }
    const old = S.pendingCurrent;
    if (old && old !== p.fid) await deleteDoc(doc(db, 'families', old, 'members', uid)).catch(() => {});
    await setDoc(doc(db, 'users', uid), { familyId: p.fid }, { merge: true });
    store.set('pendingJoin', null); store.set('listId', null); S.listId = null;
    startFamily(p.fid);
    toast(t('welcome', { name: p.name || t('the_family') }));
  } catch (e) {
    store.set('pendingJoin', null);
    if ((e.code || '').includes('permission-denied')) renderSetup('invite_expired');
    else fail(e);
  }
}

/* ---------- live family data ---------- */
function stopFamily() {
  S.unsubs.forEach((u) => u()); S.unsubs = [];
  S.familyId = S.family = S.me = null; S.pushRefreshed = false;
  S.members = []; S.lists = []; S.items = []; S.reminders = [];
  closeSheet();
}
function lostAccess(err) {
  if (err && !(err.code || '').includes('permission-denied')) { globalError(err); return; }
  const fid = S.familyId;
  stopFamily();
  if (S.user) setDoc(doc(db, 'users', S.user.uid), { familyId: deleteField() }, { merge: true }).catch(() => {});
  if (fid) renderSetup('no_longer');
}
function startFamily(fid) {
  stopFamily();
  S.familyId = fid;
  renderMain();
  const snapOpts = { serverTimestamps: 'estimate' };
  const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data(snapOpts) }));

  S.unsubs.push(onSnapshot(doc(db, 'families', fid), (snap) => {
    if (!snap.exists()) { if (!snap.metadata.fromCache) lostAccess(); return; }
    S.family = { id: snap.id, ...snap.data() };
    paintHeader(); refreshSheet('family');
  }, lostAccess));

  S.unsubs.push(onSnapshot(famCol('members'), (snap) => {
    S.members = rows(snap).sort((a, b) => ms(a.joinedAt) - ms(b.joinedAt));
    S.me = S.members.find((m) => m.id === S.user.uid) || null;
    if (!S.me && !snap.metadata.fromCache) return lostAccess();
    if (S.me && !S.pushRefreshed) { S.pushRefreshed = true; push.refreshPush(fid, myPrefs()); }
    applyItemLang();
    paintHeader(); refreshSheet('family'); refreshSheet('notifications');
  }, lostAccess));

  S.unsubs.push(onSnapshot(famCol('lists'), (snap) => {
    S.lists = rows(snap).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
    if (!currentList() && S.lists.length) { S.listId = S.lists[0].id; store.set('listId', S.listId); }
    paintChips(); paintItems(); refreshSheet('lists');
  }, lostAccess));

  S.unsubs.push(onSnapshot(famCol('items'), (snap) => {
    S.items = rows(snap);
    paintChips(); paintItems(); updateAppBadge();
  }, lostAccess));

  S.unsubs.push(onSnapshot(famCol('reminders'), (snap) => {
    S.reminders = rows(snap);
    paintHeader(); refreshSheet('reminders');
  }, lostAccess));
}
function updateAppBadge() {
  if (!('setAppBadge' in navigator)) return;
  const n = S.items.filter((i) => !i.done).length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* ---------- main screen ---------- */
function renderMain() {
  S.rerender = renderMain;
  appEl.innerHTML = `
  <header class="top">
    <div class="top-bar">
      <div class="top-title"><h1 id="famName">&nbsp;</h1><div class="sub" id="famSub"></div></div>
      <button class="icon-btn" data-action="open" data-sheet="reminders" aria-label="${te('reminders')}">${ICON.bell}<span class="dot hidden" id="remDot"></span></button>
      <button class="icon-btn" data-action="open" data-sheet="family" aria-label="${te('family_invite')}">${ICON.people}</button>
      <button class="icon-btn" data-action="open" data-sheet="menu" aria-label="${te('more')}">${ICON.more}</button>
    </div>
    <nav class="chips" id="chips" aria-label="${te('lists')}"></nav>
  </header>
  <main class="list"><div id="banner"></div><div id="items"></div></main>
  <div class="add-bar">
    <form id="addForm" autocomplete="off">
      <input class="field name" name="name" placeholder="${te('ph_add')}" list="suggest" enterkeyhint="send" maxlength="120" aria-label="${te('item_name')}">
      <input class="field q" name="qty" placeholder="${te('qty')}" maxlength="40" aria-label="${te('quantity')}" enterkeyhint="send">
      <button class="btn primary" aria-label="${te('add_item')}">${ICON.plus}</button>
    </form>
    <datalist id="suggest"></datalist>
  </div>`;
  paintHeader(); paintChips(); paintItems(); paintBanner();
}
function paintHeader() {
  if (!$('#famName')) return;
  $('#famName').textContent = S.family?.name || 'Family Basket';
  const online = navigator.onLine;
  $('#famSub').innerHTML = `<span class="status-dot ${online ? '' : 'off'}"></span>${te('members_count', { n: S.members.length })}${online ? '' : ` · <b>${te('offline_note')}</b>`}`;
  const upcoming = S.reminders.filter((r) => nextAt(r) > Date.now() && (r.forUid === 'all' || r.forUid === S.user?.uid)).length;
  const dot = $('#remDot');
  dot.textContent = upcoming; dot.classList.toggle('hidden', !upcoming);
}
function paintChips() {
  const el = $('#chips'); if (!el) return;
  const count = (id) => S.items.filter((i) => i.listId === id && !i.done).length;
  el.innerHTML = S.lists.map((l) => `<button class="chip ${l.id === S.listId ? 'on' : ''}" data-action="pick-list" data-id="${l.id}">${esc(l.name)}<span class="n">${count(l.id) || ''}</span></button>`).join('')
    + `<button class="chip add" data-action="add-list">${te('new_list')}</button>`;
}
function paintBanner() {
  const el = $('#banner'); if (!el) return;
  const dismissed = (k) => Number(store.get(k) || 0) > Date.now();
  const x = (key) => `<button class="x" data-action="dismiss" data-key="${key}" aria-label="${te('dismiss')}">×</button>`;
  let html = '';
  if (!push.isStandalone() && !dismissed('hideInstall')) {
    if (push.isIOS()) {
      html = `<div class="banner"><div class="grow"><b>${te('a2hs_title')}</b>${te('a2hs_body').replace('{share}', ICON.share)}</div>${x('hideInstall')}</div>`;
    } else if (S.installEvt) {
      html = `<div class="banner"><div class="grow"><b>${te('install_title')}</b>${te('install_sub')}</div><button class="btn primary small" data-action="install">${te('install')}</button>${x('hideInstall')}</div>`;
    }
  }
  if (!html && push.pushStatus() === 'off' && !dismissed('hidePushAsk')) {
    html = `<div class="banner"><div class="grow"><b>${te('notify_title')}</b>${te('notify_sub')}</div><button class="btn primary small" data-action="enable-push">${te('turn_on')}</button>${x('hidePushAsk')}</div>`;
  }
  el.innerHTML = html;
}
function paintItems() {
  const el = $('#items'); if (!el) return;
  const list = currentList();
  if (!list) { el.innerHTML = S.lists.length ? '' : `<div class="empty"><div class="big">${icon('basket', 'xl')}</div><p>${te('loading_lists')}</p></div>`; return; }
  const items = S.items.filter((i) => i.listId === list.id);
  const open = items.filter((i) => !i.done).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
  const done = items.filter((i) => i.done).sort((a, b) => ms(b.doneAt) - ms(a.doneAt));
  const me = S.user.uid;
  const row = (i) => {
    const meta = i.done
      ? [i.note, i.doneByName && t('bought_by', { name: i.doneByName === myName() ? t('you') : i.doneByName })]
      : [i.note, i.addedBy !== me && i.addedByName && t('added_by', { name: i.addedByName })];
    const m = meta.filter(Boolean).map(esc).join(' · ');
    return `<li class="item ${i.done ? 'done' : ''}">
      <button class="check" data-action="toggle" data-id="${i.id}" aria-label="${te(i.done ? 'put_back' : 'mark_bought')}: ${esc(i.name)}"><span></span></button>
      <div class="item-main" data-action="edit-item" data-id="${i.id}" data-name="${esc(i.name)}">
        <div class="item-name"><bdi>${esc(i.name)}</bdi>${i.qty ? `<span class="qty">${esc(i.qty)}</span>` : ''}</div>
        ${m ? `<div class="item-meta">${m}</div>` : ''}
      </div></li>`;
  };
  let html = '';
  if (!open.length && !done.length) {
    html = `<div class="empty"><div class="big">${icon('basket', 'xl')}</div><p><b>${te('list_empty', { list: list.name })}</b></p><p class="small-text">${te('list_empty_sub')}</p></div>`;
  } else if (!open.length) {
    html = `<div class="empty"><div class="big">${icon('allDone', 'xl')}</div><p>${te('all_done')}</p></div>`;
  } else {
    html = `<button class="btn shop-btn" data-action="going-shopping">${icon('cart', 'sm')} ${te('going_shopping_btn')}</button>`;
    for (const c of CATEGORIES) {
      const g = open.filter((i) => categoryById(i.category).id === c.id);
      if (g.length) html += `<section class="group"><h3>${icon(c.id, 'sm')} ${esc(catLabel(c.id))}</h3><ul class="items">${g.map(row).join('')}</ul></section>`;
    }
  }
  if (done.length) {
    html += `<div class="done-head"><h3 class="small-text" style="text-transform:uppercase;letter-spacing:.06em;font-weight:700">${te('in_basket', { n: done.length })}</h3>
      <button class="btn small" data-action="clear-done">${te('finish_shopping')}</button></div><ul class="items">${done.map(row).join('')}</ul>`;
  }
  el.innerHTML = html;
  const names = [...new Set([...S.items.map((i) => i.name), ...JSON.parse(store.get('recent') || '[]')])].slice(0, 300);
  $('#suggest').innerHTML = names.map((n) => `<option value="${esc(n)}">`).join('');
}

/* ---------- item actions ---------- */
const justAdded = new Set();
function addItems(f) {
  const list = currentList(); if (!list) return;
  const raw = f.name.value; if (!raw.trim()) return;
  // Several items at once: "milk, eggs, bread" (also Urdu ، and Devanagari । separators).
  const names = [...new Set(raw.split(/[,،।\n]+/).map((x) => cleanText(x, 120)).filter(Boolean))];
  const qty = names.length === 1 ? cleanText(f.qty.value, 40) : '';
  const openNames = new Set(S.items.filter((i) => i.listId === list.id && !i.done).map((i) => normName(i.name)));
  const added = [];
  for (const name of names) {
    const key = `${list.id}|${normName(name)}`;
    if (openNames.has(normName(name)) || justAdded.has(key)) { toast(t('already_on', { name })); continue; }
    openNames.add(normName(name));
    // Covers the moment before the new item shows up in the live list.
    justAdded.add(key); setTimeout(() => justAdded.delete(key), 4000);
    // Not awaited: with no internet it saves on the phone and syncs later.
    addDoc(famCol('items'), {
      listId: list.id, name, qty, note: '', category: guessCategory(name), done: false,
      addedBy: S.user.uid, addedByName: myName(), createdAt: serverTimestamp(),
    }).catch(fail);
    push.queueItemAdded(S.familyId, list.name, myName(), name);
    added.push(name);
  }
  const recent = [...new Set([...added, ...JSON.parse(store.get('recent') || '[]')])].slice(0, 200);
  store.set('recent', JSON.stringify(recent));
  f.reset(); f.name.focus();
}
function toggleItem(id) {
  const it = S.items.find((i) => i.id === id); if (!it) return;
  const done = !it.done;
  updateDoc(famDoc('items', id), done
    ? { done, doneByName: myName(), doneAt: serverTimestamp() }
    : { done, doneByName: deleteField(), doneAt: deleteField() }).catch(fail);
  if (navigator.vibrate) navigator.vibrate(8);
}
async function finishShopping() {
  const list = currentList();
  const done = S.items.filter((i) => i.listId === list.id && i.done);
  if (!done.length || !confirm(t('confirm_clear', { n: done.length, list: list.name }))) return;
  for (let i = 0; i < done.length; i += 450) {
    const b = writeBatch(db);
    done.slice(i, i + 450).forEach((it) => b.delete(famDoc('items', it.id)));
    b.commit().catch(fail);
  }
  const names = done.map((i) => i.name);
  push.notifyFamily(S.familyId, 'shopping', 'done', { who: myName(), list: list.name, ...push.nameList(names) }, 'shopping');
  toast(t('list_cleared'));
}
function goingShopping() {
  const list = currentList();
  push.notifyFamily(S.familyId, 'shopping', 'go', { who: myName(), list: list.name }, 'shopping');
  toast(push.PUSH_API ? t('family_notified') : t('push_not_setup'));
}

/* ---------- sheets ---------- */
function openSheet(name, arg) {
  S.sheet = name; S.sheetArg = arg;
  const html = SHEETS[name]?.(arg);
  if (!html) return;
  sheetEl.innerHTML = `<div class="backdrop" data-action="close"></div><div class="panel" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  AFTER[name]?.(arg);
}
function closeSheet() { S.sheet = null; sheetEl.innerHTML = ''; tr.hide(); }
function refreshSheet(name) {
  if (S.sheet !== name) return;
  if (PARTIAL[name]) return PARTIAL[name]();
  const panel = $('.panel', sheetEl); if (!panel) return;
  const y = panel.scrollTop;
  panel.innerHTML = `<div class="grab"></div>${SHEETS[name](S.sheetArg)}`;
  AFTER[name]?.(S.sheetArg);
  panel.scrollTop = y;
}

const pushSub = () => t({
  'not-configured': 'ps_notconf', 'needs-install': 'ps_install', unsupported: 'ps_unsupported',
  blocked: 'ps_blocked', on: 'ps_on', off: 'ps_off',
}[push.pushStatus()]);

const installSteps = (leadKey) => `<p class="muted">${te(leadKey)}</p><ol class="steps">
  <li>${te('ios_1')}</li><li>${te('ios_2').replace('{share}', ICON.share)}</li><li>${te('ios_3')}</li><li>${te('ios_4')}</li></ol>`;

const SHEETS = {
  menu: () => `
    <h2>${te('more')}</h2>
    <ul class="menu">
      <li><button data-action="open" data-sheet="family"><span class="ic">${icon('people')}</span><span class="grow">${te('invite_family')}<span class="sub">${te('copy_link')} · QR</span></span></button></li>
      <li><button data-action="open" data-sheet="language"><span class="ic">${icon('language')}</span><span class="grow">${te('language')}<span class="sub">${esc(LANGS.find((l) => l.code === lang)?.name)}</span></span></button></li>
      <li><button data-action="open" data-sheet="itemlang"><span class="ic">${icon('language')}</span><span class="grow">${te('item_lang')}<span class="sub">${esc(itemLang() === 'off' ? t('item_lang_off') : LANGS.find((l) => l.code === itemLang())?.name)}</span></span></button></li>
      <li><button data-action="open" data-sheet="notifications"><span class="ic">${icon('bell')}</span><span class="grow">${te('notifications')}<span class="sub">${esc(pushSub())}</span></span></button></li>
      <li><button data-action="open" data-sheet="lists"><span class="ic">${icon('lists')}</span><span class="grow">${te('manage_lists')}<span class="sub">${te('manage_lists_sub')}</span></span></button></li>
      <li><button data-action="open" data-sheet="data"><span class="ic">${icon('download')}</span><span class="grow">${te('download_import')}<span class="sub">${te('download_import_sub')}</span></span></button></li>
      <li><button data-action="share-text"><span class="ic">${icon('message')}</span><span class="grow">${te('send_text')}<span class="sub">${te('send_text_sub')}</span></span></button></li>
      ${push.isStandalone() ? '' : `<li><button data-action="open" data-sheet="install"><span class="ic">${icon('phone')}</span><span class="grow">${te('install_phone')}</span></button></li>`}
      ${isGuest() ? `<li><button data-action="open" data-sheet="saveaccount"><span class="ic">${icon('signout')}</span><span class="grow">${te('save_account')}<span class="sub">${te('save_account_sub')}</span></span></button></li>` : ''}
      <li><button data-action="rename-me"><span class="ic">${icon('edit')}</span><span class="grow">${te('your_name')}<span class="sub">${esc(myName())}</span></span></button></li>
      <li><button data-action="signout"><span class="ic">${icon('signout')}</span><span class="grow">${te('sign_out')}<span class="sub" dir="ltr">${esc(S.user?.email || '')}</span></span></button></li>
    </ul>`,

  language: () => `
    <h2>${te('language')}</h2>
    <p class="small-text" style="margin-top:-8px">${te('lang_note')}</p>
    <ul class="menu">${LANGS.map((l) => `
      <li><button data-action="set-lang" data-code="${l.code}" lang="${l.code}" ${l.code === lang ? 'aria-current="true"' : ''}>
        <span class="grow" ${l.rtl ? 'dir="rtl"' : ''}>${esc(l.name)}${l.en ? `<span class="sub" lang="en" dir="ltr">${esc(l.en)}</span>` : ''}</span>
        ${l.code === lang ? `<span class="tick">${icon('check')}</span>` : ''}
      </button></li>`).join('')}
    </ul>`,

  family: () => {
    const owner = isOwner();
    return `
    <h2>${esc(S.family?.name || '')}${owner ? ` <button class="link" data-action="rename-family" style="font-size:15px">${te('rename')}</button>` : ''}</h2>
    <h3>${te('invite_family')}</h3>
    <div class="qr-box"><canvas id="qr" width="440" height="440" aria-label="QR"></canvas></div>
    <p class="muted" style="font-size:14px">${te('qr_help')}</p>
    <div class="code-line" id="inviteLink" dir="ltr">${esc(inviteLink())}</div>
    <div class="row"><button class="btn" data-action="copy-invite">${te('copy_link')}</button><button class="btn primary" data-action="share-invite">${te('send_link')}</button></div>
    ${owner ? `<p><button class="link" data-action="reset-invite">${te('new_code')}</button></p>` : ''}
    <h3>${te('members', { n: S.members.length })}</h3>
    <ul class="menu">${S.members.map((m) => `
      <li><div class="mi"><span class="avatar">${esc(initials(m.name))}</span>
        <span class="grow">${esc(m.name)}${m.id === S.user.uid ? ` <span class="tag">${te('tag_you')}</span>` : ''}${m.role === 'owner' ? ` <span class="tag">${te('tag_admin')}</span>` : ''}<span class="sub" dir="ltr">${m.email ? esc(m.email) : te('guest_tag')}</span></span>
        ${owner && m.id !== S.user.uid ? `<button class="btn small danger" style="width:auto" data-action="remove-member" data-id="${m.id}">${te('remove')}</button>` : ''}
      </div></li>`).join('')}
    </ul>
    ${owner ? '' : `<p style="margin-top:18px"><button class="btn danger" data-action="leave">${te('leave_family')}</button></p>`}`;
  },

  notifications: () => {
    const st = push.pushStatus();
    const n = myPrefs();
    const sw = (k, label, sub) => `<li><label class="mi"><span class="grow">${te(label)}<span class="sub">${te(sub)}</span></span>
      <span class="switch"><input type="checkbox" data-pref="${k}" ${n[k] ? 'checked' : ''}><span></span></span></label></li>`;
    let top = '';
    if (st === 'needs-install') top = installSteps('np_install_lead');
    else if (st === 'not-configured') top = `<p class="muted">${te('np_notconf')}</p>`;
    else if (st === 'unsupported') top = `<p class="muted">${te('np_unsupported')}</p>`;
    else if (st === 'blocked') top = `<p class="muted">${te(push.isIOS() ? 'np_blocked_ios' : 'np_blocked_android')}</p>`;
    else if (st === 'off') top = `<button class="btn primary big" data-action="enable-push">${te('turn_on_notif')}</button>`;
    else top = `<div class="row"><button class="btn" data-action="test-push">${te('send_test')}</button><button class="btn" data-action="disable-push">${te('turn_off_here')}</button></div>`;
    return `<h2>${te('notifications')}</h2>${top}
      <h3>${te('notify_me_when')}</h3>
      <ul class="menu">
        ${sw('items', 'pref_items', 'pref_items_sub')}
        ${sw('shopping', 'pref_shop', 'pref_shop_sub')}
        ${sw('reminders', 'pref_rem', 'pref_rem_sub')}
      </ul>
      <p class="small-text">${te('prefs_follow')}</p>`;
  },

  reminders: () => {
    const def = new Date(Date.now() + 3600e3); def.setMinutes(0, 0, 0);
    const local = new Date(def.getTime() - def.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
    const st = push.pushStatus();
    return `<h2>${te('reminders')}</h2>
      <form id="remForm" class="card">
        <input class="field" name="text" placeholder="${te('ph_reminder')}" maxlength="200" required>
        <div class="row">
          <div><label class="lbl">${te('for')}</label><select class="field" name="for">
            <option value="${S.user.uid}">${te('me')}</option><option value="all">${te('everyone')}</option>
            ${S.members.filter((m) => m.id !== S.user.uid).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}
          </select></div>
          <div><label class="lbl">${te('repeat')}</label><select class="field" name="repeat">
            <option value="none">${te('once')}</option><option value="daily">${te('daily')}</option><option value="weekly">${te('weekly')}</option>
          </select></div>
        </div>
        <label class="lbl">${te('when')}</label>
        <input class="field" type="datetime-local" name="at" value="${local}" required>
        <button class="btn primary big" style="margin-top:14px">${te('set_reminder')}</button>
      </form>
      ${st !== 'on' ? `<p class="small-text">${te('notif_state', { state: pushSub() })} <button class="link" data-action="open" data-sheet="notifications">${te('fix_this')}</button></p>` : ''}
      <h3>${te('upcoming')}</h3><div id="remList"></div>`;
  },

  lists: () => `
    <h2>${te('lists')}</h2>
    <ul class="menu">${S.lists.map((l) => `
      <li><div class="mi"><span class="grow">${esc(l.name)}<span class="sub">${te('to_buy', { n: S.items.filter((i) => i.listId === l.id && !i.done).length })}</span></span>
        <button class="btn small" style="width:auto" data-action="rename-list" data-id="${l.id}">${te('rename')}</button>
        ${S.lists.length > 1 ? `<button class="btn small danger" style="width:auto" data-action="delete-list" data-id="${l.id}">${te('delete')}</button>` : ''}
      </div></li>`).join('')}
    </ul>
    <p><button class="btn big" data-action="add-list">${te('new_list')}</button></p>
    <p class="small-text">${te('lists_tip')}</p>`,

  data: () => `
    <h2>${te('download_import')}</h2>
    <h3>${te('download_copy')}</h3>
    <ul class="menu">
      <li><button data-action="export-csv"><span class="ic">${icon('csv')}</span><span class="grow">${te('csv_title')}<span class="sub">${te('csv_sub')}</span></span></button></li>
      <li><button data-action="export-json"><span class="ic">${icon('backup')}</span><span class="grow">${te('json_title')}<span class="sub">${te('json_sub')}</span></span></button></li>
    </ul>
    <h3>${te('import')}</h3>
    <label class="btn big" style="cursor:pointer">${te('choose_file')}<input type="file" id="importFile" accept=".json,.csv,.txt,text/plain,text/csv,application/json" hidden></label>
    <p class="small-text">${te('import_help', { list: currentList()?.name || '' })}</p>`,

  itemlang: () => {
    const cur = itemLang();
    const row = (code, name, en, rtl) => `
      <li><button data-action="set-item-lang" data-code="${code}" ${code === cur ? 'aria-current="true"' : ''}>
        <span class="grow" ${rtl ? 'dir="rtl"' : ''} lang="${code === 'off' ? lang : code}">${esc(name)}${en ? `<span class="sub" lang="en" dir="ltr">${esc(en)}</span>` : ''}</span>
        ${code === cur ? `<span class="tick">${icon('check')}</span>` : ''}
      </button></li>`;
    return `<h2>${te('item_lang')}</h2>
      <p class="small-text" style="margin-top:-8px">${te('item_lang_sub')}</p>
      ${push.PUSH_API ? '' : `<p class="muted">${te('np_notconf')}</p>`}
      <ul class="menu">${row('off', t('item_lang_off'))}${LANGS.map((l) => row(l.code, l.name, l.en, l.rtl)).join('')}</ul>`;
  },

  saveaccount: () => `<h2>${te('save_account')}</h2>
    <p class="muted">${te('save_account_sub')}</p>
    <button class="btn big" data-action="link-google">${ICON.google} ${te('google')}</button>
    <div class="divider">${te('or_email')}</div>
    <form id="linkEmailForm" class="stack">
      <input class="field" name="email" type="email" placeholder="${te('ph_email')}" autocomplete="email" required dir="ltr">
      <input class="field" name="password" type="password" placeholder="${te('ph_password')}" autocomplete="new-password" minlength="6" required dir="ltr">
      <button class="btn primary big">${te('create_account')}</button>
    </form>`,

  install: () => `<h2>${te('install_phone')}</h2>${push.isIOS()
    ? installSteps('ios_lead')
    : S.installEvt
      ? `<p class="muted">${te('install_sub2')}</p><button class="btn primary big" data-action="install">${te('install')}</button>`
      : `<ol class="steps"><li>${te('and_1')}</li><li>${te('and_2')}</li><li>${te('and_3')}</li></ol>`}`,

  item: (id) => {
    const it = S.items.find((i) => i.id === id); if (!it) return '';
    return `<h2>${te('edit_item')}</h2>
      <form id="itemForm" data-id="${id}">
        <label class="lbl">${te('item')}</label><input class="field" name="name" value="${esc(it.name)}" maxlength="120" required>
        <div class="row">
          <div><label class="lbl">${te('quantity')}</label><input class="field" name="qty" value="${esc(it.qty || '')}" maxlength="40" placeholder="${te('ph_qty')}"></div>
          <div><label class="lbl">${te('list')}</label><select class="field" name="listId">${S.lists.map((l) => `<option value="${l.id}" ${l.id === it.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
        </div>
        <label class="lbl">${te('section')}</label><select class="field" name="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === categoryById(it.category).id ? 'selected' : ''}>${esc(catLabel(c.id))}</option>`).join('')}</select>
        <label class="lbl">${te('note')}</label><input class="field" name="note" value="${esc(it.note || '')}" maxlength="300" placeholder="${te('ph_note')}">
        <p class="small-text">${te('added_by', { name: it.addedByName || t('someone') })}</p>
        ${tr.enabled() ? `<p class="notice" id="itemTr" style="margin:10px 0"><b>${te('translation_in', { lang: LANGS.find((l) => l.code === itemLang())?.name || '' })}</b> <span>${te('translating')}</span></p>` : ''}
        <div class="row"><button type="button" class="btn danger" data-action="delete-item" data-id="${id}">${te('delete')}</button><button class="btn primary">${te('save')}</button></div>
      </form>`;
  },
};

const AFTER = {
  item: (id) => {
    const box = $('#itemTr'); const it = S.items.find((i) => i.id === id);
    if (!box || !it) return;
    const meta = LANGS.find((l) => l.code === itemLang());
    const span = box.querySelector('span');
    span.lang = itemLang(); span.dir = meta?.rtl ? 'rtl' : 'ltr';
    tr.translate(it.name).then((x) => { span.textContent = x; }).catch(() => { span.textContent = t('translate_fail'); });
  },
  family: () => {
    const c = $('#qr'); if (!c || !S.family) return;
    QRCode.toCanvas(c, inviteLink(), { width: 440, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1f2a24', light: '#ffffff' } })
      .catch((e) => { console.warn(e); c.replaceWith(Object.assign(document.createElement('p'), { className: 'muted', textContent: t('copy_link') })); });
  },
  reminders: () => PARTIAL.reminders(),
};

const PERIOD = { daily: 864e5, weekly: 7 * 864e5 };
function nextAt(r) {
  let at = r.at;
  if (PERIOD[r.repeat]) while (at < Date.now() - 60e3) at += PERIOD[r.repeat];
  return at;
}
const fmtWhen = (ts) => new Date(ts).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const PARTIAL = {
  reminders: () => {
    const el = $('#remList'); if (!el) return;
    const week = Date.now() - 7 * 864e5;
    const rs = S.reminders.map((r) => ({ ...r, next: nextAt(r) })).filter((r) => r.next > week).sort((a, b) => a.next - b.next);
    if (!rs.length) { el.innerHTML = `<p class="small-text">${te('no_reminders')}</p>`; return; }
    const who = (r) => (r.forUid === 'all' ? t('everyone') : r.forUid === S.user.uid ? t('me') : (S.members.find((m) => m.id === r.forUid)?.name || r.forName || t('someone')));
    el.innerHTML = `<ul class="menu">${rs.map((r) => `
      <li class="${r.next < Date.now() ? 'rem-past' : ''}"><div class="mi"><span class="ic">${icon(r.repeat === 'none' ? 'alarm' : 'repeat')}</span>
        <span class="grow">${esc(r.text)}<span class="sub">${esc(who(r))} · ${esc(fmtWhen(r.next))}${r.repeat !== 'none' ? ` · ${te(r.repeat)}` : ''}${r.next < Date.now() ? ` · ${te('sent')}` : ''}</span></span>
        <button class="btn small" style="width:auto" data-action="delete-reminder" data-id="${r.id}" aria-label="${te('delete_reminder')}">${icon('close', 'sm')}</button>
      </div></li>`).join('')}</ul>`;
  },
};

/* ---------- event handling ---------- */
const ACTIONS = {
  google: googleSignIn,
  'link-google': async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      if (push.isIOS() && push.isStandalone()) return await linkWithRedirect(auth.currentUser, provider);
      const cred = await linkWithPopup(auth.currentUser, provider);
      accountSaved(cred.user);
    } catch (e) { const m = authMsg(e); if (m) toast(m); }
  },
  signout: async () => {
    if (isGuest() && !confirm(t('guest_signout_warn'))) return; await push.disablePush().catch(() => {}); closeSheet(); await signOut(auth); },
  'reset-pw': async () => {
    const email = $('#emailForm')?.email.value.trim() || prompt(t('ask_email'));
    if (!email) return;
    try { await sendPasswordResetEmail(auth, email); toast(t('reset_sent')); } catch (e) { toast(authMsg(e)); }
  },
  join: () => joinFamily(getPending()),
  'skip-join': () => { store.set('pendingJoin', null); onUser(S.user); },
  open: (el) => openSheet(el.dataset.sheet),
  close: closeSheet,
  'set-item-lang': (el) => {
    const code = el.dataset.code;
    store.set('itemLang', code);
    if (S.familyId && S.me) updateDoc(famDoc('members', S.user.uid), { itemLang: code }).catch(() => {});
    applyItemLang(); tr.hide(); closeSheet();
  },
  'set-lang': async (el) => {
    await setLang(el.dataset.code);
    closeSheet();
    applyItemLang();
    S.rerender?.();
  },
  dismiss: (el) => { store.set(el.dataset.key, String(Date.now() + 14 * 864e5)); paintBanner(); },
  install: async () => {
    if (!S.installEvt) return openSheet('install');
    S.installEvt.prompt(); await S.installEvt.userChoice.catch(() => {}); S.installEvt = null; paintBanner(); closeSheet();
  },
  'pick-list': (el) => { S.listId = el.dataset.id; store.set('listId', S.listId); paintChips(); paintItems(); scrollTo({ top: 0 }); },
  'add-list': async () => {
    const name = cleanText(prompt(t('prompt_new_list')), 40);
    if (!name) return;
    if (S.lists.some((l) => normName(l.name) === normName(name))) return toast(t('already_on', { name }));
    const ref = doc(famCol('lists'));
    setDoc(ref, { name, createdAt: serverTimestamp(), createdBy: S.user.uid }).catch(fail);
    S.listId = ref.id; store.set('listId', ref.id);
  },
  'rename-list': (el) => {
    const l = S.lists.find((x) => x.id === el.dataset.id);
    if (!l) return;
    const name = cleanText(prompt(t('prompt_rename_list'), l.name), 40);
    if (name) updateDoc(famDoc('lists', l.id), { name }).catch(fail);
  },
  'delete-list': async (el) => {
    const l = S.lists.find((x) => x.id === el.dataset.id); if (!l) return;
    const its = S.items.filter((i) => i.listId === l.id);
    if (!confirm(t('confirm_delete_list', { list: l.name, n: its.length }))) return;
    for (let i = 0; i < its.length; i += 450) {
      const b = writeBatch(db); its.slice(i, i + 450).forEach((it) => b.delete(famDoc('items', it.id))); b.commit().catch(fail);
    }
    deleteDoc(famDoc('lists', l.id)).catch(fail);
    if (S.listId === l.id) { S.listId = S.lists.find((x) => x.id !== l.id)?.id; store.set('listId', S.listId); }
  },
  toggle: (el) => toggleItem(el.dataset.id),
  'edit-item': (el) => openSheet('item', el.dataset.id),
  'delete-item': (el) => { deleteDoc(famDoc('items', el.dataset.id)).catch(fail); closeSheet(); },
  'clear-done': finishShopping,
  'going-shopping': goingShopping,
  'copy-invite': async () => { try { await navigator.clipboard.writeText(inviteLink()); toast(t('copied_invite')); } catch { toast(t('copy_fail_hold')); } },
  'share-invite': async () => {
    const text = t('share_invite_text', { name: S.family?.name });
    if (navigator.share) { try { await navigator.share({ title: 'Family Basket', text, url: inviteLink() }); } catch { /* cancelled */ } }
    else ACTIONS['copy-invite']();
  },
  'reset-invite': async () => {
    if (!confirm(t('confirm_new_code'))) return;
    updateDoc(famDoc(), { inviteCode: randomCode() }).catch(fail);
  },
  'rename-family': () => {
    const name = cleanText(prompt(t('prompt_family_name'), S.family?.name), 60);
    if (name) updateDoc(famDoc(), { name }).catch(fail);
  },
  'remove-member': async (el) => {
    const m = S.members.find((x) => x.id === el.dataset.id);
    if (!m || !confirm(t('confirm_remove', { name: m.name }))) return;
    push.removeMemberPush(S.familyId, m.id).catch(() => {});
    deleteDoc(famDoc('members', m.id)).catch(fail);
  },
  leave: async () => {
    if (!confirm(t('confirm_leave', { name: S.family?.name }))) return;
    await push.disablePush().catch(() => {});
    const fid = S.familyId, uid = S.user.uid;
    stopFamily();
    await deleteDoc(doc(db, 'families', fid, 'members', uid)).catch(fail);
    await setDoc(doc(db, 'users', uid), { familyId: deleteField() }, { merge: true }).catch(() => {});
    renderSetup('left');
  },
  'rename-me': async () => {
    const name = cleanText(prompt(t('prompt_your_name'), myName()), 60);
    if (!name) return;
    updateDoc(famDoc('members', S.user.uid), { name }).catch(fail);
    updateProfile(auth.currentUser, { displayName: name }).catch(() => {});
    closeSheet();
  },
  'enable-push': async (el) => {
    el.disabled = true;
    try {
      if (push.pushStatus() === 'needs-install') return openSheet('notifications');
      await push.enablePush(S.familyId, myPrefs());
      toast(t('push_on'));
      paintBanner(); refreshSheet('notifications');
    } catch (e) { fail(e); refreshSheet('notifications'); paintBanner(); }
  },
  'disable-push': async () => { await push.disablePush().catch(fail); toast(t('push_off')); refreshSheet('notifications'); paintBanner(); },
  'test-push': async () => { try { await push.sendTest(S.familyId); toast(t('test_sent')); } catch (e) { fail(e); } },
  'delete-reminder': (el) => {
    deleteDoc(famDoc('reminders', el.dataset.id)).catch(fail);
    push.cancelReminder(S.familyId, el.dataset.id).catch(() => {});
  },
  'share-text': async () => {
    const list = currentList();
    const text = toText(list.name, S.items.filter((i) => i.listId === list.id), t('nothing_to_buy'));
    if (navigator.share) { try { await navigator.share({ text }); } catch { /* cancelled */ } return; }
    try { await navigator.clipboard.writeText(text); toast(t('list_copied')); } catch { toast(t('copy_failed')); }
  },
  'export-csv': () => saveFile(`family-basket-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv', toCSV(S.lists, S.items)).catch(fail),
  'export-json': () => saveFile(`family-basket-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', toJSON(S.family, S.lists, S.items)).catch(fail),
};

const FORMS = {
  emailForm: emailAuth,
  guestForm: guestJoin,
  linkEmailForm: async (f) => {
    try {
      const cred = await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(f.email.value.trim(), f.password.value));
      accountSaved(cred.user);
    } catch (e) { toast(authMsg(e)); }
  },
  createForm: createFamily,
  pasteForm: (f) => {
    const p = parseInvite(f.link.value);
    if (!p) return toast(t('bad_invite'));
    store.set('pendingJoin', JSON.stringify(p));
    onUser(S.user);
  },
  addForm: addItems,
  itemForm: (f) => {
    const name = cleanText(f.name.value, 120); if (!name) return;
    if (!S.lists.some((l) => l.id === f.listId.value)) return toast(t('err_gone'));
    updateDoc(famDoc('items', f.dataset.id), {
      name, qty: cleanText(f.qty.value, 40), note: cleanText(f.note.value, 300), category: categoryById(f.category.value).id, listId: f.listId.value,
    }).catch(fail);
    closeSheet();
  },
  remForm: async (f) => {
    const at = new Date(f.at.value).getTime();
    if (!at) return toast(t('pick_time'));
    if (at < Date.now() - 60e3 && f.repeat.value === 'none') return toast(t('time_passed'));
    const forUid = f.for.value;
    const forName = forUid === 'all' ? t('everyone') : S.members.find((m) => m.id === forUid)?.name || '';
    const ref = doc(famCol('reminders'));
    const text = cleanText(f.text.value, 200);
    if (!text) return;
    const r = { text, forUid, forName, at, repeat: f.repeat.value, createdBy: S.user.uid, createdByName: myName(), createdAt: serverTimestamp() };
    setDoc(ref, r).catch(fail);
    f.text.value = '';
    toast(forUid === S.user.uid ? t('reminder_set_you') : t('reminder_set_for', { name: forName }));
    if (push.PUSH_API) {
      push.scheduleReminder(S.familyId, { id: ref.id, forUid, text: r.text, at, repeat: r.repeat, fromName: myName() })
        .catch(() => toast(t('reminder_no_server')));
    }
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  if (el.tagName === 'A') e.preventDefault();
  Promise.resolve(ACTIONS[el.dataset.action]?.(el, e)).catch(fail);
});
document.addEventListener('submit', (e) => {
  const h = FORMS[e.target.id];
  if (!h) return;
  e.preventDefault();
  Promise.resolve(h(e.target, e.submitter)).catch(fail);
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.pref && S.me) {
    const notify = { ...myPrefs(), [el.dataset.pref]: el.checked };
    updateDoc(famDoc('members', S.user.uid), { notify }).catch(fail);
    push.refreshPush(S.familyId, notify);
  }
  if (el.id === 'importFile' && el.files[0]) {
    try { await importFile(el.files[0]); } catch (err) { console.warn(err); toast(friendly(err)); }
    el.value = '';
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.sheet) closeSheet(); });

async function importFile(file) {
  const fileErr = (code) => Object.assign(new Error(code), { code });
  if (!file.size) throw fileErr('file/empty');
  if (file.size > 5e6) throw fileErr('file/too-large');
  const text = await file.text();
  if (!text.trim()) throw fileErr('file/empty');
  if (text.includes('\u0000')) throw fileErr('file/binary'); // a photo, PDF, etc.
  let parsed;
  try { parsed = parseImport(text, file.name, currentList()?.name || t('imported_list')); } catch { throw fileErr('file/unreadable'); }
  if (!parsed?.lists?.some((l) => l.items?.length)) throw fileErr('file/no-items');
  let lists = 0, count = 0, skipped = 0;
  const b = [];
  for (const pl of parsed.lists) {
    if (!pl.items.length) continue;
    let target = S.lists.find((l) => normName(l.name) === normName(pl.name));
    if (!target) {
      const ref = doc(famCol('lists'));
      b.push((batch) => batch.set(ref, { name: pl.name, createdAt: serverTimestamp(), createdBy: S.user.uid }));
      target = { id: ref.id, name: pl.name };
      lists++;
    }
    const existing = new Set(S.items.filter((i) => i.listId === target.id && !i.done).map((i) => normName(i.name)));
    for (const raw of pl.items) {
      const it = { ...raw, name: cleanText(raw.name, 120), qty: cleanText(raw.qty, 40), note: cleanText(raw.note, 300) };
      if (!it.name) continue;
      if (!it.done && existing.has(normName(it.name))) { skipped++; continue; }
      existing.add(normName(it.name));
      const ref = doc(famCol('items'));
      b.push((batch) => batch.set(ref, {
        listId: target.id, name: it.name, qty: it.qty || '', note: it.note || '', category: it.category || 'other', done: !!it.done,
        addedBy: S.user.uid, addedByName: myName(), createdAt: serverTimestamp(), ...(it.done ? { doneByName: myName(), doneAt: serverTimestamp() } : {}),
      }));
      count++;
    }
  }
  for (let i = 0; i < b.length; i += 450) {
    const batch = writeBatch(db);
    b.slice(i, i + 450).forEach((fn) => fn(batch));
    batch.commit().catch(fail);
  }
  closeSheet();
  if (!count) return toast(t('import_nothing'));
  toast([t('import_done', { n: count }), lists && t('import_new_lists', { n: lists }), skipped && t('import_skipped', { n: skipped })].filter(Boolean).join(' · '));
}

boot();
