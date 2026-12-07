// pages/venue.js — Stadyum bilgileri
import { api } from '../api.js';
import { esc } from '../utils.js';
import { panel, loader, errorBox } from '../components.js';

export async function render(el, [id]) {
  el.innerHTML = loader();
  try {
    const { venue: v } = await api(`/venues/${id}`);
    if (!v) { el.innerHTML = '<section class="panel"><div class="empty">Stadyum bulunamadı.</div></section>'; return; }
    el.innerHTML = `<div class="page-h"><div><h1>${esc(v.name)}</h1><p>${esc([v.city, v.country].filter(Boolean).join(', '))}</p></div></div>
      <div class="grid g-2">
        ${v.image ? `<section class="panel"><img src="${esc(v.image)}" alt="${esc(v.name)}" style="width:100%;display:block" onerror="this.parentNode.remove()"></section>` : ''}
        ${panel('Stadyum Bilgileri', `<dl class="kv"><dt>Adres</dt><dd>${esc(v.address || '—')}</dd><dt>Şehir</dt><dd>${esc(v.city || '—')}</dd>
          <dt>Kapasite</dt><dd>${v.capacity ? v.capacity.toLocaleString('tr-TR') + ' kişi' : '—'}</dd><dt>Zemin</dt><dd>${esc(v.surface || '—')}</dd></dl>`)}
      </div>`;
  } catch (err) { el.innerHTML = errorBox(err); }
}
