// pages/news.js — Haberler (RSS kaynaklarından). Favori takımlara göre filtrelenebilir.
import { api } from '../api.js';
import { esc, ago, qs } from '../utils.js';
import { loader, errorBox } from '../components.js';
import { favorites } from '../store.js';

export async function render(el, _p, query) {
  const q = query.q || '';
  const favs = favorites.get().teams;
  el.innerHTML = `<div class="page-h"><div><h1>Haberler</h1><p>Takım ve lig haberleri — haber başlığına tıklayınca kaynak sitede açılır.</p></div></div>
    <div class="toolbar"><div class="chips"><a class="chip ${!q ? 'on' : ''}" href="#/haberler">Tümü</a>
      ${favs.map(t => `<a class="chip ${q === t.name ? 'on' : ''}" href="#/haberler${qs({ q: t.name })}">${esc(t.name)}</a>`).join('')}</div>
      <form id="nq" style="display:flex;gap:8px"><input class="input" name="q" placeholder="Haberlerde ara (örn. Galatasaray)" value="${esc(q)}"><button class="btn sm">Ara</button></form></div>
    <div id="nl">${loader()}</div>`;
  el.querySelector('#nq').onsubmit = e => { e.preventDefault(); location.hash = '#/haberler' + qs({ q: e.target.q.value.trim() }); };
  try {
    const r = await api('/news' + qs({ q, limit: 40 }));
    el.querySelector('#nl').innerHTML = r.items.length ? `<div class="news-cards">${r.items.map(n => `<a class="news-card" href="${esc(n.link)}" target="_blank" rel="noopener">
      <div class="ph">${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>
      <div class="bd"><span class="muted small">${esc(n.source)} · ${n.date ? ago(Date.parse(n.date)) : ''}</span><h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p></div></a>`).join('')}</div>`
      : `<section class="panel"><div class="empty">${q ? 'Bu aramaya uygun güncel haber bulunamadı.' : 'Haber kaynaklarına şu an ulaşılamadı.'}</div></section>`;
  } catch (err) { el.querySelector('#nl').innerHTML = errorBox(err); }
}
