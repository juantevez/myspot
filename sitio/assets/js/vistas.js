// Plantillas HTML. Todo texto del catálogo pasa por esc().
const TRAZOS = {
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  pausa: '<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z" fill="currentColor"/>',
  siguiente: '<path d="M5 5v14l10-7zM16.5 5H19v14h-2.5z" fill="currentColor"/>',
  anterior: '<path d="M19 5v14L9 12zM5 5h2.500v14H5z" fill="currentColor"/>',
  azar: '<path d="M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.100 3.900-2.600M13.500 9.600C14.500 8.100 15.700 7 17.500 7H21M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  repetir: '<path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>',
  volumen: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mudo: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
  corazon: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>',
  mas: '<path d="M12 5.500v.01M12 12v.01M12 18.500v.01" stroke-width="3"/>',
  subir: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  bajar: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  quitar: '<path d="M6 6l12 12M18 6L6 18"/>',
  esfera: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12c4 3 13 3 17 0M12 3.500c-4.500 4-4.500 13 0 17M12 3.500c4.500 4 4.500 13 0 17"/>',
  cola: '<path d="M4 6h16M4 11h16M4 16h8M16 14v6l5-3z"/>',
};
export const icono = (n) => `<svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[n]}</svg>`;
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const reloj = (s) => { const t = Math.max(0, Math.floor(s || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const temas = (n) => `${n} ${n === 1 ? 'tema' : 'temas'}`;
const artistaDe = (p) => p.artista ?? p.album.artista;

const boton = (accion, ic, etiqueta, { clase = '', datos = '', estado } = {}) =>
  `<button type="button" data-accion="${accion}" ${datos} aria-label="${esc(etiqueta)}" title="${esc(etiqueta)}" ${estado == null ? '' : `aria-pressed="${estado}"`} class="boton ${clase}">${icono(ic)}</button>`;

/** La inicial queda detrás: se ve si no hay tapa o si no carga. */
export const tapa = (a, clase = '') => `<span class="tapa ${clase}"><span aria-hidden="true">${esc(a.titulo.slice(0, 1))}</span>${a.portada ? `<img src="${esc(a.portada)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;

const ficha = (a) => `<li><a href="#/album/${encodeURIComponent(a.id)}" class="ficha group">
  ${tapa(a)}
  <span class="tira"><span class="tira-titulo">${esc(a.titulo)}</span><span class="tira-artista">${esc(a.artista)}</span>
  <span class="tira-pie">${a.anio ? `${esc(a.anio)}, ` : ''}${temas(a.pistas.length)}</span></span></a></li>`;
const grilla = (albumes) => `<ul class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-3 gap-y-5 sm:gap-x-5 sm:gap-y-7">${albumes.map(ficha).join('')}</ul>`;

const fila = (p, k, { favoritos, numero = false, conArtista }) => `<li class="fila" data-pista="${esc(p.id)}">
  <button type="button" data-accion="tocar" data-k="${k}" class="fila-tocar">
    ${numero ? `<span class="fila-n">${p.n || k + 1}</span>` : tapa(p.album, 'w-11 shrink-0')}
    <span class="min-w-0 flex-1"><span class="block truncate font-semibold">${esc(p.titulo)}</span>
    ${conArtista ? `<span class="block truncate text-sm text-papel/70">${esc(artistaDe(p))}</span>` : ''}</span>
    <span class="tabular-nums text-sm text-papel/70">${p.duracion ? reloj(p.duracion) : ''}</span>
  </button>
  ${boton('favorito', 'corazon', `Favorito: ${p.titulo}`, { clase: 'corazon hidden sm:grid', datos: `data-id="${esc(p.id)}"`, estado: favoritos.has(p.id) })}
  ${boton('menu', 'mas', `Más opciones: ${p.titulo}`, { datos: `data-id="${esc(p.id)}"` })}</li>`;
const lista = (pistas, o) => `<ol class="panel">${pistas.map((p, k) => fila(p, k, o)).join('')}</ol>`;
const vacio = (titulo, texto) => `<div class="py-16 text-center"><p class="font-condensada text-2xl">${titulo}</p><p class="mt-2 text-papel/75">${texto}</p></div>`;

export function inicio({ albumes, pistas }, { filtro, favoritos, catalogoVacio }) {
  if (catalogoVacio) return vacio('Todavía no hay música', 'Subí un álbum con npm run subir y volvé a publicar el sitio.');
  const LIMITE = 50;
  const total = albumes.reduce((s, a) => s + a.pistas.length, 0);
  const cabecera = `<div class="flex flex-wrap items-center justify-between gap-3 mb-4">
    <h1 class="font-condensada text-2xl">${filtro.texto ? 'Álbumes' : filtro.genero ? esc(filtro.genero) : 'Todos los álbumes'} <span class="text-papel/75 text-lg">${albumes.length}</span></h1>
    <div class="flex items-center gap-4"><label class="flex items-center gap-2 min-h-11 cursor-pointer"><input type="checkbox" id="sencillos" class="size-5 accent-ambar" ${filtro.sinSencillos ? 'checked' : ''}> Ocultar sencillos</label>
    ${!filtro.texto && total ? '<button type="button" data-accion="mezclar-todo" class="accion">Mezclar todo</button>' : ''}</div></div>`;
  const canciones = pistas.length ? `<section class="mb-8"><h2 class="font-condensada text-2xl mb-3">Canciones <span class="text-papel/75 text-lg">${pistas.length}</span></h2>
    ${lista(pistas.slice(0, LIMITE), { favoritos, conArtista: true })}${pistas.length > LIMITE ? `<p class="mt-2 text-papel/75">Se muestran las primeras ${LIMITE}. Escribí algo más para acotar.</p>` : ''}</section>` : '';
  if (!albumes.length && !pistas.length) return cabecera + vacio('Nada por acá', 'Probá con otra palabra, otro género o mostrando los sencillos.');
  return canciones + cabecera + (albumes.length ? grilla(albumes) : '<p class="text-papel/75">Ningún álbum coincide, pero sí las canciones de arriba.</p>');
}

export function album(a, { favoritos }) {
  const conArtista = a.pistas.some((p) => p.artista);
  const discos = [...new Set(a.pistas.map((p) => p.disco))];
  const o = { favoritos, numero: true, conArtista };
  const minutos = Math.round(a.pistas.reduce((s, p) => s + (p.duracion || 0), 0) / 60);
  const cuerpo = discos.length === 1 ? lista(a.pistas, o)
    : discos.map((d) => `<h2 class="font-condensada text-xl mt-5 mb-2">Disco ${esc(d)}</h2><ol class="panel">${a.pistas.map((p, k) => (p.disco === d ? fila(p, k, o) : '')).join('')}</ol>`).join('');
  return `<div class="md:grid md:grid-cols-[18rem_1fr] md:gap-8 lg:grid-cols-[22rem_1fr]">
    <div class="flex gap-4 md:block mb-5 md:sticky md:top-24 md:self-start">${tapa(a, 'w-32 shrink-0 md:w-full self-start')}
      <div class="min-w-0 md:mt-4"><h1 class="font-condensada text-2xl md:text-3xl leading-tight break-words">${esc(a.titulo)}</h1>
        <p class="mt-1 text-ambar">${esc(a.artista)}</p>
        <p class="mt-1 text-papel/75 text-sm">${[a.anio, temas(a.pistas.length), minutos ? `${minutos} min` : null].filter(Boolean).map(esc).join(', ')}</p>
        ${a.generos?.length ? `<p class="text-papel/75 text-sm">${a.generos.map(esc).join(', ')}</p>` : ''}</div></div>
    <div><div class="flex flex-wrap gap-2 mb-4"><button type="button" data-accion="tocar" data-k="0" class="accion">Reproducir</button>
      <button type="button" data-accion="mezclar" class="accion-2">Mezclar</button>
      <button type="button" data-accion="encolar-album" class="accion-2">Sumar a la cola</button>
      <button type="button" data-accion="album-a-lista" class="accion-2">Agregar a una lista</button></div>${cuerpo}</div></div>`;
}

export const favoritos = (pistas, o) => `<div class="flex items-center justify-between gap-3 mb-4"><h1 class="font-condensada text-2xl">Favoritos <span class="text-papel/75 text-lg">${pistas.length}</span></h1>
  ${pistas.length ? '<button type="button" data-accion="mezclar" class="accion">Mezclar</button>' : ''}</div>
  ${pistas.length ? lista(pistas, { ...o, conArtista: true }) : vacio('Sin favoritos por ahora', 'Tocá el corazón mientras suena un tema para guardarlo acá.')}`;

const controles = () => `<div class="flex items-center justify-center gap-1">
  ${boton('azar', 'azar', 'Aleatorio', { clase: 'hidden md:grid', estado: false })}
  ${boton('anterior', 'anterior', 'Anterior', { clase: 'hidden sm:grid' })}
  ${boton('alternar', 'play', 'Reproducir', { clase: 'boton-play' })}
  ${boton('siguiente', 'siguiente', 'Siguiente')}
  ${boton('repetir', 'repetir', 'Repetir', { clase: 'repetir hidden md:grid', estado: false })}</div>`;
const avance = () => `<div class="flex items-center gap-3 text-sm tabular-nums"><span data-ver="tiempo" class="w-11 text-right">0:00</span>
  <input type="range" data-rango="avance" min="0" max="1" step="1" value="0" aria-label="Posición en el tema" class="rango flex-1 min-w-0"><span data-ver="duracion" class="w-11">0:00</span></div>`;
const volumen = (clase = '') => `<div class="volumen items-center gap-2 ${clase}">${boton('mudo', 'volumen', 'Silenciar', { estado: false })}
  <input type="range" data-rango="volumen" min="0" max="1" step="0.01" value="1" aria-label="Volumen" class="rango w-full"></div>`;

export const barra = (p) => `<div class="barra"><div class="mx-auto max-w-7xl px-3 sm:px-4 py-2 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_minmax(18rem,2fr)_1fr] items-center gap-3">
    <a href="#/sonando" class="flex items-center gap-3 min-w-0" aria-label="Ver lo que suena: ${esc(p.titulo)}">${tapa(p.album, 'w-12 shrink-0')}
      <span class="min-w-0"><span class="block truncate font-semibold">${esc(p.titulo)}</span><span class="block truncate text-sm text-papel/75">${esc(artistaDe(p))}</span></span></a>
    <div>${controles()}<div class="hidden md:block">${avance()}</div></div>
    <div class="hidden md:flex items-center justify-end gap-1">${boton('favorito', 'corazon', 'Favorito', { clase: 'corazon', datos: `data-id="${esc(p.id)}"`, estado: false })}
      ${volumen('flex w-40')}<a href="#/sonando" class="boton" aria-label="Ver la cola" title="Ver la cola">${icono('cola')}</a></div>
  </div><div class="md:hidden h-1 bg-papel/20"><div data-ver="linea" class="h-full bg-ambar origin-left" style="transform:scaleX(0)"></div></div></div>`;

export const temaEsfera = (p) => `<span class="block truncate font-condensada text-2xl">${esc(p.titulo)}</span><span class="block truncate text-ambar">${esc(artistaDe(p))}</span>`;

export function sonando(p, proximos) {
  if (!p) return vacio('No suena nada', '<a href="#/" class="underline">Elegí un álbum</a> para empezar.');
  const cartel = ['ROCKOLA', 'TU MÚSICA SIN LÍMITES', `SUENA: ${p.titulo} • ${artistaDe(p)}`, ...(proximos.length ? [`SIGUE: ${proximos[0].pista.titulo} • ${artistaDe(proximos[0].pista)}`] : []), 'TUS FAVORITOS SIEMPRE SONANDO'].map((t) => `+++ ${esc(t)} `).join('');
  return `<div class="mx-auto max-w-md lg:max-w-none lg:grid lg:grid-cols-[27rem_1fr] lg:gap-12">
    <section aria-label="Suena ahora" class="equipo">
      <div class="marco"><p class="chapa" aria-hidden="true"><span>Rockola</span></p>
        <div class="marco-2"><div class="visor">${tapa(p.album, 'w-full')}<p class="visor-pie" aria-hidden="true"><span>Digital Servo System</span><span>Rockola • Reproductor</span></p></div></div></div>
      <div class="flex items-center gap-3 px-4 pb-2"><div class="min-w-0 flex-1"><h1 class="font-condensada text-3xl leading-tight line-clamp-2">${esc(p.titulo)}</h1>
        <p class="truncate text-lg leading-snug text-ambar">${esc(artistaDe(p))}</p><a href="#/album/${encodeURIComponent(p.album.id)}" class="block truncate text-papel/75 py-1 hover:text-papel">${esc(p.album.titulo)}</a></div>
        ${boton('favorito', 'corazon', 'Favorito', { clase: 'corazon corazon-luz', datos: `data-id="${esc(p.id)}"`, estado: false })}</div>
      <div class="pantalla"><div class="relative"><canvas id="ecualizador" class="ecualizador" aria-hidden="true"></canvas>${boton('esfera', 'esfera', 'Ver la esfera (doble tap)', { clase: 'boton-esfera' })}</div>
        <div class="pantalla-pie">${avance()}</div></div>
      <div class="teclado">${boton('azar', 'azar', 'Aleatorio', { estado: false })}
        <div class="teclas">${[['anterior', 'anterior', 'Anterior'], ['alternar', 'play', 'Reproducir'], ['siguiente', 'siguiente', 'Siguiente']]
    .map(([a, i, t]) => `<button type="button" data-accion="${a}" class="tecla tecla-${a}" aria-label="${t}" title="${t}">${icono(i)}</button>`).join('')}</div>
        ${boton('repetir', 'repetir', 'Repetir', { clase: 'repetir', estado: false })}</div>
      ${volumen('flex mb-4 px-4')}
      <div class="cartel" aria-hidden="true"><div class="cartel-texto" style="--dura:${Math.round(cartel.length / 7)}s"><span>${cartel}</span><span>${cartel}</span></div></div></section>
    <section class="mt-8 lg:mt-0" aria-labelledby="t-cola"><div class="flex items-center justify-between mb-3"><h2 id="t-cola" class="font-condensada text-2xl">A continuación <span class="text-papel/75 text-lg">${proximos.length}</span></h2>
      ${proximos.length ? '<button type="button" data-accion="vaciar" class="accion-2">Vaciar</button>' : ''}</div>
      ${proximos.length ? `<ol class="panel">${proximos.slice(0, 100).map(({ n, pista: q }, k) => `<li class="fila"><button type="button" data-accion="saltar" data-n="${n}" class="fila-tocar">
        <span class="min-w-0 flex-1"><span class="block truncate font-semibold">${esc(q.titulo)}</span><span class="block truncate text-sm text-papel/70">${esc(artistaDe(q))}</span></span></button>
        ${k ? boton('mover', 'subir', `Subir: ${q.titulo}`, { datos: `data-n="${n}" data-d="-1"` }) : ''}
        ${k < proximos.length - 1 ? boton('mover', 'bajar', `Bajar: ${q.titulo}`, { clase: 'hidden sm:grid', datos: `data-n="${n}" data-d="1"` }) : ''}
        ${boton('quitar', 'quitar', `Quitar de la cola: ${q.titulo}`, { datos: `data-n="${n}"` })}</li>`).join('')}</ol>${proximos.length > 100 ? `<p class="mt-2 text-papel/75">Y ${proximos.length - 100} más.</p>` : ''}`
        : '<p class="text-papel/75">No hay más temas en la cola.</p>'}</section></div>`;
}

export const listas = (xs) => `<div class="flex items-center justify-between gap-3 mb-4"><h1 class="font-condensada text-2xl">Listas <span class="text-papel/75 text-lg">${xs.length}</span></h1>
  <button type="button" data-accion="lista-nueva" class="accion">Nueva lista</button></div>
  ${xs.length ? `<ul class="panel">${xs.map((l) => `<li class="fila"><a href="#/lista/${encodeURIComponent(l.id)}" class="fila-tocar"><span class="min-w-0 flex-1"><span class="block truncate font-semibold">${esc(l.nombre)}</span><span class="block text-sm text-papel/70">${temas(l.pistas.length)}</span></span></a></li>`).join('')}</ul>`
    : vacio('Todavía no hay listas', 'Creá una acá, o tocá los tres puntos de un tema y elegí "Agregar a una lista".')}`;

export const lista1 = (l, pistas) => `<h1 class="font-condensada text-2xl break-words">${esc(l.nombre)}</h1>
  <p class="text-papel/75 text-sm mb-3">${temas(pistas.length)}${l.pistas.length > pistas.length ? `, y ${l.pistas.length - pistas.length} que ya no están en el catálogo` : ''}</p>
  <div class="flex flex-wrap gap-2 mb-4">${pistas.length ? '<button type="button" data-accion="tocar" data-k="0" class="accion">Reproducir</button><button type="button" data-accion="mezclar" class="accion-2">Mezclar</button>' : ''}
    <button type="button" data-accion="lista-renombrar" class="accion-2">Cambiar nombre</button><button type="button" data-accion="lista-borrar" class="accion-2">Borrar lista</button></div>
  ${pistas.length ? `<ol class="panel">${pistas.map((p, k) => `<li class="fila" data-pista="${esc(p.id)}"><button type="button" data-accion="tocar" data-k="${k}" class="fila-tocar">
    <span class="min-w-0 flex-1"><span class="block truncate font-semibold">${esc(p.titulo)}</span><span class="block truncate text-sm text-papel/70">${esc(artistaDe(p))}</span></span></button>
    ${k ? boton('lista-subir', 'subir', `Subir: ${p.titulo}`, { datos: `data-id="${esc(p.id)}" data-otra="${esc(pistas[k - 1].id)}"` }) : ''}
    ${boton('lista-quitar', 'quitar', `Quitar de la lista: ${p.titulo}`, { datos: `data-id="${esc(p.id)}"` })}</li>`).join('')}</ol>`
    : vacio('Lista vacía', 'Tocá los tres puntos de un tema y elegí "Agregar a una lista".')}`;

export const elegirLista = (titulo, xs) => `<p id="menu-titulo" class="px-4 pt-4 pb-2 font-semibold truncate">Agregar ${esc(titulo)} a…</p>
  <div class="max-h-[50dvh] overflow-y-auto">${xs.map((l) => `<button type="button" data-accion="lista-sumar" data-id="${esc(l.id)}" class="menu-item truncate">${esc(l.nombre)}</button>`).join('')}</div>
  <button type="button" data-accion="lista-nueva-con" class="menu-item font-semibold">Nueva lista</button>
  <button type="button" data-accion="menu-cerrar" class="menu-item">Cerrar</button>`;

export const formLista = (titulo, valor = '') => `<form id="form-lista" class="p-4"><label class="block"><span id="menu-titulo" class="block font-semibold mb-2">${titulo}</span>
  <input name="nombre" required maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(valor)}" class="campo w-full"></label>
  <div class="flex justify-end gap-2 mt-4"><button type="button" data-accion="menu-cerrar" class="min-h-11 px-4 font-semibold">Cancelar</button><button class="aviso-boton">Guardar</button></div></form>`;

export const confirmarBorrado = (l) => `<div class="p-4"><p id="menu-titulo" class="font-semibold break-words">¿Borrar la lista "${esc(l.nombre)}"?</p><p class="mt-1">Los temas siguen en sus álbumes.</p>
  <div class="flex justify-end gap-2 mt-4"><button type="button" data-accion="menu-cerrar" class="min-h-11 px-4 font-semibold">Cancelar</button><button type="button" data-accion="lista-borrar-si" class="aviso-boton">Borrar lista</button></div></div>`;

export const clave = (error = '') => `<form id="form-clave" class="mx-auto max-w-sm py-12"><h1 class="font-condensada text-2xl">Contraseña</h1>
  <p class="mt-1 mb-4 text-papel/75">Se guarda en este dispositivo: la escribís una sola vez.</p>
  <label><span class="sr-only">Contraseña</span><input name="clave" type="password" required autocomplete="current-password" enterkeyhint="go" aria-describedby="error-clave" class="campo w-full"></label>
  <p id="error-clave" role="alert" class="min-h-7 mt-2 text-ambar">${esc(error)}</p>
  <button class="accion">Entrar</button></form>`;

export const menu = (p, esFavorito) => `<p id="menu-titulo" class="px-4 pt-4 pb-2 font-semibold truncate">${esc(p.titulo)}</p>
  ${[['menu-siguiente', 'Reproducir a continuación'], ['menu-final', 'Sumar al final de la cola'], ['menu-lista', 'Agregar a una lista'], ['menu-favorito', esFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'], ['menu-album', 'Ir al álbum'], ['menu-cerrar', 'Cerrar']]
    .map(([a, t]) => `<button type="button" data-accion="${a}" data-id="${esc(p.id)}" class="menu-item">${t}</button>`).join('')}`;

export const aviso = (texto, accion) => `<div class="aviso"><p class="flex-1">${esc(texto)}</p>
  ${accion ? `<button type="button" data-accion="${accion[0]}" class="aviso-boton">${esc(accion[1])}</button>` : ''}${boton('cerrar-aviso', 'quitar', 'Cerrar aviso')}</div>`;
