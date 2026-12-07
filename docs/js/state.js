// state.js — Uygulama genelinde paylaşılan bilgiler
// meta: sunucudan gelen "bugün", sezon, ligler vb.
export const state = {
  meta: null,
  timers: [], // sayfa değişince temizlenen zamanlayıcılar
};

export function addTimer(id) { state.timers.push(id); }
export function clearTimers() { state.timers.forEach(clearInterval); state.timers = []; }
