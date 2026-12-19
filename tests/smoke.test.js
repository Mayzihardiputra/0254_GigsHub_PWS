// Smoke test tanpa database sungguhan: dokumentasi, routing, validasi, dan JWT.
const assert = require('node:assert/strict');
const test = require('node:test');

process.env.NODE_ENV = 'development';
process.env.DB_DIALECT = 'postgres';
process.env.DB_USER = 'postgres';
process.env.DB_DATABASE = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';

// Ganti koneksi database dengan mock.
let databaseCalls = 0;
const dbPath = require.resolve('../config/db');
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true,
  exports: async () => { databaseCalls += 1; }
};

const app = require('../index');
const { modules } = require('../routes/api');
const token = require('../utils/token');
const authorize = require('../middleware/roleMiddleware');

let server;
let base;

test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise((resolve) => server.close(resolve)));

test('Swagger UI dan OpenAPI dapat diakses tanpa database', async () => {
  const docs = await fetch(`${base}/api-docs`);
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /SwaggerUIBundle/);

  const spec = await (await fetch(`${base}/openapi.json`)).json();
  assert.equal(spec.openapi, '3.0.3');
  assert.equal(spec.servers[0].url, '/api');
  assert.equal(databaseCalls, 0);
});

test('Setiap route terdokumentasi di OpenAPI dan sebaliknya', async () => {
  const spec = await (await fetch(`${base}/openapi.json`)).json();

  const actual = modules.flatMap(({ prefix, router }) => router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods).map((method) => (
      `${method} ${prefix}${layer.route.path.replace(/:(\w+)/g, '{$1}')}`
    ))));
  const documented = Object.entries(spec.paths)
    .flatMap(([path, ops]) => Object.keys(ops).map((method) => `${method} ${path}`));

  assert.deepEqual(documented.sort(), actual.sort());

  // Semua $ref harus menunjuk komponen yang ada.
  const checkRefs = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.$ref) {
      const [, , group, name] = node.$ref.split('/');
      assert.ok(spec.components[group][name], `Ref tidak ditemukan: ${node.$ref}`);
    }
    Object.values(node).forEach(checkRefs);
  };
  checkRefs(spec);
});

test('Endpoint terproteksi menolak request tanpa token (401)', async () => {
  const res = await fetch(`${base}/api/auth/me`);
  assert.equal(res.status, 401);
  assert.equal((await res.json()).message, 'Authorization token tidak ditemukan.');

  const bad = await fetch(`${base}/api/auth/me`, { headers: { Authorization: 'Bearer salah' } });
  assert.equal(bad.status, 401);
});

test('Validasi register dan login mengembalikan 422', async () => {
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.equal(login.status, 422);
  const fields = (await login.json()).errors.map((e) => e.field);
  assert.deepEqual(fields.sort(), ['email', 'password']);

  const register = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nama: 'Tes', email: 'bukan-email', password: '123', konfirmasi_password: '456', role: 'ADMIN'
    })
  });
  assert.equal(register.status, 422);
  const registerFields = (await register.json()).errors.map((e) => e.field).sort();
  assert.deepEqual(registerFields, ['email', 'konfirmasi_password', 'password', 'role']);
});

test('JSON rusak dan route tidak dikenal ditangani dengan benar', async () => {
  const broken = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email":'
  });
  assert.equal(broken.status, 400);

  const missing = await fetch(`${base}/api/tidak-ada`);
  assert.equal(missing.status, 404);
});

test('Access token dan refresh token tidak dapat saling dipertukarkan', () => {
  const user = { id_user: 7, role: 'ORGANIZER' };
  const access = token.signAccessToken(user);
  const refresh = token.signRefreshToken(user);

  assert.equal(token.verifyAccessToken(access).role, 'ORGANIZER');
  assert.equal(token.verifyRefreshToken(refresh).id_user, 7);
  assert.throws(() => token.verifyAccessToken(refresh));
  assert.throws(() => token.verifyRefreshToken(access));
  assert.notEqual(token.signRefreshToken(user), refresh, 'refresh token harus unik');
});

test('Middleware role menolak akses lintas peran (403)', () => {
  const run = (role) => {
    let status = null;
    let passed = false;
    const res = { status(code) { status = code; return this; }, json() { return this; } };
    authorize('ORGANIZER')({ user: role ? { id_user: 1, role } : undefined }, res, () => { passed = true; });
    return { status, passed };
  };

  assert.deepEqual(run('ORGANIZER'), { status: null, passed: true });
  assert.deepEqual(run('USER'), { status: 403, passed: false });
  assert.deepEqual(run(null), { status: 401, passed: false });
});
