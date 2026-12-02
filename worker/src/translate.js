// Item translation using Cloudflare Workers AI (free daily allowance, no card).
// - English → any of the 22 Indian languages: IndicTrans2 (made for Indian languages).
// - Anything typed in an Indian script: first turned into English by a small
//   general model, then into the target language with IndicTrans2.
// Every result is cached in D1, so each word is translated once for everyone.

const INDIC_TO_EN_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const EN_TO_INDIC_MODEL = '@cf/ai4bharat/indictrans2-en-indic-1B';

// App language code → IndicTrans2 (FLORES) code.
export const FLORES = {
  as: 'asm_Beng', bn: 'ben_Beng', brx: 'brx_Deva', doi: 'doi_Deva', gu: 'guj_Gujr', hi: 'hin_Deva', kn: 'kan_Knda',
  ks: 'kas_Arab', kok: 'gom_Deva', mai: 'mai_Deva', ml: 'mal_Mlym', mni: 'mni_Mtei', mr: 'mar_Deva', ne: 'npi_Deva',
  or: 'ory_Orya', pa: 'pan_Guru', sa: 'san_Deva', sat: 'sat_Olck', sd: 'snd_Arab', ta: 'tam_Taml', te: 'tel_Telu', ur: 'urd_Arab',
};
export const TARGETS = new Set(['en', ...Object.keys(FLORES)]);

const isLatin = (s) => !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(s);
const norm = (s) => String(s).normalize('NFC').replace(/\s+/g, ' ').trim();

async function indicToEnglish(env, text) {
  const out = await env.AI.run(INDIC_TO_EN_MODEL, {
    messages: [
      { role: 'system', content: 'You translate grocery and household item names from Indian languages into simple English. Reply with only the English item name, nothing else. Keep numbers and units.' },
      { role: 'user', content: text },
    ],
    max_tokens: 40,
    temperature: 0,
  });
  const ans = String(out?.response ?? '').split('\n')[0].replace(/^["'`\s]+|["'`.\s]+$/g, '');
  if (!ans || ans.length > 160) throw new Error('bad translation');
  return ans;
}

async function englishToIndic(env, texts, target) {
  const out = await env.AI.run(EN_TO_INDIC_MODEL, { text: texts, target_language: FLORES[target] });
  const list = out?.translations ?? out?.result?.translations ?? (Array.isArray(out) ? out : null);
  if (!Array.isArray(list) || list.length !== texts.length) throw new Error('bad translation');
  return list.map((t) => norm(t));
}

/** Translates up to 20 short item names. Returns { [original]: translation }. */
export async function translateItems(env, texts, target) {
  const unique = [...new Set(texts.map(norm).filter(Boolean))].slice(0, 20);
  const result = {};
  const key = (t) => `${target}|${t.toLowerCase()}`;

  // 1. Cache.
  if (unique.length) {
    const rows = (await env.DB.prepare(`SELECT key, result FROM translations WHERE key IN (${unique.map(() => '?').join(',')})`)
      .bind(...unique.map(key)).all()).results;
    const hit = Object.fromEntries(rows.map((r) => [r.key, r.result]));
    for (const t of unique) if (hit[key(t)] != null) result[t] = hit[key(t)];
  }
  const todo = unique.filter((t) => result[t] == null);
  if (!todo.length) return result;

  // Local testing without a Cloudflare account: obvious fake translations.
  if (!env.AI || env.TRANSLATE_FAKE === 'true') {
    for (const t of todo) result[t] = `[${target}] ${t}`;
    return result;
  }

  // 2. Get English for each item.
  const english = {};
  for (const t of todo) english[t] = isLatin(t) ? t : await indicToEnglish(env, t);

  // 3. English → target.
  if (target === 'en') {
    for (const t of todo) result[t] = english[t];
  } else {
    const src = todo.map((t) => english[t]);
    const out = await englishToIndic(env, src, target);
    todo.forEach((t, i) => { result[t] = out[i]; });
  }

  // 4. Save for next time.
  const now = Date.now();
  await env.DB.batch(todo.map((t) => env.DB.prepare('INSERT OR REPLACE INTO translations (key, result, created_at) VALUES (?, ?, ?)')
    .bind(key(t), String(result[t]).slice(0, 200), now)));
  return result;
}
