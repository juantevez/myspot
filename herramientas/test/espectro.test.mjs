import assert from 'node:assert/strict';
import test from 'node:test';
import { calcular, claveEspectro } from '../espectro.mjs';

test('la banda que suena es la que se enciende, en el momento en que suena', () => {
  const HZ = 22050;
  // 2 s de grave (100 Hz) y 2 s de agudo (5000 Hz)
  const s = Float32Array.from({ length: HZ * 4 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * (i < HZ * 2 ? 100 : 5000) * i) / HZ));
  const [version, bandas, cps, , ...d] = calcular(s);
  assert.deepEqual([version, bandas, cps], [1, 10, 15]);
  assert.equal(d.length, 4 * cps * bandas);
  const nivel = (seg, banda) => d[Math.round(seg * cps) * bandas + banda];
  const grave = Math.floor(10 * Math.log(100 / 45) / Math.log(10000 / 45)), agudo = Math.floor(10 * Math.log(5000 / 45) / Math.log(10000 / 45));
  assert.ok(nivel(1, grave) > 230 && nivel(1, agudo) < 20);
  assert.ok(nivel(3, agudo) > 230 && nivel(3, grave) < 20);
});
test('el silencio queda apagado', () => {
  assert.ok(calcular(new Float32Array(22050)).subarray(4).every((x) => x === 0));
});
test('clave en S4', () => assert.equal(claveEspectro('audio/un-album/1-01-tema.mp3'), 'espectros/un-album/1-01-tema.mp3.bin'));
