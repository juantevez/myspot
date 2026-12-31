import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { Anillo, Barras, Pista } = await import('../../sitio/assets/js/dibujos.js');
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
test('las barras miden la música: cada banda tal cual, y nada se mueve si el nivel no cambia', () => {
  const b = new Barras(37), n = [0.9, 0.1, 0.5, 0, 1, 0.3, 0.7, 0.2, 0.6, 0.4];
  for (let i = 0; i < 30; i++) b.avanzar(n, 1 / 60);
  n.forEach((v, i) => assert.ok(Math.abs(b.alto[i * 4] - v) < 1e-6));
  const quietas = [...b.alto];
  b.avanzar(n, 1 / 60);
  assert.deepEqual([...b.alto], quietas);
  b.avanzar(n.map(() => 1), 1 / 60);
  n.forEach((_, i) => assert.equal(b.alto[i * 4], 1, 'el golpe se ve en el mismo cuadro'));
});
test('el anillo larga chispas con un golpe, no con un sonido parejo', () => {
  const a = new Anillo(), bajo = Array(10).fill(0.4);
  for (let i = 0; i < 30; i++) a.avanzar(bajo, 1 / 60);
  assert.equal(a.chispas.length, 0);
  a.avanzar(bajo.map((v, b) => (b ? v : 0.9)), 1 / 60);
  assert.ok(a.chispas.length > 0);
  for (let i = 0; i < 120; i++) a.avanzar(bajo, 1 / 60);
  assert.equal(a.chispas.length, 0);
});
test('en la pista los picos bajan de a poco, y al abrirse sigue desde el visor chico', () => {
  const chica = new Pista(), grande = new Pista();
  chica.avanzar(Array(10).fill(0.8), 0.1);
  chica.avanzar(Array(10).fill(0.2), 0.1);
  for (const p of chica.picos) assert.ok(p > 0.7 && p < 0.8);
  grande.igualar(chica);
  assert.deepEqual([grande.niveles, grande.picos], [chica.niveles, chica.picos]);
  grande.avanzar(Array(10).fill(0), 0.1);
  for (const p of chica.picos) assert.ok(p > 0.7, 'cada una sigue por su lado');
});
