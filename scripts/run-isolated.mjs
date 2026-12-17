import { mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const [settings, script, ...args] = process.argv.slice(2);
const directory = await mkdtemp(path.join(os.tmpdir(), 'succezo-check-'));
try {
  const environment = { ...process.env, ...(settings === 'test' ? { NODE_ENV: 'test', SUCCEZO_DISABLE_AUTO_LISTEN: 'true', GEMINI_API_KEY: '' } : JSON.parse(settings)),
    SUCCEZO_WAL_PATH: path.join(directory, 'business.json') };
  const child = spawn(process.execPath, ['--localstorage-file=' + path.join(directory, 'browser-storage'), '--import', 'tsx', script, ...args], {
    env: environment, stdio: 'inherit',
  });
  process.exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
} finally {
  await rm(directory, { recursive: true, force: true });
}
