import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../sitio/assets/js/listas.js';

test('crear, sumar sin repetir, ordenar, quitar, renombrar y borrar', () => {
  let x = L.crear([], '1', '  Para   manejar ', ['a']);
  assert.equal(x[0].nombre, 'Para manejar');
  x = L.sumar(x, '1', ['b', 'a', 'c']); assert.deepEqual(x[0].pistas, ['a', 'b', 'c']);
  x = L.intercambiar(x, '1', 'c', 'b'); assert.deepEqual(x[0].pistas, ['a', 'c', 'b']);
  x = L.quitar(x, '1', 'a'); assert.deepEqual(x[0].pistas, ['c', 'b']);
  assert.equal(L.renombrar(x, '1', '   ')[0].nombre, 'Para manejar', 'no acepta un nombre vacío');
  assert.equal(L.renombrar(x, '1', 'Otra')[0].nombre, 'Otra');
  assert.deepEqual(L.borrar(x, '1'), []);
});
test('descarta datos rotos', () => {
  assert.deepEqual(L.validar('x'), []);
  assert.equal(L.validar([null, { id: '1' }, { id: '2', nombre: 'n', pistas: [] }]).length, 1);
});
