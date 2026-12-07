// pages/favorites.js — Favori takımlar, favori ligler, bildirim ayarı ve favorilerin bugünkü maçları
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, img } from '../utils.js';
import { panel, matchRow, loader, errorBox, icon } from '../components.js';
import { favorites, notifications } from '../store.js';

export async function render(el) {
  const f = favorites.get();
  const leagues = state.meta.leagues.filter(l => f.leagues.includes(l.id));
  const notifyState = !notifications.supported() ? 'Bu tarayıcı bildirimleri desteklemiyor.'
    : notifications.enabled() ? 'Açık — site açıkken favori takımlarının maçlarında gol, başlama ve bitiş bildirimi alırsın.'
    : 'Kapalı';

  el.innerHTML = `<div class="page-h"><div><h1>Favorilerim</h1><p>Favoriler bu tarayıcıda saklanır.</p></div></div>
    <div class="grid g-side">
      <div class="grid" style="align-content:start">
        <div id="fav-today"></div>
        ${panel('Favori Takımlar', f.teams.length ? `<div class="squad" style="padding-top:14px">${f.teams.map(t => `<div class="p-card"><a href="#/takim/${t.id}" style="display:flex;align-items:center;gap:10px;flex:1">${img(t.logo, t.name, 'logo', 36)}<span class="nm">${esc(t.name)}</span></a>
            <button class="fav-btn on" data-fav-team='${esc(JSON.stringify(t))}' aria-label="Favoriden çıkar">${icon.star}</button></div>`).join('')}</div>`
          : '<div class="empty">Henüz favori takım yok. Bir takım profilinde ★ <b>Favorilere ekle</b> düğmesine bas.</div>', { iconHtml: icon.star })}
        ${panel('Favori Ligler', leagues.length ? `<div class="chips pad">${leagues.map(l => `<a class="chip on" href="#/lig/${l.id}">${esc(l.name)}</a>`).join('')}</div>`
          : '<div class="empty">Favori lig seçmek için <a href="#/ligler" style="color:#a8b6ff">Ligler</a> sayfasına git.</div>')}
      </div>
      <div id="bildirim">${panel('Maç Bildirimleri', `<div class="pad"><p>${esc(notifyState)}</p>
        ${notifications.supported() ? (notifications.enabled() ? '<button class="btn ghost" id="n-off">Bildirimleri kapat</button>' : '<button class="btn" id="n-on">Bildirimleri aç</button>') : ''}
        <p class="muted small">Not: Bildirimler sitenin açık olduğu sekmede çalışır (sayfa canlı skorları düzenli aralıklarla yeniler).</p></div>`, { iconHtml: icon.bell })}</div>
    </div>`;
  el.querySelector('#n-on')?.addEventListener('click', async () => { await notifications.enable(); render(el); });
  el.querySelector('#n-off')?.addEventListener('click', () => { notifications.disable(); render(el); });
  window.addEventListener('favchange', () => location.hash.startsWith('#/favoriler') && render(el), { once: true });

  const box = el.querySelector('#fav-today');
  const ids = new Set(f.teams.map(t => t.id));
  if (!ids.size) return;
  box.innerHTML = panel('Favorilerimin Bugünkü Maçları', loader());
  try {
    const { today, range } = state.meta;
    if (today < range.from || today > range.to) { box.innerHTML = ''; return; }
    const r = await api(`/fixtures?date=${today}`);
    const list = r.fixtures.filter(x => ids.has(x.home.id) || ids.has(x.away.id));
    notifications.check(r.fixtures);
    box.innerHTML = panel('Favorilerimin Bugünkü Maçları', list.length ? list.map(x => matchRow(x)).join('') : '<div class="empty">Favori takımlarının bugün maçı yok.</div>');
  } catch (err) { box.innerHTML = panel('Favorilerimin Bugünkü Maçları', errorBox(err)); }
}
