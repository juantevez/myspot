import { leer, guardar } from './almacen.js';
import { Catalogo } from './catalogo.js';
import { Cola } from './cola.js';
import { Reproductor } from './reproductor.js';
import * as V from './vistas.js';

const $ = (s) => document.querySelector(s);
const vista = $('#vista'), barra = $('#barra'), zonaAviso = $('#aviso'), dialogo = $('#menu');

const catalogo = new Catalogo({ forzarDemo: new URLSearchParams(location.search).has('demo') });
const cola = new Cola();
const rep = new Reproductor(catalogo);
const favoritos = new Set(leer('favoritos', []));
const filtro = { texto: '', genero: '', sinSencillos: leer('sinSencillos', false) };
let listaActual = []; // ids de la vista abierta, en el orden en que se ven
let fallasSeguidas = 0;
let arrastrando = false;

// ---------- Avisos ----------
let relojAviso;
function avisar(texto, { accion, fijo = false } = {}) {
  clearTimeout(relojAviso);
  zonaAviso.innerHTML = V.aviso(texto, accion);
  if (!fijo) relojAviso = setTimeout(cerrarAviso, 5000);
}
function cerrarAviso() { clearTimeout(relojAviso); zonaAviso.replaceChildren(); }

const MOTIVOS = {
  'sin-conexion': ['No hay conexión a internet.', ['reintentar', 'Reintentar']],
  vencido: ['Los enlaces de la música vencieron.', ['renovar', 'Renovar catálogo']],
  denegado: ['El servidor rechazó el enlace (403): venció o cambió la clave.', ['renovar', 'Renovar catálogo']],
  servidor: ['El servidor de música tuvo un problema.', ['reintentar', 'Reintentar']],
  'red-o-cors': ['No se pudo llegar al servidor de música: revisá la conexión o los permisos CORS del bucket.', ['reintentar', 'Reintentar']],
};

// ---------- Reproducción ----------
const pistaDe = (item) => item && catalogo.pistas.get(item.id);
function sonarActual(opciones) {
  const p = pistaDe(cola.actual);
  if (!p) return;
  rep.cargar(p, opciones);
  pintarBarra();
  if (ruta().nombre === 'sonando') pintarVista({ conservar: true });
  guardarSesion();
}
function tocarLista(ids, inicio) {
  if (!ids.length) return;
  fallasSeguidas = 0;
  cerrarAviso();
  cola.poner(ids, inicio);
  sonarActual();
}
function mezclar(ids) {
  if (!cola.azar) cola.alternarAzar();
  tocarLista(ids);
}
function siguiente(auto = false) {
  if (cola.siguiente({ auto })) sonarActual();
  else if (auto) { rep.irA(0); pintarEstado(); }
}
function anterior() {
  if (rep.tiempo > 4) return rep.irA(0);
  if (cola.anterior()) sonarActual();
}
function colaCambio() {
  if (!rep.pista && cola.actual) { sonarActual({ sonar: false }); return; }
  if (ruta().nombre === 'sonando') pintarVista({ conservar: true });
  guardarSesion();
}
async function renovar() {
  avisar('Renovando el catálogo…', { fijo: true });
  const ok = await catalogo.renovar();
  if (!ok) return avisar('El catálogo publicado sigue vencido o no se pudo bajar. Volvé a publicar el sitio en Amplify para firmar enlaces nuevos.', { fijo: true, accion: ['renovar', 'Probar de nuevo'] });
  cerrarAviso();
  reintentar();
}
function reintentar() {
  cerrarAviso();
  if (cola.actual) sonarActual({ posicion: rep.tiempo });
}

rep.addEventListener('fin', () => siguiente(true));
rep.addEventListener('suena', () => { fallasSeguidas = 0; });
rep.addEventListener('fallo', ({ detail: { motivo, pista } }) => {
  pintarEstado();
  if (MOTIVOS[motivo]) return avisar(MOTIVOS[motivo][0], { fijo: true, accion: MOTIVOS[motivo][1] });
  // El problema es de este tema: seguimos con el próximo, sin recorrer la cola entera si fallan todos
  const causa = motivo === 'no-existe' ? 'ya no está en el servidor (404)' : 'no se puede reproducir';
  avisar(`"${pista.titulo}" ${causa}.`, { fijo: true });
  if (rep.quiereSonar && ++fallasSeguidas < 3) siguiente();
});
rep.addEventListener('cambio', ({ detail }) => {
  pintarEstado();
  if (detail === 'pause' || detail === 'seeked') guardarSesion();
  if (detail === 'volumechange') guardar('volumen', { nivel: rep.audio.volume, mudo: rep.audio.muted });
});
rep.conectarBloqueo({ anterior, siguiente: () => siguiente() });

// ---------- Persistencia ----------
let ultimoGuardado = 0;
function guardarSesion() {
  if (!catalogo.pistas.size) return;
  ultimoGuardado = Date.now();
  guardar('cola', cola.exportar());
  guardar('ultima', { id: rep.pista?.id ?? null, posicion: Math.floor(rep.tiempo) });
}
rep.audio.addEventListener('timeupdate', () => {
  // La cola no cambia mientras suena: cada tanto alcanza con la posición
  if (Date.now() - ultimoGuardado < 5000 || !rep.pista) return;
  ultimoGuardado = Date.now();
  guardar('ultima', { id: rep.pista.id, posicion: Math.floor(rep.tiempo) });
});
addEventListener('pagehide', guardarSesion);
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') return guardarSesion();
  if (catalogo.vencido) await catalogo.renovar();
});
function alternarFavorito(id) {
  favoritos.has(id) ? favoritos.delete(id) : favoritos.add(id);
  guardar('favoritos', [...favoritos]);
  if (ruta().nombre === 'favoritos') pintarVista({ conservar: true });
  pintarEstado();
}

// ---------- Pintado ----------
function ruta() {
  const [nombre = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  try { return { nombre, id: decodeURIComponent(id) }; } catch { return { nombre: '', id: '' }; }
}
const desplazamiento = new Map();
let claveVista = null;
function pintarVista({ conservar = false } = {}) {
  const { nombre, id } = ruta();
  const foco = conservar && document.activeElement?.closest?.('#vista [data-accion]');
  const marca = foco && { accion: foco.dataset.accion, n: foco.dataset.n, d: foco.dataset.d, id: foco.dataset.id };
  const y = scrollY;
  let html, titulo = 'Rockola';
  listaActual = [];
  if (nombre === 'album') {
    const a = catalogo.album(id);
    if (!a) { location.replace('#/'); return; }
    listaActual = a.pistas.map((p) => p.id);
    html = V.album(a, { favoritos });
    titulo = `${a.titulo} · Rockola`;
  } else if (nombre === 'favoritos') {
    const pistas = [...favoritos].map((f) => catalogo.pistas.get(f)).filter(Boolean);
    listaActual = pistas.map((p) => p.id);
    html = V.favoritos(pistas, { favoritos });
    titulo = 'Favoritos · Rockola';
  } else if (nombre === 'sonando') {
    html = V.sonando(pistaDe(cola.actual), cola.proximos.map((x) => ({ n: x.n, pista: pistaDe(x) })).filter((x) => x.pista));
  } else {
    const r = catalogo.buscar(filtro);
    listaActual = r.pistas.map((p) => p.id);
    html = V.inicio(r, { filtro, favoritos, catalogoVacio: !catalogo.albumes.length });
  }
  vista.innerHTML = html;
  document.title = titulo;
  barra.hidden = nombre === 'sonando' || !rep.pista;
  $('#filtros').hidden = nombre === 'sonando';
  document.querySelectorAll('.enlace-nav').forEach((x) => x.toggleAttribute('aria-current', nombre === 'favoritos'));
  pintarEstado();
  const clave = location.hash || '#/';
  if (conservar) {
    scrollTo(0, y);
    if (marca) [...vista.querySelectorAll(`[data-accion="${marca.accion}"]`)].find((x) => x.dataset.n === marca.n && x.dataset.d === marca.d && x.dataset.id === marca.id)?.focus({ preventScroll: true });
  } else if (clave !== claveVista) {
    scrollTo(0, clave.startsWith('#/album') || nombre === 'sonando' ? 0 : desplazamiento.get(clave) ?? 0);
  }
  claveVista = clave;
}
addEventListener('scroll', () => { if (claveVista === (location.hash || '#/')) desplazamiento.set(claveVista, scrollY); }, { passive: true });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function pintarBarra() {
  const p = pistaDe(cola.actual);
  if (p) barra.innerHTML = V.barra(p);
  barra.hidden = !p || ruta().nombre === 'sonando';
  pintarEstado();
}
const todos = (s, fn) => document.querySelectorAll(s).forEach(fn);
/** Cambia solo si hace falta: esto corre varias veces por segundo mientras suena. */
const poner = (el, k, v) => { if (el[k] !== v) el[k] = v; };
const atributo = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
function pintarEstado() {
  const { audio } = rep, d = rep.duracion, t = Math.min(rep.tiempo, d || Infinity), suena = rep.sonando;
  todos('[data-accion="alternar"]', (b) => {
    if (b.dataset.suena === String(suena)) return;
    b.dataset.suena = suena;
    b.innerHTML = V.icono(suena ? 'pausa' : 'play');
    b.title = suena ? 'Pausar' : 'Reproducir';
    b.setAttribute('aria-label', b.title);
  });
  if (!arrastrando) {
    todos('[data-ver="tiempo"]', (x) => poner(x, 'textContent', V.reloj(t)));
    todos('[data-rango="avance"]', (x) => {
      atributo(x, 'max', String(Math.max(1, Math.floor(d))));
      poner(x, 'value', String(Math.floor(t)));
      atributo(x, 'aria-valuetext', `${V.reloj(t)} de ${V.reloj(d)}`);
      x.style.setProperty('--p', d ? t / d : 0);
    });
  }
  todos('[data-ver="duracion"]', (x) => poner(x, 'textContent', V.reloj(d)));
  todos('[data-ver="linea"]', (x) => { x.style.transform = `scaleX(${d ? t / d : 0})`; });
  const nivel = audio.muted ? 0 : audio.volume;
  todos('[data-rango="volumen"]', (x) => { poner(x, 'value', String(nivel)); x.style.setProperty('--p', nivel); });
  todos('[data-accion="mudo"]', (b) => {
    if (b.getAttribute('aria-pressed') !== String(audio.muted)) b.innerHTML = V.icono(audio.muted ? 'mudo' : 'volumen');
    atributo(b, 'aria-pressed', String(audio.muted));
  });
  todos('[data-accion="azar"]', (b) => atributo(b, 'aria-pressed', String(cola.azar)));
  todos('[data-accion="repetir"]', (b) => {
    const nombre = { no: 'Repetir: no', todas: 'Repetir: toda la cola', una: 'Repetir: este tema' }[cola.repetir];
    atributo(b, 'aria-pressed', String(cola.repetir !== 'no'));
    atributo(b, 'aria-label', nombre); atributo(b, 'title', nombre);
    b.classList.toggle('una', cola.repetir === 'una');
  });
  todos('[data-accion="favorito"]', (b) => atributo(b, 'aria-pressed', String(favoritos.has(b.dataset.id))));
  todos('.fila[data-pista]', (f) => { f.dataset.pista === rep.pista?.id ? atributo(f, 'aria-current', 'true') : f.removeAttribute('aria-current'); });
}
function pintarGeneros() {
  const s = $('#genero');
  s.replaceChildren(new Option('Géneros', ''), ...catalogo.generos().map((g) => new Option(g, g)));
  s.value = filtro.genero;
}

// ---------- Eventos ----------
const ACCIONES = {
  alternar: () => { fallasSeguidas = 0; rep.alternar(); },
  siguiente: () => siguiente(), anterior,
  azar: () => { cola.alternarAzar(); colaCambio(); pintarEstado(); },
  repetir: () => { cola.alternarRepetir(); guardarSesion(); pintarEstado(); },
  mudo: () => { rep.audio.muted = !rep.audio.muted; },
  tocar: (b) => tocarLista(listaActual, Number(b.dataset.k)),
  mezclar: () => mezclar(listaActual),
  'mezclar-todo': () => mezclar(catalogo.buscar(filtro).albumes.flatMap((a) => a.pistas.map((p) => p.id))),
  'encolar-album': () => { cola.alFinal(listaActual); colaCambio(); avisar('Álbum sumado al final de la cola.'); },
  favorito: (b) => alternarFavorito(b.dataset.id),
  saltar: (b) => { cola.saltar(Number(b.dataset.n)); sonarActual(); },
  mover: (b) => { cola.mover(Number(b.dataset.n), Number(b.dataset.d)); colaCambio(); },
  quitar: (b) => { cola.quitar(Number(b.dataset.n)); colaCambio(); },
  vaciar: () => { cola.vaciarProximos(); colaCambio(); },
  menu: (b) => { dialogo.innerHTML = V.menu(catalogo.pistas.get(b.dataset.id), favoritos.has(b.dataset.id)); dialogo.showModal(); },
  'menu-siguiente': (b) => { dialogo.close(); cola.aContinuacion([b.dataset.id]); colaCambio(); avisar('Suena a continuación.'); },
  'menu-final': (b) => { dialogo.close(); cola.alFinal([b.dataset.id]); colaCambio(); avisar('Sumado al final de la cola.'); },
  'menu-favorito': (b) => { dialogo.close(); alternarFavorito(b.dataset.id); },
  'menu-album': (b) => { dialogo.close(); location.hash = `#/album/${encodeURIComponent(catalogo.pistas.get(b.dataset.id).album.id)}`; },
  'menu-cerrar': () => dialogo.close(),
  'cerrar-aviso': cerrarAviso, renovar, reintentar,
  recargar: () => location.reload(),
};
document.addEventListener('click', (e) => {
  if (e.target === dialogo) return dialogo.close();
  const b = e.target.closest('[data-accion]');
  if (b) ACCIONES[b.dataset.accion]?.(b);
});
document.addEventListener('input', (e) => {
  const { rango } = e.target.dataset;
  if (rango === 'volumen') { rep.audio.muted = false; rep.audio.volume = Number(e.target.value); }
  if (rango === 'avance') {
    arrastrando = true;
    e.target.style.setProperty('--p', e.target.value / e.target.max);
    todos('[data-ver="tiempo"]', (x) => { x.textContent = V.reloj(e.target.value); });
  }
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.rango === 'avance') { arrastrando = false; rep.irA(Number(e.target.value)); }
  if (e.target.id === 'sencillos') { filtro.sinSencillos = e.target.checked; guardar('sinSencillos', filtro.sinSencillos); pintarVista({ conservar: true }); $('#sencillos')?.focus({ preventScroll: true }); }
});
// Una tapa que no carga deja ver la inicial que está detrás
document.addEventListener('error', (e) => { if (e.target.matches?.('.tapa img')) e.target.remove(); }, true);

function filtrar() {
  filtro.texto = $('#buscar').value.trim();
  filtro.genero = $('#genero').value;
  desplazamiento.delete('#/');
  if (ruta().nombre !== '') location.hash = '#/';
  else { pintarVista(); scrollTo(0, 0); }
}
$('#buscar').addEventListener('input', filtrar);
$('#genero').addEventListener('change', filtrar);
$('#filtros').addEventListener('submit', (e) => { e.preventDefault(); $('#buscar').blur(); });
addEventListener('hashchange', () => { pintarVista(); vista.focus({ preventScroll: true }); });

const cambiarVolumen = (d) => { rep.audio.muted = false; rep.audio.volume = Math.min(1, Math.max(0, Math.round((rep.audio.volume + d) * 100) / 100)); };
const TECLAS = {
  ' ': () => ACCIONES.alternar(),
  ArrowLeft: (e) => (e.shiftKey ? anterior() : rep.irA(rep.tiempo - 5)),
  ArrowRight: (e) => (e.shiftKey ? siguiente() : rep.irA(rep.tiempo + 5)),
  ArrowUp: () => cambiarVolumen(0.05), ArrowDown: () => cambiarVolumen(-0.05),
  m: ACCIONES.mudo, s: ACCIONES.azar, r: ACCIONES.repetir,
  '/': () => $('#buscar').focus(),
};
// Se mira al recibir el foco: después, cualquier tecla vuelve verdadero a :focus-visible
let focoDeTeclado = false;
document.addEventListener('focusin', (e) => { focoDeTeclado = e.target.matches(':focus-visible'); });
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || dialogo.open || e.target.matches('input, select, textarea')) return;
  // Con el foco puesto por teclado, Espacio activa ese botón; tras un clic del mouse, pausa la música
  if (e.key === ' ' && focoDeTeclado && e.target.matches('button, a')) return;
  const fn = TECLAS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!fn || (!rep.pista && e.key !== '/')) return;
  e.preventDefault();
  fn(e);
});

// ---------- Arranque ----------
try {
  await catalogo.cargar();
  const v = leer('volumen', { nivel: 1, mudo: false });
  rep.audio.volume = Math.min(1, Math.max(0, Number(v.nivel) || 0));
  rep.audio.muted = Boolean(v.mudo);
  // iOS no deja cambiar el volumen desde la web: se usa el del teléfono
  const prueba = new Audio(); prueba.volume = 0.5;
  document.documentElement.classList.toggle('sin-volumen', prueba.volume !== 0.5);

  cola.importar(leer('cola', null), (id) => catalogo.pistas.has(id));
  pintarGeneros();
  const ultima = leer('ultima', null);
  if (cola.actual) rep.cargar(pistaDe(cola.actual), { sonar: false, posicion: ultima?.id === cola.actual.id ? ultima.posicion : 0 });
  pintarBarra();
  pintarVista();
  if (catalogo.demo) avisar('Modo demo: música de muestra. Tu catálogo aparece cuando generes data/catalog.json.', { fijo: true });
  else if (catalogo.vencido) avisar(...[MOTIVOS.vencido[0], { fijo: true, accion: MOTIVOS.vencido[1] }]);
} catch (e) {
  console.error(e);
  vista.innerHTML = '';
  avisar(`No se pudo cargar el catálogo. ${navigator.onLine ? e.message : 'No hay conexión a internet.'}`, { fijo: true, accion: ['recargar', 'Reintentar'] });
}
