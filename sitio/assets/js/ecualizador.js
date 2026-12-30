// Dibuja el ecualizador con el espectro ya calculado de cada tema (herramientas/espectro.mjs), al ritmo del reproductor.
// No usa Web Audio: en iPhone, eso corta la música con la pantalla bloqueada.
const FILAS = 9;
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
  #niveles = Array(10).fill(0); #picos = Array(10).fill(0);
  #reloj = { leido: -1, en: 0 };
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
  /** Centro de cada celda en la ventana: de ahí salen los puntos de la esfera, y ahí vuelven. */
  origen() {
    if (!this.#lienzo?.isConnected) return [];
    const { left, top, width, height } = this.#lienzo.getBoundingClientRect();
    return this.centros.map(([x, y]) => [left + x * width, top + y * height]);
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
      const v = m > n ? mezcla(n, m, Math.min(1, dt * 30)) : Math.max(m, n - dt * 2.4);
      this.#picos[b] = Math.max(v, this.#picos[b] - dt * 0.55);
      if (this.#picos[b] > 0.005) vivo = true;
      return v;
    });
    if (this.esfera?.abierta && this.esfera.paso(this.#niveles, dt, suena)) vivo = true;
    if (!this.esfera?.abierta) this.#pintar();
    if (vivo) this.#cuadro = requestAnimationFrame((t) => this.#paso(t));
  }

  #medir() {
    const c = this.#lienzo, escala = Math.min(2, devicePixelRatio || 1);
    const W = c.width = Math.round(c.clientWidth * escala), H = c.height = Math.round(c.clientHeight * escala);
    const cols = this.#niveles.length * 2 - 1;
    // Pista en perspectiva: se abre desde el fondo y cae hacia los costados
    const punto = (u, s) => [W / 2 + u * W * mezcla(0.13, 0.5, s ** 1.25), H * (mezcla(0.46, 0.92, s ** 1.35) + u * u * mezcla(0.03, 0.16, s))];
    const poligono = (ps) => { const p = new Path2D(); ps.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
    this.celdas = Array.from({ length: cols }, (_, k) => Array.from({ length: FILAS }, (_, f) => {
      const a = (k + 0.09) / cols * 2 - 1, b = (k + 0.91) / cols * 2 - 1;
      const cerca = 1 - f / FILAS, lejos = 1 - (f + 0.8) / FILAS;
      return poligono([punto(a, lejos), punto(b, lejos), punto(b, cerca), punto(a, cerca)]);
    }));
    this.centros = this.celdas.flatMap((filas, k) => filas.map((_, f) => {
      const [x, y] = punto((k + 0.5) / cols * 2 - 1, 1 - (f + 0.4) / FILAS);
      return [x / W, y / H];
    }));
    this.puntos = Array.from({ length: cols - 1 }, (_, k) => Array.from({ length: FILAS - 1 }, (_, f) => {
      const s = 1 - (f + 0.9) / FILAS, [x, y] = punto((k + 1) / cols * 2 - 1, s), p = new Path2D();
      p.arc(x, y, H * mezcla(0.004, 0.012, s), 0, 7);
      return p;
    }));
    // Pirámide roja del fondo, en triángulos
    const l = H * 0.13, x0 = W / 2, y0 = H * 0.07, alto = l * 0.86;
    this.piramide = [];
    for (let f = 0; f < 3; f++) for (let i = 0; i < 2 * f + 1; i++) {
      const x = x0 + (i - f) * l / 2, y = y0 + f * alto, abajo = i % 2 === 0, g = l * 0.06;
      this.piramide.push({ f, p: poligono(abajo ? [[x, y + g], [x + l / 2 - g, y + alto - g / 2], [x - l / 2 + g, y + alto - g / 2]] : [[x - l / 2 + g, y + g / 2], [x + l / 2 - g, y + g / 2], [x, y + alto - g]]) });
    }
    // Alas de los costados
    this.alas = [];
    for (const lado of [-1, 1]) for (let f = 0; f < 3; f++) for (let i = 0; i < 4 - f % 2; i++) {
      const x = x0 + lado * (W * 0.13 + i * W * 0.052 + f * W * 0.016), y = H * (0.4 - f * 0.085 - i * 0.01 + (i * i) * 0.006), w = lado * W * 0.045, h = H * 0.06;
      this.alas.push({ i, p: poligono([[x, y], [x + w, y - h * 0.35], [x + w * 1.12, y + h * 0.65], [x + w * 0.12, y + h]]) });
    }
  }
  #pintar() {
    const c = this.#lienzo, x = c.getContext('2d'), n = this.#niveles, centro = n.length - 1;
    x.clearRect(0, 0, c.width, c.height);
    this.celdas.forEach((filas, k) => {
      const b = Math.abs(k - centro), alto = n[b] * FILAS, pico = Math.ceil(this.#picos[b] * FILAS) - 1;
      filas.forEach((p, f) => {
        const luz = Math.min(1, Math.max(0, alto - f));
        x.fillStyle = f === pico && pico > 0 ? '#9fd0ff' : `rgb(${mezcla(9, 40 + f * 7, luz)} ${mezcla(22, 128 + f * 8, luz)} ${mezcla(52, 255, luz)})`;
        x.fill(p);
      });
    });
    this.puntos.forEach((filas, k) => {
      const v = Math.max(n[Math.abs(k - centro)], n[Math.abs(k + 1 - centro)]) * FILAS;
      filas.forEach((p, f) => { x.fillStyle = v > f + 0.5 ? '#ffd873' : '#3a3220'; x.fill(p); });
    });
    const golpe = Math.max(n[0], n[1]), brillo = (n[7] + n[8] + n[9]) / 3;
    for (const { f, p } of this.piramide) {
      const luz = Math.min(1, Math.max(0, golpe * 3.2 - (2 - f)));
      x.fillStyle = `rgb(${mezcla(62, 255, luz)} ${mezcla(14, 74, luz)} ${mezcla(10, 28, luz)})`;
      x.fill(p);
    }
    for (const { i, p } of this.alas) {
      const luz = Math.min(1, Math.max(0, brillo * 5 - i));
      x.fillStyle = `rgb(${mezcla(9, 46, luz)} ${mezcla(22, 134, luz)} ${mezcla(52, 255, luz)})`;
      x.fill(p);
    }
  }
}
