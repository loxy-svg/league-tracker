// ------------------------------------------------------------
// db.js — Veritabanı (önbellek + API kullanım sayacı)
//
// Node.js 22.13+ varsa: yerleşik SQLite (data/league-tracker.db)
// Daha eski Node.js varsa: aynı işi yapan JSON dosyası (data/league-tracker.json)
// Böylece site her Node.js sürümünde (18+) açılır.
// ------------------------------------------------------------
const fs = require('fs');
const path = require('path');
const config = require('../config');

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });

function loadSqlite() {
  if (process.env.DB_DRIVER === 'json') return null;
  // "SQLite deneysel" uyarısını gizle (zararsız ama öğrenciyi korkutabiliyor)
  const orig = process.emitWarning;
  process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : orig.call(process, w, ...a));
  try { return require('node:sqlite').DatabaseSync; } catch { return null; } finally { process.emitWarning = orig; }
}

const DatabaseSync = loadSqlite();
let impl;

if (DatabaseSync) {
  // ---------- SQLite sürümü ----------
  const db = new DatabaseSync(config.dbFile);
  db.exec(`
    CREATE TABLE IF NOT EXISTS cache (
      key         TEXT PRIMARY KEY,
      body        TEXT NOT NULL,
      fetched_at  INTEGER NOT NULL      -- milisaniye (Date.now)
    );
    CREATE TABLE IF NOT EXISTS api_usage (
      day         TEXT PRIMARY KEY,     -- UTC gün (API limiti UTC 00:00'da sıfırlanır)
      requests    INTEGER NOT NULL DEFAULT 0,
      remaining   INTEGER,
      limit_day   INTEGER
    );
  `);
  const getStmt = db.prepare('SELECT body, fetched_at FROM cache WHERE key = ?');
  const putStmt = db.prepare(`INSERT INTO cache (key, body, fetched_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at`);
  impl = {
    driver: 'sqlite',
    cacheGet(key) {
      const row = getStmt.get(key);
      return row ? { data: JSON.parse(row.body), fetchedAt: Number(row.fetched_at) } : null;
    },
    cachePut(key, data, fetchedAt) { putStmt.run(key, JSON.stringify(data), fetchedAt); },
    recordUsage(day, remaining, limitDay) {
      db.prepare(`INSERT INTO api_usage (day, requests, remaining, limit_day) VALUES (?, 1, ?, ?)
        ON CONFLICT(day) DO UPDATE SET requests = requests + 1,
          remaining = COALESCE(excluded.remaining, remaining),
          limit_day = COALESCE(excluded.limit_day, limit_day)`).run(day, remaining, limitDay);
    },
    getUsage(day) { return db.prepare('SELECT * FROM api_usage WHERE day = ?').get(day) || { day, requests: 0 }; },
    clearCache() { db.exec('DELETE FROM cache'); },
  };
} else {
  // ---------- JSON dosyası sürümü (eski Node.js için) ----------
  const file = config.dbFile.replace(/\.db$/, '') + '.json';
  let store = { cache: {}, usage: {} };
  try { store = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* ilk çalıştırma */ }
  let timer = null;
  const persist = () => {
    clearTimeout(timer);
    timer = setTimeout(() => fs.writeFile(file, JSON.stringify(store), () => {}), 500);
  };
  impl = {
    driver: 'json',
    cacheGet(key) { const r = store.cache[key]; return r ? { data: r.data, fetchedAt: r.fetchedAt } : null; },
    cachePut(key, data, fetchedAt) { store.cache[key] = { data, fetchedAt }; persist(); },
    recordUsage(day, remaining, limitDay) {
      const u = store.usage[day] || { day, requests: 0, remaining: null, limit_day: null };
      u.requests++;
      if (remaining != null) u.remaining = remaining;
      if (limitDay != null) u.limit_day = limitDay;
      store.usage[day] = u; persist();
    },
    getUsage(day) { return store.usage[day] || { day, requests: 0 }; },
    clearCache() { store.cache = {}; persist(); },
  };
}

module.exports = impl;
