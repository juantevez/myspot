// Lee una carpeta de música y la agrupa en álbumes a partir de los tags.
import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import sharp from 'sharp';

const AUDIO = /\.(mp3|m4a)$/i;
const IMAGEN = /\.(jpe?g|png|webp)$/i;
const TAPA = /(cover|folder|front|tapa|portada)/i;
export const VARIOS = 'Varios artistas';

export const slugificar = (t) =>
  String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Slug de largo acotado: si hay que cortarlo, un hash evita que dos nombres largos choquen. */
export const slugCorto = (t) => {
  const s = slugificar(t);
  return s.length <= 80 ? s : `${s.slice(0, 70).replace(/-$/, '')}-${hash(s, 6)}`;
};
export const hash = (t, n = 10) => createHash('sha256').update(t).digest('hex').slice(0, n);

/** "09_City_To_City" → "City To City" */
export function limpiarTitulo(t) {
  let s = String(t).trim();
  if (!s.includes(' ')) s = s.replace(/_+/g, ' ').trim();
  return s.replace(/^\d{1,3}\s*[-._)]\s*(?=\S)/, '').replace(/^0\d\s+(?=\S)/, '').trim() || String(t);
}

/** "Thrash Metal / Heavy Metal" → ["Thrash Metal", "Heavy Metal"] */
export function separarGeneros(lista) {
  const vistos = new Map();
  for (const g of (lista ?? []).flatMap((x) => String(x).split(/[/;,|]/))) {
    const limpio = g.trim();
    const k = limpio.toLowerCase();
    if (limpio && !/^(other|unknown|otros?|genre)$/.test(k) && !vistos.has(k)) vistos.set(k, limpio);
  }
  return [...vistos.values()].slice(0, 3);
}

const masComun = (xs) => {
  const c = new Map();
  for (const x of xs) if (x != null && x !== '') c.set(x, (c.get(x) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

/** Ejecuta fn sobre cada item con un máximo de n en paralelo. */
export async function enParalelo(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

export async function leerBiblioteca(carpeta, { avisar = () => {} } = {}) {
  const raiz = path.resolve(carpeta);
  const entradas = (await readdir(raiz, { recursive: true, withFileTypes: true })).filter((e) => e.isFile());
  const rutas = entradas.filter((e) => AUDIO.test(e.name) && !e.name.startsWith('._')).map((e) => path.join(e.parentPath, e.name)).sort();
  const imagenes = new Map();
  for (const e of entradas.filter((x) => IMAGEN.test(x.name))) {
    const previa = imagenes.get(e.parentPath);
    if (!previa || (TAPA.test(e.name) && !TAPA.test(path.basename(previa)))) imagenes.set(e.parentPath, path.join(e.parentPath, e.name));
  }

  const pistas = [];
  await enParalelo(rutas, 8, async (archivo) => {
    try {
      const [{ common: c, format: f }, { size }] = await Promise.all([parseFile(archivo, { skipCovers: true }), stat(archivo)]);
      const base = path.basename(archivo, path.extname(archivo));
      pistas.push({
        archivo, carpeta: path.dirname(archivo), bytes: size, ext: path.extname(archivo).toLowerCase(),
        titulo: limpiarTitulo(c.title || base),
        artista: c.artist?.trim() || null, artistaAlbum: c.albumArtist?.trim() || null,
        album: c.album?.trim() || path.basename(path.dirname(archivo)).replace(/_/g, ' '),
        disco: c.discNumber || 1, n: c.trackNumber || Number(base.match(/^\d{1,3}/)?.[0]) || 0,
        anio: c.year || null, generos: c.genres ?? [], duracion: Math.round(f.duration ?? 0),
      });
    } catch (e) {
      avisar(`No se pudo leer ${path.relative(raiz, archivo)}: ${e.message}`);
    }
  });
  return { albumes: agrupar(pistas), imagenes };
}

/** Agrupa pistas en álbumes. Función pura: no toca el disco. */
export function agrupar(pistas) {
  // Misma carpeta + mismo álbum = un solo álbum, aunque cada pista traiga otro "artista del álbum" (compilados)
  const sueltas = new Map();
  for (const p of pistas) {
    const k = `${p.carpeta}\0${p.album.toLowerCase()}`;
    if (!sueltas.has(k)) sueltas.set(k, []);
    sueltas.get(k).push(p);
  }
  const grupos = new Map();
  for (const ps of sueltas.values()) {
    const unico = (xs) => new Set(xs.filter(Boolean).map((x) => x.toLowerCase())).size === 1 ? xs.find(Boolean) : null;
    const hay = ps.some((p) => p.artistaAlbum || p.artista);
    let artista = unico(ps.map((p) => p.artistaAlbum)) ?? unico(ps.map((p) => p.artistaAlbum ?? p.artista)) ?? (hay ? VARIOS : 'Artista desconocido');
    if (/^(various( artists)?|va|v\.a\.|varios)$/i.test(artista)) artista = VARIOS;
    const { album } = ps[0];
    const id = slugCorto(`${artista} ${album}`) || `album-${hash(artista + album)}`;
    if (!grupos.has(id)) grupos.set(id, { id, artista, pistas: [] });
    grupos.get(id).pistas.push(...ps);
  }
  return [...grupos.values()].map(({ id, artista, pistas: ps }) => {
    ps.sort((a, b) => a.disco - b.disco || a.carpeta.localeCompare(b.carpeta, 'es', { numeric: true }) || a.n - b.n || a.archivo.localeCompare(b.archivo, 'es', { numeric: true }));
    const usadas = new Set();
    return {
      id, artista, titulo: masComun(ps.map((p) => p.album)), anio: masComun(ps.map((p) => p.anio)),
      generos: separarGeneros(ps.flatMap((p) => p.generos)),
      pistas: ps.map((p) => {
        const base = `audio/${id}/${p.disco}-${String(p.n).padStart(2, '0')}-${slugCorto(p.titulo) || hash(p.titulo)}`;
        let clave = base + p.ext;
        for (let k = 2; usadas.has(clave); k++) clave = `${base}-${k}${p.ext}`;
        usadas.add(clave);
        return {
          id: hash(clave), clave, titulo: p.titulo,
          ...(p.artista && p.artista !== artista ? { artista: p.artista } : {}),
          disco: p.disco, n: p.n, duracion: p.duracion, bytes: p.bytes, archivo: p.archivo,
        };
      }),
    };
  }).sort(porArtista);
}

export const porArtista = (a, b) =>
  a.artista.localeCompare(b.artista, 'es', { sensitivity: 'base' }) || (a.anio ?? 9999) - (b.anio ?? 9999) || a.titulo.localeCompare(b.titulo, 'es', { numeric: true });

/** Tapa del álbum en WebP de 600 px: la incrustada en el audio o una imagen de la carpeta. */
export async function tapaDe(album, imagenes) {
  const convertir = (origen) => sharp(origen, { failOn: 'none' }).rotate().resize(600, 600, { fit: 'cover' }).webp({ quality: 80 }).toBuffer();
  for (const p of album.pistas.slice(0, 3)) {
    const imagen = await parseFile(p.archivo).then((m) => m.common.picture?.[0]?.data).catch(() => null);
    if (imagen) try { return await convertir(Buffer.from(imagen)); } catch { /* imagen rota: probamos la siguiente */ }
  }
  for (const dir of new Set(album.pistas.map((p) => path.dirname(p.archivo)))) {
    if (imagenes.has(dir)) try { return await convertir(imagenes.get(dir)); } catch { /* ídem */ }
  }
  return null;
}

/** Quita los datos internos (rutas del disco, claves) antes de publicar. */
export const paraPublicar = (album, { url, portada }) => ({
  id: album.id, titulo: album.titulo, artista: album.artista, anio: album.anio, generos: album.generos, portada,
  pistas: album.pistas.map((p) => ({ id: p.id, titulo: p.titulo, ...(p.artista ? { artista: p.artista } : {}), disco: p.disco, n: p.n, duracion: p.duracion, url: url(p) })),
});
