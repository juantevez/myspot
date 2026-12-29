// localStorage con prefijo propio. Si está bloqueado o lleno, la app sigue sin guardar.
const PREFIJO = 'rockola:';
export function leer(clave, porDefecto) {
  try { return JSON.parse(localStorage.getItem(PREFIJO + clave)) ?? porDefecto; } catch { return porDefecto; }
}
export function guardar(clave, valor) {
  try { localStorage.setItem(PREFIJO + clave, JSON.stringify(valor)); } catch { /* sin espacio o modo privado */ }
}
