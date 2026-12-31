// Dibuja el ecualizador con el espectro ya calculado de cada tema (herramientas/espectro.mjs), al ritmo del reproductor.
// No usa Web Audio: en iPhone, eso corta la música con la pantalla bloqueada.
import { Pista } from './dibujos.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const mezcla = (a, b, t) => a + (b - a) * t;

/** Nivel de 0 a 1 de cada banda en el segundo t, interpolado entre cuadros. */
export function nivelesEn({ bandas, cps, cuadros }, t) {
  const total = Math.floor(cuadros.length / bandas), x = Math.max(0, t * cps), q = Math.floor(x);
  const valor = (k, b) => (k < total ? cuadros[k * bandas + b] / 255 : 0);
  return Array.from({ length: bandas }, (_, b) => mezcla(valor(q, b), valor(q + 1, b), x - q));
}
export function leerEspectro(bytes) {
  const [version, bandas, cps] = bytes;
  if (version !== 1 || !bandas || !cps) throw new Error('espectro desconocido');
  return { bandas, cps, cuadros: bytes.subarray(4) };
}

export class Ecualizador {
  #lienzo = null; #datos = null; #url = null; #cuadro = 0; #antes = 0;
  #niveles = Array(10).fill(0);
  #reloj = { leido: -1, en: 0 };
  visor = new Pista();
  esfera = null; // la pone Esfera: mientras está abierta, dibuja ella
  constructor(rep) {
    this.rep = rep;
    rep.addEventListener('cambio', () => this.despertar());
    quieto.addEventListener('change', () => this.despertar());
  }
  montar(lienzo) {
    this.#lienzo = lienzo;
    if (!lienzo) return;
    this.#medir();
    this.#pintar();
    this.despertar();
  }
  /** Dónde está el visor en la ventana, o null si no se ve. */
  recuadro() { return this.#lienzo?.isConnected ? this.#lienzo.getBoundingClientRect() : null; }
  /** Centro de cada celda en la ventana: de ahí salen los puntos de la esfera, y ahí vuelven. */
  origen() {
    const r = this.recuadro();
    if (!r) return [];
    const { left, top, width, height } = r;
    return this.visor.centros.map(([x, y]) => [left + x * width, top + y * height]);
  }
  despertar() {
    if (!this.#lienzo) return;
    this.#cargar();
    if (!this.#cuadro) { this.#antes = performance.now(); this.#cuadro = requestAnimationFrame((t) => this.#paso(t)); }
  }
  async #cargar() {
    const url = this.rep.pista?.espectro ?? null;
    if (url === this.#url) return;
    this.#url = url;
    this.#datos = null;
    if (!url) return;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      const datos = leerEspectro(new Uint8Array(await r.arrayBuffer()));
      if (url === this.#url) this.#datos = datos;
    } catch { /* sin datos queda apagado: la música sigue igual */ }
  }
  /** currentTime avanza a saltos en algunos navegadores: entre lectura y lectura completamos con el reloj. */
  #tiempo(ahora) {
    const leido = this.rep.audio.currentTime;
    if (leido !== this.#reloj.leido) this.#reloj = { leido, en: ahora };
    return leido + Math.min(0.3, (ahora - this.#reloj.en) / 1000);
  }
  #paso(ahora) {
    this.#cuadro = 0;
    if (!this.#lienzo?.isConnected) return;
    const dt = Math.min(0.1, Math.max(0, ahora - this.#antes) / 1000);
    this.#antes = ahora;
    const suena = this.rep.sonando && !quieto.matches;
    const meta = suena && this.#datos ? nivelesEn(this.#datos, this.#tiempo(ahora)) : null;
    let vivo = suena;
    this.#niveles = this.#niveles.map((n, b) => {
      const m = (meta?.[b] ?? 0) ** 1.6; // realza la diferencia entre golpe y fondo
      return m > n ? mezcla(n, m, Math.min(1, dt * 30)) : Math.max(m, n - dt * 2.4);
    });
    this.visor.avanzar(this.#niveles, dt);
    if (this.visor.picos.some((p) => p > 0.005)) vivo = true;
    if (this.esfera?.abierta && this.esfera.paso(this.#niveles, dt, suena)) vivo = true;
    if (!this.esfera?.abierta) this.#pintar();
    if (vivo) this.#cuadro = requestAnimationFrame((t) => this.#paso(t));
  }

  #medir() {
    const c = this.#lienzo, escala = Math.min(2, devicePixelRatio || 1);
    c.width = Math.round(c.clientWidth * escala);
    c.height = Math.round(c.clientHeight * escala);
    this.visor.medir(c.width, c.height);
  }
  #pintar() {
    const { width: W, height: H } = this.#lienzo, x = this.#lienzo.getContext('2d');
    x.clearRect(0, 0, W, H);
    this.visor.pintar(x, W, H);
  }
}
