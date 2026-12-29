import test from 'node:test';
import assert from 'node:assert/strict';
import { Cola } from '../../sitio/assets/js/cola.js';
import { Catalogo } from '../../sitio/assets/js/catalogo.js';
const ids = (c) => c.items.map((x) => x.id).join('');

test('siguiente, fin de cola y repetición', () => {
  const c = new Cola(); c.poner(['a', 'b'], 1);
  assert.equal(c.siguiente({ auto: true }), null);
  c.repetir = 'todas'; assert.equal(c.siguiente({ auto: true }).id, 'a');
  c.repetir = 'una'; assert.equal(c.siguiente({ auto: true }).id, 'a');
  assert.equal(c.siguiente().id, 'b', 'el botón avanza aunque se repita el tema');
});
test('aleatorio: conserva el que suena, no pierde temas y vuelve al orden original', () => {
  const c = new Cola(() => 0.3); c.poner([...'abcdef'], 2);
  c.alternarAzar();
  assert.equal(c.actual.id, 'c'); assert.equal([...ids(c)].sort().join(''), 'abcdef');
  c.aContinuacion(['x']); assert.equal(c.proximos[0].id, 'x');
  c.alternarAzar();
  assert.equal(ids(c), 'abcxdef'); assert.equal(c.actual.id, 'c');
});
test('editar la cola no cambia lo que suena', () => {
  const c = new Cola(); c.poner([...'abcd'], 1);
  c.quitar(c.items[0].n); assert.equal(c.actual.id, 'b');
  c.quitar(c.actual.n); assert.equal(c.actual.id, 'b');
  c.mover(c.items[2].n, -1); assert.equal(ids(c), 'bdc');
  c.mover(c.items[1].n, -1); assert.equal(ids(c), 'bdc', 'no pasa por encima del que suena');
  c.vaciarProximos(); assert.equal(ids(c), 'b');
});
test('restaurar descarta temas que ya no existen', () => {
  const c = new Cola(); c.poner([...'abc'], 2);
  const d = JSON.parse(JSON.stringify(c.exportar()));
  const r = new Cola(); r.importar(d, (id) => id !== 'a');
  assert.equal(ids(r), 'bc'); assert.equal(r.actual.id, 'c');
  r.alFinal(['z']); assert.equal(new Set(r.items.map((x) => x.n)).size, 3);
  const v = new Cola(); v.importar({ items: 'roto' }, () => true); assert.equal(v.actual, null);
});
test('búsqueda sin acentos, por palabras y por género', async (t) => {
  const datos = { expira: new Date(Date.now() + 60_000).toISOString(), albumes: [{ id: '1', titulo: 'Canción animal', artista: 'Soda', generos: ['Rock'], pistas: [{ id: 'p', titulo: 'Té para tres' }] }] };
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => datos }));
  const c = new Catalogo(); await c.cargar();
  assert.equal(c.buscar({ texto: 'soda TE' }).pistas.length, 1);
  assert.equal(c.buscar({ texto: 'cancion' }).albumes.length, 1);
  assert.equal(c.buscar({ genero: 'Jazz' }).albumes.length, 0);
  assert.equal(c.vencido, true, 'a un minuto de vencer ya se renueva');
});
