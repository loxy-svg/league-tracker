// ------------------------------------------------------------
// data.js — Bütün veriler TheSportsDB'den (https://www.thesportsdb.com)
// gerçek zamanlı olarak alınır. Kayıt / API anahtarı gerekmez
// ("123" herkese açık ücretsiz anahtardır).
//
// Ücretsiz kaynağın dakikada sınırlı istek hakkı olduğu için:
//  1) İstekler bir SIRAYA konur ve aralıklı gönderilir.
//  2) Gelen veriler tarayıcıda (localStorage) saklanır; aynı veri
//     süresi dolana kadar tekrar istenmez. Anahtar tarih içerir,
//     böylece dünün listesi asla "bugün" olarak gösterilmez.
// ------------------------------------------------------------
import { istanbulYmd } from './utils.js';

const BASE = 'https://www.thesportsdb.com/api/v1/json/123/';

const CACHE_PREFIX = 'lt2:';

export const LEAGUES = [
  { id: 4339, name: 'Trendyol Süper Lig', short: 'Süper Lig', country: 'Türkiye', apiName: 'Turkish Super Lig' },
  { id: 4328, name: 'Premier League', short: 'Premier League', country: 'İngiltere', apiName: 'English Premier League' },
  { id: 4335, name: 'La Liga', short: 'La Liga', country: 'İspanya', apiName: 'Spanish La Liga' },
  { id: 4332, name: 'Serie A', short: 'Serie A', country: 'İtalya', apiName: 'Italian Serie A' },
  { id: 4331, name: 'Bundesliga', short: 'Bundesliga', country: 'Almanya', apiName: 'German Bundesliga' },
  { id: 4334, name: 'Ligue 1', short: 'Ligue 1', country: 'Fransa', apiName: 'French Ligue 1' },
];
export const SEASON = '2026-2027';

// Avrupa kupaları ve yerel kupalar (sadece Fikstür / Bugünün Maçları'nda gösterilir).
// Bu haftanın maçları docs/data/cups-week.json dosyasında hazır durur.
export const CUPS = [
  { id: 4480, name: 'UEFA Şampiyonlar Ligi', short: 'Şampiyonlar Ligi', country: 'Avrupa' },
  { id: 4481, name: 'UEFA Avrupa Ligi', short: 'Avrupa Ligi', country: 'Avrupa' },
  { id: 5071, name: 'UEFA Konferans Ligi', short: 'Konferans Ligi', country: 'Avrupa' },
  { id: 4482, name: 'FA Cup', short: 'FA Cup', country: 'İngiltere' },
  { id: 4570, name: 'EFL Cup (Lig Kupası)', short: 'EFL Cup', country: 'İngiltere' },
  { id: 4483, name: 'Copa del Rey (Kral Kupası)', short: 'Kral Kupası', country: 'İspanya' },
  { id: 4506, name: 'Coppa Italia', short: 'Coppa Italia', country: 'İtalya' },
  { id: 4485, name: 'DFB-Pokal', short: 'DFB-Pokal', country: 'Almanya' },
  { id: 4484, name: 'Coupe de France', short: 'Fransa Kupası', country: 'Fransa' },
];
export const ALL_COMPETITIONS = [...LEAGUES, ...CUPS];

export class DataError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

// ---------- Tarayıcı önbelleği ----------
function cacheGet(key) {
  try { return JSON.parse(localStorage.getItem(CACHE_PREFIX + key)); } catch { return null; }
}
function cachePut(key, data) {
  try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ t: Date.now(), data })); }
  catch { // dolarsa eski kayıtları temizle
    try { Object.keys(localStorage).filter(k => k.startsWith(CACHE_PREFIX)).forEach(k => localStorage.removeItem(k)); } catch { /* */ }
  }
}

// ---------- İstek sırası ----------
// İstekler sırayla, aralıklı gönderilir. Kullanıcı başka sayfaya geçince
// henüz gönderilmemiş istekler iptal edilir (cancelPending), böylece
// yeni sayfa eski sayfanın isteklerini beklemez.
const queue = [];
let running = false;
let lastAt = 0;
const inflight = new Map();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// "Jeton kovası": ilk 8 istek beklemeden gider (sayfa hızlı açılır),
// sonra her 3 saniyede bir yeni hak birikir → dakikada 30 sınırının altında kalır.
const BUCKET_MAX = 8, REFILL_MS = 3000;
let tokens = BUCKET_MAX, refillAt = Date.now();
async function takeToken() {
  for (;;) {
    const now = Date.now();
    const gained = Math.floor((now - refillAt) / REFILL_MS);
    if (gained > 0) { tokens = Math.min(BUCKET_MAX, tokens + gained); refillAt += gained * REFILL_MS; }
    if (tokens >= BUCKET_MAX) refillAt = now;
    if (tokens > 0 && now >= lastAt) { tokens--; return; }
    await sleep(Math.max(250, Math.min(REFILL_MS - (now - refillAt), lastAt - now)));
  }
}

// Sayfa değişince "gen" artar; eski sayfanın tekrar denemeleri hemen bırakılır,
// böylece yeni sayfanın isteği sırada beklemez.
let gen = 0;
const cancelled = () => new DataError('İptal edildi', 'CANCELLED');

async function fetchWithRetry(path, myGen) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await takeToken();
    if (myGen !== gen) throw cancelled();
    let res;
    // cache: 'no-store' → tarayıcının eski cevabı önbellekten vermesini engeller (canlı skorlar için şart)
    try { res = await fetch(BASE + path, { cache: 'no-store' }); } catch { res = null; }
    if (res && res.ok) {
      try { return await res.json(); } catch { /* yoğunluk sayfası gelmiş olabilir */ }
    }
    // 429 (yoğunluk) veya ağ hatası → biraz bekle ve tekrar dene
    lastAt = Date.now() + (attempt === 0 ? 8000 : 25000);
    if (myGen !== gen) throw cancelled();
  }
  throw new DataError('Veri kaynağı şu an çok yoğun. Birkaç saniye sonra sayfayı yenileyin.', 'BUSY');
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const job = queue.shift();
    // İptal edilen (eski sayfaya ait) istek hiç sonuçlanmaz; böylece eski sayfa yeni sayfaya hata yazamaz
    try { job.resolve(await fetchWithRetry(job.path, job.gen)); } catch (e) { if (e.code !== 'CANCELLED') job.reject(e); }
  }
  running = false;
}

function queuedFetch(path) {
  return new Promise((resolve, reject) => { queue.push({ path, gen, resolve, reject }); pump(); });
}

export function cancelPending() {
  gen++;
  inflight.clear();
  queue.length = 0; // bekleyenleri sessizce bırak
  // Önceki sayfa yüzünden uzun beklemeye girildiyse yeni sayfa için kısa tut
  lastAt = Math.min(lastAt, Date.now() + 3000);
}

/**
 * key: önbellek anahtarı, ttl: saniye (Infinity = kalıcı)
 * Dönen: { data, fetchedAt, stale }
 */
async function get(path, key, ttl) {
  const hit = cacheGet(key);
  if (hit && (Date.now() - hit.t) < ttl * 1000) return { data: hit.data, fetchedAt: hit.t, stale: false };
  if (!inflight.has(key)) {
    inflight.set(key, queuedFetch(path).finally(() => inflight.delete(key)));
  }
  try {
    const data = await inflight.get(key);
    cachePut(key, data);
    return { data, fetchedAt: Date.now(), stale: false };
  } catch (err) {
    if (hit) return { data: hit.data, fetchedAt: hit.t, stale: true, warning: err.message };
    throw err;
  }
}

// ---------- Normalleştirme ----------
const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP'];
const DONE = ['FT', 'AET', 'PEN', 'AP', 'Match Finished', 'AOT'];
const NS = ['NS', 'Not Started', 'TBD', ''];

function toTs(e) {
  let s = e.strTimestamp;
  if (s) { if (!/[zZ]|[+-]\d\d:?\d\d$/.test(s)) s += 'Z'; const t = Date.parse(s); if (!isNaN(t)) return t / 1000; }
  if (e.dateEvent) return Date.parse(`${e.dateEvent}T${e.strTime || '00:00:00'}Z`) / 1000;
  return 0;
}
const num = v => (v === null || v === undefined || v === '' ? null : Number(v));
const tiny = url => (url ? url.replace(/\/(tiny|small|medium)$/, '') + '/tiny' : null);

function statusOf(e) {
  const s = (e.strStatus || '').trim();
  let group = 'other';
  if (LIVE.includes(s)) group = 'live';
  else if (DONE.includes(s)) group = 'finished';
  else if (NS.includes(s)) group = 'scheduled';
  if (group === 'scheduled' && num(e.intHomeScore) !== null && e.strPostponed !== 'yes') group = 'finished';
  if (e.strPostponed === 'yes' || /postp|PST/i.test(s)) return { short: 'PST', long: 'Ertelendi', group: 'other', elapsed: null };
  return { short: s || 'NS', long: s, group, elapsed: num(e.strProgress) };
}

export function slimEvent(e) {
  const lg = ALL_COMPETITIONS.find(l => l.id === Number(e.idLeague));
  return {
    id: e.idEvent,
    timestamp: toTs(e),
    status: statusOf(e),
    league: { id: Number(e.idLeague), name: lg?.name || e.strLeague, logo: tiny(e.strLeagueBadge), round: e.intRound },
    home: { id: e.idHomeTeam, name: e.strHomeTeam, logo: tiny(e.strHomeTeamBadge) },
    away: { id: e.idAwayTeam, name: e.strAwayTeam, logo: tiny(e.strAwayTeamBadge) },
    goals: { home: num(e.intHomeScore), away: num(e.intAwayScore) },
    venue: { name: e.strVenue, city: e.strCity },
    referee: e.strReferee || e.strOfficial || null,
    video: e.strVideo || null,
    raw: e,
  };
}

// Lig logolarını öğren (sekmelerde kullanmak için)
function rememberLeagueLogo(ev) {
  if (!ev.strLeagueBadge) return;
  try { localStorage.setItem(CACHE_PREFIX + 'lglogo:' + ev.idLeague, tiny(ev.strLeagueBadge)); } catch { /* */ }
}
export function leagueLogo(id) {
  try { return localStorage.getItem(CACHE_PREFIX + 'lglogo:' + id); } catch { return null; }
}

// ---------- Herkese açık fonksiyonlar ----------

// Bir ligin belirli bir gündeki maçları (Türkiye tarihine göre)
export async function leagueDay(leagueId, date) {
  const today = istanbulYmd();
  const ttl = date < today ? 3600 : date > today ? 6 * 3600 : 120;
  const r = await get(`eventsday.php?d=${date}&l=${leagueId}`, `day:${date}:${leagueId}`, ttl);
  const list = (r.data?.events || []).filter(e => e.strSport === 'Soccer' || !e.strSport);
  list.forEach(rememberLeagueLogo);
  const fixtures = list.map(slimEvent).filter(f => istanbulYmd(new Date(f.timestamp * 1000)) === date)
    .sort((x, y) => x.timestamp - y.timestamp);
  // geçmiş gün ve hepsi bitmişse kalıcı sakla
  if (date < today && fixtures.every(f => f.status.group !== 'live' && f.status.group !== 'scheduled')) cachePut(`day:${date}:${leagueId}`, r.data);
  return { fixtures, fetchedAt: r.fetchedAt, stale: r.stale, warning: r.warning };
}

// Bu haftanın kupa maçları: önce hazır dosyadan, bugün ve geçmiş günlerde
// bitmemiş maç varsa o kupa için canlı veri de istenir.
let cupsWeek = null;
function loadCupsWeek() {
  if (!cupsWeek) {
    cupsWeek = fetch(`data/cups-week.json`, { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : { events: [] }))
      .catch(() => ({ events: [] }));
  }
  return cupsWeek;
}
export async function cupDay(date) {
  const file = await loadCupsWeek();
  const all = (file.events || []).map(slimEvent).filter(f => istanbulYmd(new Date(f.timestamp * 1000)) === date);
  const today = istanbulYmd();
  const byId = new Map(all.map(f => [f.id, f]));
  if (date <= today) {
    const open = [...new Set(all.filter(f => f.status.group !== 'finished' && f.status.group !== 'other').map(f => f.league.id))];
    // Canlı skor en fazla 4 saniye beklenir; gelmezse hazır dosyadaki bilgi gösterilir
    await Promise.race([
      Promise.all(open.map(id => leagueDay(id, date).then(r => r.fixtures.forEach(f => byId.set(f.id, f))).catch(() => {}))),
      sleep(4000),
    ]);
  }
  const fixtures = [...byId.values()].sort((x, y) => x.timestamp - y.timestamp);
  return { fixtures, fetchedAt: Date.now(), stale: false };
}

export async function standings(leagueId) {
  const r = await get(`lookuptable.php?l=${leagueId}&s=${SEASON}`, `table:${leagueId}`, 1800);
  const table = (r.data?.table || []).map(t => ({
    rank: num(t.intRank), points: num(t.intPoints), goalsDiff: num(t.intGoalDifference),
    played: num(t.intPlayed), win: num(t.intWin), draw: num(t.intDraw), lose: num(t.intLoss),
    goalsFor: num(t.intGoalsFor), goalsAgainst: num(t.intGoalsAgainst),
    form: t.strForm || '', description: t.strDescription || '',
    team: { id: t.idTeam, name: t.strTeam, logo: tiny(t.strBadge) },
  }));
  return { table, fetchedAt: r.fetchedAt, stale: r.stale, warning: r.warning };
}

// ---------- Tam puan tablosu ----------
// Ücretsiz kaynak resmi tabloda sadece ilk 5 takımı veriyor. Bu yüzden
// bütün haftaların (round) maç sonuçlarını alıp tabloyu kendimiz hesaplıyoruz.
// Bitmiş haftalar kalıcı saklanır, sonraki açılışlarda sadece son hafta yenilenir.
const FINISHED = ['FT', 'AET', 'PEN', 'Match Finished', 'AOT'];

async function round(leagueId, r) {
  const key = `round:${leagueId}:${r}`;
  const hit = cacheGet(key);
  const allDone = list => list.length > 0 && list.every(e => FINISHED.includes(e.strStatus) || e.strPostponed === 'yes');
  if (hit && allDone(hit.data?.events || [])) return hit.data.events; // bitmiş hafta değişmez
  const res = await get(`eventsround.php?id=${leagueId}&r=${r}&s=${SEASON}`, key, 300);
  return res.data?.events || [];
}

// Önce GitHub Actions'ın saatlik hazırladığı tabloyu dene (anında açılır).
// Yoksa ya da 3 saatten eskiyse tabloyu tarayıcıda hesapla.
// İki yerden denenir: sitenin kendi kopyası ve GitHub deposunun ham dosyası
// (ham dosya, site yeniden yayınlanmadan da birkaç dakika içinde güncellenir).
const RAW = 'https://raw.githubusercontent.com/loxy-svg/league-tracker/main/docs/data/';
async function precomputed(leagueId) {
  let best = null;
  for (const url of [`data/standings-${leagueId}.json`, `${RAW}standings-${leagueId}.json`]) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const j = await res.json();
      const at = Date.parse(j.updatedAt);
      if (j.table?.length && (!best || at > best.fetchedAt)) best = { table: j.table, computed: true, fetchedAt: at, stale: false };
    } catch { /* diğer kaynağı dene */ }
  }
  if (best && Date.now() - best.fetchedAt > 3 * 3600 * 1000) best.stale = true; // eskiyse uyarı göster
  return best;
}

export async function fullStandings(leagueId, onProgress = () => {}) {
  const pre = await precomputed(leagueId);
  if (pre && !pre.stale) return pre;
  const official = await standings(leagueId);
  try { return await computeFromRounds(leagueId, official, onProgress); }
  catch (e) { return pre || { ...official, computed: false }; } // en kötü ihtimalle resmi ilk 5
}

async function computeFromRounds(leagueId, official, onProgress) {
  const played = Math.max(0, ...official.table.map(t => t.played || 0));
  if (!played) return { ...official, computed: false };
  const last = played + 1; // devam eden hafta da dahil
  const rows = new Map();
  const row = (id, name, badge) => {
    if (!rows.has(id)) rows.set(id, { team: { id, name, logo: tiny(badge) }, played: 0, win: 0, draw: 0, lose: 0, goalsFor: 0, goalsAgainst: 0, points: 0, results: [] });
    return rows.get(id);
  };
  let done = 0;
  const rounds = await Promise.all(Array.from({ length: last }, (_, i) => round(leagueId, i + 1).then(evs => { onProgress(++done, last); return evs; })));
  for (const ev of rounds.flat()) {
    const h = row(ev.idHomeTeam, ev.strHomeTeam, ev.strHomeTeamBadge);
    const a = row(ev.idAwayTeam, ev.strAwayTeam, ev.strAwayTeamBadge);
    if (!FINISHED.includes(ev.strStatus) || ev.intHomeScore === null || ev.intHomeScore === '') continue;
    const hs = Number(ev.intHomeScore), as = Number(ev.intAwayScore), ts = toTs(ev);
    for (const [t, gf, ga] of [[h, hs, as], [a, as, hs]]) {
      t.played++; t.goalsFor += gf; t.goalsAgainst += ga;
      const res = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      if (res === 'W') { t.win++; t.points += 3; } else if (res === 'D') { t.draw++; t.points += 1; } else t.lose++;
      t.results.push([ts, res]);
    }
  }
  const table = [...rows.values()].map(t => ({
    ...t, goalsDiff: t.goalsFor - t.goalsAgainst,
    form: t.results.sort((x, y) => x[0] - y[0]).slice(-5).map(x => x[1]).join(''),
    description: '',
  })).sort((x, y) => y.points - x.points || y.goalsDiff - x.goalsDiff || y.goalsFor - x.goalsFor || x.team.name.localeCompare(y.team.name, 'tr'));
  table.forEach((t, i) => { t.rank = i + 1; delete t.results; });
  return { table, computed: true, fetchedAt: Date.now(), stale: official.stale };
}

export async function leagueTeams(leagueId) {
  const lg = LEAGUES.find(l => l.id === leagueId);
  const r = await get(`search_all_teams.php?l=${encodeURIComponent(lg.apiName)}`, `teams:${leagueId}`, 24 * 3600);
  return (r.data?.teams || []).map(t => ({ id: t.idTeam, name: t.strTeam, logo: tiny(t.strBadge), stadium: t.strStadium }));
}

export async function team(id) {
  const r = await get(`lookupteam.php?id=${id}`, `team:${id}`, 24 * 3600);
  return r.data?.teams?.[0] || null;
}
export async function teamPlayers(id) {
  const r = await get(`lookup_all_players.php?id=${id}`, `players:${id}`, 12 * 3600);
  return r.data?.player || [];
}
export async function teamLast(id) {
  const r = await get(`eventslast.php?id=${id}`, `last:${id}`, 1800);
  return (r.data?.results || []).map(slimEvent);
}
export async function teamNext(id) {
  const r = await get(`eventsnext.php?id=${id}`, `next:${id}`, 3600);
  return (r.data?.events || []).map(slimEvent);
}
export async function player(id) {
  const r = await get(`lookupplayer.php?id=${id}`, `player:${id}`, 12 * 3600);
  return r.data?.players?.[0] || null;
}
export async function event(id) {
  const r = await get(`lookupevent.php?id=${id}`, `event:${id}`, 120);
  const e = r.data?.events?.[0];
  if (!e) return null;
  const f = slimEvent(e);
  if (f.status.group === 'finished') cachePut(`event:${id}`, r.data); // bitmiş maç değişmez
  return { fixture: f, fetchedAt: r.fetchedAt, stale: r.stale };
}
export async function eventStats(id) {
  const r = await get(`lookupeventstats.php?id=${id}`, `stats:${id}`, 300);
  return r.data?.eventstats || [];
}
export async function eventLineup(id) {
  const r = await get(`lookuplineup.php?id=${id}`, `lineup:${id}`, 600);
  return r.data?.lineup || [];
}
export async function eventTimeline(id) {
  const r = await get(`lookuptimeline.php?id=${id}`, `timeline:${id}`, 300);
  return r.data?.timeline || [];
}
