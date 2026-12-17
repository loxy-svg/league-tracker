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
    // 1) Önce sitenin kendi hazır puan tablosundan takımları al (anında açılır)
    let teams = [];
    try { teams = (await fullStandings(lg.id, (n, total) => {
      box.innerHTML = `<div class="loader"><span class="spinner"></span>Takımlar yükleniyor… (${n}/${total})</div>`;
    })).table.map(r => r.team); } catch { /* aşağıda veri kaynağını dene */ }
    // 2) Olmazsa veri kaynağından iste
    if (teams.length < 10) teams = await leagueTeams(lg.id).catch(() => []);
    // 3) Stadyum adlarını arka planda ekle (gelmezse sorun değil)
    if (teams.length && !teams[0].stadium) leagueTeams(lg.id).then(list => {
      if (!document.body.contains(box)) return;
      const byId = new Map(list.map(t => [String(t.id), t.stadium]));
      box.querySelectorAll('[data-stadium]').forEach(s => { const v = byId.get(s.dataset.stadium); if (v) s.textContent = v; });
    }).catch(() => {});
    teams.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    box.innerHTML = teams.length ? `<div class="grid g-3">${teams.map(t => `<div class="card-link">
        <a href="#/takim/${t.id}" style="display:flex;align-items:center;gap:14px;flex:1;min-width:0">${img(t.logo, t.name, 'logo', 48)}
        <div style="min-width:0"><h3>${esc(t.name)}</h3><span class="muted small" data-stadium="${esc(t.id)}">${esc(t.stadium || '')}</span></div></a>
        ${favButton(t).replace(/<span>.*?<\/span>/, '')}</div>`).join('')}</div>`
      : '<section class="panel"><div class="empty">Takım listesi şu an alınamadı.</div></section>';
  } catch (err) { box.innerHTML = errorBox(err); }
}
