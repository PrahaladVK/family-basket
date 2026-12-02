// Shows an item's name in each person's chosen language:
// hover with a mouse, or press and hold on a phone.
import { translateTexts, PUSH_API } from './push.js';
import { t, LANGS } from './i18n.js';
import { normName } from './categories.js';

const CACHE_KEY = 'trCache';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { cache = {}; }
const saveCache = () => {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete cache[k]; // keep it small
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch { /* storage full or blocked: memory cache still works */ }
};

/* ---------- fetching (batched, cached) ---------- */
let queue = new Map(); // text -> [resolve, reject][]
let timer = null;
let ctx = { familyId: null, target: 'off' };

export function configure(familyId, target) { ctx = { familyId, target }; }
export const enabled = () => ctx.target && ctx.target !== 'off' && !!PUSH_API;

function flush() {
  timer = null;
  const batch = queue; queue = new Map();
  const texts = [...batch.keys()];
  const { familyId, target } = ctx;
  translateTexts(familyId, texts, target).then((res) => {
    const out = res?.translations || {};
    for (const text of texts) {
      const tr = out[text.normalize('NFC').replace(/\s+/g, ' ').trim()] ?? out[text];
      if (tr) { cache[`${target}|${normName(text)}`] = tr; batch.get(text).forEach(([ok]) => ok(tr)); }
      else batch.get(text).forEach(([, no]) => no(new Error('missing')));
    }
    saveCache();
  }).catch((e) => { for (const list of batch.values()) list.forEach(([, no]) => no(e)); });
}

export function translate(text) {
  const key = `${ctx.target}|${normName(text)}`;
  if (cache[key]) return Promise.resolve(cache[key]);
  return new Promise((ok, no) => {
    if (!queue.has(text)) queue.set(text, []);
    queue.get(text).push([ok, no]);
    if (queue.size >= 20) { clearTimeout(timer); flush(); } else if (!timer) timer = setTimeout(flush, 60);
  });
}

/* ---------- the little popup ---------- */
const tip = Object.assign(document.createElement('div'), { id: 'trTip', role: 'tooltip' });
tip.hidden = true;
document.body.append(tip);
let tipFor = null;

const langName = () => LANGS.find((l) => l.code === ctx.target)?.name || ctx.target;

function place(el) {
  const r = el.getBoundingClientRect();
  tip.style.left = `${Math.max(12, Math.min(r.left, innerWidth - tip.offsetWidth - 12))}px`;
  const below = r.bottom + 8 + tip.offsetHeight < innerHeight - 90;
  tip.style.top = `${below ? r.bottom + 6 : r.top - tip.offsetHeight - 6}px`;
}

async function show(el) {
  const name = el.dataset.name;
  if (!name || !enabled()) return;
  tipFor = el;
  tip.hidden = false;
  tip.className = '';
  tip.innerHTML = `<span class="tl">${esc(t('translation_in', { lang: langName() }))}</span><span class="tv">${esc(t('translating'))}</span>`;
  const meta = LANGS.find((l) => l.code === ctx.target);
  tip.querySelector('.tv').lang = ctx.target;
  tip.querySelector('.tv').dir = meta?.rtl ? 'rtl' : 'ltr';
  place(el);
  try {
    const tr = await translate(name);
    if (tipFor !== el) return;
    tip.querySelector('.tv').textContent = tr;
  } catch {
    if (tipFor !== el) return;
    tip.className = 'fail';
    tip.querySelector('.tv').textContent = t('translate_fail');
  }
  place(el);
}
export function hide() { tipFor = null; tip.hidden = true; }

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------- mouse hover (computers) ---------- */
let hoverTimer;
document.addEventListener('mouseover', (e) => {
  if (!matchMedia('(hover: hover)').matches) return;
  const el = e.target.closest('.item-main');
  if (!el || el === tipFor) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => show(el), 350);
});
document.addEventListener('mouseout', (e) => {
  const el = e.target.closest('.item-main');
  if (el && !el.contains(e.relatedTarget)) { clearTimeout(hoverTimer); if (tipFor === el) hide(); }
});

/* ---------- press and hold (phones) ---------- */
let press = null; // { el, x, y, timer, fired }
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  const el = e.target.closest('.item-main');
  if (tipFor && tipFor !== el) hide();
  if (!el || !enabled()) return;
  press = { el, x: e.clientX, y: e.clientY, fired: false };
  press.timer = setTimeout(() => { press.fired = true; navigator.vibrate?.(10); show(el); }, 450);
}, { passive: true });
document.addEventListener('pointermove', (e) => {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.timer); if (!press.fired) press = null; }
}, { passive: true });
const endPress = () => { if (press) clearTimeout(press.timer); };
document.addEventListener('pointerup', endPress, { passive: true });
document.addEventListener('pointercancel', () => { endPress(); press = null; }, { passive: true });
// A long press shouldn't also open the item editor.
document.addEventListener('click', (e) => {
  if (press?.fired && e.target.closest('.item-main') === press.el) { e.preventDefault(); e.stopImmediatePropagation(); }
  press = null;
}, true);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.item-main') && enabled()) e.preventDefault(); });
addEventListener('scroll', hide, { passive: true });
