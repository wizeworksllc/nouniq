import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import pg from 'pg';
import { verifyPassword } from 'better-auth/crypto';
import { localAuth } from '../src/auth.ts';
import { localhostServer } from '../src/http.ts';
import { fixture, startChecklist } from '../scripts/fixture.ts';

test('Better Auth email sessions authenticate task access, persist salted hashes, and revoke on sign-out', async t => {
  const f = await fixture();
  t.after(async () => { await f.close(); });
  const origin = 'http://localhost:4311';
  const accounts = new pg.Pool({ connectionString: process.env.AUTH_DATABASE_URL, options: '-c search_path=auth' });
  const auth = localAuth(accounts, origin, randomBytes(32).toString('hex'));
  const server = localhostServer(auth, f.kernel, origin);
  const listening = once(server, 'listening');
  server.listen(4311, '127.0.0.1');
  await listening;
  t.after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await accounts.end();
  });

  const post = (path: string, body: object, cookie = '', source = origin) => fetch(origin + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', origin: source, cookie }, body: JSON.stringify(body)
  });
  const get = (path: string, cookie = '') => fetch(origin + path, { headers: { cookie } });
  const password = randomBytes(32).toString('base64url');
  const email = randomUUID() + '@example.test';
  const otherEmail = randomUUID() + '@example.test';
  const cookieOf = (r: Response) => r.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  const signup = (address: string) => post('/api/auth/sign-up/email', {email: address, password, name: 'Local test user', terms: true});
  const signupResponse = await signup(email);
  assert.equal(signupResponse.status, 200);
  const {user} = await signupResponse.json();
  const other = await signup(otherEmail);
  assert.equal(other.status, 200);
  const peerCookie = cookieOf(other);
  const peer = (await other.json()).user;
  const saved = await accounts.query(`SELECT password FROM account WHERE "providerId"='credential' AND "userId"=ANY($1)`, [[user.id, peer.id]]);
  assert.equal(saved.rowCount, 2);
  const hashes = saved.rows.map(row => row.password as string);
  assert.ok(hashes.every(hash => hash !== password));
  assert.ok(hashes[0] !== hashes[1], 'Equal inputs receive independent salts');
  for (const hash of hashes) assert.ok(await verifyPassword({hash, password}));
  await assert.rejects(f.app.query('SELECT password FROM auth.account'), /permission denied/);
  await assert.rejects(accounts.query('SELECT * FROM kernel.memberships'), /permission denied/);

  const queue = '/api/tenants/' + f.tenant + '/tasks';
  assert.equal((await get(queue)).status, 401);
  assert.equal((await post('/api/auth/sign-in/email', {email, password: randomUUID()})).status, 401);
  const login = await post('/api/auth/sign-in/email', {email, password});
  assert.equal(login.status, 200);
  assert.ok(login.headers.getSetCookie().some(v => /HttpOnly/i.test(v)));
  const cookie = cookieOf(login);
  assert.equal((await get(queue, cookie)).status, 403);
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,$2,'provider'),($1,$3,'provider')", [f.tenant,user.id,peer.id]);
  const run = await startChecklist(f, user.id);
  while (await f.kernel.advance(f.as('local-worker'))) {}
  assert.deepEqual((await (await get(queue, cookie)).json()).map((task: {run:string}) => task.run), [run]);
  assert.equal((await get('/api/tenants/' + randomUUID() + '/tasks', cookie)).status, 403);
  const complete = queue + '/' + run + '/verify/complete';
  assert.equal((await post(complete, {}, peerCookie)).status, 404);
  assert.equal((await post(complete, {}, cookie, 'http://localhost:4312')).status, 403);
  await f.owner.query('DELETE FROM kernel.memberships WHERE tenant=$1 AND actor=$2', [f.tenant, user.id]);
  assert.equal((await post(complete, {}, cookie)).status, 403);
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,$2,'provider')", [f.tenant, user.id]);
  assert.deepEqual(await (await post(complete, {}, cookie)).json(), {completed:true});
  const history = (await f.kernel.inspect(f.as('designer'), run)).history;
  assert.equal(history.at(-1)?.actor, user.id);
  assert.equal((await post('/api/auth/sign-out', {}, cookie)).status, 200);
  assert.equal((await get(queue, cookie)).status, 401);
});
