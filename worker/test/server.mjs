// Starts the real worker locally with a throwaway database and file store.
// Nothing here touches production or your normal local dev data.
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const workerDir = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

export async function startServer() {
  const dir = await mkdtemp(join(tmpdir(), 'daily-notes-test-'));
  const state = join(dir, 'state');
  const envFile = join(dir, 'test.env');
  const jwtSecret = randomBytes(32).toString('hex');
  let child;
  let output = '';

  const d1 = (...args) =>
    run(
      'npx',
      ['--yes', 'wrangler', 'd1', 'execute', 'daily-notes-db', '--local', '--persist-to', state, ...args],
      { cwd: workerDir, env }
    );

  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      // Negative pid: stop npx and the wrangler processes it started.
      process.kill(-child.pid, 'SIGTERM');
      await exited;
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  try {
    // An explicit env file also stops wrangler from loading worker/.dev.vars.
    await writeFile(envFile, `JWT_SECRET=${jwtSecret}\n`);
    await d1('--file=schema.sql');

    const port = await freePort();
    child = spawn(
      'npx',
      [
        '--yes', 'wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port),
        '--inspector-port', String(await freePort()), '--persist-to', state, '--env-file', envFile,
      ],
      { cwd: workerDir, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));

    const baseUrl = `http://127.0.0.1:${port}/api`;
    const deadline = Date.now() + 60_000;
    for (;;) {
      const ready = await fetch(`${baseUrl}/health`).then((r) => r.ok, () => false);
      if (ready) break;
      if (child.exitCode !== null || Date.now() > deadline) {
        throw new Error(`Worker did not start:\n${output}`);
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return { baseUrl, jwtSecret, sql: (command) => d1('--command', command), stop };
  } catch (err) {
    await stop();
    throw err;
  }
}
