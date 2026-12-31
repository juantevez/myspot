# Rockola

Reproductor web de mis MP3, por álbumes. Sitio estático en AWS Amplify, música en un bucket privado de MEGA S4.

## Probar en casa, sin subir nada (Node 20.12 o superior)

    npm install
    npm run ver                              # demo con música de muestra
    npm run local -- ~/Music                 # tu música, directo del disco

Los dos comandos muestran una dirección para abrir desde el celular en la misma red.

## Cómo funciona

1. `npm run subir` lee los tags, arma los álbumes y sube audio, tapas y fichas a S4.
2. En cada build, Amplify corre `npm run catalogo`: firma una URL por tema y escribe `sitio/data/catalog.json`.
3. El celular baja los MP3 directo de S4 con esas URLs. Las claves nunca llegan al navegador.

## Subir música

En MEGA S4, creá un bucket privado y dos claves: una de lectura y escritura para tu máquina, otra de solo lectura para Amplify. Después:

    cp .env.example .env                      # completalo con la clave de tu máquina
    npm run subir -- ~/Music --simular        # muestra los álbumes, no sube nada
    npm run subir -- ~/Music --filtro "pearl jam"
    npm run probar                            # verifica firma, Range, CORS y privacidad

Si se corta, repetí el comando: saltea lo que ya está.
`npm run subir -- --borrar <id>` borra un álbum de S4. El id aparece con `--simular`.

## Publicar en Amplify

Esto es para la versión nueva de Amplify (direcciones `*.amplify.app`). No usa `amplify.yml`: se configura en la consola.

1. Conectá el repositorio de GitHub, rama `main`:

   | Campo | Valor |
   |---|---|
   | Root directory | vacío |
   | Install command | `npm ci` |
   | Build command | `npm run build` |
   | Output directory | `sitio` |

2. Cargá como variables de entorno `S4_ENDPOINT`, `S4_REGION`, `S4_BUCKET`, `S4_ACCESS_KEY` y `S4_SECRET_KEY` (la de solo lectura), y `ROCKOLA_PASSWORD`. Volvé a publicar. Sin claves de S4, el sitio sale en modo demo; con claves y sin contraseña, el build falla a propósito.

Cada push a `main` publica el sitio.

`npm run build` es para Amplify: le pone nombres nuevos a los archivos para que el CDN no sirva copias viejas, y modifica `sitio/index.html`. En tu máquina usá `npm run ver` o `npm run local`.

### Después de subir música

    gh workflow run renovar.yml

Publica de nuevo para que aparezcan los álbumes. También sirve el botón "Run workflow" en la pestaña Actions de GitHub.

### Ecualizador
`npm run subir` analiza cada tema en tu compu (necesita `ffmpeg`) y guarda en `espectros/` cuánto suena cada banda, 15 veces por segundo. El reproductor lo dibuja siguiendo la música. No se analiza en vivo porque en iPhone eso puede cortar el audio con la pantalla bloqueada.

Con doble tap sobre el ecualizador (o con el botón de la esquina) crece a pantalla completa. Otro doble tap, Escape o "atrás" vuelven al reproductor; un tap solo muestra el tema y la pausa. Deslizando a la derecha pasa a una esfera de puntos, después a un muro de barras de colores, a un anillo, y vuelve al visor. Mientras está abierta, la pantalla del teléfono no se apaga (necesita https).

Para los temas subidos antes de que existiera el ecualizador: `npm run espectros`, y después republicar. Un tema sin estos datos suena igual, con el ecualizador apagado.

### Renovación de enlaces

Los enlaces firmados duran 7 días como máximo. `.github/workflows/renovar.yml` hace un commit vacío en `main` cada 3 días, y ese push publica el sitio con enlaces nuevos. Por eso conviene hacer `git pull` antes de trabajar en el código.

## Contraseña

El sitio es público, pero `catalog.json` se publica cifrado (PBKDF2 y AES-GCM) con `ROCKOLA_PASSWORD`. La app la pide una vez por dispositivo y la guarda en `localStorage`. La página y las tapas quedan a la vista; los temas y sus enlaces, no.

- El archivo cifrado se puede descargar y atacar sin límite de intentos: usá una frase larga, de 5 o 6 palabras al azar.
- Para cambiarla, cambiá la variable y volvé a publicar. Quien tenga un catálogo anterior conserva sus enlaces hasta que venzan; para cortarlos ya, reemplazá la clave de S4.

## Formato de `catalog.json`

Este es el contenido una vez descifrado. La app también acepta el archivo sin cifrar.

```json
{
  "version": 1,
  "expira": "2027-01-05T12:00:00.000Z",
  "albumes": [{
    "id": "soda-stereo-cancion-animal", "titulo": "Canción animal", "artista": "Soda Stereo",
    "anio": 1990, "generos": ["Rock"], "portada": "data/portadas/soda-stereo-cancion-animal.webp",
    "pistas": [{ "id": "a1b2c3d4e5", "titulo": "Té para tres", "disco": 1, "n": 1, "duracion": 146, "url": "https://…" }]
  }]
}
```

Cualquier backend puede generarlo. Para firmar un tema a mano con la CLI de AWS:

    aws s3 presign s3://rockola/audio/album/1-01-tema.mp3 --expires-in 604800 \
      --endpoint-url https://s3.eu-amsterdam-1.megas4.com --region eu-amsterdam-1

## Teclado

Espacio: pausa. ← →: 5 segundos. Mayús + ← →: tema anterior o siguiente. ↑ ↓: volumen. M: silenciar. S: aleatorio. R: repetir. /: buscar.

## Carpetas

- `sitio/`: lo único que se publica (`index.html`, `assets/`, `data/`, `demo/`).
- `herramientas/`: subida, firma, servidor local y tests (`npm test`).
- Si cambiás clases de Tailwind, corré `npm run css`.
