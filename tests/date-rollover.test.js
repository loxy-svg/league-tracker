// ------------------------------------------------------------
// tests/date-rollover.test.js — Otomatik testler
// Çalıştır:  npm test
// Kontrol edilenler:
//  - 7 Aralık'ta bugünün maçları 7 Aralık, 8 Aralık'ta 8 Aralık, 9'unda 9 Aralık
//  - Dünün maçları skorlarıyla "geçmiş" olarak duruyor, bugüne karışmıyor
//  - UTC'de ertesi güne sarkan maç doğru (Türkiye) gününe yerleşiyor
//  - Önbellek: canlı maç varken kısa, yokken uzun süre; API limiti korunuyor
//  - Tarih aralığı dışı istekler reddediliyor
//  - API hata verirse sahte veri yok, eski veri "stale" etiketiyle geliyor
// ------------------------------------------------------------
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MOCK_PORT = 4555;
const dbFile = path.join(os.tmpdir(), `lt-test-${process.pid}.db`);
process.env.NODE_ENV = 'test';
process.env.API_FOOTBALL_KEY = 'test-key';
process.env.API_FOOTBALL_BASE = `http://127.0.0.1:${MOCK_PORT}`;
process.env.DB_FILE = dbFile;

let mock, server, base;
const mockState = (s) => fetch(`http://127.0.0.1:${MOCK_PORT}/__mock/state`, { method: 'POST', body: JSON.stringify(s) }).then(r => r.json());
const setClock = (now) => fetch(`${base}/api/__test/clock`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ now }) }).then(r => r.json());
const get = (p) => fetch(base + p).then(async r => ({ status: r.status, body: await r.json() }));
const istDate = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(ts * 1000));

before(async () => {
  mock = await require('./mock-upstream').start(MOCK_PORT);
  const app = require('../server/server');
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.close(); fs.rmSync(dbFile, { force: true }); });

test('7 Aralık 2026: ana sayfa 7 Aralık maçlarını gösterir', async () => {
  await mockState({ today: '2026-12-07', reset: true });
  await setClock('2026-12-07T20:00:00+03:00');
  const meta = await get('/api/meta');
  assert.equal(meta.body.today, '2026-12-07');
  const r = await get('/api/fixtures');
  assert.equal(r.status, 200);
  assert.equal(r.body.date, '2026-12-07');
  assert.equal(r.body.isToday, true);
  assert.ok(r.body.fixtures.length >= 12);
  for (const f of r.body.fixtures) assert.equal(istDate(f.timestamp), '2026-12-07', 'başka günün maçı karışmamalı');
  assert.ok(r.body.fixtures.some(f => f.status.group === 'live'), 'canlı maç görünmeli');
});

test('UTC gece yarısını geçen maç Türkiye gününe göre yerleşir', async () => {
  const r = await get('/api/fixtures?date=2026-12-07');
  assert.ok(!r.body.fixtures.some(f => f.id % 1000 >= 900), '02:30 (TSİ) maçı 7 Aralık listesinde OLMAMALI');
});

test('Önbellek: aynı dakikada tekrar istek API\'ye gitmez, canlı maçta 60 sn sonra yenilenir', async () => {
  const before = (await mockState({})).calls;
  await get('/api/fixtures'); await get('/api/fixtures');
  assert.equal((await mockState({})).calls, before, 'önbellekten gelmeli');
  await setClock('2026-12-07T20:02:00+03:00');
  await get('/api/fixtures');
  assert.equal((await mockState({})).calls, before + 1, 'canlı maç varken yenilenmeli');
});

test('8 Aralık 2026 (gece 00:05): otomatik olarak 8 Aralık maçları, 7 Aralık geçmişte', async () => {
  await mockState({ today: '2026-12-08' });
  await setClock('2026-12-08T00:05:00+03:00');
  const meta = await get('/api/meta');
  assert.equal(meta.body.today, '2026-12-08');
  const r = await get('/api/fixtures');
  assert.equal(r.body.date, '2026-12-08');
  for (const f of r.body.fixtures) assert.equal(istDate(f.timestamp), '2026-12-08');
  // 7 Aralık'ın "bugün" kopyası 8 Aralık'ta kullanılmamalı
  assert.ok(!r.body.fixtures.some(f => Math.floor(f.id / 1000) === 7));
  // 7 Aralık 02:30'a sarkan maç artık 8 Aralık listesinde değil (o, 8 Aralık sorgusunun kendi verisinden gelir)
  const y = await get('/api/fixtures?date=2026-12-07');
  assert.equal(y.body.isPast, true);
  assert.equal(y.body.isToday, false);
  assert.ok(y.body.fixtures.every(f => f.status.group === 'finished' && f.goals.home != null), 'dünün maçları skorlarıyla bitmiş olmalı');
});

test('9 Aralık 2026: sistem aynı şekilde devam eder', async () => {
  await mockState({ today: '2026-12-09' });
  await setClock('2026-12-09T13:00:00+03:00');
  const r = await get('/api/fixtures');
  assert.equal(r.body.date, '2026-12-09');
  for (const f of r.body.fixtures) assert.equal(istDate(f.timestamp), '2026-12-09');
});

test('Aralık 2026 – Ocak 2027 dışı tarihler reddedilir', async () => {
  const r = await get('/api/fixtures?date=2027-02-05');
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'OUT_OF_RANGE');
  const bad = await get('/api/fixtures?date=abc');
  assert.equal(bad.status, 400);
});

test('Veri sağlayıcı çökerse: sahte skor yok; eski veri "stale" etiketiyle döner', async () => {
  await mockState({ down: true });
  await setClock('2026-12-09T15:00:00+03:00'); // önbellek süresi dolsun
  const r = await get('/api/fixtures');
  assert.equal(r.status, 200);
  assert.equal(r.body.stale, true);
  assert.ok(r.body.warning);
  const fresh = await get('/api/fixtures?date=2026-12-20'); // hiç önbelleği olmayan gün
  assert.ok([502, 503].includes(fresh.status));
  assert.equal(fresh.body.error, true);
  await mockState({ down: false });
});

test('Puan durumu ve API hata mesajları', async () => {
  const r = await get('/api/standings/203');
  assert.equal(r.status, 200);
  assert.equal(r.body.table.length, 3);
  assert.equal(r.body.table[0].rank, 1);
  const nf = await get('/api/standings/999');
  assert.equal(nf.status, 404);
});

test('API anahtarı frontend dosyalarında yok', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(path.join(__dirname, '..', 'public'))) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!/x-apisports-key|API_FOOTBALL_KEY/.test(s), f + ' anahtar içermemeli');
  }
});
