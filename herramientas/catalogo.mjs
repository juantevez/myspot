// Genera sitio/data/catalog.json con URLs firmadas. Lo corre Amplify en cada build.
import { mkdir, writeFile } from 'node:fs/promises';
import { enParalelo, paraPublicar, porArtista } from './comun.mjs';
import { claveEspectro } from './espectro.mjs';
import { crearS4, explicar, sinConfigurar } from './s4.mjs';
import { cifrar, normalizarClave } from '../sitio/assets/js/cifrado.js';

const DATOS = 'sitio/data';
if (sinConfigurar()) {
  console.warn('⚠ Sin claves de S4: el sitio se publica en modo demo.');
  process.exit(0);
}
try {
  const dias = Number(process.env.S4_DIAS_FIRMA || 7);
  if (!(dias > 0 && dias <= 7)) throw new Error('S4_DIAS_FIRMA tiene que ser mayor que 0 y hasta 7 (el máximo que permite la firma V4)');
  // Sin contraseña no se publica: el sitio es público y los enlaces quedarían a la vista
  const clave = normalizarClave(process.env.ROCKOLA_PASSWORD);
  if (clave.length < 16) throw new Error('ROCKOLA_PASSWORD falta o tiene menos de 16 caracteres. Usá una frase larga.');
  const segundos = Math.round(dias * 86400);
  const s4 = crearS4();
  const [fichas, audio, espectros] = await Promise.all(['albumes/', 'audio/', 'espectros/'].map((x) => s4.listar(x)));
  const existe = new Set([...audio, ...espectros].map((x) => x.clave));
  await mkdir(`${DATOS}/portadas`, { recursive: true });

  const ahora = new Date();
  const albumes = [];
  let faltantes = 0;
  await enParalelo(fichas.filter((f) => f.clave.endsWith('.json')), 12, async ({ clave }) => {
    const a = JSON.parse(await s4.bajar(clave));
    const id = clave.slice('albumes/'.length, -'.json'.length);
    const pistas = a.pistas.filter((p) => existe.has(p.clave));
    faltantes += a.pistas.length - pistas.length;
    if (!pistas.length) return;
    let portada = null;
    if (a.portada) {
      // Las tapas las sirve Amplify: no vencen
      const tapa = await s4.bajar(`portadas/${id}.webp`).catch(() => null);
      if (tapa) { await writeFile(`${DATOS}/portadas/${id}.webp`, tapa); portada = `data/portadas/${id}.webp`; }
    }
    const firmar = async (claveDe) => new Map(await Promise.all(pistas.filter((p) => existe.has(claveDe(p))).map(async (p) => [p.id, await s4.firmar(claveDe(p), segundos, ahora)])));
    const [urls, dibujos] = [await firmar((p) => p.clave), await firmar((p) => claveEspectro(p.clave))];
    albumes.push(paraPublicar({ ...a, id, pistas }, { portada, url: (p) => urls.get(p.id), espectro: (p) => dibujos.get(p.id) }));
  });
  albumes.sort(porArtista);
  const expira = new Date(ahora.getTime() + segundos * 1000);
  await writeFile(`${DATOS}/catalog.json`, JSON.stringify({
    version: 1, cifrado: await cifrar({ version: 1, generado: ahora.toISOString(), expira: expira.toISOString(), albumes }, clave),
  }));
  if (faltantes) console.warn(`⚠ ${faltantes} temas figuran en fichas pero no están en S4: se omiten.`);
  console.log(`Catálogo cifrado: ${albumes.length} álbumes, ${albumes.reduce((s, a) => s + a.pistas.length, 0)} temas. Los enlaces vencen el ${expira.toISOString()}.`);
} catch (e) {
  // Por stdout: algunos servicios recortan stderr. Nunca se muestran valores, solo si están bien cargados.
  console.log(`No se pudo generar el catálogo: ${explicar(e)}`);
  for (const n of ['S4_ENDPOINT', 'S4_REGION', 'S4_BUCKET', 'S4_ACCESS_KEY', 'S4_SECRET_KEY', 'ROCKOLA_PASSWORD']) {
    const v = process.env[n];
    const estado = !v ? 'FALTA' : /^\s|\s$|^["']|["']$/.test(v) ? 'tiene espacios o comillas de más' : n === 'S4_ENDPOINT' && !/^https?:\/\//.test(v) ? 'tiene que empezar con https://' : 'cargada';
    console.log(`  ${n}: ${estado}`);
  }
  process.exit(1);
}
