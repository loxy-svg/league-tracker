// pages/standings.js — Puan durumu (6 lig, sekmelerle)
import { state } from '../state.js';
import { esc } from '../utils.js';
import { standingsTable, loader, errorBox, freshness, leagueTabs } from '../components.js';
import { favorites } from '../store.js';
import { LEAGUES, fullStandings } from '../data.js';

export async function render(el, [id]) {
  const lg = LEAGUES.find(l => l.id === Number(id)) || LEAGUES[0];
  el.innerHTML = `<div class="page-h"><div><h1>Puan Durumu</h1><p>${esc(state.meta.seasonLabel)} sezonu</p></div></div>
    ${leagueTabs(lg.id, l => `#/puan-durumu/${l.id}`)}
    <section class="panel" id="st">${loader()}</section>`;
  const box = el.querySelector('#st');
  try {
    const r = await fullStandings(lg.id, (n, total) => {
      box.innerHTML = `<div class="loader"><span class="spinner"></span>Puan tablosu hesaplanıyor… (${n}/${total} hafta)</div>`;
    });
    box.innerHTML = `<header class="panel-h"><h2>${esc(lg.name)}</h2>${r.stale ? '' : freshness(r)}</header>
      ${r.stale ? freshness(r) : ''}
      ${standingsTable(r.table, { highlight: favorites.get().teams.map(t => String(t.id)) })}
      <div class="legend">${r.computed ? '<span>Tablo, sezonun bütün maç sonuçlarından hesaplanır. Puanları eşit takımlarda sıralama averaja göredir; ligin resmi ikili averaj kuralı ve olası puan silme cezaları yansımayabilir.</span>' : ''}<span>O: Oynanan · G: Galibiyet · B: Beraberlik · M: Mağlubiyet · AG/YG: Atılan/Yenilen gol · AV: Averaj · P: Puan</span></div>`;
  } catch (err) { box.innerHTML = errorBox(err); }
}
