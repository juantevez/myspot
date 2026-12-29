// Último paso del build: le da nombres nuevos a todo lo que cambia entre deploys.
// El CDN de Amplify guarda cada archivo hasta un año y puede seguir sirviendo copias viejas con el mismo nombre.
// Modifica sitio/index.html: está pensado para el build de Amplify, no para trabajar en tu máquina.
import { access, cp, readFile, rename, writeFile } from 'node:fs/promises';

const v = Date.now().toString(36);
const cambiar = (html, patron, nuevo) => {
  if (!patron.test(html)) throw new Error(`index.html no tiene ${patron}`);
  return html.replace(patron, nuevo);
};
const hayCatalogo = await access('sitio/data/catalog.json').then(() => true, () => false);

await cp('sitio/assets/js', `sitio/assets/v-${v}`, { recursive: true });
await cp('sitio/assets/css/app.css', `sitio/assets/v-${v}/app.css`);
let html = await readFile('sitio/index.html', 'utf8');
html = cambiar(html, /\.\/assets\/[\w-]+\/app\.css/, `./assets/v-${v}/app.css`);
html = cambiar(html, /\.\/assets\/[\w-]+\/app\.js/, `./assets/v-${v}/app.js`);
if (hayCatalogo) {
  await rename('sitio/data/catalog.json', `sitio/data/catalog-${v}.json`);
  html = cambiar(html, /(name="catalogo" content=")[^"]*/, `$1./data/catalog-${v}.json`);
}
await writeFile('sitio/index.html', html);
console.log(`Versión ${v}${hayCatalogo ? '' : ' (demo)'}`);
