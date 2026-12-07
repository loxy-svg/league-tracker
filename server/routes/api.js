// ------------------------------------------------------------
// routes/api.js — Frontend'in çağırdığı bütün /api/... adresleri.
// Frontend API-Football'a ASLA doğrudan gitmez; hep buradan geçer.
// ------------------------------------------------------------
const express = require('express');
const config = require('../config');
const time = require('../lib/time');
const db = require('../lib/db');
const af = require('../lib/apiFootball');
const news = require('../lib/news');

const router = express.Router();
const TZ = config.timezone;
const S = config.season;
const ourLeague = id => config.leagueIds.includes(Number(id));

// Hata yakalayıcı sarmalayıcı: hata olursa kullanıcıya anlaşılır mesaj döner.
const wrap = fn => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: true, code: err.code || 'SERVER_ERROR', message: err.message });
  }
};
const bad = msg => Object.assign(new Error(msg), { status: 400, code: 'BAD_REQUEST' });
const intParam = v => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw bad('Geçersiz ID'); return n; };
const meta = r => ({ fetchedAt: r.fetchedAt, cached: r.cached, stale: r.stale, warning: r.warning || null });

// ---------- Günlük fikstür: tarih mantığının kalbi ----------
// Önbellek süresi, tarihin BUGÜNE göre konumuna göre her okumada yeniden hesaplanır.
// Böylece dün "bugün" olarak alınmış bir liste, ertesi gün asla "bugün" sayılmaz
// (anahtar tarihe göre olduğu için zaten karışmaz).
function fixturesTtl(date) {
  return (data) => {
    const today = time.todayIstanbul();
    const list = data.filter(f => ourLeague(f.league.id));
    if (date > today) return config.ttl.future;
    if (date < today) {
      const allDone = list.every(f => ['FT', 'AET', 'PEN', 'CANC', 'PST', 'AWD', 'WO', 'ABD'].includes(f.fixture.status.short));
      return allDone ? Infinity : config.ttl.pastUnfinished;
    }
    // bugün: canlı maç varsa ya da 15 dk içinde başlayacak maç varsa sık yenile
    const nowSec = time.now().getTime() / 1000;
    const hot = list.some(f => af.LIVE.includes(f.fixture.status.short) ||
      (f.fixture.status.short === 'NS' && f.fixture.timestamp - nowSec < 15 * 60 && f.fixture.timestamp - nowSec > -3 * 3600));
    return hot ? config.ttl.live : config.ttl.todayIdle;
  };
}

async function getFixturesByDate(date) {
  const r = await af.get('/fixtures', { date, timezone: TZ }, fixturesTtl(date));
  const fixtures = r.data
    .filter(f => ourLeague(f.league.id))
    // Güvenlik kontrolü: maçın İstanbul tarihi istenen tarihle aynı olmalı
    .filter(f => time.istanbulDate(new Date(f.fixture.timestamp * 1000)) === date)
    .map(af.slimFixture)
    .sort((a, b) => a.timestamp - b.timestamp || config.leagueIds.indexOf(a.league.id) - config.leagueIds.indexOf(b.league.id));
  return { fixtures, ...meta(r) };
}

router.get('/meta', wrap(async () => {
  const today = time.todayIstanbul();
  const usage = db.getUsage(new Date().toISOString().slice(0, 10));
  return {
    today, timezone: TZ, serverTime: time.now().toISOString(), season: S,
    seasonLabel: `${S}/${S + 1}`, range: config.fixtureRange, leagues: config.leagues,
    hasKey: Boolean(config.apiKey), todayInRange: time.inFixtureRange(today),
    liveRefreshSeconds: config.ttl.live, usage,
  };
}));

router.get('/fixtures', wrap(async (req) => {
  const today = time.todayIstanbul();
  const date = req.query.date || today;
  if (!time.isValidYmd(date)) throw bad('Tarih biçimi YYYY-AA-GG olmalı');
  if (!time.inFixtureRange(date)) {
    throw Object.assign(new Error(`Şimdilik sadece ${config.fixtureRange.from} ile ${config.fixtureRange.to} arası gösteriliyor.`), { status: 400, code: 'OUT_OF_RANGE' });
  }
  const out = await getFixturesByDate(date);
  return { date, today, isToday: date === today, isPast: date < today, ...out };
}));

// ---------- Ligler ----------
function leagueOr404(id) {
  const l = config.leagues.find(x => x.id === Number(id));
  if (!l) throw Object.assign(new Error('Bu lig takip edilmiyor'), { status: 404, code: 'NOT_FOUND' });
  return l;
}

// Puan durumu: süreli önbellek + "bu ligde önbellekten sonra biten maç var mı?" kontrolü.
router.get('/standings/:leagueId', wrap(async (req) => {
  const league = leagueOr404(req.params.leagueId);
  const today = time.todayIstanbul();
  const ttlFor = (data, fetchedAt) => {
    for (const d of [today, time.addDays(today, -1)]) {
      const cached = db.cacheGet(`/fixtures?date=${d}&timezone=${TZ}`);
      if (!cached) continue;
      const finishedAfter = cached.data.some(f => f.league.id === league.id &&
        ['FT', 'AET', 'PEN'].includes(f.fixture.status.short) &&
        (f.fixture.timestamp + 2 * 3600) * 1000 > fetchedAt && cached.fetchedAt > fetchedAt);
      if (finishedAfter) return 0; // yeni biten maç var → tabloyu yenile
    }
    return config.ttl.standings;
  };
  const r = await af.get('/standings', { league: league.id, season: S }, ttlFor);
  const groups = r.data[0] ? r.data[0].league.standings : [];
  const table = (groups[0] || []).map(row => ({
    rank: row.rank, team: row.team, points: row.points, goalsDiff: row.goalsDiff,
    form: row.form, description: row.description,
    played: row.all.played, win: row.all.win, draw: row.all.draw, lose: row.all.lose,
    goalsFor: row.all.goals.for, goalsAgainst: row.all.goals.against, update: row.update,
  }));
  return { league, season: S, table, ...meta(r) };
}));

router.get('/leagues/:leagueId/fixtures', wrap(async (req) => {
  const league = leagueOr404(req.params.leagueId);
  const month = req.query.month || time.todayIstanbul().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) throw bad('Ay biçimi YYYY-AA olmalı');
  let from = `${month}-01`;
  let to = time.addDays(time.addDays(`${month}-01`, 32).slice(0, 7) + '-01', -1);
  if (from < config.fixtureRange.from) from = config.fixtureRange.from;
  if (to > config.fixtureRange.to) to = config.fixtureRange.to;
  if (from > to) throw Object.assign(new Error('Bu ay için fikstür gösterilmiyor.'), { status: 400, code: 'OUT_OF_RANGE' });
  const today = time.todayIstanbul();
  const r = await af.get('/fixtures', { league: league.id, season: S, from, to, timezone: TZ },
    () => (to < today ? 6 * 3600 : from > today ? config.ttl.future : 900));
  return { league, from, to, fixtures: r.data.map(af.slimFixture).sort((a, b) => a.timestamp - b.timestamp), ...meta(r) };
}));

async function topPlayers(kind, leagueId) {
  const r = await af.get(`/players/${kind}`, { league: leagueId, season: S }, () => config.ttl.topscorers);
  return {
    players: r.data.map((p, i) => {
      const st = p.statistics[0] || {};
      return {
        rank: i + 1, id: p.player.id, name: p.player.name, photo: p.player.photo,
        team: st.team, goals: st.goals?.total || 0, assists: st.goals?.assists || 0,
        appearances: st.games?.appearences || 0, minutes: st.games?.minutes || 0,
      };
    }), ...meta(r),
  };
}
router.get('/leagues/:leagueId/topscorers', wrap(async (req) => ({ league: leagueOr404(req.params.leagueId), ...(await topPlayers('topscorers', req.params.leagueId)) })));
router.get('/leagues/:leagueId/topassists', wrap(async (req) => ({ league: leagueOr404(req.params.leagueId), ...(await topPlayers('topassists', req.params.leagueId)) })));

// ---------- Takımlar ----------
router.get('/teams/:id', wrap(async (req) => {
  const id = intParam(req.params.id);
  const [team, coaches, leagues] = await Promise.all([
    af.get('/teams', { id }, () => config.ttl.team),
    af.get('/coachs', { team: id }, () => config.ttl.team).catch(() => ({ data: [] })),
    af.get('/leagues', { team: id, season: S, type: 'league' }, () => config.ttl.team).catch(() => ({ data: [] })),
  ]);
  if (!team.data[0]) throw Object.assign(new Error('Takım bulunamadı'), { status: 404 });
  // Güncel teknik direktör: kariyerinde bu takım için bitiş tarihi olmayan kişi
  const coach = coaches.data.find(c => (c.career || []).some(k => k.team.id === id && !k.end)) || null;
  const lg = leagues.data.map(l => l.league).find(l => ourLeague(l.id)) || null;
  return {
    team: team.data[0].team, venue: team.data[0].venue, league: lg,
    coach: coach && { id: coach.id, name: coach.name, photo: coach.photo, nationality: coach.nationality, age: coach.age },
    ...meta(team),
  };
}));

router.get('/teams/:id/squad', wrap(async (req) => {
  const id = intParam(req.params.id);
  const r = await af.get('/players/squads', { team: id }, () => config.ttl.squad);
  return { players: r.data[0] ? r.data[0].players : [], ...meta(r) };
}));

router.get('/teams/:id/matches', wrap(async (req) => {
  const id = intParam(req.params.id);
  const [last, next] = await Promise.all([
    af.get('/fixtures', { team: id, season: S, last: 5, timezone: TZ }, () => 1800),
    af.get('/fixtures', { team: id, season: S, next: 5, timezone: TZ }, () => 1800),
  ]);
  return { last: last.data.map(af.slimFixture), next: next.data.map(af.slimFixture), ...meta(last) };
}));

router.get('/teams/:id/stats', wrap(async (req) => {
  const id = intParam(req.params.id);
  const league = leagueOr404(req.query.league).id;
  const r = await af.get('/teams/statistics', { team: id, league, season: S }, () => config.ttl.standings);
  const s = r.data || {};
  return {
    form: s.form, fixtures: s.fixtures, goals: s.goals && { for: s.goals.for.total, against: s.goals.against.total, avgFor: s.goals.for.average, avgAgainst: s.goals.against.average },
    cleanSheet: s.clean_sheet, failedToScore: s.failed_to_score, biggest: s.biggest, lineups: s.lineups, cards: s.cards,
    ...meta(r),
  };
}));

const transferFrom = `${S}-06-01`; // 2026/27 transfer dönemi
router.get('/teams/:id/transfers', wrap(async (req) => {
  const id = intParam(req.params.id);
  const r = await af.get('/transfers', { team: id }, () => config.ttl.transfers);
  const rows = [];
  for (const p of r.data) {
    for (const t of p.transfers || []) {
      if (!t.date || t.date < transferFrom) continue;
      rows.push({
        player: p.player, date: t.date, type: t.type,
        in: t.teams.in, out: t.teams.out, direction: t.teams.in.id === id ? 'in' : 'out',
      });
    }
  }
  rows.sort((a, b) => b.date.localeCompare(a.date));
  return { since: transferFrom, incoming: rows.filter(x => x.direction === 'in'), outgoing: rows.filter(x => x.direction === 'out'), ...meta(r) };
}));

// ---------- Oyuncular ----------
router.get('/players/:id', wrap(async (req) => {
  const id = intParam(req.params.id);
  const r = await af.get('/players', { id, season: S }, () => config.ttl.player);
  if (!r.data[0]) throw Object.assign(new Error('Bu oyuncu için 2026/27 sezonu verisi bulunamadı'), { status: 404, code: 'NOT_FOUND' });
  const { player, statistics } = r.data[0];
  const sum = k => statistics.reduce((a, s) => a + (Number(k(s)) || 0), 0);
  const ratings = statistics.map(s => Number(s.games.rating)).filter(Boolean);
  const main = statistics.find(s => ourLeague(s.league.id)) || statistics[0] || {};
  return {
    player,
    team: main.team, league: main.league,
    position: main.games?.position, number: main.games?.number ?? null,
    totals: {
      appearances: sum(s => s.games.appearences), minutes: sum(s => s.games.minutes),
      goals: sum(s => s.goals.total), assists: sum(s => s.goals.assists),
      yellow: sum(s => s.cards.yellow), red: sum(s => s.cards.red) + sum(s => s.cards.yellowred),
      shots: sum(s => s.shots.total), shotsOn: sum(s => s.shots.on),
      passes: sum(s => s.passes.total), keyPasses: sum(s => s.passes.key),
      rating: ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2) : null,
    },
    competitions: statistics.map(s => ({
      league: s.league, team: s.team, appearances: s.games.appearences || 0, minutes: s.games.minutes || 0,
      goals: s.goals.total || 0, assists: s.goals.assists || 0, yellow: s.cards.yellow || 0, red: (s.cards.red || 0) + (s.cards.yellowred || 0),
      rating: s.games.rating ? Number(s.games.rating).toFixed(2) : null,
    })),
    ...meta(r),
  };
}));

// ---------- Maç merkezi ----------
router.get('/matches/:id', wrap(async (req) => {
  const id = intParam(req.params.id);
  const r = await af.get('/fixtures', { id, timezone: TZ },
    data => (data[0] && af.FINISHED.includes(data[0].fixture.status.short) ? Infinity : config.ttl.live));
  const f = r.data[0];
  if (!f) throw Object.assign(new Error('Maç bulunamadı'), { status: 404 });
  // Olaylardan sadece gol/kart/değişiklik (dakika dakika anlatım yok)
  const events = (f.events || []).filter(e => ['Goal', 'Card', 'subst'].includes(e.type)).map(e => ({
    minute: e.time.elapsed, extra: e.time.extra, teamId: e.team.id, type: e.type, detail: e.detail,
    player: e.player, assist: e.assist,
  }));
  return {
    fixture: af.slimFixture(f),
    lineups: (f.lineups || []).map(l => ({ team: l.team, coach: l.coach, formation: l.formation, startXI: l.startXI.map(x => x.player), substitutes: l.substitutes.map(x => x.player) })),
    statistics: (f.statistics || []).map(s => ({ team: s.team, stats: Object.fromEntries(s.statistics.map(x => [x.type, x.value])) })),
    events,
    ...meta(r),
  };
}));

router.get('/h2h', wrap(async (req) => {
  const a = intParam(req.query.a), b = intParam(req.query.b);
  const r = await af.get('/fixtures/headtohead', { h2h: `${Math.min(a, b)}-${Math.max(a, b)}`, last: 10, timezone: TZ }, () => config.ttl.h2h);
  return { matches: r.data.map(af.slimFixture).sort((x, y) => y.timestamp - x.timestamp), ...meta(r) };
}));

router.get('/venues/:id', wrap(async (req) => {
  const r = await af.get('/venues', { id: intParam(req.params.id) }, () => 7 * 24 * 3600);
  return { venue: r.data[0] || null, ...meta(r) };
}));

// ---------- Arama ----------
router.get('/search', wrap(async (req) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 3) throw bad('Arama için en az 3 harf yazın');
  if (!/^[\p{L}\s.'-]+$/u.test(q)) throw bad('Arama sadece harf içermeli');
  const [teams, players] = await Promise.all([
    af.get('/teams', { search: q }, () => config.ttl.search).catch(() => ({ data: [] })),
    af.get('/players/profiles', { search: q }, () => config.ttl.search).catch(() => ({ data: [] })),
  ]);
  return {
    teams: teams.data.map(t => ({ ...t.team, venue: t.venue?.name })).slice(0, 15),
    players: players.data.map(p => p.player).slice(0, 15),
  };
}));

// ---------- Haberler ----------
router.get('/news', wrap(async (req) => ({ items: await news.getNews({ q: req.query.q, limit: Number(req.query.limit) || 30 }) })));

// ---------- Durum ----------
router.get('/status', wrap(async () => ({
  hasKey: Boolean(config.apiKey), today: time.todayIstanbul(), serverTime: time.now().toISOString(),
  usage: db.getUsage(new Date().toISOString().slice(0, 10)),
})));

// ---------- Sadece testler için: saati değiştir ----------
if (config.isTest) {
  router.post('/__test/clock', express.json(), (req, res) => {
    time.setTestNow(req.body.now || null);
    res.json({ today: time.todayIstanbul(), now: time.now().toISOString() });
  });
}

router.use((req, res) => res.status(404).json({ error: true, code: 'NOT_FOUND', message: 'Böyle bir API adresi yok' }));

module.exports = router;
