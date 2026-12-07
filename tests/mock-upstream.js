// ------------------------------------------------------------
// tests/mock-upstream.js — SADECE OTOMATİK TESTLER İÇİN sahte API sunucusu.
// Uygulama bunu asla kullanmaz; testler API_FOOTBALL_BASE'i buraya yönlendirir.
// Amaç: gerçek API'ye istek harcamadan tarih geçişini (7→8→9 Aralık),
// önbelleği ve hata durumlarını doğrulamak. Takım adları bilerek "Test" içerir.
// ------------------------------------------------------------
const http = require('http');

const LEAGUES = [203, 39, 140, 135, 78, 61];
let mockToday = '2026-12-07';
let down = false;
const calls = [];

// Türkiye saatiyle "YYYY-MM-DD HH:MM" → unix saniye
const ts = (ymd, hm) => Math.floor(Date.parse(`${ymd}T${hm}:00+03:00`) / 1000);
const team = (id) => ({ id, name: `Test Takımı ${id}`, logo: `https://media.api-sports.io/football/teams/${id}.png` });

function fixturesFor(date) {
  const list = [];
  const dayNum = Number(date.slice(8, 10)) + (date.slice(5, 7) === '01' ? 31 : 0);
  LEAGUES.forEach((lg, li) => {
    ['17:00', '21:45'].forEach((hm, k) => {
      const id = dayNum * 1000 + li * 10 + k;
      const t = ts(date, hm);
      let short = 'NS', goals = { home: null, away: null }, elapsed = null;
      if (date < mockToday) { short = 'FT'; goals = { home: (id % 4), away: (id % 3) }; elapsed = 90; }
      else if (date === mockToday && k === 0) { short = '2H'; goals = { home: 1, away: 0 }; elapsed = 67; }
      list.push({
        fixture: { id, date: new Date(t * 1000).toISOString(), timestamp: t, referee: 'Test Hakem', status: { short, long: short, elapsed }, venue: { id: 1, name: 'Test Stadı', city: 'İstanbul' } },
        league: { id: lg, name: `Lig ${lg}`, logo: `https://media.api-sports.io/football/leagues/${lg}.png`, round: 'Regular Season - 15' },
        teams: { home: team(dayNum * 100 + li * 2), away: team(dayNum * 100 + li * 2 + 1) },
        goals, score: { halftime: { home: null, away: null } },
      });
    });
  });
  return list;
}

function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__mock/state') {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      const s = JSON.parse(body || '{}');
      if (s.today) mockToday = s.today;
      if (s.down !== undefined) down = s.down;
      if (s.reset) calls.length = 0;
      res.end(JSON.stringify({ mockToday, down, calls: calls.length }));
    });
    return;
  }
  if (url.pathname === '/__mock/calls') return res.end(JSON.stringify(calls));
  calls.push(url.pathname + url.search);
  if (down) { res.statusCode = 500; return res.end('down'); }
  res.setHeader('content-type', 'application/json');
  res.setHeader('x-ratelimit-requests-remaining', String(100 - calls.length));
  res.setHeader('x-ratelimit-requests-limit', '100');
  const p = Object.fromEntries(url.searchParams);
  let response = [];
  let errors = [];
  if (url.pathname === '/fixtures' && p.date) {
    response = fixturesFor(p.date);
    // Saat dilimi tuzağı: UTC'ye göre ertesi güne sarkan bir maç (İstanbul'da 02:30)
    // Sağlayıcı bunu yanlış günde döndürse bile uygulama doğru güne koymalı.
    const late = fixturesFor(p.date)[0];
    late.fixture.id += 900; late.fixture.timestamp = ts(p.date, '23:59') + 2.5 * 3600; late.fixture.status.short = 'NS';
    late.goals = { home: null, away: null };
    response.push(late);
  } else if (url.pathname === '/fixtures' && p.id) {
    const f = fixturesFor(mockToday)[0];
    f.fixture.id = Number(p.id);
    f.events = [{ time: { elapsed: 23 }, team: f.teams.home, type: 'Goal', detail: 'Normal Goal', player: { id: 1, name: 'Test Oyuncu 9' }, assist: { id: 2, name: 'Test Oyuncu 10' } },
      { time: { elapsed: 41 }, team: f.teams.away, type: 'Card', detail: 'Yellow Card', player: { id: 3, name: 'Test Oyuncu 4' }, assist: {} }];
    const xi = (base) => [[1, 1], [2, 1], [2, 2], [2, 3], [2, 4], [3, 1], [3, 2], [3, 3], [4, 1], [4, 2], [4, 3]].map(([r, c], i) => ({ player: { id: base + i, name: `Oyuncu ${base + i}`, number: i + 1, pos: 'M', grid: `${r}:${c}` } }));
    f.lineups = [f.teams.home, f.teams.away].map((t, k) => ({ team: t, coach: { name: 'Test Hoca ' + k }, formation: '4-3-3', startXI: xi(k * 100), substitutes: xi(k * 100 + 50).slice(0, 5) }));
    f.statistics = [f.teams.home, f.teams.away].map((t, k) => ({ team: t, statistics: [{ type: 'Ball Possession', value: k ? '44%' : '56%' }, { type: 'Total Shots', value: 10 - k * 3 }, { type: 'Corner Kicks', value: 5 + k }] }));
    response = [f];
  } else if (url.pathname === '/teams' && p.id) {
    response = [{ team: { ...team(Number(p.id)), country: 'Turkey', founded: 1905 }, venue: { id: 1, name: 'Test Stadı', city: 'İstanbul', capacity: 50000, surface: 'grass' } }];
  } else if (url.pathname === '/players/squads') {
    response = [{ players: ['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'].flatMap((pos, i) => [0, 1].map(j => ({ id: 500 + i * 10 + j, name: `Test ${pos} ${j}`, age: 24 + j, number: i * 10 + j + 1, position: pos, photo: `https://media.api-sports.io/football/players/${500 + i * 10 + j}.png` }))) }];
  } else if (url.pathname === '/leagues') {
    response = [{ league: { id: 203, name: 'Süper Lig', logo: '' } }];
  } else if (url.pathname === '/standings') {
    if (p.season === '1999') errors = { plan: 'Free plans do not have access to this season.' };
    response = [{ league: { standings: [[1, 2, 3].map(r => ({ rank: r, team: team(r), points: 40 - r * 3, goalsDiff: 10 - r, form: 'WWDLW', description: r === 1 ? 'Promotion - Champions League' : null, all: { played: 15, win: 12 - r, draw: 2, lose: r, goals: { for: 30, against: 20 } }, update: '' }))] } }];
  }
  res.end(JSON.stringify({ errors, response }));
}

function start(port) {
  return new Promise(r => { const s = http.createServer(handle).listen(port, () => r(s)); });
}
module.exports = { start };
if (require.main === module) start(4555).then(() => console.log('mock on 4555'));
