// Starts the real worker locally with a throwaway database and file store.
// Nothing here touches production or your normal local dev data.
import { execFile, spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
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

// Stands in for Google: signs credentials and serves the matching public key.
async function startGoogle() {
  const newKey = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
  const real = newKey();
  const other = newKey();
  const kid = 'test-key';
  const jwks = JSON.stringify({ keys: [{ ...real.publicKey.export({ format: 'jwk' }), kid }] });
  const http = createHttpServer((_req, res) => res.end(jwks));
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));

  function credential(claims, { header = {}, forged = false } = {}) {
    const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const input = `${enc({ alg: 'RS256', kid, ...header })}.${enc({
      iss: 'https://accounts.google.com',
      aud: GOOGLE_CLIENT_ID,
      email_verified: true,
      iat: now,
      exp: now + 3600,
      ...claims,
    })}`;
    const key = forged ? other.privateKey : real.privateKey;
    return `${input}.${sign('sha256', Buffer.from(input), key).toString('base64url')}`;
  }
  return {
    certsUrl: `http://127.0.0.1:${http.address().port}`,
    credential,
    stop: () => new Promise((resolve) => {
      http.close(resolve);
      http.closeAllConnections();
    }),
  };
}

export async function startServer({ passwordSignup = true } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'daily-notes-test-'));
  const state = join(dir, 'state');
  const envFile = join(dir, 'test.env');
  const jwtSecret = randomBytes(32).toString('hex');
  const google = await startGoogle();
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
    await google.stop();
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  try {
    // An explicit env file also stops wrangler from loading worker/.dev.vars.
    await writeFile(
      envFile,
      [
        `JWT_SECRET=${jwtSecret}`,
        `GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID}`,
        `GOOGLE_CERTS_URL=${google.certsUrl}`,
        `PASSWORD_SIGNUP_ENABLED=${passwordSignup}`,
        '',
      ].join('\n')
    );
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
    return { baseUrl, jwtSecret, googleCredential: google.credential, sql: (command) => d1('--command', command), stop };
  } catch (err) {
    await stop();
    throw err;
  }
}
