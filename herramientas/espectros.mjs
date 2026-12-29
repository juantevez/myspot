// npm run espectros: analiza los temas que ya están en S4 y todavía no tienen datos para el ecualizador.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { enParalelo } from './comun.mjs';
import { analizar, claveEspectro, hayFfmpeg } from './espectro.mjs';
import { crearS4, explicar } from './s4.mjs';

let tmp;
try {
  if (!hayFfmpeg()) throw new Error('Falta ffmpeg (en Ubuntu: sudo apt install ffmpeg)');
  const s4 = crearS4();
  const listos = new Set((await s4.listar('espectros/')).map((x) => x.clave));
  const faltan = (await s4.listar('audio/')).filter((x) => /\.(mp3|m4a)$/i.test(x.clave) && !listos.has(claveEspectro(x.clave)));
  console.log(faltan.length ? `${faltan.length} temas para analizar.` : 'Todos los temas ya tienen ecualizador.');
  tmp = await mkdtemp(path.join(os.tmpdir(), 'rockola-'));
  let hechos = 0, fallas = 0;
  await enParalelo(faltan, 3, async ({ clave }) => {
    const archivo = path.join(tmp, clave.replace(/\//g, '_'));
    try {
      await writeFile(archivo, await s4.bajar(clave));
      const datos = await analizar(archivo);
      await s4.subir(claveEspectro(clave), datos, 'application/octet-stream', datos.length);
      console.log(`[${++hechos}/${faltan.length}] ${clave.slice('audio/'.length)}`);
    } catch (e) {
      fallas++;
      console.warn(`⚠ ${clave}: ${explicar(e)}`);
    } finally { await rm(archivo, { force: true }); }
  });
  if (hechos) console.log('Listo. Falta republicar el sitio para que se vean.');
  if (fallas) process.exitCode = 1;
} catch (e) {
  console.error(`Error: ${explicar(e)}`);
  process.exitCode = 1;
} finally { if (tmp) await rm(tmp, { recursive: true, force: true }); }
