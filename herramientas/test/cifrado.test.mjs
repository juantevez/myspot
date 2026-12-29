import test from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, descifrar, ErrorClave } from '../../sitio/assets/js/cifrado.js';

test('ida y vuelta, sin texto a la vista y con sal nueva cada vez', async () => {
  const datos = { albumes: [{ titulo: 'Canción animal', url: 'https://x/?X-Amz-Signature=abc' }] };
  const [a, b] = await Promise.all([cifrar(datos, 'una frase larga ñandú'), cifrar(datos, 'una frase larga ñandú')]);
  assert.notEqual(a.datos, b.datos);
  assert.deepEqual(await descifrar(a, ' una frase  larga ñandú'), datos);
  await assert.rejects(descifrar(a, 'otra'), ErrorClave);
  await assert.rejects(descifrar(a, ''), ErrorClave);
});
