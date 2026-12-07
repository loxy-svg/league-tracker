// ------------------------------------------------------------
// tools/update-standings.mjs
// GitHub Actions bu betiği her saat çalıştırır (.github/workflows/update-data.yml).
// TheSportsDB'den 6 ligin bütün haftalarının sonuçlarını alır, TAM puan
// tablosunu hesaplar ve docs/data/standings-<ligID>.json dosyalarına yazar.
// Site bu dosyaları okuduğu için ziyaretçiler tabloyu anında görür.
//
// Bitmiş haftalar docs/data/rounds/ içinde saklanır ve bir daha istenmez;
// böylece her çalışmada sadece devam eden haftalar yenilenir.
// Elle çalıştırmak için:  node tools/update-standings.mjs
// ------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TSDB_BASE || 'https://www.thesportsdb.com/api/v1/json/123/';
const SEASON = '2026-2027';
const LEAGUES = [4339, 4328, 4335, 4332, 4331, 4334];
const OUT = path.join(process.cwd(), 'docs', 'data');
const ROUNDS = path.join(OUT, 'rounds');
const FINISHED = ['FT', 'AET', 'PEN', 'Match Finished', 'AOT'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

let last = 0;
async function api(p) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = last + Number(process.env.TSDB_GAP_MS || 7000) - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(BASE + p, { headers: { 'user-agent': 'league-tracker-student-project' } });
      if (res.ok) return await res.json();
      console.log(`  HTTP ${res.status} → bekleniyor`);
    } catch (e) { console.log('  ağ hatası:', e.message); }
    await sleep(Number(process.env.TSDB_BACKOFF_MS || 65000)); // sınır 1 dakikada sıfırlanır
  }
  throw new Error('Veri alınamadı: ' + p);
}

const tiny = u => (u ? u.replace(/\/(tiny|small|medium)$/, '') + '/tiny' : null);
const done = evs => evs.length > 0 && evs.every(e => FINISHED.includes(e.strStatus) || e.strPostponed === 'yes');

async function getRound(lg, r) {
  const file = path.join(ROUNDS, `${lg}-${r}.json`);
  if (fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (done(saved)) return saved;
  }
  const evs = (await api(`eventsround.php?id=${lg}&r=${r}&s=${SEASON}`)).events || [];
  const slim = evs.map(e => ({
    idEvent: e.idEvent, strTimestamp: e.strTimestamp, strStatus: e.strStatus, strPostponed: e.strPostponed,
    idHomeTeam: e.idHomeTeam, idAwayTeam: e.idAwayTeam, strHomeTeam: e.strHomeTeam, strAwayTeam: e.strAwayTeam,
    strHomeTeamBadge: e.strHomeTeamBadge, strAwayTeamBadge: e.strAwayTeamBadge, intHomeScore: e.intHomeScore, intAwayScore: e.intAwayScore,
  }));
  fs.writeFileSync(file, JSON.stringify(slim));
  return slim;
}

function compute(events) {
  const rows = new Map();
  const row = (id, name, badge) => {
    if (!rows.has(id)) rows.set(id, { team: { id, name, logo: tiny(badge) }, played: 0, win: 0, draw: 0, lose: 0, goalsFor: 0, goalsAgainst: 0, points: 0, results: [] });
    return rows.get(id);
  };
  for (const ev of events) {
    const h = row(ev.idHomeTeam, ev.strHomeTeam, ev.strHomeTeamBadge);
    const a = row(ev.idAwayTeam, ev.strAwayTeam, ev.strAwayTeamBadge);
    if (!FINISHED.includes(ev.strStatus) || ev.intHomeScore == null || ev.intHomeScore === '') continue;
    const hs = Number(ev.intHomeScore), as = Number(ev.intAwayScore), t = Date.parse((ev.strTimestamp || '') + 'Z') || 0;
    for (const [x, gf, ga] of [[h, hs, as], [a, as, hs]]) {
      x.played++; x.goalsFor += gf; x.goalsAgainst += ga;
      const r = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      if (r === 'W') { x.win++; x.points += 3; } else if (r === 'D') { x.draw++; x.points++; } else x.lose++;
      x.results.push([t, r]);
    }
  }
  const table = [...rows.values()].map(x => ({
    ...x, goalsDiff: x.goalsFor - x.goalsAgainst,
    form: x.results.sort((p, q) => p[0] - q[0]).slice(-5).map(p => p[1]).join(''), description: '',
  })).sort((p, q) => q.points - p.points || q.goalsDiff - p.goalsDiff || q.goalsFor - p.goalsFor || p.team.name.localeCompare(q.team.name, 'tr'));
  table.forEach((x, i) => { x.rank = i + 1; delete x.results; });
  return table;
}

fs.mkdirSync(ROUNDS, { recursive: true });
let failures = 0;
for (const lg of LEAGUES) {
  try {
    const official = (await api(`lookuptable.php?l=${lg}&s=${SEASON}`)).table || [];
    const played = Math.max(0, ...official.map(t => Number(t.intPlayed) || 0));
    if (!played) { console.log(lg, 'henüz maç yok'); continue; }
    const events = [];
    for (let r = 1; r <= played + 1; r++) events.push(...await getRound(lg, r));
    const table = compute(events);
    fs.writeFileSync(path.join(OUT, `standings-${lg}.json`), JSON.stringify({ updatedAt: new Date().toISOString(), league: lg, season: SEASON, table }));
    console.log(lg, `→ ${table.length} takım, lider: ${table[0]?.team.name} ${table[0]?.points} puan`);
  } catch (e) {
    failures++;
    console.error(lg, 'HATA:', e.message);
  }
}
// Bazı ligler başarısız olsa bile biten ligler kaydedilir; bir sonraki saatlik
// çalışma kalan haftaları kaldığı yerden tamamlar.
if (failures) console.log(`${failures} lig bu sefer tamamlanamadı, bir sonraki çalışmada denenecek.`);
