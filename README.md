# Jabalí UNSAM: Operación Miguelete

Juego web (desktop y celular) basado en "Atrapa al Jabalí", el TP de Algoritmos I hecho en Wollok Game
por Gonzalo Estevez, Agustín Narvaez y Tomás Venturini, y en el jabalí que se metió en el Campus Miguelete de la UNSAM
en junio de 2018.

Stack: Phaser 4 + Vite + TypeScript. Firebase Auth (Google y email/contraseña) + Firestore para apodos y ranking.

## Correrlo

```powershell
npm install
npm run dev
```

Sin `.env` el juego corre en modo invitado (sin login ni ranking).

### Con login y ranking, sin proyecto real (emuladores)

Necesita Java 21 y `firebase-tools` (`npm i -g firebase-tools`).

```powershell
firebase emulators:start --only auth,firestore --project demo-jabali
```

En otra terminal:

```powershell
$env:VITE_USE_EMULATORS = '1'; npm run dev
```

## Tests

| Comando | Qué cubre |
|---|---|
| `npm test` | Reglas del juego (`src/logic`): movimiento, trampas, puntos, reloj, vidas, niveles |
| `npm run test:rules` | `firestore.rules` contra el emulador: apodos únicos, puntajes plausibles, anti-trampa, pedidos de acceso |
| `npm run test:e2e` | Playwright: carga, menú, jugar, mover, poner trampa y CONFIGURACIÓN en desktop y en un Pixel 7 |
| `npm run prepush` | typecheck + lint + tests (lo usa el hook de pre-push) |

## Estructura

- `src/logic/`: reglas puras, sin Phaser, con RNG con semilla. Es lo que se testea.
- `src/scenes/`: Phaser sólo dibuja el estado y le pasa los inputs a `logic`.
- `src/ui/`: controles táctiles (DOM) y los diálogos de login y de COLABORAR.
- `src/firebase/`: auth, apodos y ranking.
- `src/config.ts`: todos los números del juego (tiempo, puntos, vidas, velocidad).
- `scripts/optimize-assets.mjs`: pasa los assets del TP original a WebP (1,2 MB a 140 KB) y genera los íconos.
- `docs/GDD.md`: historia, reglas y lo que viene.

## Colaborar

Cómo sumarse y cómo se trabaja (ramas desde `dev`, PR a `dev`, checks): [CONTRIBUTING.md](CONTRIBUTING.md).

Los pedidos del botón COLABORAR quedan en Firestore (`contributors`). Para verlos e invitar al repo (con `gh` y
`gcloud` logueados como dueño):

```powershell
node scripts/contributors.mjs
node scripts/contributors.mjs usuario-de-github
```

## Publicarlo (una sola vez)

1. Crear un proyecto en la consola de Firebase.
2. Authentication: activar **Google** y **Correo electrónico/contraseña**. Agregar el dominio de Hosting en "Dominios autorizados".
3. Firestore: crear la base (modo producción) y subir las reglas: `firebase deploy --only firestore --project <id>`.
4. Registrar una app web y copiar su config a `.env` (ver `.env.example`).
5. Para el deploy automático desde GitHub Actions: secret `FIREBASE_SERVICE_ACCOUNT` (JSON de una cuenta de servicio
   con rol "Firebase Hosting Admin") y variables `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`,
   `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`. Cada push a `main` que pasa los checks se publica.

## Pendiente antes de hacerlo público

- **Música y sonidos**: `elJabali.mp3` y `wilhelm.mp3` vienen del TP y parecen grabaciones de terceros. Antes de publicar,
  confirmar que se pueden usar o reemplazarlos por audio con licencia libre (CC0).
- **Marca UNSAM**: el juego no usa el logo oficial. Para llamarlo "oficial" hay que hablar con Comunicación de la UNSAM.
