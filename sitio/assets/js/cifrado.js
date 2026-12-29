// Cifrado del catálogo: PBKDF2 + AES-GCM con Web Crypto. Lo usan el build (Node) y el navegador.
const ITERACIONES = 600_000;
const texto = new TextEncoder();
export class ErrorClave extends Error {}

const aBase64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const deBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const pasar = async (bytes, flujo) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(flujo)).arrayBuffer());
export const normalizarClave = (c) => String(c ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');

async function derivar(clave, sal, iterations, uso) {
  const base = await crypto.subtle.importKey('raw', texto.encode(normalizarClave(clave)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [uso]);
}

export async function cifrar(objeto, clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  // Se comprime antes: una vez cifrado ya no se puede
  const claro = await pasar(texto.encode(JSON.stringify(objeto)), new CompressionStream('gzip'));
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derivar(clave, sal, ITERACIONES, 'encrypt'), claro);
  return { iteraciones: ITERACIONES, sal: aBase64(sal), iv: aBase64(iv), datos: aBase64(new Uint8Array(datos)) };
}

export async function descifrar({ iteraciones, sal, iv, datos }, clave) {
  if (!normalizarClave(clave)) throw new ErrorClave('Falta la contraseña');
  if (!globalThis.crypto?.subtle) throw new Error('Para abrir el catálogo cifrado hay que entrar por https.');
  const llave = await derivar(clave, deBase64(sal), iteraciones, 'decrypt');
  let claro;
  try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(iv) }, llave, deBase64(datos)); } catch { throw new ErrorClave('La contraseña no es correcta'); }
  return JSON.parse(new TextDecoder().decode(await pasar(claro, new DecompressionStream('gzip'))));
}
