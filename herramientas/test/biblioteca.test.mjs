import test from 'node:test';
import assert from 'node:assert/strict';
import { agrupar, limpiarTitulo, separarGeneros, slugCorto, paraPublicar, VARIOS } from '../biblioteca.mjs';

const pista = (o) => ({ archivo: `/m/${o.carpeta ?? 'a'}/${o.titulo}.mp3`, carpeta: 'a', ext: '.mp3', titulo: 'x', artista: 'Uno', artistaAlbum: null, album: 'Disco', disco: 1, n: 1, anio: 2000, generos: [], duracion: 10, bytes: 1, ...o });

test('un compilado con artista del álbum distinto por pista queda en un solo álbum', () => {
  const r = agrupar([pista({ titulo: 'a', artista: 'A', artistaAlbum: 'A' }), pista({ titulo: 'b', artista: 'B', artistaAlbum: 'B', n: 2 })]);
  assert.equal(r.length, 1);
  assert.equal(r[0].artista, VARIOS);
  assert.deepEqual(r[0].pistas.map((p) => p.artista), ['A', 'B']);
});
test('un álbum en dos carpetas (CD1 y CD2) se une y se ordena por disco y número', () => {
  const r = agrupar([pista({ titulo: 'c', carpeta: 'cd2', disco: 2 }), pista({ titulo: 'b', carpeta: 'cd1', n: 2 }), pista({ titulo: 'a', carpeta: 'cd1' })]);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].pistas.map((p) => p.titulo), ['a', 'b', 'c']);
});
test('un tema repetido queda una sola vez, en su mejor versión', () => {
  const [a] = agrupar([pista({ titulo: 'a', bytes: 5 }), pista({ titulo: 'a', bytes: 9, archivo: '/m/b/a.mp3', carpeta: 'b' })]);
  assert.deepEqual(a.pistas.map((p) => p.bytes), [9]);
});
test('dos versiones de distinta duración se conservan y no comparten clave', () => {
  const [a] = agrupar([pista({ titulo: 'a' }), pista({ titulo: 'a', duracion: 60, archivo: '/m/a/otra.mp3' })]);
  assert.equal(new Set(a.pistas.map((p) => p.clave)).size, 2);
});
test('títulos, géneros y slugs', () => {
  assert.equal(limpiarTitulo('09_City_To_City'), 'City To City');
  assert.equal(limpiarTitulo('99 Ways To Die'), '99 Ways To Die');
  assert.equal(limpiarTitulo('21 Guns'), '21 Guns');
  assert.deepEqual(separarGeneros(['Thrash / Metal / thrash', 'Other']), ['Thrash', 'Metal']);
  assert.notEqual(slugCorto('a'.repeat(100) + 'b'), slugCorto('a'.repeat(100) + 'c'));
});
test('el catálogo público no incluye rutas del disco ni claves', () => {
  const [a] = agrupar([pista({ titulo: 'a' })]);
  const json = JSON.stringify(paraPublicar(a, { url: () => 'https://x', portada: null }));
  assert.ok(!json.includes('/m/a') && !json.includes('clave'));
});
