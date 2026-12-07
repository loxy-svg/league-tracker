// pages/favorites.js — Favori takımlar, bildirim ayarı, favorilerin bugünkü maçları
import { state } from '../state.js';
import { esc, img } from '../utils.js';
import { panel, matchRow, loader, icon } from '../components.js';
import { favorites, notifications } from '../store.js';
import { loadDay } from './home.js';

export async function render(el) {
  const f = favorites.get();
  const notifyState = !notifications.supported() ? 'Bu tarayıcı bildirimleri desteklemiyor.'
    : notifications.enabled() ? 'Açık — site açıkken favori takımlarının maçlarında gol, başlama ve bitiş bildirimi alırsın.' : 'Kapalı';
  el.innerHTML = `<div class="page-h"><div><h1>Favorilerim</h1><p>Favoriler bu tarayıcıda saklanır.</p></div></div>
    <div class="grid g-side">
      <div class="grid" style="align-content:start">
        <div id="fav-today"></div>
        ${panel('Favori Takımlar', f.teams.length ? `<div class="squad" style="padding-top:14px">${f.teams.map(t => `<div class="p-card"><a href="#/takim/${t.id}" style="display:flex;align-items:center;gap:10px;flex:1">${img(t.logo, t.name, 'logo', 36)}<span class="nm">${esc(t.name)}</span></a>
            <button class="fav-btn on" data-fav-team='${esc(JSON.stringify(t))}' aria-label="Favoriden çıkar">${icon.star}</button></div>`).join('')}</div>`
          : '<div class="empty">Henüz favori takım yok. <a href="#/takimlar" style="color:#a8b6ff">Takımlar</a> sayfasından ★ ile ekleyebilirsin.</div>', { iconHtml: icon.star })}
      </div>
      <div>${panel('Maç Bildirimleri', `<div class="pad"><p>${esc(notifyState)}</p>
        ${notifications.supported() ? (notifications.enabled() ? '<button class="btn ghost" id="n-off">Bildirimleri kapat</button>' : '<button class="btn" id="n-on">Bildirimleri aç</button>') : ''}
        <p class="muted small">Bildirimler sitenin açık olduğu sekmede çalışır.</p></div>`, { iconHtml: icon.bell })}</div>
    </div>`;
  el.querySelector('#n-on')?.addEventListener('click', async () => { await notifications.enable(); render(el); });
  el.querySelector('#n-off')?.addEventListener('click', () => { notifications.disable(); render(el); });
  window.addEventListener('favchange', () => location.hash.startsWith('#/favoriler') && render(el), { once: true });

  const ids = new Set(f.teams.map(t => String(t.id)));
  if (!ids.size) return;
  const box = el.querySelector('#fav-today');
  box.innerHTML = panel('Favorilerimin Bugünkü Maçları', loader());
  loadDay(state.meta.today, u => {
    if (!document.body.contains(box)) return;
    const list = u.fixtures.filter(x => ids.has(String(x.home.id)) || ids.has(String(x.away.id)));
    notifications.check(u.fixtures);
    box.innerHTML = panel('Favorilerimin Bugünkü Maçları', list.length ? list.map(x => matchRow(x)).join('')
      : u.done < u.total ? loader() : '<div class="empty">Favori takımlarının bugün maçı yok.</div>');
  });
}
