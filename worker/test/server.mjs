// Starts the real worker locally with a throwaway database and file store.
// Nothing here touches production or your normal local dev data.
import { execFile, spawn } from 'node:child_process';
import {
  createDecipheriv, createECDH, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, sign, verify,
} from 'node:crypto';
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

// Stands in for a browser's push service and the devices behind it.
async function startPush() {
  const vapid = createECDH('prime256v1');
  const publicKey = vapid.generateKeys().toString('base64url');
  const received = [];
  const statuses = new Map();
  let origin;
  const http = createHttpServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(statuses.get(req.url) ?? 201).end();
    });
  });
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${http.address().port}`;

  function checkVapid({ authorization }) {
    const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(authorization);
    const [head, body, signature] = token.split('.');
    const point = Buffer.from(publicKey, 'base64url');
    const jwk = {
      kty: 'EC', crv: 'P-256',
      x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url'),
    };
    const claims = JSON.parse(Buffer.from(body, 'base64url'));
    return (
      key === publicKey && claims.aud === origin && claims.exp > Date.now() / 1000 &&
      verify(
        'sha256', Buffer.from(`${head}.${body}`),
        { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url')
      )
    );
  }

  let count = 0;
  function newDevice() {
    const keys = createECDH('prime256v1');
    const devicePublic = keys.generateKeys();
    const auth = randomBytes(16);
    const path = `/device/${++count}`;
    // Decrypts as a browser does (RFC 8291), written apart from the worker's code.
    const open = ({ headers, body }) => {
      if (!checkVapid(headers)) throw new Error('Bad VAPID signature');
      const salt = body.subarray(0, 16);
      const senderPublic = body.subarray(21, 21 + body[20]);
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), devicePublic, senderPublic]);
      const secret = Buffer.from(hkdfSync('sha256', keys.computeSecret(senderPublic), auth, info, 32));
      const derive = (label, n) =>
        Buffer.from(hkdfSync('sha256', secret, salt, `Content-Encoding: ${label}\0`, n));
      const sealed = body.subarray(21 + body[20]);
      const aes = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
      aes.setAuthTag(sealed.subarray(-16));
      const plain = Buffer.concat([aes.update(sealed.subarray(0, -16)), aes.final()]);
      return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
    };
    return {
      subscription: {
        endpoint: origin + path,
        keys: { p256dh: devicePublic.toString('base64url'), auth: auth.toString('base64url') },
      },
      messages: () => received.filter((r) => r.path === path).map(open),
      answerWith: (status) => statuses.set(path, status),
    };
  }
  return {
    origin,
    vapidKeys: `${publicKey}.${vapid.getPrivateKey('base64url')}`,
    newDevice,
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
  const push = await startPush();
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
    await push.stop();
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
        `VAPID_KEYS=${push.vapidKeys}`,
        `PUSH_TEST_ORIGIN=${push.origin}`,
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
    // What Cloudflare does every minute.
    const everyMinute = async () => {
      const url = `http://127.0.0.1:${port}/cdn-cgi/local/scheduled?cron=${encodeURIComponent('* * * * *')}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Scheduled run failed: ${res.status} ${await res.text()}`);
    };
    return { newDevice: push.newDevice, everyMinute, baseUrl, jwtSecret, googleCredential: google.credential, sql: (command) => d1('--command', command), stop };
  } catch (err) {
    await stop();
    throw err;
  }
}
