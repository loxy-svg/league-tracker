// pages/standings.js — Puan durumu (6 lig, sekmelerle)
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, img } from '../utils.js';
import { standingsTable, loader, errorBox, freshness, leagueTabs } from '../components.js';
import { favorites } from '../store.js';

export async function render(el, [id]) {
  const leagueId = Number(id) || state.meta.leagues[0].id;
  el.innerHTML = `<div class="page-h"><div><h1>Puan Durumu</h1><p>${esc(state.meta.seasonLabel)} sezonu · tamamlanan maçlardan sonra güncellenir</p></div></div>
    ${leagueTabs(leagueId, l => `#/puan-durumu/${l.id}`)}
    <section class="panel" id="st">${loader()}</section>`;
  const box = el.querySelector('#st');
  try {
    const r = await api(`/standings/${leagueId}`);
    box.innerHTML = `<header class="panel-h"><h2>${img(`https://media.api-sports.io/football/leagues/${leagueId}.png`, r.league.name, 'lg-logo')}${esc(r.league.name)}</h2>${r.stale ? '' : freshness(r)}
      <a class="more" href="#/lig/${leagueId}">Lig sayfası →</a></header>
      ${r.stale ? freshness(r) : ''}
      ${standingsTable(r.table, { highlight: favorites.get().teams.map(t => t.id) })}
      <div class="legend"><span><i style="background:#4f8cff"></i>Şampiyonlar Ligi</span><span><i style="background:var(--orange)"></i>Avrupa Ligi</span>
      <span><i style="background:var(--green)"></i>Konferans Ligi</span><span><i style="background:var(--red)"></i>Küme düşme</span>
      <span>O: Oynanan · G: Galibiyet · B: Beraberlik · M: Mağlubiyet · AG/YG: Atılan/Yenilen gol · AV: Averaj · P: Puan</span></div>`;
  } catch (err) {
    box.innerHTML = errorBox(err);
  }
}
