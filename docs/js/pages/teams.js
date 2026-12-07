// pages/teams.js — Seçilen ligin takımları
import { esc, img, qs } from '../utils.js';
import { loader, errorBox, leagueTabs, favButton } from '../components.js';
import { LEAGUES, leagueTeams, fullStandings } from '../data.js';

export async function render(el, _p, query) {
  const lg = LEAGUES.find(l => l.id === Number(query.lig)) || LEAGUES[0];
  el.innerHTML = `<div class="page-h"><div><h1>Takımlar</h1><p>Takım profili için takıma tıkla, ★ ile favorilerine ekle.</p></div></div>
    ${leagueTabs(lg.id, l => '#/takimlar' + qs({ lig: l.id }))}<div id="tm">${loader()}</div>`;
  const box = el.querySelector('#tm');
  try {
    let teams = await leagueTeams(lg.id).catch(() => []);
    if (teams.length < 10) {
      teams = (await fullStandings(lg.id, (n, total) => {
        box.innerHTML = `<div class="loader"><span class="spinner"></span>Takımlar yükleniyor… (${n}/${total})</div>`;
      })).table.map(r => r.team);
    }
    teams.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    box.innerHTML = teams.length ? `<div class="grid g-3">${teams.map(t => `<div class="card-link">
        <a href="#/takim/${t.id}" style="display:flex;align-items:center;gap:14px;flex:1;min-width:0">${img(t.logo, t.name, 'logo', 48)}
        <div style="min-width:0"><h3>${esc(t.name)}</h3>${t.stadium ? `<span class="muted small">${esc(t.stadium)}</span>` : ''}</div></a>
        ${favButton(t).replace(/<span>.*?<\/span>/, '')}</div>`).join('')}</div>`
      : '<section class="panel"><div class="empty">Takım listesi şu an alınamadı.</div></section>';
  } catch (err) { box.innerHTML = errorBox(err); }
}
