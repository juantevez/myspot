import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { Parlante, Sismografo } = await import('../../sitio/assets/js/dibujos.js');
const { detectarDoble, repartir, sentido } = await import('../../sitio/assets/js/esfera.js');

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
test('solo cuenta como deslizar un movimiento largo y horizontal', () => {
  assert.equal(sentido(90, 10), 1);
  assert.equal(sentido(-90, 10), -1);
  assert.equal(sentido(20, 0), 0);
  assert.equal(sentido(60, 80), 0);
});
test('el sismógrafo y el parlante tiemblan con la música, sin salirse, y se frenan en pausa', () => {
  const s = new Sismografo(), p = new Parlante(), fuerte = Array(10).fill(1);
  let aguja = 0, cono = 0;
  for (let i = 0; i < 300; i++) {
    s.avanzar(fuerte, 1 / 60); p.avanzar(fuerte, 1 / 60);
    aguja = Math.max(aguja, ...s.agujas.map(Math.abs)); cono = Math.max(cono, Math.abs(p.salida()));
  }
  assert.ok(aguja > 0.6 && aguja <= 1, `aguja ${aguja}`);
  assert.ok(cono > 0.6 && cono <= 1.2, `cono ${cono}`);
  const antes = [...s.agujas, p.salida()];
  s.avanzar(fuerte, 0); p.avanzar(fuerte, 0);
  assert.deepEqual([...s.agujas, p.salida()], antes);
});
