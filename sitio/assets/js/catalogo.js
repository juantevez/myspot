// Carga del catálogo, vencimiento de enlaces y búsqueda.
import { descifrar, ErrorClave } from './cifrado.js';

const RUTA = './data/catalog.json';
const RUTA_DEMO = './data/catalog.demo.json';
const MARGEN = 5 * 60_000; // tratamos como vencido lo que vence en menos de 5 minutos

export const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export class Catalogo {
  constructor({ forzarDemo = false } = {}) {
    this.forzarDemo = forzarDemo;
    this.demo = false;
    this.clave = '';
    this.pideClave = false;
    this.expira = null;
    this.albumes = [];
    this.pistas = new Map();
  }

  /** Baja el catálogo. Solo cae en la demo si catalog.json no existe; cualquier otra falla se informa. */
  async cargar() {
    let datos;
    if (!this.forzarDemo) {
      const r = await fetch(RUTA, { cache: 'no-cache' });
      if (r.ok) datos = await r.json();
      else if (r.status !== 404) throw new Error(`El catálogo respondió ${r.status}`);
    }
    if (!datos) {
      const r = await fetch(RUTA_DEMO, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`El catálogo respondió ${r.status}`);
      datos = await r.json();
    }
    if (datos.cifrado) {
      try { datos = await descifrar(datos.cifrado, this.clave); } catch (e) { this.pideClave = e instanceof ErrorClave; throw e; }
    }
    this.pideClave = false;
    if (!Array.isArray(datos.albumes)) throw new Error('El catálogo no tiene el formato esperado');
    this.demo = Boolean(datos.demo);
    this.expira = datos.expira ? Date.parse(datos.expira) : null;
    this.albumes = datos.albumes;
    this.pistas = new Map();
    for (const a of this.albumes) {
      a.busqueda = normalizar(`${a.titulo} ${a.artista}`);
      for (const p of a.pistas) {
        p.album = a;
        p.busqueda = normalizar(`${p.titulo} ${p.artista ?? a.artista} ${a.titulo}`);
        this.pistas.set(p.id, p);
      }
    }
  }

  /** Vuelve a bajar el catálogo. Si falla, queda el que había. Las llamadas simultáneas comparten pedido. */
  renovar() {
    this.pedido ??= this.cargar().then(() => !this.vencido, () => false).finally(() => { this.pedido = null; });
    return this.pedido;
  }

  get vencido() { return this.expira != null && Date.now() > this.expira - MARGEN; }
  album(id) { return this.albumes.find((a) => a.id === id); }

  generos() {
    const c = new Map();
    for (const a of this.albumes) for (const g of a.generos ?? []) c.set(g, (c.get(g) ?? 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([g]) => g);
  }

  buscar({ texto = '', genero = '', sinSencillos = false }) {
    const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
    const coincide = (x) => palabras.every((p) => x.busqueda.includes(p));
    const base = this.albumes.filter((a) => (!genero || a.generos?.includes(genero)) && !(sinSencillos && a.pistas.length < 6));
    return {
      albumes: palabras.length ? base.filter(coincide) : base,
      pistas: palabras.length ? base.flatMap((a) => a.pistas.filter(coincide)) : [],
    };
  }
}
