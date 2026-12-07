// pages/leagues.js — Takip edilen 6 lig
import { state } from '../state.js';
import { esc, img } from '../utils.js';
import { icon } from '../components.js';
import { favorites } from '../store.js';

export async function render(el) {
  const draw = () => {
    el.innerHTML = `<div class="page-h"><div><h1>Ligler</h1><p>${esc(state.meta.seasonLabel)} sezonunda takip edilen ligler. Yıldızla favori liglerini seç — ana sayfa favori ligini gösterir.</p></div></div>
      <div class="grid g-3">${state.meta.leagues.map(l => `
        <div class="card-link">
          <a href="#/lig/${l.id}" style="display:flex;align-items:center;gap:14px;flex:1">
            ${img(`https://media.api-sports.io/football/leagues/${l.id}.png`, l.name, 'logo-xl on-white', 56)}
            <div><h3>${esc(l.name)}</h3><span class="muted">${esc(l.country)}</span></div></a>
          <button class="fav-btn ${favorites.isLeague(l.id) ? 'on' : ''}" data-league="${l.id}" aria-label="Favori lig">${icon.star}</button>
        </div>`).join('')}</div>`;
    el.querySelectorAll('[data-league]').forEach(b => b.onclick = () => { favorites.toggleLeague(Number(b.dataset.league)); draw(); });
  };
  draw();
}
