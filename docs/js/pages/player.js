// pages/player.js — Oyuncu profili
import { esc, img, longDate } from '../utils.js';
import { panel, loader, errorBox } from '../components.js';
import { player } from '../data.js';

const POS = [[/goal/i, 'Kaleci'], [/back|defen/i, 'Defans'], [/midfield/i, 'Orta Saha'], [/forward|wing|striker|attack/i, 'Forvet']];
const posTr = p => (POS.find(([re]) => re.test(p || '')) || [null, p || '—'])[1];

export async function render(el, [id]) {
  el.innerHTML = loader('Oyuncu bilgileri alınıyor…');
  let p;
  try { p = await player(id); } catch (err) { el.innerHTML = errorBox(err); return; }
  if (!p) { el.innerHTML = '<section class="panel"><div class="empty">Oyuncu bulunamadı.</div></section>'; return; }
  const photo = p.strCutout || p.strThumb || p.strRender;
  const age = p.dateBorn ? Math.floor((Date.now() - Date.parse(p.dateBorn)) / (365.25 * 864e5)) : null;
  const desc = p.strDescriptionTR || p.strDescriptionEN || '';

  el.innerHTML = `<div class="profile-h">
      ${img(photo ? photo + '/small' : null, p.strPlayer, 'photo-xl')}
      <div class="info"><h1>${esc(p.strPlayer)}</h1>
        <div class="meta">
          ${p.idTeam ? `<a href="#/takim/${p.idTeam}">${esc(p.strTeam || '')}</a>` : ''}
          <span>Mevki: <b>${esc(posTr(p.strPosition))}</b></span>
          <span>Forma no: <b>${esc(p.strNumber || '—')}</b></span>
        </div>
      </div>
    </div>
    <div class="grid g-side">
      ${panel('Hakkında', desc ? `<p class="pad" style="margin:0;white-space:pre-line">${esc(desc.slice(0, 1200))}${desc.length > 1200 ? '…' : ''}</p>` : '<div class="empty">Açıklama yok.</div>')}
      ${panel('Bilgiler', `<dl class="kv">
        <dt>Uyruk</dt><dd>${esc(p.strNationality || '—')}</dd>
        <dt>Doğum tarihi</dt><dd>${p.dateBorn ? esc(longDate(p.dateBorn).split(' ').slice(0, 3).join(' ')) + (age ? ` (${age} yaş)` : '') : '—'}</dd>
        <dt>Doğum yeri</dt><dd>${esc(p.strBirthLocation || '—')}</dd>
        <dt>Boy</dt><dd>${esc(p.strHeight || '—')}</dd>
        <dt>Kilo</dt><dd>${esc(p.strWeight || '—')}</dd>
        <dt>Mevki</dt><dd>${esc(p.strPosition || '—')}</dd>
        <dt>Ayak</dt><dd>${esc(p.strSide || '—')}</dd></dl>`)}
    </div>`;
}
