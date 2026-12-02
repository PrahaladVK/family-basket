// Checks every language file has every English key, with the same {placeholders}.
import { readdirSync } from 'node:fs';
import en from '../src/i18n/en.js';
import { NOTIFY } from '../src/i18n/notify.js';
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
let problems = 0;
const files = readdirSync('src/i18n').filter((f) => /^[a-z]+\.js$/.test(f) && !['en.js', 'notify.js'].includes(f));
for (const f of files) {
  const d = (await import(`../src/i18n/${f}`)).default;
  for (const k of Object.keys(en)) {
    if (!(k in d)) { console.log(`${f}: missing ${k}`); problems++; }
    else if (ph(d[k]) !== ph(en[k])) { console.log(`${f}: ${k} placeholders ${ph(d[k])} vs ${ph(en[k])}`); problems++; }
  }
  for (const k of Object.keys(d)) if (!(k in en)) { console.log(`${f}: extra ${k}`); problems++; }
}
for (const [l, d] of Object.entries(NOTIFY)) for (const k of Object.keys(NOTIFY.en)) {
  if (!(k in d)) { console.log(`notify ${l}: missing ${k}`); problems++; }
  else if (ph(d[k]) !== ph(NOTIFY.en[k])) { console.log(`notify ${l}: ${k} placeholders differ`); problems++; }
}
console.log(problems ? `${problems} problem(s)` : `✓ ${files.length} languages complete, ${Object.keys(en).length} phrases each; notifications complete`);
process.exit(problems ? 1 : 0);
