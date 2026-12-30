import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { detectarDoble, repartir } = await import('../../sitio/assets/js/esfera.js');

test('los puntos caen sobre la esfera y cada uno tiene una banda válida', () => {
  const puntos = repartir(500, 10);
  assert.equal(puntos.length, 500);
  for (const p of puntos) {
    assert.ok(Math.abs(p.y ** 2 + p.r ** 2 - 1) < 1e-9);
    assert.ok(p.banda >= 0 && p.banda <= 9);
  }
});
test('el doble tap pide dos toques seguidos y cercanos', () => {
  const doble = detectarDoble();
  assert.equal(doble({ x: 10, y: 10, t: 0 }), false);
  assert.equal(doble({ x: 14, y: 12, t: 200 }), true);
  assert.equal(doble({ x: 14, y: 12, t: 300 }), false, 'el tercero empieza de nuevo');
  assert.equal(doble({ x: 14, y: 12, t: 1000 }), false, 'lento');
  assert.equal(doble({ x: 200, y: 12, t: 1100 }), false, 'lejos');
});
