import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { startServer } from './server.mjs';

const PASSWORD = 'correct-horse-1';
let server;
let counter = 0;

before(async () => {
  server = await startServer();
});
after(async () => {
  await server?.stop();
});

// Each call comes from its own address unless `ip` is given, so rate limits
// only apply in the tests that are about them.
async function api(method, path, { token, body, ip } = {}) {
  counter += 1;
  const res = await fetch(server.baseUrl + path, {
    method,
    headers: {
      'CF-Connecting-IP': ip ?? `10.0.${counter >> 8}.${counter & 255}`,
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

async function newUser() {
  const email = `user${++counter}@example.com`;
  const res = await api('POST', '/auth/register', { body: { email, password: PASSWORD } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { email, ...res.body };
}

async function newNote(token, fields = {}) {
  const res = await api('POST', '/notes', {
    token,
    body: { title: 'My note', content: 'private text', ...fields },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

async function share(token, noteId, options = {}) {
  const res = await api('POST', `/notes/${noteId}/share`, { token, body: options });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

function signToken(payload, secret) {
  const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const input = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}`;
  return `${input}.${createHmac('sha256', secret).update(input).digest('base64url')}`;
}

describe('login', () => {
  test('a new user can log in, ignoring email case', async () => {
    const user = await newUser();
    const login = await api('POST', '/auth/login', {
      body: { email: user.email.toUpperCase(), password: PASSWORD },
    });
    assert.equal(login.status, 200);
    const verify = await api('GET', '/auth/verify', { token: login.body.token });
    assert.equal(verify.status, 200);
    assert.equal(verify.body.user.email, user.email);
  });

  test('wrong password and unknown email get the same answer', async () => {
    const user = await newUser();
    const wrong = await api('POST', '/auth/login', {
      body: { email: user.email, password: 'wrong-password' },
    });
    const unknown = await api('POST', '/auth/login', {
      body: { email: 'nobody@example.com', password: PASSWORD },
    });
    assert.equal(wrong.status, 401);
    assert.deepEqual(unknown, wrong);
  });

  test('sign-up rejects duplicates, bad emails and short passwords', async () => {
    const user = await newUser();
    const signUp = async (email, password) =>
      (await api('POST', '/auth/register', { body: { email, password } })).status;
    assert.equal(await signUp(user.email, PASSWORD), 409);
    assert.equal(await signUp('not-an-email', PASSWORD), 400);
    assert.equal(await signUp('short@example.com', '12345'), 400);
  });

  test('missing, forged and expired tokens are rejected', async () => {
    const user = await newUser();
    const now = Math.floor(Date.now() / 1000);
    const claims = { userId: user.user.id, email: user.email, iat: now, exp: now + 3600 };
    const status = async (token) => (await api('GET', '/notes', { token })).status;

    // Proves the tokens below fail for the intended reason.
    assert.equal(await status(signToken(claims, server.jwtSecret)), 200);

    assert.equal(await status(undefined), 401);
    assert.equal(await status(signToken(claims, 'some-other-secret')), 401);
    assert.equal(await status(signToken({ ...claims, exp: now - 1 }, server.jwtSecret)), 401);
  });

  test('changing the password replaces the old one', async () => {
    const user = await newUser();
    const change = (currentPassword) =>
      api('PATCH', '/auth/password', {
        token: user.token,
        body: { currentPassword, newPassword: 'brand-new-pass' },
      });
    const login = async (password) =>
      (await api('POST', '/auth/login', { body: { email: user.email, password } })).status;

    assert.equal((await change('wrong-password')).status, 403);
    assert.equal((await change(PASSWORD)).status, 200);
    assert.equal(await login(PASSWORD), 401);
    assert.equal(await login('brand-new-pass'), 200);
  });

  test('a wrong password in Settings is refused without a sign-out reply', async () => {
    const { token } = await newUser();
    for (const [method, path, body] of [
      ['PATCH', '/auth/password', { currentPassword: 'wrong', newPassword: 'brand-new-pass' }],
      ['POST', '/auth/recovery-key/regenerate', { password: 'wrong' }],
      ['DELETE', '/auth/account', { password: 'wrong' }],
    ]) {
      // The app signs the user out on any 401.
      assert.equal((await api(method, path, { token, body })).status, 403, path);
    }
    assert.equal((await api('GET', '/auth/verify', { token })).status, 200);
  });

  test('changing the password ends other logins but not this one', async () => {
    const user = await newUser();
    const other = await api('POST', '/auth/login', {
      body: { email: user.email, password: PASSWORD },
    });
    const status = async (token) => (await api('GET', '/notes', { token })).status;
    assert.equal(await status(other.body.token), 200);

    const change = await api('PATCH', '/auth/password', {
      token: user.token,
      body: { currentPassword: PASSWORD, newPassword: 'brand-new-pass' },
    });
    assert.equal(await status(change.body.token), 200);
    assert.equal(await status(user.token), 401);
    assert.equal(await status(other.body.token), 401);
  });

  test('logins issued before login versions existed keep working', async () => {
    const user = await newUser();
    const now = Math.floor(Date.now() / 1000);
    const old = signToken(
      { userId: user.user.id, email: user.email, iat: now, exp: now + 3600 },
      server.jwtSecret
    );
    assert.equal((await api('GET', '/notes', { token: old })).status, 200);
  });

  test('a deleted account cannot keep using its login', async () => {
    const { token } = await newUser();
    const res = await api('DELETE', '/auth/account', { token, body: { password: PASSWORD } });
    assert.equal(res.status, 200);
    assert.equal((await api('GET', '/notes', { token })).status, 401);
  });

  test('a recovery key resets the password once', async () => {
    const user = await newUser();
    const reset = () =>
      api('POST', '/auth/reset-with-recovery-key', {
        body: { email: user.email, recoveryKey: user.recoveryKey, newPassword: 'recovered-pass' },
      });
    assert.equal((await reset()).status, 200);
    assert.equal((await api('GET', '/notes', { token: user.token })).status, 401);
    const login = await api('POST', '/auth/login', {
      body: { email: user.email, password: 'recovered-pass' },
    });
    assert.equal(login.status, 200);
    assert.equal((await reset()).status, 401);
  });

  test('repeated login attempts are blocked', async () => {
    const statuses = [];
    for (let i = 0; i < 16; i++) {
      const res = await api('POST', '/auth/login', {
        ip: '192.0.2.1',
        body: { email: 'nobody@example.com', password: 'guess' },
      });
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [...Array(15).fill(401), 429]);
  });
});

describe('Google sign-in', () => {
  const google = (claims, options) =>
    api('POST', '/auth/google', { body: { credential: server.googleCredential(claims, options) } });
  const person = (domain = 'gmail.com') => {
    const id = `g${++counter}`;
    return { sub: id, email: `${id}@${domain}` };
  };

  test('creates an account once, then signs in to the same one', async () => {
    const me = person();
    const first = await google(me);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assert.equal(first.body.user.email, me.email);
    assert.equal(first.body.user.hasPassword, false);
    await newNote(first.body.token);

    // Google can change an address; the account follows the Google ID.
    const again = await google({ ...me, email: `new-${me.email}` });
    assert.equal(again.status, 200);
    assert.equal(again.body.user.id, first.body.user.id);
    const verify = await api('GET', '/auth/verify', { token: again.body.token });
    assert.equal(verify.body.user.hasPassword, false);
  });

  test('refuses forged, expired, unverified and other-app credentials', async () => {
    const me = person();
    const now = Math.floor(Date.now() / 1000);
    for (const [why, claims, options] of [
      ['forged', {}, { forged: true }],
      ['unsigned', {}, { header: { alg: 'none' } }],
      ['expired', { exp: now - 3600 }],
      ['other app', { aud: 'someone-else.apps.googleusercontent.com' }],
      ['other issuer', { iss: 'https://evil.example' }],
      ['unverified email', { email_verified: false }],
    ]) {
      assert.equal((await google({ ...me, ...claims }, options)).status, 401, why);
    }
    assert.equal((await api('POST', '/auth/google', { body: { credential: 'junk' } })).status, 401);
    assert.equal((await google(me)).status, 201);
  });

  test('links an existing Gmail account and keeps its password', async () => {
    const me = person();
    const existing = await api('POST', '/auth/register', {
      body: { email: me.email, password: PASSWORD },
    });
    const linked = await google(me);
    assert.equal(linked.status, 200);
    assert.equal(linked.body.user.id, existing.body.user.id);
    assert.equal(linked.body.user.hasPassword, true);
    const login = await api('POST', '/auth/login', {
      body: { email: me.email, password: PASSWORD },
    });
    assert.equal(login.status, 200);
    // A different Google account with the same address does not get in.
    assert.equal((await google({ ...me, sub: 'someone-else' })).status, 409);
  });

  test('does not take over an account whose mailbox Google does not run', async () => {
    const me = person('example.com');
    await api('POST', '/auth/register', { body: { email: me.email, password: PASSWORD } });
    assert.equal((await google(me)).status, 409);
  });

  test('a Google-only account has no password to log in with', async () => {
    const me = person();
    await google(me);
    for (const password of ['', 'anything']) {
      const res = await api('POST', '/auth/login', { body: { email: me.email, password } });
      assert.ok([400, 401].includes(res.status), `status ${res.status}`);
    }
  });

  test('deleting a Google-only account needs a fresh sign-in by its owner', async () => {
    const me = person();
    const { token } = (await google(me)).body;
    const remove = async (body) => (await api('DELETE', '/auth/account', { token, body })).status;
    const old = Math.floor(Date.now() / 1000) - 600;

    assert.equal(await remove({ password: '' }), 403);
    assert.equal(await remove({ googleCredential: server.googleCredential(person()) }), 403);
    assert.equal(await remove({ googleCredential: server.googleCredential({ ...me, iat: old }) }), 403);
    assert.equal(await remove({ googleCredential: server.googleCredential(me) }), 200);
    assert.equal((await api('GET', '/notes', { token })).status, 401);
  });

  test('password sign-up is off unless it is turned on', async () => {
    const main = server;
    server = await startServer({ passwordSignup: false });
    try {
      const res = await api('POST', '/auth/register', {
        body: { email: 'unproven@example.com', password: PASSWORD },
      });
      assert.equal(res.status, 403);
      assert.equal((await google(person())).status, 201);
    } finally {
      await server.stop();
      server = main;
    }
  });
});

describe('saving notes', () => {
  test('a note and its checklist are saved and can be edited', async () => {
    const { token } = await newUser();
    const note = await newNote(token, {
      title: 'Groceries 🛒',
      content: '# Today\nదినచర్య',
      checklistItems: [{ text: 'Milk', completed: true }, { text: 'Rice' }],
    });
    const read = async () => (await api('GET', `/notes/${note.id}`, { token })).body;

    let saved = await read();
    assert.equal(saved.title, 'Groceries 🛒');
    assert.equal(saved.content, '# Today\nదినచర్య');
    assert.deepEqual(
      saved.checklistItems.map((c) => [c.text, Boolean(c.completed)]),
      [['Milk', true], ['Rice', false]]
    );

    const edit = await api('PATCH', `/notes/${note.id}`, { token, body: { content: 'edited' } });
    assert.equal(edit.status, 200);
    saved = await read();
    assert.equal(saved.content, 'edited');
    assert.equal(saved.title, 'Groceries 🛒');
    assert.equal(saved.checklistItems.length, 2);
  });

  test('a large note comes back complete, then can shrink again', async () => {
    const { token } = await newUser();
    const large = 'నోట్ line of text\n'.repeat(25_000);
    const note = await newNote(token, { content: large });
    const content = async () => (await api('GET', `/notes/${note.id}`, { token })).body.content;

    assert.ok((await content()) === large, 'large note changed when saved');
    const bigger = `${large}the end`;
    await api('PATCH', `/notes/${note.id}`, { token, body: { content: bigger } });
    assert.ok((await content()) === bigger, 'large note changed when edited');
    await api('PATCH', `/notes/${note.id}`, { token, body: { content: 'small' } });
    assert.equal(await content(), 'small');
  });

  test('a note over the 2 MB limit is refused and the saved text is kept', async () => {
    const { token } = await newUser();
    const note = await newNote(token);
    const res = await api('PATCH', `/notes/${note.id}`, {
      token,
      body: { content: 'x'.repeat(2 * 1024 * 1024 + 1) },
    });
    assert.equal(res.status, 413);
    const saved = await api('GET', `/notes/${note.id}`, { token });
    assert.equal(saved.body.content, 'private text');
  });

  test('lists, search and backup work past 100 notes', async () => {
    const { token } = await newUser();
    const folder = await api('POST', '/folders', { token, body: { name: 'Many' } });
    for (let i = 0; i < 105; i += 15) {
      await Promise.all(
        Array.from({ length: 15 }, (_, n) =>
          newNote(token, {
            title: `Busy ${i + n}`,
            noteDate: '2030-05-05T10:00:00.000Z',
            folderId: folder.body.id,
            checklistItems: [{ text: `item ${i + n}`, completed: false }],
          })
        )
      );
    }
    for (const query of ['limit=150', 'limit=150&search=busy', 'limit=150&month=2030-05']) {
      const list = await api('GET', `/notes?${query}`, { token });
      assert.equal(list.status, 200, query);
      assert.equal(list.body.length, 105, query);
      for (const note of list.body) {
        assert.equal(note.checklistItems[0].text, note.title.replace('Busy', 'item'));
        assert.equal(note.folder.name, 'Many');
      }
    }
    const backup = await api('GET', '/auth/export', { token });
    assert.equal(backup.status, 200);
    assert.equal(backup.body.notes.length, 105);
  });

  test('an outdated note edit is refused and the newer text is returned', async () => {
    const { token } = await newUser();
    const note = await newNote(token, { content: 'start' });
    const patch = (body) => api('PATCH', `/notes/${note.id}`, { token, body });
    const phone = await patch({ content: 'from phone', baseUpdatedAt: note.updatedAt });
    assert.equal(phone.status, 200);

    const stale = await patch({ content: 'from laptop', baseUpdatedAt: note.updatedAt });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.current.content, 'from phone');
    assert.equal(stale.body.current.updatedAt, phone.body.updatedAt);

    const kept = await patch({
      content: 'from laptop',
      baseUpdatedAt: phone.body.updatedAt,
      keepOverwritten: true,
    });
    assert.equal(kept.status, 200);
    const { body } = await api('GET', `/notes/${note.id}/versions`, { token });
    assert.equal(body.versions[0].content, 'from phone');

    // Pages opened before this check existed send no version.
    assert.equal((await patch({ content: 'older page' })).status, 200);
  });

  test('overwritten text too large for history becomes its own note', async () => {
    const { token } = await newUser();
    const big = 'x'.repeat(150_000);
    const note = await newNote(token, { title: 'Big', content: big });
    const res = await api('PATCH', `/notes/${note.id}`, {
      token,
      body: { content: 'small', baseUpdatedAt: note.updatedAt, keepOverwritten: true },
    });
    assert.equal(res.status, 200);
    const list = await api('GET', '/notes', { token });
    const copy = list.body.find((n) => n.title === 'Big (from another device)');
    const full = await api('GET', `/notes/${copy.id}`, { token });
    assert.equal(full.body.content, big);
  });

  test("search does not reveal a locked note's checklist", async () => {
    const { token } = await newUser();
    const checklistItems = [{ text: 'findme', completed: false }];
    await newNote(token, { content: '<!--DAILY_NOTES_ENCRYPTED_V1-->\n{}', checklistItems });
    const open = await newNote(token, { checklistItems });
    const res = await api('GET', '/notes?search=findme', { token });
    assert.deepEqual(res.body.map((n) => n.id), [open.id]);
  });

  test('tool data is not overwritten by an outdated copy', async () => {
    const { token } = await newUser();
    const put = (data, baseUpdatedAt) =>
      api('PUT', '/workspace/kanban', { token, body: { data, baseUpdatedAt } });
    const first = await put([{ id: 'a' }], null);
    assert.equal(first.status, 200);
    const clash = await put([{ id: 'b' }], null);
    assert.equal(clash.status, 409);
    assert.deepEqual(clash.body.current.data, [{ id: 'a' }]);
    const second = await put([{ id: 'a' }, { id: 'b' }], first.body.updatedAt);
    assert.equal(second.status, 200);
    assert.ok(second.body.updatedAt > first.body.updatedAt);
    assert.equal((await put([], first.body.updatedAt)).status, 409);
    assert.equal((await put([{ id: 'old page' }])).status, 200);
    assert.equal((await put('x'.repeat(1_000_000))).status, 200);
    assert.equal((await put('x'.repeat(1_600_000))).status, 413);
  });

  test("today and months follow the user's own clock", async () => {
    const { token } = await newUser();
    // 1 March 2030 in India runs from 18:30 UTC the evening before.
    const early = await newNote(token, { title: '2 AM', noteDate: '2030-02-28T20:30:00.000Z' });
    await newNote(token, { title: 'next day', noteDate: '2030-03-01T19:00:00.000Z' });
    const day = 'from=2030-02-28T18:30:00.000Z&to=2030-03-01T18:30:00.000Z';
    const ids = async (query) =>
      (await api('GET', `/notes?${query}`, { token })).body.map((n) => n.id);
    assert.deepEqual(await ids(`view=today&${day}`), [early.id]);
    assert.deepEqual(await ids(`date=2030-03-01&${day}`), [early.id]);
    assert.equal((await api('GET', `/notes/stats?${day}`, { token })).body.today, 1);
    const month = 'month=2030-03&from=2030-02-28T18:30:00.000Z&to=2030-03-31T18:30:00.000Z';
    assert.equal((await ids(month)).length, 2);
    assert.equal((await ids('month=2030-03')).length, 1); // older pages send no times
    assert.equal((await api('GET', '/notes?view=today&from=x&to=y', { token })).status, 200);
  });

  test('pages of a long list neither repeat nor skip notes', async () => {
    const { token } = await newUser();
    for (let i = 0; i < 25; i++) await newNote(token, { title: 'Same title' });
    const ids = [];
    for (const page of [1, 2, 3, 4]) {
      const res = await api('GET', `/notes?sort=title&limit=10&page=${page}`, { token });
      ids.push(...res.body.map((n) => n.id));
    }
    assert.equal(ids.length, 25);
    assert.deepEqual(ids, [...new Set(ids)].sort((a, b) => b - a));
  });

  test('a restored note keeps its times and stays archived or in Trash', async () => {
    const { token } = await newUser();
    const times = { createdAt: '2024-01-02T03:04:05.678Z', updatedAt: '2024-02-02T00:00:00.000Z' };
    const archived = await newNote(token, { ...times, isArchived: true });
    const trashed = await newNote(token, { isTrashed: true, createdAt: '2999-01-01T00:00:00Z' });
    assert.equal(archived.createdAt, times.createdAt);
    assert.equal(archived.updatedAt, times.updatedAt);
    assert.ok(archived.isArchived);
    assert.ok(trashed.isTrashed && trashed.trashedAt);
    assert.ok(trashed.createdAt < '2999');
    assert.equal((await api('GET', '/notes', { token })).body.length, 0);
  });

  test('a file from a backup goes back to its old address, but only its owner\'s', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const upload = async (token, text, headers = {}) => {
      const res = await fetch(`${server.baseUrl}/files/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`, 'Content-Type': 'text/plain',
          'X-Filename': 'a.txt', 'X-Category': 'work', ...headers,
        },
        body: text,
      });
      assert.equal(res.status, 201);
      return res.json();
    };
    const pathOf = (f) => f.publicUrl.split('/uploads/file/')[1];
    const read = (path) =>
      fetch(`${server.baseUrl}/uploads/file/${path}`, { headers: { Authorization: `Bearer ${a.token}` } });
    const old = await upload(a.token, 'first');
    const path = pathOf(old);
    const back = { 'X-Restore-Path': path, 'X-Created-At': '2025-01-02T03:04:05.000Z' };

    // Still there: the saved file is never replaced.
    assert.notEqual(pathOf(await upload(a.token, 'other', back)), path);
    assert.equal(await (await read(path)).text(), 'first');

    assert.equal((await api('DELETE', `/files/${old.id}`, { token: a.token })).status, 200);
    assert.equal((await read(path)).status, 404);
    // Someone else cannot take the address.
    assert.match(pathOf(await upload(b.token, 'stolen', back)), new RegExp(`^${b.user.id}/`));
    assert.equal((await read(path)).status, 404);

    const restored = await upload(a.token, 'first', back);
    assert.equal(pathOf(restored), path);
    assert.equal(restored.createdAt, back['X-Created-At']);
    assert.equal(await (await read(path)).text(), 'first');

    for (const bad of [`${a.user.id}/../x`, `${a.user.id}/a/b`, `${a.user.id}/`]) {
      const res = await upload(a.token, 'x', { 'X-Restore-Path': bad, 'X-Created-At': '2999-01-01' });
      assert.match(pathOf(res), /^\d+\/\d{13}-[a-f0-9]+-a\.txt$/);
      assert.ok(Date.parse(res.createdAt) <= Date.now());
    }
  });

  test('an uploaded file opens only for its owner or with a link that still works', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const upload = async (user) => {
      const res = await fetch(`${server.baseUrl}/files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'text/plain', 'X-Filename': 'a.txt' },
        body: `secret of ${user.user.id}`,
      });
      return res.json();
    };
    const [mine, other, theirs] = [await upload(a), await upload(a), await upload(b)];
    const pathOf = (f) => f.publicUrl.split('/uploads/file/')[1];
    const get = (url, token) =>
      fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const status = async (url, token) => (await get(url, token)).status;

    // The saved address alone opens nothing, except for the owner.
    const refused = await get(mine.publicUrl);
    assert.equal(refused.status, 403);
    assert.ok(!(await refused.text()).includes('secret'));
    assert.equal(await status(mine.publicUrl, b.token), 403);
    assert.equal(await status(mine.publicUrl, a.token), 200);

    for (const url of [mine.viewUrl, mine.sendUrl]) {
      const res = await get(url);
      assert.equal(await res.text(), `secret of ${a.user.id}`);
      assert.match(res.headers.get('cache-control'), /private/);
    }
    assert.equal(await status(`${mine.viewUrl}&download=1`), 200);

    // A link is for one file and one time only.
    const k = new URL(mine.viewUrl).searchParams.get('k');
    const [seconds, signature] = k.split('.');
    assert.equal(await status(`${other.publicUrl}?k=${k}`), 403);
    for (const bad of [`${Number(seconds) + 1}.${signature}`, `1.${signature}`, `${seconds}.`, 'x', `${k}x`]) {
      assert.equal(await status(`${mine.publicUrl}?k=${bad}`), 403, bad);
    }
    const sign = (time) => createHmac('sha256', server.jwtSecret)
      .update(`file:${pathOf(mine)}:${time}`).digest('base64url');
    const past = String(Math.floor(Date.now() / 1000) - 5);
    assert.equal(await status(`${mine.publicUrl}?k=${past}.${sign(past)}`), 403);
    assert.equal(await status(`${mine.publicUrl}?k=${seconds}.${sign(seconds)}`), 200);

    // Links are only given out for your own files.
    const asked = await api('POST', '/files/links', {
      token: a.token, body: { paths: [pathOf(mine), pathOf(theirs), '../x', 5] },
    });
    assert.deepEqual(Object.keys(asked.body.links), [pathOf(mine)]);
    assert.equal(await status(asked.body.links[pathOf(mine)]), 200);
    assert.equal((await api('POST', '/files/links', { body: { paths: [pathOf(mine)] } })).status, 401);

    // A shared note opens the files in it that belong to the person sharing.
    const note = await newNote(a.token, {
      content: `![x](${mine.publicUrl}) [y](${mine.publicUrl}?download=1) [z](${theirs.publicUrl})`,
    });
    const linksIn = (text) => [...text.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]);
    const open = await share(a.token, note.id);
    const [x, y, z] = linksIn((await api('GET', `/public/share/${open.token}`)).body.note.content);
    assert.equal(await status(x), 200);
    assert.match((await get(y)).headers.get('content-disposition'), /attachment/);
    assert.equal(z, theirs.publicUrl);
    const locked = await share(a.token, note.id, { password: 'open-sesame', regenerate: true });
    const unlocked = await api('POST', `/public/share/${locked.token}/unlock`, { body: { password: 'open-sesame' } });
    assert.equal(await status(linksIn(unlocked.body.note.content)[0]), 200);
    const saved = (await api('GET', `/notes/${note.id}`, { token: a.token })).body.content;
    assert.ok(!saved.includes('?k='));
  });

  test('trash, restore and permanent delete', async () => {
    const { token } = await newUser();
    const note = await newNote(token);
    const listed = async (query = '') =>
      (await api('GET', `/notes${query}`, { token })).body.map((n) => n.id);

    await api('POST', `/notes/${note.id}/trash`, { token });
    assert.deepEqual(await listed(), []);
    assert.deepEqual(await listed('?view=trash'), [note.id]);

    await api('POST', `/notes/${note.id}/restore`, { token });
    assert.deepEqual(await listed(), [note.id]);

    assert.equal((await api('DELETE', `/notes/${note.id}`, { token })).status, 204);
    assert.equal((await api('GET', `/notes/${note.id}`, { token })).status, 404);
  });

  test('an earlier version can be restored', async () => {
    const { token } = await newUser();
    const note = await newNote(token, { content: 'first draft' });
    const version = await api('POST', `/notes/${note.id}/versions`, { token, body: {} });
    assert.equal(version.status, 201);
    await api('PATCH', `/notes/${note.id}`, { token, body: { content: 'second draft' } });

    const restored = await api('POST', `/notes/${note.id}/versions/${version.body.id}/restore`, {
      token,
    });
    assert.equal(restored.status, 200);
    const saved = await api('GET', `/notes/${note.id}`, { token });
    assert.equal(saved.body.content, 'first draft');
  });

  test('locking a note removes its readable history', async () => {
    const { token } = await newUser();
    const locked = (n) => `<!--DAILY_NOTES_ENCRYPTED_V1-->\n{"ct":"${n}"}`;
    const note = await newNote(token, { content: 'my secret diary' });
    const other = await newNote(token, { content: 'unrelated' });
    for (const id of [note.id, other.id]) {
      await api('POST', `/notes/${id}/versions`, { token, body: {} });
    }
    const save = (content) => api('PATCH', `/notes/${note.id}`, { token, body: { content } });
    const versions = async (id) =>
      (await api('GET', `/notes/${id}/versions`, { token })).body.versions.map((v) => v.content);

    await save(locked(1));
    assert.deepEqual(await versions(note.id), []);
    assert.deepEqual(await versions(other.id), ['unrelated']);

    // Locked versions are safe to keep.
    await save(locked(2));
    assert.deepEqual(await versions(note.id), [locked(1)]);
  });

  test("another user cannot see, change, delete or share someone's note", async () => {
    const owner = await newUser();
    const other = await newUser();
    const note = await newNote(owner.token);
    const { token } = other;

    assert.deepEqual((await api('GET', '/notes', { token })).body, []);
    for (const [method, path, body] of [
      ['GET', `/notes/${note.id}`],
      ['PATCH', `/notes/${note.id}`, { content: 'hacked' }],
      ['DELETE', `/notes/${note.id}`],
      ['POST', `/notes/${note.id}/trash`],
      ['POST', `/notes/${note.id}/duplicate`],
      ['GET', `/notes/${note.id}/versions`],
      ['GET', `/notes/${note.id}/share`],
      ['POST', `/notes/${note.id}/share`, {}],
    ]) {
      assert.equal((await api(method, path, { token, body })).status, 404, `${method} ${path}`);
    }
    const saved = await api('GET', `/notes/${note.id}`, { token: owner.token });
    assert.equal(saved.body.content, 'private text');
  });

  test("a note cannot point at another user's stored file", async () => {
    const owner = await newUser();
    const other = await newUser();
    const secret = 'owner only '.repeat(10_000);
    const note = await newNote(owner.token, { content: secret });
    const pointer = `<!--DAILY_NOTES_CHUNKED:1:R2:notes/${owner.user.id}/${note.id}.txt-->`;
    const fake = await newNote(other.token, { content: pointer });
    const link = await share(other.token, fake.id);

    const replies = [
      fake,
      (await api('GET', `/notes/${fake.id}`, { token: other.token })).body,
      (await api('GET', '/auth/export', { token: other.token })).body,
      (await api('GET', `/public/share/${link.token}`)).body,
    ];
    for (const reply of replies) {
      assert.ok(!JSON.stringify(reply).includes('owner only'), "another user's note was returned");
    }

    // Large notes must still be complete everywhere their owner reads them.
    const exported = await api('GET', '/auth/export', { token: owner.token });
    assert.ok(exported.body.notes[0].content === secret, 'large note missing from export');
    const ownLink = await share(owner.token, note.id);
    const shared = await api('GET', `/public/share/${ownLink.token}`);
    assert.ok(shared.body.note.content === secret, 'large note missing from share link');
  });
});

describe('share links', () => {
  test('anyone with the link can read the note, without owner details', async () => {
    const owner = await newUser();
    const note = await newNote(owner.token);
    const link = await share(owner.token, note.id);
    const res = await api('GET', `/public/share/${link.token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.note.content, 'private text');
    assert.ok(!('userId' in res.body.note));
    assert.ok(!JSON.stringify(res.body).includes(owner.email));
  });

  test('a password-protected link hides the note until unlocked', async () => {
    const { token } = await newUser();
    const note = await newNote(token);
    const link = await share(token, note.id, { password: 'open-sesame' });
    const unlock = (password) =>
      api('POST', `/public/share/${link.token}/unlock`, { body: { password } });

    const locked = await api('GET', `/public/share/${link.token}`);
    assert.equal(locked.body.requiresPassword, true);
    assert.ok(!JSON.stringify(locked.body).includes('private text'));

    const wrong = await unlock('wrong');
    assert.equal(wrong.status, 401);
    assert.ok(!JSON.stringify(wrong.body).includes('private text'));

    const right = await unlock('open-sesame');
    assert.equal(right.status, 200);
    assert.equal(right.body.note.content, 'private text');
  });

  test('password guessing on a link is blocked', async () => {
    const { token } = await newUser();
    const note = await newNote(token);
    const link = await share(token, note.id, { password: 'open-sesame' });
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      const res = await api('POST', `/public/share/${link.token}/unlock`, {
        ip: '192.0.2.2',
        body: { password: 'guess' },
      });
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [...Array(10).fill(401), 429]);
  });

  test('turned-off, replaced and trashed links stop working', async () => {
    const { token } = await newUser();
    const note = await newNote(token);
    const open = async (link) => (await api('GET', `/public/share/${link.token}`)).status;

    const first = await share(token, note.id);
    const second = await share(token, note.id, { regenerate: true });
    assert.equal(await open(first), 404);
    assert.equal(await open(second), 200);

    await api('POST', `/notes/${note.id}/trash`, { token });
    assert.equal(await open(second), 404);
    await api('POST', `/notes/${note.id}/restore`, { token });
    assert.equal(await open(second), 200);

    await api('DELETE', `/notes/${note.id}/share`, { token });
    assert.equal(await open(second), 404);
  });

  test('an expired link stops working, with or without a password', async () => {
    const { token } = await newUser();
    const note = await newNote(token);
    const link = await share(token, note.id, { expiresInDays: 1, password: 'open-sesame' });
    const open = () => api('GET', `/public/share/${link.token}`);
    assert.equal((await open()).status, 200);

    await server.sql(
      `UPDATE "NoteShare" SET "expiresAt" = '2020-01-01T00:00:00.000Z' WHERE "noteId" = ${Number(note.id)}`
    );
    assert.equal((await open()).status, 410);
    const unlock = await api('POST', `/public/share/${link.token}/unlock`, {
      body: { password: 'open-sesame' },
    });
    assert.equal(unlock.status, 410);
  });
});

describe('reminder notifications', () => {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  const turnOn = (token, device, extra = {}) =>
    api('POST', '/push/device', { token, body: { ...device.subscription, ...extra } });
  async function remind(token, noteId, remindAt, message = 'Take the call') {
    const res = await api('POST', '/reminders', { token, body: { noteId, remindAt, message } });
    assert.equal(res.status, 201);
    return res.body;
  }

  test('a due reminder reaches every device once, and nobody else', async () => {
    const me = await newUser();
    const other = await newUser();
    const [phone, laptop, theirs] = [server.newDevice(), server.newDevice(), server.newDevice()];
    assert.equal((await turnOn(me.token, phone, { sayHello: true })).status, 200);
    assert.equal((await turnOn(me.token, laptop)).status, 200);
    assert.equal((await turnOn(other.token, theirs)).status, 200);
    assert.deepEqual(phone.messages().map((m) => m.title), ['Reminders are on']);

    const note = await newNote(me.token, { title: 'நாளை 📞 call' });
    const due = await remind(me.token, note.id, ago(1));
    await remind(me.token, note.id, ago(-30), 'Later');
    await remind(me.token, note.id, ago(180), 'Long past');
    await server.everyMinute();
    await server.everyMinute();

    const expected = {
      title: 'நாளை 📞 call', body: 'Take the call', tag: `reminder-${due.id}`, noteId: note.id,
    };
    assert.deepEqual(phone.messages().slice(1), [expected]);
    assert.deepEqual(laptop.messages(), [expected]);
    assert.deepEqual(theirs.messages(), []);
  });

  test('moving a reminder sends it again; dismissed and trashed ones stay quiet', async () => {
    const { token } = await newUser();
    const device = server.newDevice();
    await turnOn(token, device);
    const [a, b, c] = [await newNote(token), await newNote(token), await newNote(token)];
    const moved = await remind(token, a.id, ago(5), 'Moved');
    const dismissed = await remind(token, b.id, ago(1), 'Dismissed');
    await remind(token, c.id, ago(1), 'Trashed');
    await api('POST', `/reminders/${dismissed.id}/acknowledge`, { token });
    assert.equal((await api('POST', `/notes/${c.id}/trash`, { token })).status, 200);
    await server.everyMinute();
    await api('PATCH', `/reminders/${moved.id}`, { token, body: { remindAt: ago(1) } });
    await server.everyMinute();
    assert.deepEqual(device.messages().map((m) => m.body), ['Moved', 'Moved']);
  });

  test('a busy push service is tried again, and a removed device is forgotten', async () => {
    const { token } = await newUser();
    const device = server.newDevice();
    await turnOn(token, device);
    const note = await newNote(token);
    await remind(token, note.id, ago(1), 'First');
    device.answerWith(503);
    await server.everyMinute();
    device.answerWith(410);
    await server.everyMinute();
    assert.equal(device.messages().length, 2);
    device.answerWith(201);
    await remind(token, note.id, ago(1), 'Second');
    await server.everyMinute();
    assert.equal(device.messages().length, 2);
  });

  test('turning off, a new password or a new person on the device stops notifications', async () => {
    const [off, changed, shared, next] = [await newUser(), await newUser(), await newUser(), await newUser()];
    const [d1, d2, d3] = [server.newDevice(), server.newDevice(), server.newDevice()];
    await turnOn(off.token, d1);
    await turnOn(changed.token, d2);
    await turnOn(shared.token, d3);
    const endpoint = d1.subscription.endpoint;
    await api('DELETE', '/push/device', { token: next.token, body: { endpoint } }); // not theirs
    for (const [user, text] of [[off, 'one'], [changed, 'one'], [shared, 'one']]) {
      await remind(user.token, (await newNote(user.token)).id, ago(1), text);
    }
    await server.everyMinute();
    for (const d of [d1, d2, d3]) assert.equal(d.messages().length, 1);

    const notes = await Promise.all([off, changed, shared].map((u) => newNote(u.token)));
    await Promise.all([off, changed, shared].map((u, i) => remind(u.token, notes[i].id, ago(1), 'two')));
    assert.equal((await api('DELETE', '/push/device', { token: off.token, body: { endpoint } })).status, 204);
    const pw = await api('PATCH', '/auth/password', {
      token: changed.token, body: { currentPassword: PASSWORD, newPassword: 'another-horse-2' },
    });
    assert.equal(pw.status, 200, JSON.stringify(pw.body));
    await turnOn(next.token, d3);
    await server.everyMinute();
    for (const d of [d1, d2, d3]) assert.equal(d.messages().length, 1);
  });

  test('a repeating reminder arrives each time until it is deleted', async () => {
    const { token } = await newUser();
    const device = server.newDevice();
    await turnOn(token, device);
    const note = await newNote(token);
    const day = 24 * 60;
    const at = (iso) => new Date(iso).getTime();
    const list = async () => (await api('GET', '/reminders', { token })).body;
    const make = (body) => api('POST', '/reminders', { token, body: { noteId: note.id, ...body } });

    assert.equal((await make({ remindAt: ago(-5), repeat: 'hourly', timeZone: 'UTC' })).status, 400);
    assert.equal((await make({ remindAt: ago(-5), repeat: 'daily', timeZone: 'Mars/Base' })).status, 400);
    assert.equal((await make({ remindAt: 'soon' })).status, 400);

    const first = ago(day + 1).replace(/\.\d+Z$/, '.000Z');
    const made = await make({ remindAt: first, repeat: 'daily', timeZone: 'Asia/Kolkata', message: 'Pill' });
    assert.equal(made.status, 201);
    const { id } = made.body;
    assert.equal(at(made.body.remindAt), at(first) + 2 * day * 60_000); // times gone by are skipped

    // Yesterday's time went by without being dismissed, and today's is a minute ago.
    const goBack = () => server.sql(
      `UPDATE "Reminder" SET "remindAt" = '${first}', "nextAt" = '${ago(1)}',
       "notifiedAt" = '${first}' WHERE "id" = ${Number(id)}`
    );
    await goBack();
    await server.everyMinute();
    await server.everyMinute();
    assert.deepEqual(device.messages().map((m) => m.body), ['Pill']);
    assert.equal(at((await list())[0].remindAt), at(first) + day * 60_000);

    // Dismissing moves it to tomorrow; doing so twice does not skip a day.
    for (let i = 0; i < 2; i++) await api('POST', `/reminders/${id}/acknowledge`, { token });
    const [next] = await list();
    assert.equal(at(next.remindAt), at(first) + 2 * day * 60_000);
    assert.equal(next.repeat, 'daily');

    await api('DELETE', `/reminders/${id}`, { token });
    await server.everyMinute();
    assert.equal(device.messages().length, 1);
  });

  test('only real push services are accepted', async () => {
    const { token } = await newUser();
    const { keys } = server.newDevice().subscription;
    const status = async (endpoint, k = keys) =>
      (await api('POST', '/push/device', { token, body: { endpoint, keys: k } })).status;
    assert.equal(await status('https://fcm.googleapis.com/fcm/send/abc'), 200);
    assert.equal(await status('https://web.push.apple.com/abc'), 200);
    for (const bad of [
      'https://example.com/x', 'https://fcm.googleapis.com.example.com/x',
      'https://evilpush.apple.com/x', 'http://fcm.googleapis.com/x', 'http://127.0.0.1:1/x', 'nonsense',
    ]) {
      assert.equal(await status(bad), 400, bad);
    }
    assert.equal(await status('https://fcm.googleapis.com/x', { p256dh: 'AAAA', auth: keys.auth }), 400);
    assert.equal((await api('POST', '/push/device', { body: { endpoint: 'x', keys } })).status, 401);
  });
});
