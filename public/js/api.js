// api.js — Ön yüzün sunucuyla konuştuğu tek yer.
// Not: Burada API anahtarı YOK. Anahtar sadece sunucudaki .env dosyasında durur.
export class ApiError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

export async function api(path) {
  let res;
  try {
    res = await fetch('/api' + path, { cache: 'no-store' });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.', 'NETWORK');
  }
  let body;
  try { body = await res.json(); } catch { throw new ApiError('Sunucudan geçersiz cevap geldi.', 'BAD_RESPONSE'); }
  if (!res.ok || body.error) throw new ApiError(body.message || 'Veri alınamadı.', body.code);
  return body;
}
