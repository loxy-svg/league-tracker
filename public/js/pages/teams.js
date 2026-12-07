// pages/teams.js — Takımlar: seçilen ligin bütün takımları
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, img, qs } from '../utils.js';
import { loader, errorBox, leagueTabs, favButton } from '../components.js';

export async function render(el, _p, query) {
  const leagueId = Number(query.lig) || state.meta.leagues[0].id;
  el.innerHTML = `<div class="page-h"><div><h1>Takımlar</h1><p>Takım profili için logoya tıkla.</p></div></div>
    ${leagueTabs(leagueId, l => '#/takimlar' + qs({ lig: l.id }))}<div id="tm">${loader()}</div>`;
  const box = el.querySelector('#tm');
  try {
    // Takım listesini puan tablosundan alıyoruz (ekstra API isteği harcamamak için)
    const r = await api(`/standings/${leagueId}`);
    const teams = [...r.table].sort((a, b) => a.team.name.localeCompare(b.team.name, 'tr'));
    box.innerHTML = teams.length ? `<div class="grid g-3">${teams.map(t => `<div class="card-link">
        <a href="#/takim/${t.team.id}" style="display:flex;align-items:center;gap:14px;flex:1;min-width:0">${img(t.team.logo, t.team.name, 'logo', 48)}
        <div style="min-width:0"><h3>${esc(t.team.name)}</h3><span class="muted small">${t.rank}. sıra · ${t.points} puan</span></div></a>
        ${favButton(t.team).replace(/<span>.*?<\/span>/, '')}</div>`).join('')}</div>`
      : '<section class="panel"><div class="empty">Takım listesi henüz yayımlanmadı.</div></section>';
  } catch (err) { box.innerHTML = errorBox(err); }
}
