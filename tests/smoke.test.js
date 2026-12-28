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
const db = require('../models');
const token = require('../utils/token');
const { parseJakartaDate } = require('../utils/date');
const { buildOrderCode, generateTicketCode } = require('../utils/orderCode');
const { understand } = require('../chatbot');
const { normalize } = require('../chatbot/text');
const { detectPeriod } = require('../chatbot/period');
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
      `${method} ${prefix}${layer.route.path.replace(/:(\w+)/g, '{$1}').replace(/\/$/, '')}`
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

test('Endpoint event menerapkan role dan validasi input', async () => {
  const send = (role, body) => fetch(`${base}/api/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.signAccessToken({ id_user: 1, role })}`
    },
    body: JSON.stringify(body)
  });

  assert.equal((await send('USER', {})).status, 403);

  const invalid = await send('ORGANIZER', { judul: 'Tes', tanggal_mulai: '2027-02-30' });
  assert.equal(invalid.status, 422);
  const fields = (await invalid.json()).errors.map((e) => e.field);
  assert.ok(!fields.includes('judul'));
  assert.ok(fields.includes('tanggal_mulai'), 'tanggal 30 Februari harus ditolak');
});

test('Tanggal tanpa zona waktu dianggap WIB', () => {
  const iso = (text) => parseJakartaDate(text).toISOString();
  assert.equal(iso('2027-05-01T18:00:00'), '2027-05-01T11:00:00.000Z');
  assert.equal(iso('2027-05-01 18:00'), '2027-05-01T11:00:00.000Z');
  assert.equal(iso('2027-05-01'), '2027-04-30T17:00:00.000Z');
  assert.equal(iso('2027-05-01T18:00:00Z'), '2027-05-01T18:00:00.000Z');
});

test('Status penjualan tiket mengikuti periode jual dan kuota', () => {
  const day = 24 * 60 * 60 * 1000;
  const status = (values) => db.TicketCategory.build({
    kuota: 10,
    terjual: 0,
    mulai_jual: new Date(Date.now() - day),
    akhir_jual: new Date(Date.now() + day),
    ...values
  }).status_penjualan;

  assert.equal(status({}), 'DIJUAL');
  assert.equal(status({ terjual: 10 }), 'HABIS');
  assert.equal(status({ mulai_jual: new Date(Date.now() + day / 2) }), 'BELUM_DIJUAL');
  assert.equal(status({ akhir_jual: new Date(Date.now() - day / 2) }), 'DITUTUP');
  assert.equal(status({ is_active: false }), 'DITUTUP');
});

test('Endpoint pesanan menerapkan role dan validasi input', async () => {
  const send = (method, path, role, body) => fetch(`${base}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.signAccessToken({ id_user: 1, role })}`
    },
    body: JSON.stringify(body)
  });

  assert.equal((await send('POST', '/orders', 'ORGANIZER', {})).status, 403);
  assert.equal((await send('PATCH', '/organizer/orders/check-in', 'USER', {})).status, 403);
  assert.equal((await send('PATCH', '/organizer/orders/check-in', 'ORGANIZER', {})).status, 422);

  const invalid = await send('POST', '/orders', 'USER', { jumlah_tiket: 0 });
  assert.equal(invalid.status, 422);
  const fields = (await invalid.json()).errors.map((e) => e.field);
  assert.deepEqual(fields.sort(), ['id_kategori_tiket', 'jumlah_tiket']);
});

test('Kode pesanan memakai tanggal WIB dan kode E-Ticket acak', () => {
  // 31 Desember 17.30 UTC sudah 1 Januari 00.30 WIB.
  assert.equal(buildOrderCode(15, new Date('2026-12-31T17:30:00Z')), 'GH-20270101-0015');
  assert.equal(buildOrderCode(12345, new Date('2027-01-01T00:00:00Z')), 'GH-20270101-12345');
  assert.match(generateTicketCode(), /^ETK-[0-9A-F]{12}$/);
  assert.notEqual(generateTicketCode(), generateTicketCode());
});

test('Harga pesanan dibaca sebagai angka, bukan teks', () => {
  const order = db.Order.build({ harga_satuan: '750000.00', total_harga: '1500000.50' });
  assert.equal(order.toJSON().harga_satuan, 750000);
  assert.equal(order.toJSON().total_harga, 1500000.5);
});

test('Nilai berupa array ditolak dengan 422, bukan error 500', async () => {
  const send = async (method, path, body) => (await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.signAccessToken({ id_user: 1, role: 'USER' })}`
    },
    body: body && JSON.stringify(body)
  })).status;

  assert.equal(await send('POST', '/orders', { id_kategori_tiket: [1], jumlah_tiket: 1 }), 422);
  assert.equal(await send('GET', '/orders?page=1&page=2'), 422);
  assert.equal(await send('POST', '/auth/login', { email: 'user@gigshub.id', password: ['Password123'] }), 422);
});

test('Endpoint ulasan menerapkan role dan validasi input', async () => {
  const send = (method, path, role, body) => fetch(`${base}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.signAccessToken({ id_user: 1, role })}`
    },
    body: body && JSON.stringify(body)
  });

  assert.equal((await send('POST', '/events/1/reviews', 'ORGANIZER', {})).status, 403);
  assert.equal((await send('GET', '/organizer/events/1/reviews', 'USER')).status, 403);
  assert.equal((await send('GET', '/reviews/me?rating=6', 'USER')).status, 422);

  const invalid = await send('POST', '/events/1/reviews', 'USER', { rating: 6, komentar: '   pendek   ' });
  assert.equal(invalid.status, 422);
  const fields = (await invalid.json()).errors.map((e) => e.field);
  assert.deepEqual(fields.sort(), ['komentar', 'rating']);
});

test('Halaman chatbot dapat dibuka dan endpoint-nya khusus User', async () => {
  const page = await fetch(`${base}/chatbot`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /html/);

  const send = (role, body) => fetch(`${base}/api/chatbot`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(role && { Authorization: `Bearer ${token.signAccessToken({ id_user: 1, role })}` })
    },
    body: JSON.stringify(body)
  });
  assert.equal((await send(null, { pesan: 'halo' })).status, 401);
  assert.equal((await send('ORGANIZER', { pesan: 'halo' })).status, 403);
  assert.equal((await send('USER', { pesan: '   ' })).status, 422);
  assert.equal((await send('USER', { pesan: 'a'.repeat(301) })).status, 422);
});

test('Chatbot memahami maksud, event, filter, dan salah ketik', () => {
  const event = (judul, genre, kota, artis = []) => ({
    judul,
    genre,
    kota,
    status: 'PUBLISHED',
    tanggal_selesai: new Date(Date.now() + 1000 * 60 * 60),
    lineups: artis.map((nama) => ({ nama_artis: nama }))
  });
  const events = [
    event('Jakarta Rock Night', 'Rock', 'Jakarta', ['Batu Karang']),
    event('Bandung Jazz Evening', 'Jazz', 'Bandung')
  ];
  const ask = (text) => understand(text, events);

  assert.equal(normalize('Brp harga E-Ticketnya??'), 'berapa harga eticket');

  const intents = {
    'Halo': 'sapaan',
    'siapa kamu?': 'sapaan',
    'apakah pesanan saya bisa dibatalkan?': 'batal',
    'halo, ada konser apa saja?': 'cari_event',
    'Bagaimana cara membatalkan pesanan saya?': 'batal',
    'cara bayar pesanan saya': 'cara_bayar',
    'saya mau beli tiket': 'cara_pesan',
    'tiketku sudah dibayar belum?': 'pesanan_saya',
    'jam berapa mulainya?': 'jadwal',
    'berapa harga tiketnya?': 'harga',
    'lokasinya di mana?': 'lokasi',
    'siapa bintang tamunya?': 'lineup',
    'gimana cara nulis ulasan': 'cara_ulasan',
    'asdf qwer': null
  };
  Object.entries(intents).forEach(([text, intent]) => assert.equal(ask(text).intent, intent, text));

  assert.equal(ask('harga tiket Jakarta Rock Night').event.judul, 'Jakarta Rock Night');
  assert.equal(ask('kapan rock night?').event.judul, 'Jakarta Rock Night');
  assert.equal(ask('kapan Batu Karang tampil?').artist.lineup.nama_artis, 'Batu Karang');

  const typo = ask('ada konsr jaz di bandug?');
  assert.deepEqual([typo.intent, typo.kota], ['cari_event', 'Bandung']);
  assert.deepEqual(ask('ada konser di Medan?').unknown, ['medan']);
});

test('Keterangan waktu chatbot dihitung dalam WIB', () => {
  // 31 Desember 18.00 UTC sudah 1 Januari 01.00 WIB (Jumat).
  const now = new Date('2026-12-31T18:00:00Z');
  const range = (text) => {
    const { start, end } = detectPeriod(text, now);
    return [start.toISOString(), end.toISOString()];
  };
  assert.deepEqual(range('hari ini'), ['2026-12-31T17:00:00.000Z', '2027-01-01T17:00:00.000Z']);
  assert.deepEqual(range('akhir pekan'), ['2027-01-01T17:00:00.000Z', '2027-01-03T17:00:00.000Z']);
  assert.deepEqual(range('bulan depan'), ['2027-01-31T17:00:00.000Z', '2027-02-28T17:00:00.000Z']);
  assert.equal(detectPeriod('konser rock', now), null);
});
