// Family Basket notification server (Cloudflare Worker, free plan).
// - Checks every request with the sender's Firebase sign-in token.
// - Checks family membership by asking Firestore *as that user*, so the
//   same security rules as the app apply. No admin keys are stored here.
// - Stores phone push subscriptions and scheduled reminders in D1 (free).
// - A cron trigger runs every minute to send reminders that are due.
import { b64u, sendPush } from './webpush.js';
import { translateItems, TARGETS } from './translate.js';

const dec = new TextDecoder(), enc = new TextEncoder();
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const KINDS = ['items', 'shopping', 'reminders'];
// Only real browser push services may be called (stops the worker being used to hit other URLs).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/* ---------- auth ---------- */
// Test mode only counts when running on this computer, never on the live server.
let localRequest = false;
const isEmulator = (env) => env.EMULATOR === 'true' && localRequest;
let jwks = null, jwksUntil = 0;
async function googleKeys() {
  if (jwks && Date.now() < jwksUntil) return jwks;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  if (!r.ok) throw new HttpError(503, 'Could not load Google keys');
  jwks = (await r.json()).keys;
  const age = Number((r.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  jwksUntil = Date.now() + age * 1000;
  return jwks;
}
async function verifyIdToken(token, env) {
  const [h, p, s] = String(token || '').split('.');
  if (!h || !p) throw new HttpError(401, 'Not signed in');
  let header, claims;
  try { header = JSON.parse(dec.decode(b64u.decode(h))); claims = JSON.parse(dec.decode(b64u.decode(p))); }
  catch { throw new HttpError(401, 'Bad token'); }
  const now = Date.now() / 1000;
  if (claims.aud !== env.PROJECT_ID || claims.iss !== `https://securetoken.google.com/${env.PROJECT_ID}`
      || !claims.sub || claims.exp < now || claims.iat > now + 300) throw new HttpError(401, 'Token expired or for another project');
  if (isEmulator(env)) return claims; // local emulator tokens are unsigned
  if (header.alg !== 'RS256' || !s) throw new HttpError(401, 'Bad token');
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) throw new HttpError(401, 'Unknown token key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u.decode(s), enc.encode(`${h}.${p}`));
  if (!ok) throw new HttpError(401, 'Bad token signature');
  return claims;
}

/* ---------- Firestore (read as the signed-in user) ---------- */
const fsBase = (env) => (isEmulator(env)
  ? `http://${env.FIRESTORE_EMULATOR || '127.0.0.1:8080'}`
  : 'https://firestore.googleapis.com') + `/v1/projects/${env.PROJECT_ID}/databases/(default)/documents`;

async function fsGet(env, token, path) {
  const r = await fetch(`${fsBase(env)}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (r.ok) return r.json();
  if (r.status === 403 || r.status === 404) return null;
  if (r.status === 401) throw new HttpError(401, 'Sign-in expired');
  throw new HttpError(502, `Firestore error ${r.status}`);
}
async function fsList(env, token, path) {
  const docs = []; let page = '';
  do {
    const r = await fetch(`${fsBase(env)}/${path}?pageSize=300${page ? `&pageToken=${page}` : ''}`, { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new HttpError(r.status === 403 ? 403 : 502, `Firestore error ${r.status}`);
    const j = await r.json();
    docs.push(...(j.documents || []));
    page = j.nextPageToken || '';
  } while (page);
  return docs;
}
function val(v) {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)]));
  return undefined;
}
const docId = (d) => d.name.split('/').pop();

async function requireMember(env, token, uid, familyId) {
  if (!ID_RE.test(familyId || '')) throw new HttpError(400, 'Bad family id');
  const m = await fsGet(env, token, `families/${familyId}/members/${uid}`);
  if (!m) throw new HttpError(403, 'Not a member of this family');
  return m;
}
async function familyMembers(env, token, familyId) {
  return (await fsList(env, token, `families/${familyId}/members`)).map((d) => ({
    id: docId(d), name: val(d.fields?.name), role: val(d.fields?.role), notify: val(d.fields?.notify) || {},
  }));
}

/* ---------- sending ---------- */
function vapid(env) {
  return { publicKey: env.VAPID_PUBLIC_KEY, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject: env.VAPID_SUBJECT || 'mailto:admin@example.com' };
}
async function deliver(env, subs, data, opts) {
  const v = vapid(env);
  const results = await Promise.allSettled(subs.map((s) => sendPush(s, data, v, opts)));
  const gone = subs.filter((s, i) => [404, 410].includes(results[i].value));
  if (gone.length) {
    await env.DB.batch(gone.map((s) => env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(s.endpoint)));
  }
  return results.filter((r) => r.status === 'fulfilled' && r.value >= 200 && r.value < 300).length;
}
const clip = (s, n) => String(s ?? '').slice(0, n);
// Values the phone fills into its own-language notification text.
function cleanParams(p) {
  if (!p || typeof p !== 'object') return {};
  const out = {};
  for (const k of ['who', 'list', 'names']) if (p[k] != null) out[k] = clip(p[k], 200);
  for (const k of ['n', 'more']) if (Number.isFinite(+p[k])) out[k] = Math.max(0, Math.min(9999, Math.floor(+p[k])));
  return out;
}

/** Up to `max` sends per account per hour; old counters are cleaned up as we go. */
async function rateLimit(env, uid, max = 120) {
  const hour = Math.floor(Date.now() / 3600e3);
  const row = await env.DB.prepare(`INSERT INTO rate_limits (uid, hour, count) VALUES (?, ?, 1)
    ON CONFLICT(uid, hour) DO UPDATE SET count = count + 1 RETURNING count`).bind(uid, hour).first();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM rate_limits WHERE hour < ?').bind(hour - 24).run();
  if ((row?.count || 0) > max) throw new HttpError(429, 'Too many notifications, try later');
}

/* ---------- routes ---------- */
const ROUTES = {
  'GET /vapid': async (req, env) => ({ publicKey: env.VAPID_PUBLIC_KEY }),

  'POST /subscribe': async (req, env, { uid, token, body }) => {
    await requireMember(env, token, uid, body.familyId);
    const s = body.subscription || {};
    let url;
    try { url = new URL(s.endpoint); } catch { throw new HttpError(400, 'Bad subscription'); }
    if (url.protocol !== 'https:' || !PUSH_HOSTS.some((re) => re.test(url.hostname))) throw new HttpError(400, 'Unknown push service');
    if (!s.keys?.p256dh || !s.keys?.auth) throw new HttpError(400, 'Bad subscription keys');
    const remindersOn = body.prefs?.reminders === false ? 0 : 1;
    await env.DB.prepare(`INSERT INTO subscriptions (endpoint, uid, family_id, p256dh, auth, reminders_on, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET uid = excluded.uid, family_id = excluded.family_id, p256dh = excluded.p256dh,
        auth = excluded.auth, reminders_on = excluded.reminders_on, updated_at = excluded.updated_at`)
      .bind(s.endpoint, uid, body.familyId, s.keys.p256dh, s.keys.auth, remindersOn, Date.now()).run();
    // Remember the choice on all of this person's phones in this family.
    await env.DB.prepare('UPDATE subscriptions SET reminders_on = ? WHERE uid = ? AND family_id = ?').bind(remindersOn, uid, body.familyId).run();
    return { ok: true };
  },

  'POST /translate': async (req, env, { uid, token, body }) => {
    await requireMember(env, token, uid, body.familyId);
    const target = String(body.target || '');
    if (!TARGETS.has(target)) throw new HttpError(400, 'Unsupported language');
    const texts = Array.isArray(body.texts) ? body.texts.filter((x) => typeof x === 'string').map((x) => x.slice(0, 120)) : [];
    if (!texts.length) return { translations: {} };
    await rateLimit(env, `tr:${uid}`, 300);
    try {
      return { translations: await translateItems(env, texts, target) };
    } catch (e) {
      console.error('translate failed', e);
      throw new HttpError(503, 'Translation unavailable'); // e.g. today's free AI allowance is used up
    }
  },

  'POST /unsubscribe': async (req, env, { uid, body }) => {
    await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ? AND uid = ?').bind(String(body.endpoint || ''), uid).run();
    return { ok: true };
  },

  'POST /notify': async (req, env, { uid, token, body }) => {
    const { familyId, kind } = body;
    if (!KINDS.includes(kind)) throw new HttpError(400, 'Bad kind');
    await requireMember(env, token, uid, familyId);
    await rateLimit(env, uid);
    const members = await familyMembers(env, token, familyId);
    const want = new Set(members.filter((m) => m.id !== uid && m.notify?.[kind] !== false).map((m) => m.id));
    const memberIds = new Set(members.map((m) => m.id));
    const { results } = await env.DB.prepare('SELECT * FROM subscriptions WHERE family_id = ?').bind(familyId).all();
    // Clean up phones of people who were removed from the family.
    const stale = results.filter((s) => !memberIds.has(s.uid));
    if (stale.length) await env.DB.batch(stale.map((s) => env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(s.endpoint)));
    const subs = results.filter((s) => want.has(s.uid));
    const sent = await deliver(env, subs, {
      title: clip(body.title, 120), body: clip(body.body, 300), tag: clip(body.tag, 60), url: '/',
      k: ['items', 'go', 'done'].includes(body.k) ? body.k : undefined, p: cleanParams(body.p),
    },
      { ttl: kind === 'shopping' ? 3 * 3600 : 24 * 3600, urgency: kind === 'shopping' ? 'high' : 'normal', topic: body.tag });
    return { sent };
  },

  'POST /test': async (req, env, { uid, token, body }) => {
    await requireMember(env, token, uid, body.familyId);
    await rateLimit(env, uid);
    const { results } = await env.DB.prepare('SELECT * FROM subscriptions WHERE uid = ? AND family_id = ?').bind(uid, body.familyId).all();
    const sent = await deliver(env, results, { title: 'Test notification', body: 'Notifications are working on this phone.', tag: 'test', k: 'test' });
    if (!sent) throw new HttpError(404, 'No phone of yours is set up for notifications yet');
    return { sent };
  },

  'POST /reminders': async (req, env, { uid, token, body }) => {
    const { familyId, id, forUid } = body;
    await requireMember(env, token, uid, familyId);
    if (!ID_RE.test(id || '') || !(forUid === 'all' || ID_RE.test(forUid || ''))) throw new HttpError(400, 'Bad reminder');
    if (forUid !== 'all' && forUid !== uid && !(await fsGet(env, token, `families/${familyId}/members/${forUid}`))) {
      throw new HttpError(400, 'That person is not in the family');
    }
    const at = Number(body.at), repeat = ['daily', 'weekly'].includes(body.repeat) ? body.repeat : 'none';
    if (!Number.isFinite(at)) throw new HttpError(400, 'Bad time');
    await rateLimit(env, uid);
    const { count } = await env.DB.prepare('SELECT COUNT(*) AS count FROM reminders WHERE family_id = ?').bind(familyId).first();
    if (count >= 500) throw new HttpError(429, 'Too many reminders in this family');
    await env.DB.prepare(`INSERT OR REPLACE INTO reminders (id, family_id, for_uid, text, at, repeat, from_uid, from_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(`${familyId}/${id}`, familyId, forUid, clip(body.text, 200), at, repeat, uid, clip(body.fromName, 60)).run();
    return { ok: true };
  },

  'POST /reminders/delete': async (req, env, { uid, token, body }) => {
    await requireMember(env, token, uid, body.familyId);
    await env.DB.prepare('DELETE FROM reminders WHERE id = ?').bind(`${body.familyId}/${body.id}`).run();
    return { ok: true };
  },

  'POST /remove-member': async (req, env, { uid, token, body }) => {
    if (!ID_RE.test(body.familyId || '') || !ID_RE.test(body.uid || '')) throw new HttpError(400, 'Bad request');
    const fam = await fsGet(env, token, `families/${body.familyId}`);
    if (val(fam?.fields?.ownerId) !== uid) throw new HttpError(403, 'Only the family admin can remove people');
    await env.DB.prepare('DELETE FROM subscriptions WHERE uid = ? AND family_id = ?').bind(body.uid, body.familyId).run();
    await env.DB.prepare("DELETE FROM reminders WHERE for_uid = ? AND family_id = ?").bind(body.uid, body.familyId).run();
    return { ok: true };
  },
};

/* ---------- reminders cron ---------- */
const PERIOD = { daily: 864e5, weekly: 7 * 864e5 };
export async function runDueReminders(env, now = Date.now()) {
  const { results } = await env.DB.prepare('SELECT * FROM reminders WHERE at <= ? ORDER BY at LIMIT 200').bind(now).all();
  let sent = 0;
  for (const r of results) {
    try {
    const q = r.for_uid === 'all'
      ? env.DB.prepare('SELECT * FROM subscriptions WHERE family_id = ? AND reminders_on = 1').bind(r.family_id)
      : env.DB.prepare('SELECT * FROM subscriptions WHERE family_id = ? AND uid = ? AND reminders_on = 1').bind(r.family_id, r.for_uid);
    const subs = (await q.all()).results;
    const fromOther = r.from_name && r.from_uid !== r.for_uid;
    sent += await deliver(env, subs, {
      title: fromOther ? `Reminder from ${r.from_name}` : 'Reminder', body: r.text, tag: `rem-${r.id.split('/')[1]}`, url: '/',
      k: fromOther ? 'remfrom' : 'rem', p: fromOther ? { who: r.from_name } : {},
    }, { ttl: 6 * 3600, urgency: 'high' });
    if (PERIOD[r.repeat]) {
      let next = r.at;
      while (next <= now) next += PERIOD[r.repeat];
      await env.DB.prepare('UPDATE reminders SET at = ? WHERE id = ?').bind(next, r.id).run();
    } else {
      await env.DB.prepare('DELETE FROM reminders WHERE id = ?').bind(r.id).run();
    }
    } catch (e) {
      // One broken reminder must not block the others; try it again next minute.
      console.error('reminder failed', r.id, e);
    }
  }
  return { due: results.length, sent };
}

/* ---------- entry ---------- */
function cors(req, env) {
  const origin = req.headers.get('origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes('*') || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0] || '',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export default {
  async fetch(req, env) {
    const headers = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    localRequest = ['localhost', '127.0.0.1'].includes(url.hostname);
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...headers, 'content-type': 'application/json' } });
    if (url.pathname === '/') return json({ ok: true, service: 'family-basket-push' });
    const route = ROUTES[`${req.method} ${url.pathname}`];
    if (!route) return json({ error: 'Not found' }, 404);
    try {
      if (req.method === 'GET') return json(await route(req, env, {}));
      const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const claims = await verifyIdToken(token, env);
      if (Number(req.headers.get('content-length') || 0) > 64 * 1024) throw new HttpError(413, 'Request too large');
      const raw = await req.text();
      if (raw.length > 64 * 1024) throw new HttpError(413, 'Request too large');
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch { throw new HttpError(400, 'Bad JSON'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Bad JSON');
      return json(await route(req, env, { uid: claims.sub, token, body }));
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      return new Response(e.message || 'Server error', { status, headers });
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDueReminders(env).then((r) => r.due && console.log('reminders', r)).catch((e) => console.error('cron failed', e)));
  },
};
