// npm run ver                     → el sitio tal como está (demo si no hay catalog.json)
// npm run local -- ~/Music/Algo   → tu música directo del disco, sin subir nada
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { analizar } from './espectro.mjs';
import { leerBiblioteca, paraPublicar, tapaDe } from './biblioteca.mjs';

const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };
const raiz = path.resolve('sitio');
const puerto = Number(process.env.PORT ?? 4322);
const carpeta = process.argv[2];
if (process.env.npm_lifecycle_event === 'local' && !carpeta) {
  console.error('Uso: npm run local -- <carpeta con música>');
  process.exit(1);
}

let local = null;
if (carpeta) {
  console.log(`Leyendo ${carpeta}…`);
  const { albumes, imagenes } = await leerBiblioteca(carpeta, { avisar: (m) => console.warn(`⚠ ${m}`) });
  const archivos = new Map(albumes.flatMap((a) => a.pistas.map((p) => [`${p.id}${path.extname(p.archivo).toLowerCase()}`, p.archivo])));
  local = {
    archivos, imagenes, albumes: new Map(albumes.map((a) => [a.id, a])), tapas: new Map(), espectros: new Map(),
    catalogo: JSON.stringify({
      version: 1, generado: new Date().toISOString(), expira: null,
      albumes: albumes.map((a) => paraPublicar(a, { portada: `data/portadas/${a.id}.webp`, url: (p) => `musica/${p.id}${path.extname(p.archivo).toLowerCase()}`, espectro: (p) => `espectros/${p.id}${path.extname(p.archivo).toLowerCase()}` })),
    }),
  };
  console.log(`${albumes.length} álbumes, ${archivos.size} temas.`);
}

async function enviar(req, res, archivo) {
  const { size, ...s } = await stat(archivo);
  if (!s.mode || (s.mode & 0o170000) !== 0o100000) throw new Error('no es un archivo');
  const cab = { 'Content-Type': T[path.extname(archivo).toLowerCase()] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let desde = 0, hasta = size - 1, estado = 200;
  if (m && (m[1] || m[2])) {
    desde = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    hasta = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (desde > hasta) return res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
    estado = 206;
    cab['Content-Range'] = `bytes ${desde}-${hasta}/${size}`;
  }
  res.writeHead(estado, { ...cab, 'Content-Length': hasta - desde + 1 });
  if (req.method === 'HEAD' || !size) return res.end();
  createReadStream(archivo, { start: desde, end: hasta }).on('error', () => res.destroy()).pipe(res);
}

createServer(async (req, res) => {
  try {
    let ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta.endsWith('/')) ruta += 'index.html';
    if (local) {
      if (ruta === '/data/catalog.json') return res.writeHead(200, { 'Content-Type': T['.json'] }).end(local.catalogo);
      if (ruta.startsWith('/musica/')) return await enviar(req, res, local.archivos.get(ruta.slice(8)) ?? '');
      const tema = ruta.startsWith('/espectros/') && local.archivos.get(ruta.slice(11));
      if (tema) {
        if (!local.espectros.has(tema)) local.espectros.set(tema, analizar(tema));
        return res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(await local.espectros.get(tema));
      }
      const album = local.albumes.get(/^\/data\/portadas\/(.+)\.webp$/.exec(ruta)?.[1]);
      if (album) {
        if (!local.tapas.has(album.id)) local.tapas.set(album.id, tapaDe(album, local.imagenes));
        const tapa = await local.tapas.get(album.id);
        return tapa ? res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=3600' }).end(tapa) : res.writeHead(404).end();
      }
    }
    const archivo = path.join(raiz, ruta);
    if (!archivo.startsWith(raiz + path.sep)) throw new Error('fuera del sitio');
    await enviar(req, res, archivo);
  } catch {
    if (!res.headersSent) res.writeHead(404, { 'Content-Type': 'text/plain' }).end('404');
  }
}).listen(puerto, '0.0.0.0', () => {
  console.log(`En esta compu:  http://localhost:${puerto}`);
  for (const [nombre, ips] of Object.entries(networkInterfaces()))
    for (const ip of ips) if (ip.family === 'IPv4' && !ip.internal && !/^(virbr|docker|br-|veth)/.test(nombre)) console.log(`Desde el celu (misma red): http://${ip.address}:${puerto}`);
});
