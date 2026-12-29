// Envuelve <audio>: carga, errores de enlaces firmados y controles de la pantalla de bloqueo.
export class Reproductor extends EventTarget {
  constructor(catalogo) {
    super();
    this.catalogo = catalogo;
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.pista = null;
    this.quiereSonar = false;
    this.intento = 0; // identifica cada carga: descarta respuestas de un tema anterior
    this.reintentado = false;
    for (const e of ['play', 'pause', 'timeupdate', 'durationchange', 'volumechange', 'waiting', 'playing', 'seeked'])
      this.audio.addEventListener(e, () => this.#avisar('cambio', e));
    this.audio.addEventListener('ended', () => this.#avisar('fin'));
    this.audio.addEventListener('playing', () => { this.reintentado = false; this.#avisar('suena'); });
    this.audio.addEventListener('error', () => this.#recuperar());
  }
  #avisar(tipo, detail) { this.dispatchEvent(new CustomEvent(tipo, { detail })); }

  get sonando() { return !this.audio.paused; }
  get tiempo() { return this.pendiente ?? this.audio.currentTime; }
  get duracion() { return Number.isFinite(this.audio.duration) ? this.audio.duration : this.pista?.duracion || 0; }

  async cargar(pista, { posicion = 0, sonar = true } = {}) {
    const intento = ++this.intento;
    this.pista = pista;
    this.quiereSonar = sonar;
    this.reintentado = false;
    this.pendiente = posicion || null;
    this.#metadatos();
    if (this.catalogo.vencido) {
      this.audio.pause();
      await this.catalogo.renovar();
      if (intento !== this.intento) return;
      this.pista = this.catalogo.pistas.get(pista.id) ?? pista;
    }
    this.#poner(posicion);
  }
  #poner(posicion) {
    this.audio.src = this.pista.url;
    this.pendiente = posicion || null;
    if (posicion) this.audio.addEventListener('loadedmetadata', () => { this.audio.currentTime = posicion; this.pendiente = null; }, { once: true });
    if (this.quiereSonar) this.reproducir();
  }
  reproducir() {
    if (!this.pista) return;
    this.quiereSonar = true;
    if (this.audio.error) { this.reintentado = false; return void this.#recuperar(); }
    // Los errores de red llegan por el evento "error"; acá solo caen los bloqueos del navegador
    this.audio.play().catch((e) => { if (e.name === 'NotAllowedError') { this.quiereSonar = false; this.#avisar('cambio', 'pause'); } });
  }
  pausar() { this.quiereSonar = false; this.audio.pause(); }
  alternar() { this.sonando ? this.pausar() : this.reproducir(); }
  irA(s) {
    const t = Math.max(0, Math.min(s, this.duracion || 0));
    if (this.audio.readyState) this.audio.currentTime = t;
    else this.pendiente = t;
  }

  /** Falló el audio: probamos una vez con un catálogo nuevo, en el mismo segundo; si no alcanza, explicamos por qué. */
  async #recuperar() {
    if (!this.pista) return;
    const intento = this.intento;
    const posicion = this.tiempo;
    const { url, id } = this.pista;
    if (!this.reintentado) {
      this.reintentado = true;
      await this.catalogo.renovar();
      if (intento !== this.intento) return;
      const nueva = this.catalogo.pistas.get(id);
      if (nueva && nueva.url !== url) { this.pista = nueva; return this.#poner(posicion); }
    }
    const motivo = await this.#diagnosticar(url);
    if (intento !== this.intento) return;
    this.pendiente = posicion || null;
    this.#avisar('fallo', { motivo, pista: this.pista });
  }
  /** <audio> no dice qué pasó: lo averiguamos pidiendo dos bytes. */
  async #diagnosticar(url) {
    if (!navigator.onLine) return 'sin-conexion';
    if (this.catalogo.vencido) return 'vencido';
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 8000);
    try {
      const { status, ok } = await fetch(url, { headers: { Range: 'bytes=0-1' }, cache: 'no-store', signal: corte.signal });
      if (status === 401 || status === 403) return 'denegado';
      if (status === 404) return 'no-existe';
      return ok ? 'formato' : 'servidor';
    } catch { return 'red-o-cors'; } finally { clearTimeout(reloj); corte.abort(); }
  }

  #metadatos() {
    if (!('mediaSession' in navigator)) return;
    const { titulo, artista, album } = this.pista;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: titulo, artist: artista ?? album.artista, album: album.titulo,
      artwork: album.portada ? [{ src: new URL(album.portada, document.baseURI).href, sizes: '600x600', type: 'image/webp' }] : [],
    });
  }
  conectarBloqueo({ anterior, siguiente }) {
    if (!('mediaSession' in navigator)) return;
    const acciones = { play: () => this.reproducir(), pause: () => this.pausar(), previoustrack: anterior, nexttrack: siguiente, seekto: (d) => this.irA(d.seekTime), seekbackward: null, seekforward: null };
    // iOS ignora lo registrado antes de que suene algo y muestra ±10 s en vez de anterior/siguiente:
    // registramos en cada arranque y dejamos esos dos botones sin acción
    const registrar = () => {
      for (const [a, fn] of Object.entries(acciones)) try { navigator.mediaSession.setActionHandler(a, fn); } catch { /* acción no soportada */ }
    };
    registrar();
    this.audio.addEventListener('playing', registrar);
    const posicion = () => {
      navigator.mediaSession.playbackState = this.sonando ? 'playing' : 'paused';
      const { duration, currentTime, playbackRate } = this.audio;
      if (Number.isFinite(duration) && duration > 0) try { navigator.mediaSession.setPositionState({ duration, playbackRate, position: Math.min(currentTime, duration) }); } catch { /* no soportado */ }
    };
    for (const e of ['play', 'pause', 'seeked', 'durationchange']) this.audio.addEventListener(e, posicion);
  }
}
