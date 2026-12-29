import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { leerEspectro, nivelesEn } = await import('../../sitio/assets/js/ecualizador.js');

test('interpola entre cuadros y se apaga después del final', () => {
  const e = leerEspectro(Uint8Array.from([1, 2, 10, 0, 0, 255, 255, 0]));
  assert.deepEqual(nivelesEn(e, 0), [0, 1]);
  assert.ok(nivelesEn(e, 0.05).every((x) => Math.abs(x - 0.5) < 1e-6));
  assert.deepEqual(nivelesEn(e, 9), [0, 0]);
  assert.throws(() => leerEspectro(new Uint8Array(8)));
});
