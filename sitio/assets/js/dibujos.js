// Los otros dibujos a pantalla completa, además de la esfera. Cada uno tiene:
//   avanzar(niveles, dt)          recibe los niveles de este cuadro, de 0 a 1 por banda
//   pintar(x, W, H, k)            dibuja un cuadro; k son los píxeles reales por píxel de CSS
//   destino(i, total, W, H)       dónde va el punto i cuando el dibujo se desarma para volver al ecualizador
//                                 (Pista no lo necesita: es el mismo visor, y se achica hasta su lugar)
// Regla: todo lo que se mueve sale de los niveles del tema. Nada de vaivenes inventados: se nota que no son la música.
const VUELTA = 2 * Math.PI;
const mezcla = (a, b, t) => a + (b - a) * t;
const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** El visor del equipo: una pista de aterrizaje en perspectiva, con los graves al medio.
 *  Lo usa Ecualizador en chico y Esfera a pantalla completa. */
export class Pista {
  nombre = 'Pista';
  static FILAS = 9;
  niveles = Array(10).fill(0);
  picos = Array(10).fill(0);
  #W = 0; #H = 0;
  avanzar(niveles, dt) {
    this.niveles = niveles;
    this.picos = niveles.map((n, b) => Math.max(n, this.picos[b] - dt * 0.55));
  }
  /** Sigue desde donde está otra pista, para que no se note el cambio. */
  igualar({ niveles, picos }) { this.niveles = niveles; this.picos = picos; }
  medir(W, H) {
    if (W === this.#W && H === this.#H) return;
    this.#W = W; this.#H = H;
    const FILAS = Pista.FILAS, cols = this.niveles.length * 2 - 1;
    // En una pantalla alta no se estira: ocupa todo el ancho y queda centrada (en un teléfono, un cuarto del alto)
    const h = Math.min(H, W / 1.8), arriba = (H - h) / 2;
    const U = Math.min(h, W * 0.46), horizonte = arriba + h * 0.46 - (h - U) * 0.1;
    // Se abre desde el fondo y cae hacia los costados
    const punto = (u, s) => [W / 2 + u * W * mezcla(0.13, 0.5, s ** 1.25), mezcla(horizonte, arriba + h * 0.92, s ** 1.35) + u * u * U * mezcla(0.03, 0.16, s)];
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
      p.arc(x, y, U * mezcla(0.004, 0.012, s), 0, 7);
      return p;
    }));
    // Pirámide roja del fondo, en triángulos
    const l = U * 0.13, x0 = W / 2, y0 = horizonte - U * 0.39, alto = l * 0.86;
    this.piramide = [];
    for (let f = 0; f < 3; f++) for (let i = 0; i < 2 * f + 1; i++) {
      const x = x0 + (i - f) * l / 2, y = y0 + f * alto, abajo = i % 2 === 0, g = l * 0.06;
      this.piramide.push({ f, p: poligono(abajo ? [[x, y + g], [x + l / 2 - g, y + alto - g / 2], [x - l / 2 + g, y + alto - g / 2]] : [[x - l / 2 + g, y + g / 2], [x + l / 2 - g, y + g / 2], [x, y + alto - g]]) });
    }
    // Alas de los costados
    this.alas = [];
    for (const lado of [-1, 1]) for (let f = 0; f < 3; f++) for (let i = 0; i < 4 - f % 2; i++) {
      const x = x0 + lado * (W * 0.13 + i * W * 0.052 + f * W * 0.016), y = horizonte - U * (0.06 + f * 0.085 + i * 0.01 - (i * i) * 0.006), w = lado * W * 0.045, h = U * 0.06;
      this.alas.push({ i, p: poligono([[x, y], [x + w, y - h * 0.35], [x + w * 1.12, y + h * 0.65], [x + w * 0.12, y + h]]) });
    }
  }
  pintar(x, W, H) {
    this.medir(W, H);
    const n = this.niveles, centro = n.length - 1, FILAS = Pista.FILAS;
    this.celdas.forEach((filas, k) => {
      const b = Math.abs(k - centro), alto = n[b] * FILAS, pico = Math.ceil(this.picos[b] * FILAS) - 1;
      filas.forEach((p, f) => {
        const luz = limitar(alto - f);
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
      const luz = limitar(golpe * 3.2 - (2 - f));
      x.fillStyle = `rgb(${mezcla(62, 255, luz)} ${mezcla(14, 74, luz)} ${mezcla(10, 28, luz)})`;
      x.fill(p);
    }
    for (const { i, p } of this.alas) {
      const luz = limitar(brillo * 5 - i);
      x.fillStyle = `rgb(${mezcla(9, 46, luz)} ${mezcla(22, 134, luz)} ${mezcla(52, 255, luz)})`;
      x.fill(p);
    }
  }
}

/** Reparte las bandas en más barras. La barra que cae justo en una banda la muestra tal cual;
 *  las del medio mezclan las dos vecinas, unas centésimas atrás: así el perfil no queda liso. */
export class Barras {
  #pasado = []; #reloj = 0;
  constructor(cantidad, bandas = 10) {
    this.alto = new Float32Array(cantidad);
    this.pico = new Float32Array(cantidad);
    this.sitio = Array.from({ length: cantidad }, (_, i) => {
      const p = i / (cantidad - 1) * (bandas - 1), b = Math.min(bandas - 2, Math.floor(p));
      return { b, t: p - b, atraso: Math.abs(p - Math.round(p)) * 0.18 };
    });
  }
  avanzar(niveles, dt) {
    this.#reloj += dt;
    this.#pasado.unshift({ t: this.#reloj, n: niveles });
    while (this.#pasado.length > 2 && this.#reloj - this.#pasado.at(-1).t > 0.2) this.#pasado.pop();
    this.sitio.forEach(({ b, t, atraso }, i) => {
      const { n } = this.#pasado.find((x) => this.#reloj - x.t >= atraso) ?? this.#pasado.at(-1);
      this.alto[i] = mezcla(n[b], n[b + 1], t);
      this.pico[i] = Math.max(this.alto[i], this.pico[i] - dt * 0.7);
    });
  }
}

/** Muro de barras en perspectiva: graves en rojo a la izquierda, agudos en rosa a la derecha. */
export class Muro {
  nombre = 'Muro de barras';
  static COLUMNAS = 37;
  static FILAS = 15; // hacia cada lado de la línea del medio
  barras = new Barras(Muro.COLUMNAS);
  avanzar(niveles, dt) { this.barras.avanzar(niveles, dt); }
  /** Borde horizontal (0 a 1) y escala en el punto u, de -1 a 1: chico al fondo, grande a los costados. */
  #lugar(u) { const a = Math.abs(u); return { x: 0.5 + u * (0.45 + 0.55 * a) / 2, escala: 0.3 + 0.7 * a ** 1.25 }; }
  #alto(W, H) { return Math.min(H * 0.44, W * 0.8); }
  pintar(x, W, H) {
    const N = Muro.COLUMNAS, F = Muro.FILAS, medio = H * 0.47, alto = this.#alto(W, H);
    const fondo = x.createRadialGradient(W / 2, medio, 0, W / 2, medio, Math.max(W, H) * 0.6);
    fondo.addColorStop(0, 'rgb(48 10 130 / .6)');
    fondo.addColorStop(0.55, 'rgb(22 6 70 / .45)');
    fondo.addColorStop(1, 'rgb(8 3 28 / 0)');
    x.fillStyle = fondo;
    x.fillRect(0, 0, W, H);
    for (let c = 0; c < N; c++) {
      const a = this.#lugar((c + 0.07) / N * 2 - 1), b = this.#lugar((c + 0.93) / N * 2 - 1);
      const nivel = this.barras.alto[c] * F, pico = this.barras.pico[c] * F, tono = c / (N - 1) * 325;
      const prendidas = new Path2D(), estela = new Path2D(), punta = new Path2D(), apagadas = new Path2D();
      for (let f = 0; f < F; f++) {
        const donde = f < Math.floor(nivel) ? prendidas : f < nivel ? punta : f < pico ? estela : apagadas;
        for (const lado of [-1, 1]) {
          const y = (e, g) => medio + lado * (g / F) * alto * e;
          donde.moveTo(a.x * W, y(a.escala, f + 0.1));
          donde.lineTo(b.x * W, y(b.escala, f + 0.1));
          donde.lineTo(b.x * W, y(b.escala, f + 0.88));
          donde.lineTo(a.x * W, y(a.escala, f + 0.88));
          donde.closePath();
        }
      }
      x.fillStyle = `hsl(${tono} 90% 60% / .05)`; x.fill(apagadas);
      x.fillStyle = `hsl(${tono} 85% 50% / .32)`; x.fill(estela);
      x.fillStyle = `hsl(${tono} 95% ${54 + this.barras.alto[c] * 10}%)`; x.fill(prendidas);
      // La última celda se enciende de a poco: el nivel se lee con más precisión que una celda
      x.fillStyle = `hsl(${tono} 100% 76% / ${mezcla(0.2, 1, nivel % 1)})`; x.fill(punta);
    }
  }
  destino(i, total, W, H) {
    const c = i % Muro.COLUMNAS, l = this.#lugar((c + 0.5) / Muro.COLUMNAS * 2 - 1), v = (i / total) * 2 - 1;
    return [l.x * W, H * 0.47 + v * this.#alto(W, H) * l.escala * Math.max(0.06, this.barras.alto[c])];
  }
}

/** Anillo de barras: graves abajo, agudos arriba, iguales de los dos lados. */
export class Anillo {
  nombre = 'Anillo';
  static MITAD = 37;
  barras = new Barras(Anillo.MITAD);
  chispas = [];
  #antes = null; #golpe = 0; #semilla = 1;
  #azar() { this.#semilla = (this.#semilla * 16807) % 2147483647; return this.#semilla / 2147483647; }
  avanzar(niveles, dt) {
    this.barras.avanzar(niveles, dt);
    this.#golpe = Math.max(niveles[0], niveles[1]);
    // Una banda que sube de golpe larga chispas desde su lugar en el anillo
    niveles.forEach((n, b) => {
      const sube = this.#antes ? n - this.#antes[b] : 0;
      if (sube < 0.09) return;
      for (let i = 0; i < Math.ceil(sube * 8) && this.chispas.length < 160; i++) {
        const lado = this.#azar() < 0.5 ? -1 : 1, a = Math.PI / 2 + lado * (b + this.#azar() - 0.5) / 9 * Math.PI;
        this.chispas.push({ a, r: 1.2 + n * 1.12, v: 0.4 + n * 1.6 * this.#azar(), vida: 1, tam: 0.6 + this.#azar(), tono: this.#tono(a) });
      }
    });
    this.#antes = niveles;
    for (const c of this.chispas) { c.r += c.v * dt; c.v *= 1 - Math.min(1, dt * 0.8); c.vida -= dt * 0.75; }
    this.chispas = this.chispas.filter((c) => c.vida > 0);
  }
  /** Arcoíris alrededor, con el amarillo abajo como en un reloj de colores. */
  #tono(a) { return ((a - Math.PI / 2) / VUELTA * 360 + 60 + 720) % 360; }
  #radio(W, H) { return Math.min(W * 0.21, H * 0.2); }
  pintar(x, W, H, k) {
    const R = this.#radio(W, H), cx = W / 2, cy = H * 0.47, M = Anillo.MITAD;
    for (const c of this.chispas) {
      x.beginPath();
      x.arc(cx + Math.cos(c.a) * c.r * R, cy + Math.sin(c.a) * c.r * R, c.tam * R * 0.026, 0, VUELTA);
      x.fillStyle = `hsl(${c.tono} 100% 65% / ${c.vida * 0.85})`;
      x.fill();
    }
    const centro = x.createRadialGradient(cx, cy, 0, cx, cy, R * 0.95);
    centro.addColorStop(0, `rgb(220 0 110 / ${0.25 + this.#golpe * 0.75})`);
    centro.addColorStop(limitar(0.25 + this.#golpe * 0.45), `rgb(70 30 90 / ${0.3 + this.#golpe * 0.4})`);
    centro.addColorStop(1, 'rgb(10 60 62 / .55)');
    x.beginPath(); x.arc(cx, cy, R, 0, VUELTA);
    x.fillStyle = centro; x.fill();
    x.lineWidth = 2.2 * k; x.strokeStyle = '#e9e4f2'; x.stroke();

    const ancho = Math.PI * R * 1.14 / (M - 1) * 0.58, base = R * 1.14, largo = R * 1.12;
    x.lineCap = 'round';
    const puntas = new Path2D();
    for (let i = 0; i < M; i++) for (const lado of i && i < M - 1 ? [-1, 1] : [1]) {
      const a = Math.PI / 2 + lado * i / (M - 1) * Math.PI, c = Math.cos(a), s = Math.sin(a);
      const hasta = base + this.barras.alto[i] * largo, pico = base + this.barras.pico[i] * largo + ancho * 0.7;
      x.beginPath(); x.moveTo(cx + c * base, cy + s * base); x.lineTo(cx + c * hasta, cy + s * hasta);
      x.strokeStyle = `hsl(${this.#tono(a)} 100% 55% / .22)`; x.lineWidth = ancho * 2; x.stroke();
      x.strokeStyle = `hsl(${this.#tono(a)} 100% 55%)`; x.lineWidth = ancho; x.stroke();
      const px = cx + c * pico, py = cy + s * pico, r = ancho * 0.36;
      puntas.moveTo(px + r, py); puntas.arc(px, py, r, 0, VUELTA);
    }
    x.fillStyle = '#fff'; x.fill(puntas);
  }
  destino(i, total, W, H) {
    const R = this.#radio(W, H), j = i % Anillo.MITAD, lado = i % 2 ? 1 : -1, a = Math.PI / 2 + lado * j / (Anillo.MITAD - 1) * Math.PI;
    const r = i % 3 ? R * (1.14 + this.barras.alto[j] * 1.12 * (i / total)) : R;
    return [W / 2 + Math.cos(a) * r, H * 0.47 + Math.sin(a) * r];
  }
}
