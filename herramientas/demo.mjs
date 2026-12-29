// Genera la demo (audio sintetizado, sin derechos de nadie), los íconos y copia las fuentes. Necesita ffmpeg.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { analizar } from './espectro.mjs';

const HZ = 22050;
const nota = (m) => 440 * 2 ** ((m - 69) / 12);
const ONDAS = {
  organo: (f) => Math.sin(f) + 0.4 * Math.sin(2 * f) + 0.25 * Math.sin(3 * f),
  suave: (f) => Math.sin(f) + 0.15 * Math.sin(2 * f),
  chip: (f) => (Math.sin(f) > 0 ? 0.6 : -0.6),
};
function componer({ bpm, acordes, patron, onda, vueltas }) {
  const paso = 30 / bpm;
  const total = Math.ceil(acordes.length * 8 * vueltas * paso * HZ) + HZ;
  const s = new Float32Array(total);
  const tocar = (t, dur, midi, vol, w) => {
    const ini = Math.floor(t * HZ), n = Math.floor(dur * HZ), f = 2 * Math.PI * nota(midi) / HZ;
    for (let i = 0; i < n && ini + i < total; i++) s[ini + i] += vol * Math.min(1, i / 200) * Math.exp(-3 * i / n) * w(f * i);
  };
  let t = 0;
  for (let v = 0; v < vueltas; v++) for (const ac of acordes) for (let k = 0; k < 8; k++, t += paso) {
    if (k % 4 === 0) tocar(t, paso * 4, ac[0] - 24, 0.35, ONDAS.suave);
    if (k % 2 === 1) for (const m of ac) tocar(t, paso * 0.9, m, 0.08, ONDAS.organo);
    const g = patron[(k + v * 3) % patron.length];
    if (g != null) tocar(t, paso * 1.8, ac[g % ac.length] + 12 * (1 + Math.floor(g / ac.length)), 0.2, ONDAS[onda]);
  }
  const wav = Buffer.alloc(44 + total * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + total * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(HZ, 24); wav.writeUInt32LE(HZ * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++) wav.writeInt16LE(Math.round(Math.tanh(s[i]) * 28000), 44 + i * 2);
  return { wav, duracion: Math.round(total / HZ) };
}
const M = (r) => [r, r + 4, r + 7], m = (r) => [r, r + 3, r + 7];
const ALBUMES = [
  { id: 'demo-monedas', titulo: 'Monedas de colores', artista: 'Los Cospeles', anio: 1958, generos: ['Rock & Roll'], c: ['#c8102e', '#ffb938', '#f7eed6'], temas: [
    { titulo: 'Ficha en la ranura', bpm: 150, acordes: [M(60), M(60), M(65), M(67)], patron: [0, 2, 1, 2, 3, 2, 1, null], onda: 'organo', vueltas: 3 },
    { titulo: 'Baile en la vereda', bpm: 132, acordes: [M(57), m(54), M(62), M(64)], patron: [2, null, 1, 0, 3, null, 2, 1], onda: 'organo', vueltas: 3 },
    { titulo: 'Cromo y neón', bpm: 164, acordes: [M(55), M(60), M(55), M(62)], patron: [0, 1, 2, 3, 2, 1, 0, null], onda: 'suave', vueltas: 4 }] },
  { id: 'demo-siesta', titulo: 'Siesta larga', artista: 'Dúo Persiana', anio: 1974, generos: ['Instrumental'], c: ['#1f5f5b', '#f0a35e', '#f7eed6'], temas: [
    { titulo: 'Ventilador de techo', bpm: 84, acordes: [m(57), M(53), M(60), M(55)], patron: [0, null, 2, null, 1, null, 3, null], onda: 'suave', vueltas: 2 },
    { titulo: 'Patio con sombra', bpm: 92, acordes: [m(62), M(58), M(65), M(60)], patron: [2, null, null, 1, 0, null, 3, null], onda: 'suave', vueltas: 2 }] },
  { id: 'demo-fichines', titulo: 'Fichines', artista: 'Ocho Bits', anio: 1986, generos: ['Electrónica', 'Instrumental'], c: ['#2f3b8f', '#ef5b7b', '#ffe08a'], temas: [
    { titulo: 'Nivel uno', bpm: 170, acordes: [m(57), m(57), M(53), M(55)], patron: [0, 1, 2, 3, 4, 3, 2, 1], onda: 'chip', vueltas: 4 },
    { titulo: 'Jefe final', bpm: 184, acordes: [m(52), M(48), M(50), m(52)], patron: [0, 3, 0, 4, 0, 5, 4, 3], onda: 'chip', vueltas: 4 }] },
];
const tapa = ([a, b, c], i) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="${a}"/>${[
  [270, 210, 150, 90].map((r, k) => `<circle cx="300" cy="300" r="${r}" fill="${[b, a, c, a][k]}"/>`).join(''),
  [0, 1, 2, 3, 4].map((k) => `<rect x="0" y="${70 + k * 105}" width="${600 - k * 95}" height="52" fill="${k % 2 ? c : b}"/>`).join(''),
  Array.from({ length: 36 }, (_, k) => `<rect x="${(k % 6) * 100 + 14}" y="${Math.floor(k / 6) * 100 + 14}" width="72" height="72" fill="${[b, c, a][(k * 7 + (k >> 2)) % 3]}"/>`).join('')][i]}</svg>`);

const tmp = path.join(os.tmpdir(), `rockola-${process.pid}`);
await mkdir(tmp, { recursive: true });
await rm('sitio/demo', { recursive: true, force: true });
await mkdir('sitio/demo', { recursive: true });
await mkdir('sitio/assets/fuentes', { recursive: true });
const albumes = [];
for (const [i, { c, temas, ...a }] of ALBUMES.entries()) {
  await sharp(tapa(c, i)).resize(600).webp({ quality: 85 }).toFile(`sitio/demo/${a.id}.webp`);
  const pistas = temas.map((t, n) => ({ ...componer(t), titulo: t.titulo, id: `${a.id}-${n + 1}`, n: n + 1 }));
  for (const p of pistas) {
    await writeFile(`${tmp}/${p.id}.wav`, p.wav);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${tmp}/${p.id}.wav`, '-b:a', '64k', `sitio/demo/${p.id}.mp3`]);
    await writeFile(`sitio/demo/${p.id}.bin`, await analizar(`sitio/demo/${p.id}.mp3`));
  }
  albumes.push({ ...a, portada: `demo/${a.id}.webp`, pistas: pistas.map(({ id, titulo, n, duracion }) => ({ id, titulo, disco: 1, n, duracion, url: `demo/${id}.mp3`, espectro: `demo/${id}.bin` })) });
}
await rm(tmp, { recursive: true });
await writeFile('sitio/data/catalog.demo.json', JSON.stringify({ version: 1, demo: true, expira: null, albumes }, null, 2));

const icono = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#2b0d16"/><path d="M116 416V236a140 140 0 0 1 280 0v180z" fill="#ffb938"/><path d="M144 416V236a112 112 0 0 1 224 0v180z" fill="#c8102e"/><path d="M170 416V236a86 86 0 0 1 172 0v180z" fill="#f7eed6"/><path d="M222 206v110a30 26 0 1 0 18 24v-84l60-14v54a30 26 0 1 0 18 24V184z" fill="#2b0d16"/></svg>`);
await writeFile('sitio/assets/icono.svg', icono);
for (const t of [180, 192, 512]) await sharp(icono).resize(t).png().toFile(`sitio/assets/icono-${t}.png`);
for (const [f, p] of [['yellowtail', 400], ['barlow', 400], ['barlow', 600], ['barlow-condensed', 600], ['vt323', 400]])
  await cp(`node_modules/@fontsource/${f}/files/${f}-latin-${p}-normal.woff2`, `sitio/assets/fuentes/${f}-${p}.woff2`);
console.log('Demo, íconos y fuentes listos.');
