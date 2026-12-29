// npm run probar: comprueba firma, Range, CORS y que el bucket sea privado.
import { crearS4, explicar } from './s4.mjs';
let fallas = 0;
const ver = (ok, texto) => { console.log(`${ok ? '✓' : '✗'} ${texto}`); if (!ok) fallas++; };
try {
  const s4 = crearS4();
  const [tema] = await s4.listar('audio/');
  if (!tema) throw new Error('Todavía no hay temas en audio/. Subí un álbum con: npm run subir -- <carpeta>');
  const url = await s4.firmar(tema.clave, 300);
  const r = await fetch(url, { headers: { Range: 'bytes=0-1023', Origin: 'https://main.ejemplo.amplifyapp.com' } });
  await r.arrayBuffer();
  ver(r.status === 206, `La URL firmada permite adelantar el tema (Range): ${r.status}`);
  ver(['*', 'https://main.ejemplo.amplifyapp.com'].includes(r.headers.get('access-control-allow-origin')), 'CORS habilitado para el sitio');
  ver(/^audio\//.test(r.headers.get('content-type') ?? ''), `Content-Type: ${r.headers.get('content-type')}`);
  const sinFirma = await fetch(url.split('?')[0], { headers: { Range: 'bytes=0-0' } });
  await sinFirma.arrayBuffer();
  ver(sinFirma.status >= 400, `Sin firma no se puede bajar: ${sinFirma.status}`);
} catch (e) { ver(false, explicar(e)); }
process.exitCode = fallas ? 1 : 0;
