// pages/standings.js — Puan durumu (6 lig, sekmelerle)
import { state } from '../state.js';
import { esc } from '../utils.js';
import { standingsTable, loader, errorBox, freshness, leagueTabs } from '../components.js';
import { favorites } from '../store.js';
import { LEAGUES, standings } from '../data.js';

export async function render(el, [id]) {
  const lg = LEAGUES.find(l => l.id === Number(id)) || LEAGUES[0];
  el.innerHTML = `<div class="page-h"><div><h1>Puan Durumu</h1><p>${esc(state.meta.seasonLabel)} sezonu</p></div></div>
    ${leagueTabs(lg.id, l => `#/puan-durumu/${l.id}`)}
    <section class="panel" id="st">${loader()}</section>`;
  const box = el.querySelector('#st');
  try {
    const r = await standings(lg.id);
    box.innerHTML = `<header class="panel-h"><h2>${esc(lg.name)}</h2>${r.stale ? '' : freshness(r)}</header>
      ${r.stale ? freshness(r) : ''}
      ${standingsTable(r.table, { highlight: favorites.get().teams.map(t => String(t.id)) })}
      <div class="legend"><span>O: Oynanan · G: Galibiyet · B: Beraberlik · M: Mağlubiyet · AG/YG: Atılan/Yenilen gol · AV: Averaj · P: Puan</span></div>`;
  } catch (err) { box.innerHTML = errorBox(err); }
}
