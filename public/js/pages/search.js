// pages/search.js — Takım ve oyuncu arama sonuçları
import { api } from '../api.js';
import { esc, img } from '../utils.js';
import { panel, loader, errorBox } from '../components.js';

export async function render(el, _p, query) {
  const q = (query.q || '').trim();
  document.querySelector('#search-form input').value = q;
  el.innerHTML = `<div class="page-h"><div><h1>Arama: “${esc(q)}”</h1></div></div><div id="sr">${loader('Aranıyor…')}</div>`;
  const box = el.querySelector('#sr');
  try {
    const r = await api('/search?q=' + encodeURIComponent(q));
    box.innerHTML = `<div class="grid g-2">
      ${panel(`Takımlar (${r.teams.length})`, r.teams.length ? `<div class="squad" style="padding-top:14px">${r.teams.map(t => `<a class="p-card" href="#/takim/${t.id}">${img(t.logo, t.name, 'logo', 36)}<div><div class="nm">${esc(t.name)}</div><div class="sub">${esc(t.country || '')}</div></div></a>`).join('')}</div>` : '<div class="empty">Takım bulunamadı.</div>')}
      ${panel(`Oyuncular (${r.players.length})`, r.players.length ? `<div class="squad" style="padding-top:14px">${r.players.map(p => `<a class="p-card" href="#/oyuncu/${p.id}">${img(p.photo, p.name, 'photo')}<div><div class="nm">${esc(p.name)}</div><div class="sub">${esc(p.nationality || '')}${p.age ? ' · ' + p.age + ' yaş' : ''}</div></div></a>`).join('')}</div>` : '<div class="empty">Oyuncu bulunamadı.</div>')}
    </div>`;
  } catch (err) { box.innerHTML = errorBox(err, false); }
}
