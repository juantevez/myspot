// Lo que comparten la subida y el build. Sin dependencias: el build no necesita sharp ni leer tags.
/** Ejecuta fn sobre cada item con un máximo de n en paralelo. */
export async function enParalelo(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

export const porArtista = (a, b) =>
  a.artista.localeCompare(b.artista, 'es', { sensitivity: 'base' }) || (a.anio ?? 9999) - (b.anio ?? 9999) || a.titulo.localeCompare(b.titulo, 'es', { numeric: true });

/** Quita los datos internos (rutas del disco, claves) antes de publicar. */
export const paraPublicar = (album, { url, portada, espectro = () => null }) => ({
  id: album.id, titulo: album.titulo, artista: album.artista, anio: album.anio, generos: album.generos, portada,
  pistas: album.pistas.map((p) => ({ id: p.id, titulo: p.titulo, ...(p.artista ? { artista: p.artista } : {}), disco: p.disco, n: p.n, duracion: p.duracion, url: url(p), ...(espectro(p) ? { espectro: espectro(p) } : {}) })),
});
