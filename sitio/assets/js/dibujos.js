// Los otros dibujos a pantalla completa, además de la esfera. Cada uno tiene:
//   avanzar(niveles, dt)          mueve su estado; dt llega en 0 con la música en pausa
//   pintar(x, W, H, k, niveles)   dibuja un cuadro; k son los píxeles reales por píxel de CSS
//   destino(i, total, W, H)       dónde va el punto i cuando el dibujo se desarma para volver al ecualizador
const VUELTA = 2 * Math.PI;
const mezcla = (a, b, t) => a + (b - a) * t;
const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Tres agujas sobre papel que corre: graves, medios y agudos. */
export class Sismografo {
  nombre = 'Sismógrafo';
  static POR_SEGUNDO = 180;
  static MUESTRAS = 900; // 5 segundos de papel
  #canales = [
    { bandas: [0, 1, 2], hz: 3.1, color: '#ff5a3c' },
    { bandas: [3, 4, 5, 6], hz: 6.3, color: '#ffd873' },
    { bandas: [7, 8, 9], hz: 11.7, color: '#5aafff' },
  ].map((c) => ({ ...c, fuerza: 0, papel: new Float32Array(Sismografo.MUESTRAS) }));
  #n = 0; #resto = 0; // muestras escritas, y la fracción que falta para la próxima
  avanzar(niveles, dt) {
    this.#resto += dt * Sismografo.POR_SEGUNDO;
    const nuevas = Math.floor(this.#resto);
    this.#resto -= nuevas;
    for (const c of this.#canales) {
      const antes = c.fuerza;
      if (dt) c.fuerza = Math.max(...c.bandas.map((b) => niveles[b]));
      for (let i = 1; i <= nuevas; i++) {
        const n = this.#n + i, w = n / Sismografo.POR_SEGUNDO * VUELTA * c.hz;
        // Tres ondas que no coinciden nunca: tiembla sin repetirse, como un registro de verdad
        const temblor = Math.sin(w) * 0.55 + Math.sin(w * 1.73 + 1) * 0.3 + Math.sin(w * 0.41 + 2) * 0.15;
        c.papel[n % Sismografo.MUESTRAS] = temblor * limitar(mezcla(antes, c.fuerza, i / nuevas) * 1.25);
      }
    }
    this.#n += nuevas;
  }
  /** Desvío de cada aguja, de -1 a 1. */
  get agujas() { return this.#canales.map((c) => c.papel[this.#n % Sismografo.MUESTRAS]); }
  #carril(c, H) { return { medio: H * (0.22 + c * 0.25), alto: H * 0.115 }; }
  pintar(x, W, H, k) {
    const total = Sismografo.MUESTRAS, punta = W * 0.86, px = punta / (total - 2), arriba = H * 0.08, abajo = H * 0.86;
    // Cuadrícula del papel, que corre junto con el trazo
    const cada = Sismografo.POR_SEGUNDO / 4, corrido = (this.#n + this.#resto) % (cada * 4);
    for (let i = 0; i * cada - corrido < W / px; i++) {
      x.fillStyle = `rgb(255 157 69 / ${i % 4 ? 0.07 : 0.18})`;
      x.fillRect(i * cada * px - corrido * px, arriba, k, abajo - arriba);
    }
    this.#canales.forEach((c, j) => {
      const { medio, alto } = this.#carril(j, H);
      for (let f = -2; f <= 2; f++) { x.fillStyle = `rgb(255 157 69 / ${f ? 0.07 : 0.18})`; x.fillRect(0, medio + f * alto / 2, W, k); }
      const trazo = new Path2D();
      for (let i = 0; i < total - 1; i++) {
        const y = medio - c.papel[(this.#n - i + total * 2) % total] * alto;
        i ? trazo.lineTo(punta - (i - 1 + this.#resto) * px, y) : trazo.moveTo(punta, y);
      }
      x.lineJoin = 'round';
      x.strokeStyle = c.color;
      x.globalAlpha *= 0.22; x.lineWidth = 6 * k; x.stroke(trazo);
      x.globalAlpha /= 0.22; x.lineWidth = 1.6 * k; x.stroke(trazo);
      // Brazo de la aguja
      const y = medio - this.agujas[j] * alto;
      x.beginPath();
      x.moveTo(punta, y); x.lineTo(W, medio - 5 * k); x.lineTo(W, medio + 5 * k); x.closePath();
      x.fillStyle = '#a5aaaf'; x.fill();
      x.beginPath(); x.arc(punta, y, 4.5 * k, 0, VUELTA); x.fillStyle = c.color; x.fill();
    });
  }
  destino(i, total, W, H) {
    const c = i % 3, { medio, alto } = this.#carril(c, H), edad = Math.floor(i / total * (Sismografo.MUESTRAS - 2));
    return [W * 0.86 * (1 - i / total), medio - this.#canales[c].papel[(this.#n - edad + Sismografo.MUESTRAS * 2) % Sismografo.MUESTRAS] * alto];
  }
}

// Fuerza de la vibración: cuánto crecen el cono y la tapa al salir, y cuánto tiembla la caja
const CONO = 0.08, TAPA = 0.36, CAJA = 0.014;

/** Un parlante sin rejilla, de frente: suspensión de goma, cono y tapa. Los graves lo empujan. */
export class Parlante {
  nombre = 'Parlante';
  #fase = 0; #empuje = 0; #medios = 0; #agudos = 0;
  avanzar(n, dt) {
    if (!dt) return;
    this.#fase += dt * VUELTA;
    this.#empuje = Math.max(n[0], n[1], n[2] * 0.8) ** 0.7; // que los graves suaves también se noten
    this.#medios = (n[3] + n[4] + n[5]) / 3;
    this.#agudos = (n[7] + n[8] + n[9]) / 3;
  }
  /** Cuánto sale (+) o entra (-) el cono en este instante, atrasado `antes` segundos. */
  salida(antes = 0) {
    const f = this.#fase - antes * VUELTA;
    return this.#empuje * (0.25 + 0.75 * Math.sin(f * 13)) + this.#medios * 0.16 * Math.sin(f * 21);
  }
  pintar(x, W, H, k) {
    const s = this.salida(), R = Math.min(W, H) * 0.42;
    // La caja entera acusa el golpe
    const cx = W / 2 + this.#empuje * Math.sin(this.#fase * 17) * R * CAJA, cy = H / 2 - H * 0.03 + this.#empuje * Math.cos(this.#fase * 19) * R * CAJA;
    const disco = (r, relleno) => { x.beginPath(); x.arc(cx, cy, r, 0, VUELTA); x.fillStyle = relleno; x.fill(); };
    const aro = (r, ancho, color) => { x.beginPath(); x.arc(cx, cy, r, 0, VUELTA); x.lineWidth = ancho; x.strokeStyle = color; x.stroke(); };
    const radial = (r0, r1, ...paradas) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); paradas.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
    const gris = (v, a = 1) => `rgb(${Math.round(v)} ${Math.round(v * 1.04)} ${Math.round(v * 1.1)} / ${a})`;

    // Marco de chapa con sus tornillos: es lo único que no se mueve
    const chapa = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    [[0, 120], [0.35, 52], [0.6, 88], [1, 30]].forEach(([p, v]) => chapa.addColorStop(p, gris(v)));
    disco(R, chapa);
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * VUELTA / 8, tx = cx + Math.cos(a) * R * 0.94, ty = cy + Math.sin(a) * R * 0.94;
      x.beginPath(); x.arc(tx, ty, R * 0.024, 0, VUELTA); x.fillStyle = '#0b0c0e'; x.fill();
      x.beginPath(); x.arc(tx, ty, R * 0.014, 0, VUELTA); x.fillStyle = '#7d8389'; x.fill();
    }
    // Círculo 1: suspensión. El borde de afuera está pegado al marco y el de adentro va con el cono
    const goma = R * 0.88, cono = R * 0.72 * (1 + s * CONO), tapa = R * 0.27 * (1 + s * TAPA);
    disco(goma, '#060708');
    disco(goma * 0.985, radial(cono, goma, [0, '#08090a'], [0.5 - s * 0.12, gris(62 + s * 26)], [1, '#0a0b0d']));
    // Círculo 2: cono, más claro al salir y más oscuro al entrar
    disco(cono, radial(tapa, cono, [0, gris(15 + s * 10)], [0.55, gris(36 + s * 18)], [1, gris(60 + s * 26)]));
    for (let i = 1; i <= 7; i++) { // las ondas viajan del centro al borde
      const q = i / 8, r = mezcla(tapa, cono, q) + R * 0.022 * this.salida(q * 0.05);
      aro(r, 1.2 * k, gris(140, 0.1 + this.#medios * 0.35));
    }
    aro(cono, 2.5 * k, `rgb(90 175 255 / ${limitar(0.25 + this.#empuje * 0.75)})`);
    // Estela: posiciones recientes del borde y de la tapa, borrosas como en un parlante de verdad
    for (let i = 1; i <= 4; i++) {
      const a = this.salida(i * 0.012);
      aro(R * 0.72 * (1 + a * CONO), 2 * k, `rgb(90 175 255 / ${0.16 * this.#empuje})`);
      aro(R * 0.27 * (1 + a * TAPA), 2 * k, `rgb(255 216 115 / ${0.28 * this.#empuje})`);
    }
    // Círculo 3: tapa central, abombada
    disco(tapa * 1.06, '#050607');
    const luz = x.createRadialGradient(cx - tapa * 0.35, cy - tapa * 0.4, 0, cx, cy, tapa);
    luz.addColorStop(0, gris(150 + s * 40 + this.#agudos * 60));
    luz.addColorStop(0.45, gris(62 + s * 20));
    luz.addColorStop(1, gris(16));
    disco(tapa, luz);
    aro(tapa, 1.5 * k, `rgb(255 216 115 / ${limitar(0.2 + this.#empuje * 0.7)})`);
  }
  destino(i, total, W, H) {
    const R = Math.min(W, H) * 0.42, r = R * [0.88, 0.72, 0.27][i % 3], a = i / total * VUELTA * 3;
    return [W / 2 + Math.cos(a) * r, H * 0.47 + Math.sin(a) * r];
  }
}
