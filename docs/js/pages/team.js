// pages/team.js — Takım profili
import { esc, img } from '../utils.js';
import { panel, loader, errorBox, matchRow, standingsTable, favButton } from '../components.js';
import { LEAGUES, team as getTeam, teamPlayers, teamLast, teamNext, fullStandings } from '../data.js';

const GROUPS = [
  ['Kaleci', /goal/i], ['Defans', /back|defen/i], ['Orta Saha', /midfield/i], ['Forvet', /forward|wing|striker|attack/i],
];
const big = url => (url ? url.replace(/\/(tiny|small|medium)$/, '') + '/small' : null);

export async function render(el, [id]) {
  el.innerHTML = loader('Takım bilgileri alınıyor…');
  let t = null, firstErr = null;
  // En fazla 5 saniye bekle; veri kaynağı yoğunsa yedeğe geç
  const timeout = new Promise(r => setTimeout(() => r(null), 5000));
  try { t = await Promise.race([getTeam(id), timeout]); } catch (err) { firstErr = err; }
  // Veri kaynağı yoğunsa takımı sitenin kendi hazır puan tablolarından bul
  if (!t) t = await teamFromStandings(id);
  if (!t) { el.innerHTML = firstErr ? errorBox(firstErr) : '<section class="panel"><div class="empty">Takım bulunamadı.</div></section>'; return; }
  const lg = LEAGUES.find(l => l.id === Number(t.idLeague));
  const teamObj = { id: t.idTeam, name: t.strTeam, logo: t.strBadge ? t.strBadge + '/tiny' : null };

  el.innerHTML = `<div class="profile-h">
      ${img(big(t.strBadge), t.strTeam, 'logo-xl')}
      <div class="info"><h1>${esc(t.strTeam)}</h1>
        <div class="meta">
          ${lg ? `<a href="#/puan-durumu/${lg.id}">${esc(lg.name)}</a>` : t.strLeague ? `<span>${esc(t.strLeague)}</span>` : ''}
          ${t.strLocation ? `<span>${esc(t.strLocation)}</span>` : ''}
          ${t.intFormedYear ? `<span>Kuruluş: ${esc(t.intFormedYear)}</span>` : ''}
          ${t.strStadium ? `<span>🏟 ${esc(t.strStadium)}</span>` : ''}
        </div>
        <div class="meta" id="t-coach"></div>
      </div>
      <div>${favButton(teamObj)}</div>
    </div>
    <div class="grid g-side">
      <div class="grid" style="align-content:start"><div id="t-matches"></div><div id="t-squad"></div></div>
      <div class="grid" style="align-content:start"><div id="t-table"></div>
        ${t.strStadium ? panel('Stadyum', `${t.strStadiumThumb ? `<img src="${esc(t.strStadiumThumb)}/small" alt="${esc(t.strStadium)}" style="width:100%;display:block" onerror="this.remove()">` : ''}
          <dl class="kv"><dt>Ad</dt><dd>${esc(t.strStadium)}</dd><dt>Şehir</dt><dd>${esc(t.strLocation || '—')}</dd>
          <dt>Kapasite</dt><dd>${t.intStadiumCapacity ? Number(t.intStadiumCapacity).toLocaleString('tr-TR') : '—'}</dd></dl>`) : ''}
      </div>
    </div>`;

  const set = (sel, html) => { const b = el.querySelector(sel); if (b) b.innerHTML = html; };
  set('#t-matches', panel('Son ve Gelecek Maçlar', loader()));
  set('#t-squad', panel('Kadro', loader()));
  if (lg) set('#t-table', panel('Puan Durumu', loader()));

  Promise.all([teamLast(id).catch(() => []), teamNext(id).catch(() => [])]).then(([last, next]) => {
    set('#t-matches', panel('Son ve Gelecek Maçlar',
      `<div class="group-h">Son maçlar</div>${last.length ? [...last].sort((a, b) => b.timestamp - a.timestamp).map(f => matchRow(f, { showDate: true })).join('') : '<div class="empty">Maç bilgisi yok</div>'}
       <div class="group-h">Gelecek maçlar</div>${next.length ? next.map(f => matchRow(f, { showDate: true })).join('') : '<div class="empty">Planlanmış maç bilgisi yok</div>'}`));
  });

  if (lg) fullStandings(lg.id, (n, total) => set('#t-table', panel('Puan Durumu', `<div class="loader small"><span class="spinner"></span>Hesaplanıyor (${n}/${total})</div>`))).then(r => {
    const i = r.table.findIndex(x => String(x.team.id) === String(id));
    const from = Math.max(0, Math.min(i - 3, r.table.length - 7));
    set('#t-table', panel('Puan Durumu', standingsTable(i >= 0 ? r.table.slice(from, from + 7) : r.table, { compact: true, highlight: [String(id)] }), { link: { href: `#/puan-durumu/${lg.id}`, text: 'Tümü' } }));
  }).catch(err => set('#t-table', panel('Puan Durumu', errorBox(err, false))));

  teamPlayers(id).then(players => {
    const coach = players.find(p => /manager|coach/i.test(p.strPosition || ''));
    if (coach) set('#t-coach', `<span>Teknik direktör: <b>${esc(coach.strPlayer)}</b></span>`);
    const squad = players.filter(p => p !== coach && !/manager|coach|assistant/i.test(p.strPosition || ''));
    const used = new Set();
    const html = GROUPS.map(([name, re]) => {
      const ps = squad.filter(p => !used.has(p) && re.test(p.strPosition || ''));
      ps.forEach(p => used.add(p));
      return ps.length ? card(name, ps) : '';
    }).join('') + (squad.some(p => !used.has(p)) ? card('Diğer', squad.filter(p => !used.has(p))) : '');
    set('#t-squad', panel(`Kadro${squad.length ? ` (${squad.length})` : ''}`, squad.length ? html : '<div class="empty">Kadro bilgisi bu veri kaynağında yok.</div>'));
  }).catch(err => set('#t-squad', panel('Kadro', errorBox(err, false))));
}

async function teamFromStandings(id) {
  for (const lg of LEAGUES) {
    try {
      const r = await fullStandings(lg.id);
      const row = r.table.find(x => String(x.team.id) === String(id));
      if (row) return { idTeam: row.team.id, strTeam: row.team.name, strBadge: row.team.logo ? row.team.logo.replace(/\/tiny$/, '') : null, idLeague: lg.id };
    } catch { /* sıradaki ligi dene */ }
  }
  return null;
}

function card(name, ps) {
  return `<div class="squad-group"><h3>${name}</h3><div class="squad">${ps.map(p => `<a class="p-card" href="#/oyuncu/${p.idPlayer}">
    ${img(p.strCutout ? p.strCutout + '/tiny' : p.strThumb ? p.strThumb + '/tiny' : null, p.strPlayer, 'photo')}
    <div><div class="nm">${esc(p.strPlayer)}</div><div class="sub">${esc(p.strPosition || '')}${p.strNationality ? ' · ' + esc(p.strNationality) : ''}</div></div>
    ${p.strNumber ? `<span class="num">${esc(p.strNumber)}</span>` : ''}</a>`).join('')}</div></div>`;
}
