// El ecualizador a pantalla completa. Se abre y se cierra con doble tap, siempre con el mismo visor del equipo, que crece;
// deslizando se pasa a la esfera de puntos y a los otros dibujos (dibujos.js).
// No tiene bucle propio: Ecualizador llama a paso() con los niveles de cada cuadro.
import { Anillo, Muro, Pista } from './dibujos.js';

const PUNTOS = 1100, TONOS = 24, VUELO = 0.9; // segundos que tardan los puntos en ir y volver
const PASE = 0.45; // segundos que tarda un dibujo en correr al otro
const ESPERA = 400; // ms entre los dos toques
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const mezcla = (a, b, t) => a + (b - a) * t;
const limitar = (x) => Math.min(1, Math.max(0, x));
const suave = (x) => x * x * (3 - 2 * x);

/** Puntos repartidos parejo sobre una esfera de radio 1. Los graves van en el ecuador y los agudos en los polos. */
export function repartir(n, bandas = 10) {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), lon = (i * Math.PI * (3 - Math.sqrt(5))) % (2 * Math.PI);
    return { y, r, lon, banda: Math.abs(y) * (bandas - 1), demora: (i * 0.618034) % 1 };
  });
}
/** Avisa si un toque es el segundo de un doble tap. El evento dblclick no es confiable en iPhone. */
export function detectarDoble({ espera = ESPERA, distancia = 40 } = {}) {
  let antes = null;
  return ({ x, y, t }) => {
    const doble = Boolean(antes) && t - antes.t <= espera && Math.hypot(x - antes.x, y - antes.y) <= distancia;
    antes = doble ? null : { x, y, t };
    return doble;
  };
}
/** Sentido de un deslizamiento horizontal: 1 a la derecha, -1 a la izquierda, 0 si no lo fue. */
export function sentido(dx, dy, minimo = 45) {
  return Math.abs(dx) >= minimo && Math.abs(dx) > Math.abs(dy) * 1.5 ? Math.sign(dx) : 0;
}

// De azul apagado a celeste, y dorado en los golpes. El primer grupo es la cara de atrás.
const COLORES = [0.35, 1].map((luz) => Array.from({ length: TONOS }, (_, i) => {
  const t = i / (TONOS - 1), oro = suave(limitar((t - 0.6) / 0.3));
  const canal = (a, b, c) => Math.round(mezcla(mezcla(a, b, limitar(t / 0.6)), c, oro) * luz);
  return `rgb(${canal(26, 90, 255)} ${canal(62, 175, 216)} ${canal(140, 255, 115)})`;
}));

export class Esfera {
  #puntos = repartir(PUNTOS);
  #meta = 0; #avance = 0; #giro = 0; #ritmo = 0; #relojPie; #relojToque; #porTeclado = false; #vigilia = null;
  #pista = new Pista();
  #dibujos = [this.#pista, null, new Muro(), new Anillo()]; // null es la esfera, que se dibuja acá
  #cual = 0; #pase = null; #desde = null; #deslizo = -Infinity;
  constructor(raiz, ecualizador) {
    this.raiz = raiz;
    this.lienzo = raiz.querySelector('canvas');
    this.ecualizador = ecualizador;
    ecualizador.esfera = this;
    const enBarras = detectarDoble(), enEsfera = detectarDoble();
    document.addEventListener('click', (e) => {
      const toque = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      if (e.target.closest('#ecualizador')) { if (enBarras(toque)) this.abrir(); return; }
      if (!raiz.contains(e.target)) return;
      if (e.timeStamp - this.#deslizo < 60) return; // con mouse, soltar después de deslizar también es un clic
      if (e.target.closest('button')) return this.#mostrarPie();
      clearTimeout(this.#relojToque);
      if (enEsfera(toque)) this.cerrar();
      // El tap simple espera un momento, por si llega el segundo
      else this.#relojToque = setTimeout(() => (raiz.classList.contains('con-pie') ? this.#ocultarPie() : this.#mostrarPie()), ESPERA);
    });
    raiz.addEventListener('pointerdown', (e) => {
      if (e.isPrimary) this.#desde = e.button || e.target.closest('button') ? null : { x: e.clientX, y: e.clientY };
      else this.#desde = null; // dos dedos: no es un deslizamiento
    });
    raiz.addEventListener('pointercancel', () => { this.#desde = null; });
    raiz.addEventListener('pointerup', (e) => {
      const d = this.#desde && sentido(e.clientX - this.#desde.x, e.clientY - this.#desde.y);
      this.#desde = null;
      if (d) { this.#deslizo = e.timeStamp; this.cambiar(d); }
    });
    raiz.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.#meta) { e.preventDefault(); this.cerrar(); } });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) this.cerrar(); });
    // El navegador suelta la pantalla al cambiar de pestaña o de app: al volver, se pide de nuevo
    document.addEventListener('visibilitychange', () => this.#desvelar());
    addEventListener('popstate', () => this.cerrar());
    addEventListener('resize', () => { if (this.abierta) { this.#medir(); ecualizador.despertar(); } });
  }
  /** Verdadero también durante la ida y la vuelta. */
  get abierta() { return !this.raiz.hidden; }

  abrir() {
    if (this.abierta) return;
    this.#meta = 1;
    this.#porTeclado = document.activeElement.matches('[data-accion="esfera"]:focus-visible');
    this.raiz.hidden = false;
    this.#fondo(true);
    this.#nombrar();
    this.#pista.igualar(this.ecualizador.visor);
    this.#medir();
    this.#mostrarPie();
    this.raiz.focus({ preventScroll: true });
    // Una entrada más en el historial, para que "atrás" cierre la esfera y no el reproductor
    if (!history.state?.esfera) history.pushState({ esfera: true }, '');
    // Safari en iPhone no lo permite: ahí la capa cubre la ventana y listo
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => { if (!this.#meta) this.#salirDePantalla(); }, () => {});
    this.#desvelar();
    this.ecualizador.despertar();
  }
  /** Pasa al dibujo siguiente (1) o al anterior (-1), en ronda. */
  cambiar(d) {
    if (!this.#meta || this.#avance < 1) return;
    const antes = this.#cual, n = this.#dibujos.length;
    this.#cual = (antes + d + n) % n;
    this.#pase = quieto.matches ? null : { antes, d, t: 0 };
    this.#nombrar();
    this.ecualizador.despertar();
  }
  #nombrar() { this.raiz.setAttribute('aria-label', this.#dibujos[this.#cual]?.nombre ?? 'Esfera'); }
  cerrar() {
    if (!this.#meta) return;
    this.#meta = 0;
    this.#pase = null;
    this.#ocultarPie();
    this.#salirDePantalla();
    this.#dormir();
    if (history.state?.esfera) history.back();
    this.ecualizador.despertar();
  }
  /** Saca la capa sin animación: al llegar las barras a su lugar, o si se fue la vista del reproductor. */
  terminar() {
    if (!this.abierta) return;
    this.cerrar();
    clearTimeout(this.#relojToque);
    this.#avance = 0;
    this.#cual = 0;
    this.raiz.hidden = true;
    this.#fondo(false);
    // El foco vuelve al botón solo si se abrió con el teclado: si no, quedaría marcado sin motivo
    document.querySelector(this.#porTeclado ? '[data-accion="esfera"]' : '#vista')?.focus({ preventScroll: true });
  }
  /** Mantiene la pantalla encendida. Solo anda con https (o localhost); si no se puede, la esfera sigue igual. */
  async #desvelar() {
    if (!this.#meta || document.visibilityState !== 'visible' || (this.#vigilia && !this.#vigilia.released)) return;
    try {
      const nueva = await navigator.wakeLock?.request('screen');
      this.#dormir();
      this.#vigilia = nueva ?? null;
      if (!this.#meta) this.#dormir(); // se cerró mientras esperábamos
    } catch { /* poca batería o sin permiso */ }
  }
  #dormir() { this.#vigilia?.release().catch(() => {}); this.#vigilia = null; }
  #salirDePantalla() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  #fondo(tapado) {
    document.documentElement.classList.toggle('con-esfera', tapado);
    for (const x of document.querySelectorAll('header, #vista, #barra')) x.inert = tapado;
  }
  #mostrarPie() {
    this.raiz.classList.add('con-pie');
    clearTimeout(this.#relojPie);
    this.#relojPie = setTimeout(() => this.#ocultarPie(), 4000);
  }
  #ocultarPie() { clearTimeout(this.#relojPie); this.raiz.classList.remove('con-pie'); }

  #medir() {
    const c = this.lienzo, W = c.clientWidth, H = c.clientHeight;
    // Tope de píxeles: en pantallas grandes, más resolución solo gasta batería
    this.escala = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.5e6 / Math.max(1, W * H)));
    c.width = Math.round(W * this.escala);
    c.height = Math.round(H * this.escala);
  }

  /** Dibuja un cuadro y dice si hace falta otro. */
  paso(niveles, dt, suena) {
    const pasoVuelo = quieto.matches ? 1 : dt / VUELO;
    this.#avance = this.#meta ? Math.min(1, this.#avance + pasoVuelo) : Math.max(0, this.#avance - pasoVuelo);
    if (!this.#meta && !this.#avance) { this.terminar(); return false; }
    this.#ritmo = quieto.matches ? 0 : mezcla(this.#ritmo, suena ? 1 : 0, Math.min(1, dt * 2));
    this.#giro += dt * this.#ritmo * 0.3;
    // Avanzan todos, también los que no se ven: al deslizar, ya vienen al día
    for (const d of this.#dibujos) d?.avanzar(niveles, dt);
    if (this.#pase && (this.#pase.t += dt / PASE) >= 1) this.#pase = null;
    this.#pintar(niveles);
    return suena || this.#pase !== null || this.#avance !== this.#meta || this.#ritmo > 0.01;
  }
  #pintar(n) {
    const c = this.lienzo, x = c.getContext('2d'), W = c.width, H = c.height, avance = this.#avance;
    x.clearRect(0, 0, W, H);
    x.fillStyle = `rgb(5 6 8 / ${suave(limitar(avance * 1.5))})`;
    x.fillRect(0, 0, W, H);
    const dibujar = (cual, corrido, alfa) => {
      if (alfa <= 0) return;
      x.save();
      x.translate(corrido, 0);
      x.globalAlpha = alfa;
      const d = this.#dibujos[cual];
      d ? d.pintar(x, W, H, this.escala) : this.#pintarPuntos(x, W, H, n);
      x.restore();
    };
    if (this.#pase) {
      const { antes, d, t } = this.#pase, v = suave(t);
      dibujar(antes, d * W * v, 1 - v);
      dibujar(this.#cual, d * W * (v - 1), v);
    } else if (avance < 1 && this.#dibujos[this.#cual] === this.#pista) {
      this.#pintarVisor(x, W, H);
    } else if (avance < 1 && this.#dibujos[this.#cual]) {
      // Al cerrar, el dibujo se deshace en puntos que vuelan al ecualizador
      const entero = suave(limitar(avance * 4 - 3));
      dibujar(this.#cual, 0, entero);
      x.globalAlpha = 1 - entero;
      this.#pintarPuntos(x, W, H, n, this.#dibujos[this.#cual]);
      x.globalAlpha = 1;
    } else dibujar(this.#cual, 0, 1);
  }
  /** La pista a mitad de camino entre su lugar en el equipo y la pantalla completa. */
  #pintarVisor(x, W, H) {
    const r = this.ecualizador.recuadro(), k = this.escala, v = suave(this.#avance);
    if (!r) return;
    const w = Math.round(mezcla(r.width * k, W, v)), h = Math.round(mezcla(r.height * k, H, v));
    x.save();
    x.translate(mezcla(r.left * k, 0, v), mezcla(r.top * k, 0, v));
    x.beginPath(); x.rect(0, 0, w, h); x.clip();
    this.#pista.pintar(x, w, h);
    x.restore();
  }
  /** La esfera; o, si viene otro dibujo, sus puntos en vuelo. */
  #pintarPuntos(x, W, H, n, otro = null) {
    const k = this.escala, avance = this.#avance, golpe = Math.max(n[0], n[1]), R = Math.min(W, H) * 0.3 * (1 + golpe * 0.14);
    // Corazón rojo, como la pirámide del ecualizador
    const brasa = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, R * 1.15), fuerza = suave(avance) * (0.1 + golpe * 0.65);
    brasa.addColorStop(0, `rgb(255 74 28 / ${fuerza})`);
    brasa.addColorStop(0.5, `rgb(190 30 16 / ${fuerza * 0.4})`);
    brasa.addColorStop(1, 'rgb(120 14 10 / 0)');
    x.fillStyle = brasa;
    if (!otro) x.fillRect(0, 0, W, H);

    const origen = avance < 1 ? this.ecualizador.origen() : [];
    const inclina = 0.38, ci = Math.cos(inclina), si = Math.sin(inclina);
    // Un trazo por color: 48 rellenos por cuadro en vez de uno por punto
    const trazos = COLORES.map((tonos) => tonos.map(() => null));
    const tamano = Math.max(1.1 * k, R * 0.0105);
    this.#puntos.forEach((p, i) => {
      const b = Math.floor(p.banda), nivel = mezcla(n[b], n[Math.min(n.length - 1, b + 1)], p.banda - b);
      const onda = 0.55 + 0.45 * Math.sin(p.lon * 4 + p.y * 5 + this.#giro * 3);
      const radio = 1 + nivel * onda * 0.36, a = p.lon + this.#giro;
      const x3 = p.r * Math.cos(a) * radio, z = p.r * Math.sin(a) * radio, y3 = p.y * radio;
      const y2 = y3 * ci - z * si, z2 = y3 * si + z * ci, f = 3.6 / (3.6 - z2);
      let px = W / 2 + x3 * f * R, py = H / 2 - y2 * f * R;
      if (otro) [px, py] = otro.destino(i, PUNTOS, W, H);
      if (origen.length) {
        const v = suave(limitar(avance * 1.5 - p.demora * 0.5)), [ox, oy] = origen[i % origen.length];
        px = mezcla(ox * k, px, v); py = mezcla(oy * k, py, v);
      }
      const tono = Math.round(limitar(nivel * (0.6 + onda * 0.75)) * (TONOS - 1));
      const t = trazos[z2 < 0 ? 0 : 1][tono] ??= new Path2D(), grosor = tamano * f * (1 + nivel * 0.9);
      t.moveTo(px + grosor, py);
      t.arc(px, py, grosor, 0, 2 * Math.PI);
    });
    trazos.forEach((tonos, cara) => tonos.forEach((t, i) => { if (t) { x.fillStyle = COLORES[cara][i]; x.fill(t); } }));
  }
}
