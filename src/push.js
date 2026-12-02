// Phone notifications, sent through the free Cloudflare Worker in /worker.
import { auth } from './firebase.js';
import { formatNotification } from './i18n/notify.js';

// `npm run dev:emu` talks to the local Worker from `npm run worker:dev`.
const DEFAULT_PUSH_API = import.meta.env.MODE === 'emulator' ? 'http://localhost:8787' : '';
export const PUSH_API = (import.meta.env.VITE_PUSH_API || DEFAULT_PUSH_API).replace(/\/$/, '');

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function pushStatus() {
  if (!PUSH_API) return 'not-configured';
  // iPhone only allows notifications for apps added to the Home Screen.
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'granted') return 'on';
  return 'off';
}

const pushError = (code, detail) => Object.assign(new Error(detail || code), { code });

async function api(path, body) {
  if (!PUSH_API) throw pushError('push/not-configured');
  if (!auth.currentUser) throw pushError('push/401');
  const token = await auth.currentUser.getIdToken();
  let res;
  try {
    // Give up after 15 s so a bad connection never leaves a button stuck.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    res = await fetch(PUSH_API + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      keepalive: JSON.stringify(body).length < 60000,
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
  } catch (e) {
    throw pushError('push/offline', e.message);
  }
  if (!res.ok) throw pushError(`push/${res.status}`, await res.text().catch(() => ''));
  return res.json().catch(() => ({}));
}

const b64ToBytes = (b64) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

let vapidKey;
async function subscribe() {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, rej) => setTimeout(() => rej(pushError('push/offline', 'service worker not ready')), 10000)),
  ]);
  if (!vapidKey) {
    const r = await fetch(`${PUSH_API}/vapid`).catch(() => null);
    if (!r?.ok) throw pushError('push/offline');
    vapidKey = (await r.json()).publicKey;
    if (!vapidKey) throw pushError('push/503');
  }
  const key = b64ToBytes(vapidKey);
  let sub = await reg.pushManager.getSubscription();
  // If the server's key changed, the old subscription can't be used.
  if (sub && sub.options?.applicationServerKey) {
    const old = new Uint8Array(sub.options.applicationServerKey);
    if (old.length !== key.length || old.some((b, i) => b !== key[i])) { await sub.unsubscribe(); sub = null; }
  }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** Must be called from a button tap (iPhone requires it). */
export async function enablePush(familyId, prefs) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw pushError('push/denied');
  let sub;
  try { sub = await subscribe(); } catch (e) {
    // Browser refused (permission revoked, push service down, storage blocked…)
    throw pushError(e?.name === 'NotAllowedError' ? 'push/denied' : 'push/offline', e?.message);
  }
  await api('/subscribe', { familyId, prefs, subscription: sub.toJSON() });
}

/** Runs on every app open: phones sometimes drop subscriptions, this quietly renews them. */
export async function refreshPush(familyId, prefs) {
  if (pushStatus() !== 'on') return;
  try {
    const sub = await subscribe();
    await api('/subscribe', { familyId, prefs, subscription: sub.toJSON() });
  } catch (e) { console.warn('push refresh failed', e); }
}

export async function disablePush() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  await api('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}

export const sendTest = (familyId) => api('/test', { familyId });
export const translateTexts = (familyId, texts, target) => api('/translate', { familyId, texts, target });
/** `k` + `p` let each phone word the alert in its own language; title/body are the English fallback. */
export function notifyFamily(familyId, kind, k, p, tag) {
  if (!PUSH_API) return Promise.resolve();
  const en = formatNotification('en', k, p);
  return api('/notify', { familyId, kind, k, p, tag, ...en }).catch((e) => console.warn(e));
}
/** First three names, plus how many more. */
export const nameList = (names) => ({ names: names.slice(0, 3).join(', '), more: Math.max(0, names.length - 3) });
export const scheduleReminder = (familyId, r) => api('/reminders', { familyId, ...r });
export const cancelReminder = (familyId, id) => api('/reminders/delete', { familyId, id });
export const removeMemberPush = (familyId, uid) => api('/remove-member', { familyId, uid });

// "Ravi added 5 items: milk, eggs, bread and 2 more" — grouped so the family isn't pinged for every item.
const pending = new Map(); // familyId|listName -> { names, timer }
export function queueItemAdded(familyId, listName, who, itemName) {
  if (!PUSH_API) return;
  const key = `${familyId}|${listName}`;
  const p = pending.get(key) || { familyId, listName, who, names: [] };
  p.names.push(itemName);
  clearTimeout(p.timer);
  p.timer = setTimeout(() => flushOne(key), 25000);
  pending.set(key, p);
}
function flushOne(key) {
  const p = pending.get(key);
  if (!p) return;
  pending.delete(key); clearTimeout(p.timer);
  notifyFamily(p.familyId, 'items', 'items', { who: p.who, list: p.listName, n: p.names.length, ...nameList(p.names) }, `items-${p.listName}`);
}
export function flushPending() { for (const k of [...pending.keys()]) flushOne(k); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPending(); });
