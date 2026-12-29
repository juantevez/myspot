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

1. Subí el proyecto a un repositorio **privado** de GitHub y conectalo en Amplify Hosting. Toma `amplify.yml` solo.
2. **Antes de cargar las claves**, activá la contraseña en Hosting > Access control. Sin ella, cualquiera que encuentre la dirección puede bajar toda la música.
3. Cargá como variables de entorno `S4_ENDPOINT`, `S4_REGION`, `S4_BUCKET`, `S4_ACCESS_KEY` y `S4_SECRET_KEY` (la de solo lectura), y volvé a publicar. Sin claves, el sitio sale en modo demo.
4. Creá un webhook de build. Pegá su URL en `AMPLIFY_WEBHOOK` de tu `.env` y como secreto `AMPLIFY_WEBHOOK` en GitHub (Settings > Secrets > Actions).

El paso 4 mantiene viva la música: los enlaces firmados duran 7 días como máximo y `.github/workflows/renovar.yml` republica cada 3.

**Sin Git:** corré `npm run catalogo` con tu `.env` y subí un zip con el *contenido* de `sitio/`. Hay que repetirlo cada menos de 7 días. En la carga manual también hace falta la contraseña.

## Formato de `catalog.json`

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
