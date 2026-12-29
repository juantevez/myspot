// Cola de reproducción. Lógica pura, sin DOM ni audio.
export class Cola {
  constructor(azarFn = Math.random) {
    this.azarFn = azarFn;
    this.items = []; // orden en que suenan: { n, id }, con n único (un tema puede estar dos veces)
    this.orden = []; // orden original, para volver al apagar el modo aleatorio
    this.i = -1;
    this.azar = false;
    this.repetir = 'no'; // no | todas | una
    this.contador = 0;
  }
  get actual() { return this.items[this.i] ?? null; }
  get proximos() { return this.items.slice(this.i + 1); }

  #crear(ids) { return ids.map((id) => ({ n: ++this.contador, id })); }
  #mezclar(xs) {
    const r = [...xs];
    for (let k = r.length - 1; k > 0; k--) { const j = Math.floor(this.azarFn() * (k + 1)); [r[k], r[j]] = [r[j], r[k]]; }
    return r;
  }

  /** Reemplaza la cola. Sin inicio y en aleatorio, arranca por cualquiera. */
  poner(ids, inicio = null) {
    this.orden = this.#crear(ids);
    if (this.azar) {
      const primero = this.orden[inicio ?? Math.floor(this.azarFn() * ids.length)];
      this.items = primero ? [primero, ...this.#mezclar(this.orden.filter((x) => x !== primero))] : [];
      this.i = ids.length ? 0 : -1;
    } else {
      this.items = [...this.orden];
      this.i = ids.length ? inicio ?? 0 : -1;
    }
    return this.actual;
  }
  /** porque terminó el tema (auto) o porque tocaron el botón */
  siguiente({ auto = false } = {}) {
    if (auto && this.repetir === 'una') return this.actual;
    if (this.i + 1 < this.items.length) this.i++;
    else if (this.repetir === 'todas' && this.items.length) this.i = 0;
    else return null;
    return this.actual;
  }
  anterior() {
    if (this.i > 0) this.i--;
    else if (this.repetir === 'todas' && this.items.length) this.i = this.items.length - 1;
    return this.actual;
  }
  saltar(n) {
    const k = this.items.findIndex((x) => x.n === n);
    if (k >= 0) this.i = k;
    return this.actual;
  }
  aContinuacion(ids) {
    const nuevos = this.#crear(ids);
    const enOrden = this.orden.indexOf(this.actual) + 1;
    this.items.splice(this.i + 1, 0, ...nuevos);
    this.orden.splice(enOrden, 0, ...nuevos);
    if (this.i < 0) this.i = 0;
  }
  alFinal(ids) {
    const nuevos = this.#crear(ids);
    this.items.push(...nuevos);
    this.orden.push(...nuevos);
    if (this.i < 0 && this.items.length) this.i = 0;
  }
  /** Quita un tema que no es el que suena. */
  quitar(n) {
    const k = this.items.findIndex((x) => x.n === n);
    if (k < 0 || k === this.i) return;
    this.items.splice(k, 1);
    this.orden = this.orden.filter((x) => x.n !== n);
    if (k < this.i) this.i--;
  }
  /** Sube (-1) o baja (+1) un tema dentro de los próximos. */
  mover(n, delta) {
    const k = this.items.findIndex((x) => x.n === n), j = k + delta;
    if (k <= this.i || j <= this.i || j >= this.items.length) return;
    [this.items[k], this.items[j]] = [this.items[j], this.items[k]];
    if (!this.azar) this.orden = [...this.items];
  }
  vaciarProximos() {
    this.items = this.items.slice(0, this.i + 1);
    this.orden = this.orden.filter((x) => this.items.includes(x));
  }
  alternarAzar() {
    const actual = this.actual;
    this.azar = !this.azar;
    if (!actual) return;
    if (this.azar) this.items = [actual, ...this.#mezclar(this.orden.filter((x) => x !== actual))];
    else this.items = [...this.orden];
    this.i = this.items.indexOf(actual);
  }
  alternarRepetir() {
    this.repetir = { no: 'todas', todas: 'una', una: 'no' }[this.repetir];
  }

  exportar() {
    return { items: this.items, orden: this.orden.map((x) => x.n), i: this.i, azar: this.azar, repetir: this.repetir };
  }
  /** Restaura lo guardado y descarta los temas que ya no están en el catálogo. */
  importar(d, existe) {
    if (!d || !Array.isArray(d.items)) return;
    const actual = d.items[d.i];
    this.items = d.items.filter((x) => existe(x.id));
    const porN = new Map(this.items.map((x) => [x.n, x]));
    this.orden = (d.orden ?? []).map((n) => porN.get(n)).filter(Boolean);
    if (this.orden.length !== this.items.length) this.orden = [...this.items];
    this.i = this.items.length ? Math.max(0, this.items.indexOf(actual)) : -1;
    this.contador = Math.max(0, ...this.items.map((x) => x.n));
    this.azar = Boolean(d.azar);
    this.repetir = ['no', 'todas', 'una'].includes(d.repetir) ? d.repetir : 'no';
  }
}
