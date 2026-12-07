// ------------------------------------------------------------
// apiFootball.js — API-Football (api-sports.io) ile konuşan katman.
//
// Görevleri:
//  1) API anahtarını sadece burada, sunucuda kullanmak.
//  2) Her cevabı SQLite önbelleğine koymak (limitleri korumak için).
//  3) Önbelleğin "ne kadar taze" kalacağına veri türüne göre karar vermek.
//  4) API hata verirse bunu dürüstçe yukarı iletmek (sahte veri YOK).
// ------------------------------------------------------------
const config = require('../config');
const db = require('./db');
const time = require('./time');

class ApiError extends Error {
  constructor(message, status = 502, code = 'UPSTREAM_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const inflight = new Map(); // aynı anda gelen aynı istekleri birleştirir

function buildKey(path, params) {
  const qs = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&');
  return `${path}?${qs}`;
}

async function callUpstream(path, params) {
  if (!config.apiKey) {
    throw new ApiError(
      'API anahtarı tanımlı değil. .env dosyasına API_FOOTBALL_KEY ekleyin (README.md → Kurulum).',
      503, 'NO_API_KEY');
  }
  const url = new URL(config.apiBase + path);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  let res;
  try {
    res = await fetch(url, { headers: { 'x-apisports-key': config.apiKey } });
  } catch (e) {
    throw new ApiError('Veri sağlayıcısına bağlanılamadı: ' + e.message, 503, 'NETWORK');
  }

  // Limit takibi: API her cevapta kalan istek sayısını başlıkta bildirir.
  const remaining = res.headers.get('x-ratelimit-requests-remaining');
  const limitDay = res.headers.get('x-ratelimit-requests-limit');
  db.recordUsage(new Date().toISOString().slice(0, 10),
    remaining != null ? Number(remaining) : null, limitDay != null ? Number(limitDay) : null);

  if (res.status === 429) throw new ApiError('API istek limiti doldu. Biraz sonra tekrar deneyin.', 429, 'RATE_LIMIT');
  if (!res.ok) throw new ApiError(`Veri sağlayıcısı hata döndürdü (HTTP ${res.status}).`, 502);

  const json = await res.json();
  // API-Football hataları "errors" alanında döner (dizi ya da nesne olabilir).
  const errs = json.errors && (Array.isArray(json.errors) ? json.errors : Object.values(json.errors));
  if (errs && errs.length) {
    const msg = errs.join(' | ');
    const code = /plan|season/i.test(msg) ? 'PLAN_RESTRICTION' : /limit|requests/i.test(msg) ? 'RATE_LIMIT' : 'UPSTREAM_ERROR';
    throw new ApiError('Veri sağlayıcısı isteği reddetti: ' + msg, code === 'RATE_LIMIT' ? 429 : 502, code);
  }
  return json.response;
}

/**
 * Önbellekli istek.
 * ttlFor(data) → saniye cinsinden tazelik süresi (Infinity = kalıcı).
 * Dönen nesne: { data, fetchedAt, cached, stale, warning }
 */
async function get(path, params, ttlFor) {
  const key = buildKey(path, params);
  const hit = db.cacheGet(key);
  const nowMs = time.now().getTime();

  if (hit) {
    const ttl = ttlFor(hit.data, hit.fetchedAt);
    if (nowMs - hit.fetchedAt < ttl * 1000) {
      return { data: hit.data, fetchedAt: hit.fetchedAt, cached: true, stale: false };
    }
  }

  if (!inflight.has(key)) {
    inflight.set(key, callUpstream(path, params).finally(() => inflight.delete(key)));
  }
  try {
    const data = await inflight.get(key);
    db.cachePut(key, data, nowMs);
    return { data, fetchedAt: nowMs, cached: false, stale: false };
  } catch (err) {
    // Yenileme başarısız ama elimizde eski kopya varsa: onu "ESKİ" etiketiyle ver.
    // Kullanıcı arayüzü bunu açıkça uyarı olarak gösterir — güncelmiş gibi göstermez.
    if (hit && err.code !== 'NO_API_KEY') {
      return {
        data: hit.data, fetchedAt: hit.fetchedAt, cached: true, stale: true,
        warning: err.message,
      };
    }
    throw err;
  }
}

// ---------- Veri normalleştirme (ön yüzün işini kolaylaştırır) ----------

const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'SUSP', 'INT', 'LIVE'];
const FINISHED = ['FT', 'AET', 'PEN'];
const NOT_STARTED = ['NS', 'TBD'];

function statusGroup(short) {
  if (LIVE.includes(short)) return 'live';
  if (FINISHED.includes(short)) return 'finished';
  if (NOT_STARTED.includes(short)) return 'scheduled';
  return 'other'; // PST (ertelendi), CANC (iptal), ABD (yarıda kaldı), AWD, WO
}

function slimFixture(f) {
  return {
    id: f.fixture.id,
    date: f.fixture.date,              // ISO (timezone=Europe/Istanbul ile istendi)
    timestamp: f.fixture.timestamp,
    status: {
      short: f.fixture.status.short,
      long: f.fixture.status.long,
      elapsed: f.fixture.status.elapsed,
      group: statusGroup(f.fixture.status.short),
    },
    referee: f.fixture.referee,
    venue: f.fixture.venue,
    league: { id: f.league.id, name: f.league.name, logo: f.league.logo, round: f.league.round },
    home: { id: f.teams.home.id, name: f.teams.home.name, logo: f.teams.home.logo, winner: f.teams.home.winner },
    away: { id: f.teams.away.id, name: f.teams.away.name, logo: f.teams.away.logo, winner: f.teams.away.winner },
    goals: f.goals,
    score: f.score,
  };
}

module.exports = { get, ApiError, slimFixture, statusGroup, LIVE, FINISHED };
