// Runs the Firebase CLI with a fix for Java 21+ on Windows ("Unable to establish loopback connection").
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const env = { ...process.env };
if (process.platform === 'win32') {
  const dir = join(process.cwd(), '.jsock'); mkdirSync(dir, { recursive: true });
  env.JAVA_TOOL_OPTIONS = `${env.JAVA_TOOL_OPTIONS || ''} -Djdk.net.unixdomain.tmpdir=${dir}`.trim();
}
const p = spawn('npx', ['firebase', ...process.argv.slice(2)], { stdio: 'inherit', env, shell: true });
p.on('exit', (c) => process.exit(c ?? 1));
