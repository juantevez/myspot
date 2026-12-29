// npm run subir -- ~/Music/MiCarpeta [--filtro texto] [--simular]
// npm run subir -- --borrar id-del-album
import { createReadStream } from 'node:fs';
import { parseArgs } from 'node:util';
import { enParalelo, leerBiblioteca, tapaDe } from './biblioteca.mjs';
import { analizar, claveEspectro, hayFfmpeg } from './espectro.mjs';
import { crearS4, explicar } from './s4.mjs';

const TIPOS = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };
const mb = (b) => `${(b / 1048576).toFixed(0)} MB`;

async function republicar() {
  if (!process.env.AMPLIFY_WEBHOOK) return console.log('Falta republicar: iniciá un build en Amplify o configurá AMPLIFY_WEBHOOK.');
  const r = await fetch(process.env.AMPLIFY_WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(`La música se guardó, pero Amplify respondió ${r.status} al webhook`);
  console.log('Amplify está republicando el sitio.');
}
async function insistir(fn, veces = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) {
      if (i === veces || e.$metadata?.httpStatusCode === 403) throw e;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

try {
  const { values: o, positionals: [carpeta] } = parseArgs({
    allowPositionals: true,
    options: { filtro: { type: 'string' }, simular: { type: 'boolean' }, borrar: { type: 'string' } },
  });

  if (o.borrar) {
    const s4 = crearS4();
    const objetos = [...await s4.listar(`albumes/${o.borrar}.json`), ...await s4.listar(`portadas/${o.borrar}.webp`), ...await s4.listar(`audio/${o.borrar}/`), ...await s4.listar(`espectros/${o.borrar}/`)];
    if (!objetos.length) throw new Error(`No existe el álbum "${o.borrar}" en S4`);
    await enParalelo(objetos, 6, ({ clave }) => s4.borrar(clave));
    console.log(`Álbum "${o.borrar}" borrado de S4 (${objetos.length} archivos).`);
    await republicar();
  } else {
    if (!carpeta) throw new Error('Uso: npm run subir -- <carpeta> [--filtro texto] [--simular]');
    let { albumes, imagenes } = await leerBiblioteca(carpeta, { avisar: (m) => console.warn(`⚠ ${m}`) });
    if (o.filtro) albumes = albumes.filter((a) => `${a.artista} ${a.titulo}`.toLowerCase().includes(o.filtro.toLowerCase()));
    if (!albumes.length) throw new Error('No encontré álbumes con MP3 o M4A ahí.');
    const total = albumes.flatMap((a) => a.pistas).reduce((s, p) => s + p.bytes, 0);
    console.log(`${albumes.length} álbumes, ${mb(total)}`);

    if (o.simular) {
      for (const a of albumes) console.log(`  ${a.artista} · ${a.titulo} (${a.anio ?? 's/f'}) · ${a.pistas.length} temas\n    ${a.id}`);
    } else {
      const s4 = crearS4();
      const yaEstan = new Map((await s4.listar('audio/')).map((x) => [x.clave, x.bytes]));
      const fichas = new Set((await s4.listar('albumes/')).map((x) => x.clave));
      const dibujos = new Set((await s4.listar('espectros/')).map((x) => x.clave));
      const conEcualizador = hayFfmpeg();
      if (!conEcualizador) console.warn('⚠ Sin ffmpeg: la música se sube igual, pero sin datos para el ecualizador.');
      let hechos = 0;
      for (const a of albumes) {
        const nuevas = a.pistas.filter((p) => yaEstan.get(p.clave) !== p.bytes);
        await enParalelo(nuevas, 4, (p) => insistir(() =>
          s4.subir(p.clave, createReadStream(p.archivo), TIPOS[p.clave.slice(p.clave.lastIndexOf('.'))], p.bytes)));

        if (conEcualizador) await enParalelo(a.pistas.filter((p) => nuevas.includes(p) || !dibujos.has(claveEspectro(p.clave))), 4, async (p) => {
          try {
            const datos = await analizar(p.archivo);
            await insistir(() => s4.subir(claveEspectro(p.clave), datos, 'application/octet-stream', datos.length));
          } catch (e) { console.warn(`⚠ "${p.titulo}" queda sin ecualizador: ${explicar(e)}`); }
        });

        const clave = `albumes/${a.id}.json`;
        const previa = fichas.has(clave) ? JSON.parse(await s4.bajar(clave)) : null;
        const tapa = await tapaDe(a, imagenes);
        if (tapa) await insistir(() => s4.subir(`portadas/${a.id}.webp`, tapa, 'image/webp', tapa.length));
        // Si el álbum ya existía (por ejemplo, subiste el CD1 y ahora el CD2), se suman las pistas
        const pistas = new Map((previa?.pistas ?? []).map((p) => [p.clave, p]));
        for (const { archivo, ...p } of a.pistas) pistas.set(p.clave, p);
        const ficha = Buffer.from(JSON.stringify({ ...a, portada: Boolean(tapa) || Boolean(previa?.portada), pistas: [...pistas.values()].sort((x, y) => x.disco - y.disco || x.n - y.n) }));
        // La ficha va última: el álbum no aparece hasta que están todos los temas
        await insistir(() => s4.subir(clave, ficha, 'application/json', ficha.length));
        console.log(`[${++hechos}/${albumes.length}] ${a.artista} · ${a.titulo}: ${nuevas.length} subidos, ${a.pistas.length - nuevas.length} ya estaban`);
      }
      await republicar();
    }
  }
} catch (e) {
  console.error(`Error: ${explicar(e)}`);
  process.exit(1);
}
