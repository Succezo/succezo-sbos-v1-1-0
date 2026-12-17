import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const temporary = await mkdtemp(path.join(os.tmpdir(), 'succezo-production-'));
const entry = path.resolve('app.cjs');
async function check(provider: string) {
  const child = spawn(process.execPath, [entry], {
    cwd: temporary,
    env: { ...process.env, NODE_ENV: 'production', DB_PROVIDER: provider, PORT: '0',
      HOST: '127.0.0.1', APP_URL: 'http://localhost', SUCCEZO_DISABLE_AUTO_LISTEN: 'false',
      SUCCEZO_WAL_PATH: path.join(temporary, provider + '.json'),
      TOKEN_ENCRYPTION_KEY: 'test-fixture-secret-key-at-least-32-characters',
      SQL_HOST: '', POSTGRES_HOST: '', TRUSTED_PROXY_CIDRS: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exited = once(child, 'exit');
  let output = '';
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const base = await Promise.race([
      new Promise<string>((resolve) => {
        child.stdout.on('data', (data) => {
          output += data.toString();
          const port = output.match(/"port":(\d+)/)?.[1];
          if (port) resolve('http://127.0.0.1:' + port);
        });
        child.stderr.on('data', (data) => { output += data.toString(); });
      }),
      exited.then(([code]) => { throw new Error('Server stopped before startup: ' + code + ' ' + output); }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Server startup timed out: ' + output)), 15000);
      }),
    ]);
    assert.equal((await fetch(base + '/api/health')).status, 200);
    assert.equal((await fetch(base + '/api/ready')).status, provider === 'hybrid' ? 200 : 503);
    const home = await fetch(base + '/');
    assert.equal(home.status, 200);
    const entryAsset = (await home.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    assert.ok(entryAsset);
    const asset = await fetch(base + entryAsset);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('cache-control') || '', /immutable/);
    assert.equal((await fetch(base + '/workspace/booking')).status, 200);
    assert.equal((await fetch(base + '/missing.js')).status, 404);
    assert.equal((await fetch(base + '/api/unknown')).status, 401);
    if (provider === 'postgres') {
      assert.equal((await fetch(base + '/api/orders/checkout', { method: 'POST' })).status, 503);
    }
  } finally {
    clearTimeout(timeout);
    child.kill();
    await exited;
  }
}
try {
  await check('hybrid');
  await check('postgres');
  console.log('Compiled production HTTP checks passed for startup, frontend assets, SPA routing, cache policy, missing files and provider readiness.');
} finally {
  await rm(temporary, { recursive: true, force: true });
}
