// Analiza un tema y devuelve cuánto suena cada banda, 15 veces por segundo, para el ecualizador del reproductor.
// Se hace antes de publicar: analizar en vivo (Web Audio) corta la música en el iPhone con la pantalla bloqueada.
// Formato: 4 bytes (versión, bandas, cuadros por segundo, 0) y después un byte por banda en cada cuadro.
import { spawn, spawnSync } from 'node:child_process';

const HZ = 22050, N = 2048, CPS = 15, BANDAS = 10;
const DESDE = 45, HASTA = 10000; // Hz
const RANGO = 28; // dB entre banda apagada y banda llena

export const claveEspectro = (claveAudio) => `${claveAudio.replace(/^audio\//, 'espectros/')}.bin`;
export const hayFfmpeg = () => spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

const ventana = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const cosenos = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N));
const senos = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / N));
function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let largo = 2; largo <= N; largo <<= 1) {
    const medio = largo >> 1, salto = N / largo;
    for (let i = 0; i < N; i += largo) for (let k = 0; k < medio; k++) {
      const c = cosenos[k * salto], s = senos[k * salto], a = i + k, b = a + medio;
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

/** Muestras mono a 22050 Hz → espectro listo para guardar. Función pura. */
export function calcular(muestras) {
  const paso = HZ / CPS, cuadros = Math.ceil(muestras.length / paso);
  const borde = Array.from({ length: BANDAS + 1 }, (_, b) => Math.round((DESDE * (HASTA / DESDE) ** (b / BANDAS) * N) / HZ));
  const db = Array.from({ length: BANDAS }, () => new Float32Array(cuadros));
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let q = 0; q < cuadros; q++) {
    const ini = Math.round(q * paso) - N / 2;
    for (let i = 0, j = ini; i < N; i++, j++) re[i] = j >= 0 && j < muestras.length ? muestras[j] * ventana[i] : 0;
    im.fill(0);
    fft(re, im);
    for (let b = 0; b < BANDAS; b++) {
      let e = 0;
      const hasta = Math.max(borde[b] + 1, borde[b + 1]);
      for (let k = borde[b]; k < hasta; k++) e += re[k] ** 2 + im[k] ** 2;
      db[b][q] = 10 * Math.log10(e + 1e-9);
    }
  }
  // Cada banda se mide contra su propio máximo: si no, los graves taparían siempre a los agudos
  const techos = db.map((x) => Float32Array.from(x).sort()[Math.floor(cuadros * 0.98)] ?? 0);
  const minimo = Math.max(...techos) - 50;
  const salida = Buffer.alloc(4 + cuadros * BANDAS);
  salida.set([1, BANDAS, CPS, 0]);
  for (let b = 0; b < BANDAS; b++) {
    const techo = Math.max(techos[b], minimo, 0);
    for (let q = 0; q < cuadros; q++) salida[4 + q * BANDAS + b] = Math.round(255 * Math.min(1, Math.max(0, 1 + (db[b][q] - techo) / RANGO)));
  }
  return salida;
}

export async function analizar(archivo) {
  const h = spawn('ffmpeg', ['-v', 'error', '-i', archivo, '-map', '0:a:0', '-ac', '1', '-ar', String(HZ), '-f', 'f32le', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const partes = [];
  let error = '';
  h.stdout.on('data', (d) => partes.push(d));
  h.stderr.on('data', (d) => { error += d; });
  const codigo = await new Promise((listo, mal) => { h.on('error', mal); h.on('close', listo); });
  const b = Buffer.concat(partes);
  if (codigo || b.length < 4) throw new Error(`ffmpeg no pudo leer el tema: ${error.trim().split('\n')[0] || 'sin audio'}`);
  const n = b.length >> 2;
  return calcular(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + n * 4)));
}
