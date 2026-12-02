// One-time setup of the free Cloudflare notification + translation server.
// Run after `npx firebase use <project-id>` and `npx wrangler login`:
//   npm run setup:push -- you@example.com
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { genVapid } from './gen-vapid.mjs';

const email = process.argv[2] || '';
const run = (cmd, opts = {}) => execSync(cmd, { cwd: 'worker', encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], ...opts });
const step = (msg) => console.log(`\n▶ ${msg}`);
const fail = (msg) => { console.error(`\n✗ ${msg}\n`); process.exit(1); };

// 1. Firebase project
let projectId;
try { projectId = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default; } catch { /* below */ }
if (!projectId) fail('No Firebase project selected. Run:  npx firebase use --add   (see SETUP.md step 3)');
step(`Firebase project: ${projectId}`);

// 2. Cloudflare login
try { run('npx wrangler whoami'); } catch { fail('Not logged in to Cloudflare. Run:  npx wrangler login'); }

// 3. Database (free D1)
step('Creating the database (or reusing it)…');
let dbId;
try {
  const list = JSON.parse(run('npx wrangler d1 list --json'));
  dbId = list.find((d) => d.name === 'family-basket')?.uuid;
} catch { /* older wrangler */ }
if (!dbId) {
  const out = run('npx wrangler d1 create family-basket');
  dbId = out.match(/database_id\s*=\s*"([^"]+)"/)?.[1] || out.match(/"database_id":\s*"([^"]+)"/)?.[1];
}
if (!dbId) fail('Could not create the database. Open https://dash.cloudflare.com and check your account, then try again.');

// 4. Keys that identify this server to Apple/Google push services (kept on this computer)
const vapidFile = 'worker/.vapid.local.json';
const vapid = existsSync(vapidFile) ? JSON.parse(readFileSync(vapidFile, 'utf8')) : await genVapid();
writeFileSync(vapidFile, JSON.stringify(vapid, null, 2));

// 5. Fill in worker/wrangler.toml (only the main section, not [env.dev])
step('Writing settings…');
// wrangler.toml holds this project's own IDs, so it isn't in the repository; start from the template.
if (!existsSync('worker/wrangler.toml')) copyFileSync('worker/wrangler.example.toml', 'worker/wrangler.toml');
let toml = readFileSync('worker/wrangler.toml', 'utf8');
const split = toml.indexOf('[env.dev]');
let main = split > 0 ? toml.slice(0, split) : toml;
const rest = split > 0 ? toml.slice(split) : '';
const set = (key, val) => { main = main.replace(new RegExp(`^${key} = ".*"$`, 'm'), `${key} = "${val}"`); };
set('PROJECT_ID', projectId);
set('ALLOWED_ORIGINS', `https://${projectId}.web.app,https://${projectId}.firebaseapp.com`);
set('VAPID_PUBLIC_KEY', vapid.publicKey);
// Contact address push services may use: your email if given, otherwise the app's own web address.
set('VAPID_SUBJECT', email ? `mailto:${email}` : `https://${projectId}.web.app`);
set('database_id', dbId);
writeFileSync('worker/wrangler.toml', main + rest);

// 6. Tables + secret + deploy
step('Creating tables…');
run('npx wrangler d1 execute family-basket --remote --file schema.sql --yes');
step('Saving the private key as a secret…');
run('npx wrangler secret put VAPID_PRIVATE_JWK --env=""', { input: vapid.privateJwk });
step('Deploying…');
const out = run('npx wrangler deploy --env=""');
const url = out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0];
if (!url) {
  console.log(out);
  fail('Deployed, but could not find the server address above. Copy the https://…workers.dev address into .env.production.local as VITE_PUSH_API=…');
}

// 7. Tell the app where the server is
writeFileSync('.env.production.local', `VITE_PUSH_API=${url}\n`);
console.log(`\n✓ Notification server is live at ${url}\n  Next: npm run deploy\n`);
