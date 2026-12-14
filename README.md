# Jabalí UNSAM: Operación Miguelete

Juego web (desktop y celular) basado en "Atrapa al Jabalí", el TP de Algoritmos I hecho en Wollok Game
por Gonzalo Estevez, Agustín Narvaez y Tomás Venturini, y en el jabalí que se metió en el Campus Miguelete de la UNSAM
en junio de 2018.

Stack: Phaser 4 + Vite + TypeScript. Firebase Auth (Google y email/contraseña) + Firestore para apodos y ranking.

## Correrlo

Usa [pnpm](https://pnpm.io), no npm: bloquea los scripts de instalación de las dependencias y no baja versiones
con menos de un día publicadas. Instalalo con `corepack enable` (viene con Node) o `npm i -g pnpm`.

```powershell
pnpm install
pnpm dev
```

Sin `.env` el juego corre en modo invitado (sin login ni ranking).

Con Claude Code (app de escritorio), `.claude/launch.json` levanta `pnpm dev` en el puerto 5173 (o `build`: el build de
producción con `pnpm preview` en el 4173, para probar el service worker) y lo abre en el panel del navegador.

### Atajos de desarrollo

Sólo con `pnpm dev`; en el build publicado no hacen nada.

| Tecla | Qué hace |
|---|---|
| **O** | Dibuja los obstáculos de la zona sobre el fondo (para calcarlos) |
| **V** | Inmortal: el jabalí y los vehículos no te tiran ni te sacan corazones, y el corazón del reloj en 0 vuelve enseguida. El HUD dice INMORTAL mientras está activo. Sirve para recorrer todos los niveles. Queda guardado en el navegador hasta que la apagues con otra V |
| **F** | Mundo libre: saca los animales, frena el reloj y abre la salida, para recorrer cada zona viendo por dónde se puede pasar (con **O** se ven los obstáculos). Los vehículos y las marchas siguen pasando. Queda guardado en el navegador hasta otra F |
| **N** | En mundo libre, salta a la zona siguiente |

`window.__game` expone el juego en la consola (lo usan los tests de Playwright).

### Con login y ranking, sin proyecto real (emuladores)

Necesita Java 21 y `firebase-tools` (`pnpm add -g firebase-tools`).

```powershell
firebase emulators:start --only auth,firestore --project demo-jabali
```

En otra terminal:

```powershell
$env:VITE_USE_EMULATORS = '1'; pnpm dev
```

## Cómo se juega

Flechas, WASD o el D-pad para moverte (en el celular, las esquinas del D-pad van en diagonal y se puede deslizar el dedo). **Espacio** (o TACLEAR) para tirarte de palomita: atrapás lo que toques en el
aire; si errás, quedás un rato en el piso. **E** (o TRAMPA) para dejar una jaula. Cuando atrapás a todos, la zona
queda limpia y una flecha te lleva caminando a la siguiente zona del campus (minimapa abajo a la derecha). Ojo con el
tren en las vías y con el Tornabús. Reglas completas en `docs/GDD.md`; recorrido de zonas en `docs/niveles.md`.

## Tests y validaciones

| Comando | Qué cubre |
|---|---|
| `pnpm test` | Reglas del juego (`src/logic`): física, tacle, trampas, puntos, reloj, zonas y salidas, vehículos |
| `pnpm test:rules` | `firestore.rules` contra el emulador: apodos únicos, puntajes plausibles, anti-trampa, pedidos de acceso, roles, contador de partidas |
| `pnpm test:e2e` | Playwright: carga, menú, jugar, mover, poner trampa y CONFIGURACIÓN en desktop y en un Pixel 7 |
| `pnpm check:docs` | Que la documentación no nombre archivos o funciones que ya no existen, y que cada zona esté en `docs/niveles.md` |
| `pnpm prepush` | Tipos + lint + tests + documentación |

**Hooks de git** (en `.githooks/`, se activan solos con `pnpm install`):

- `pre-commit`: tipos, lint, tests del juego y documentación.
- `pre-push`: no deja pushear directo a `main` ni a `dev` (se cambian sólo con PRs hacia `dev`); corre lo mismo que
  el commit (salvo que suba exactamente lo que el pre-commit ya revisó), y las reglas de Firestore si las cambiaste (necesita Java y `firebase-tools`).

Si un hook falla, se arregla la causa; no se saltea con `--no-verify`. El CI (`.github/workflows/ci.yml`) corre todo
lo anterior más las reglas de Firestore y las pruebas de navegador en cada PR y en cada push a `main` y `dev`.

## Estructura

- `src/logic/`: reglas puras, sin Phaser, con RNG con semilla. Es lo que se testea.
- `src/scenes/`: Phaser sólo dibuja el estado y le pasa los inputs a `logic`.
- `src/story.ts`: las zonas del campus en orden (`CAMPUS`): fondo, obstáculos calcados, posición en el minimapa,
  carriles del tren o el Tornabús y el texto de cada una.
- `src/config.ts`: todos los números del juego (tiempo, puntos, vidas, velocidades, vehículos).
- `src/ui/`: controles táctiles (DOM), los diálogos de login, MI CUENTA y SUMÁ CÓDIGO O ARTE, e `src/ui/install.ts` (INSTALAR APP y
  el registro del service worker).
- `public/sw.js`: service worker. Guarda una copia del juego para que abra rápido y sin conexión después de la primera
  visita (sólo en el build publicado; con `pnpm dev` no se registra). La página siempre se pide a la red primero, así
  cada deploy se ve en la siguiente carga.
- `src/scenes/zoneArt.ts`: los dibujos de cada zona, que se bajan después del menú (antes sólo lo que hace falta para empezar).
- `src/firebase/`: auth, apodos y ranking. Las escenas usan `src/firebase/online.ts`, que baja Firebase recién cuando aparece el menú, y
  `src/firebase/session.ts` (quién juega), que no lo necesita.
- `admin.html` y `src/admin/`: el panel admin (sin Phaser), en `/admin.html`.
- `scripts/import-art.mjs`: pasa el arte de `art/` (personajes por partes, fondos, vehículos) a `public/assets`.
- `scripts/optimize-assets.mjs`: pasa los assets del TP original a WebP y genera los íconos.
- `docs/GDD.md`: historia, reglas y lo que viene. `docs/niveles.md`: el recorrido de zonas.

### Sumar una zona

1. Dibujá el fondo (vista cenital, 3:2) y guardalo como `art/fondo-<nombre>.png`; `pnpm assets` lo recorta.
2. En `src/story.ts`, calcá los obstáculos en celdas (15 × 12). En desarrollo, la tecla **O** los dibuja sobre el fondo.
3. Agregá la zona a `CAMPUS` y a `docs/niveles.md` (el chequeo de documentación lo pide). El fondo se baja solo (`src/scenes/zoneArt.ts`).

## Colaborar

Cómo sumarse y cómo se trabaja (fork, ramas desde `dev`, PR a `dev`, checks): [CONTRIBUTING.md](CONTRIBUTING.md).
El repo es público: nadie pide acceso. El botón SUMÁ CÓDIGO O ARTE lleva a proponer una idea (plantillas de issue en
`.github/ISSUE_TEMPLATE/`), a los issues `good first issue` y a CONTRIBUTING.md.

`main` y `dev` están protegidas con un ruleset de GitHub ("main y dev: sólo por PR"): nadie pushea directo, ni borra ni
fuerza push, y el PR necesita el check `checks` en verde con la rama al día. Los workflows de PRs de gente de afuera
esperan aprobación del dueño. En una emergencia el ruleset se desactiva en Settings → Rules.

## Cuentas vinculadas y perfil UNSAM

Firebase deja una sola cuenta de Google por usuario. Por eso, en MI CUENTA, VINCULAR OTRA CUENTA hace que una segunda
cuenta de Google (por ejemplo la de la UNSAM) quede como alias: entrando con cualquiera de las dos sos el mismo jugador.
El juego abre esa segunda cuenta en otra app de Firebase (`src/firebase/accounts.ts`) y escribe `links/{jugador}` y
`aliases/{cuenta}`. Las reglas aceptan al alias en todo lo que acepta al dueño, incluidos los roles.

Con una cuenta `@unsam.edu.ar` o `@estudiantes.unsam.edu.ar` verificada (la de entrada o un alias) se completa el perfil
UNSAM en `profiles/{jugador}`: rol, escuela o instituto, carrera y año de ingreso. Escuelas y carreras salen de la
oferta oficial (unsam.edu.ar/oferta/carreras) y están en `src/logic/unsam.ts` y en `firestore.rules` (un test chequea
que coincidan); cada escuela tiene su ícono pixel en `src/scenes/icons.ts`. El perfil lo ven sólo el jugador y el staff;
en el ranking se ven la escuela y la carrera (`tag` y `career` en `scores`).

RANKING tiene cuatro pestañas (flechas o clic): JUGADORES, HOY (el desafío del día), ESCUELAS (la copa: puntos sumados, promedio por jugador,
jugadores y campeón de cada escuela, en `src/logic/rankingStats.ts`) y CARRERAS (las diez que más suman).

El menú muestra la copa en un cartel (`src/logic/cup.ts`): cómo va tu escuela, que lleva a la pestaña ESCUELAS, o una
invitación a sumarte si no tenés perfil UNSAM. Lee los puntajes como mucho cada 10 minutos y sin conexión no aparece.

El DESAFÍO DEL DÍA arma cada zona con una semilla que sale de la fecha (`src/logic/daily.ts`): todos juegan el mismo
campus, que cambia a la medianoche. Se puede intentar las veces que quieras; cuenta el mejor puntaje del día, en
`daily/{día}/scores/{jugador}`, y no suma al ranking general ni a la copa.

Entrar también cambia el uniforme del guardia: negro con cuenta, y un color por escuela con perfil UNSAM
(`src/logic/uniform.ts`; los colores son del juego, no los oficiales). Se recolorea sólo la tela de los dibujos.

Además hay uniformes que se ganan jugando (`src/logic/skins.ts`): por puntos, por nivel o por el desafío del día. Se eligen
en MI CUENTA y quedan en `skins/{jugador}`. El juego decide quién ganó cuál, porque sólo los ve cada jugador.

Quien juega sin entrar no pierde su mejor partida: queda guardada en el dispositivo por 24 h (`src/logic/guestScore.ts`)
y sube al ranking cuando entra, desde GUARDAR MI PUNTAJE al perder o desde el menú. Vence al día para que, en una
compu compartida, el que viene después no se lleve el puntaje de otro.

## Roles y estadísticas

Firestore guarda `roles/{uid}` (`admin` o `mod`) y `stats/{día}` (partidas por día de invitados y de logueados, y
cuántas veces un invitado vio, tocó y aprovechó GUARDAR MI PUNTAJE al perder; sin datos personales). Los mods leen jugadores y estadísticas y borran puntajes o apodos; el admin además
nombra o saca mods. Todo se controla en `firestore.rules`.

El primer admin se crea a mano una sola vez: en la consola de Firebase, Firestore, colección `roles`, documento con el
UID del usuario (Authentication, Usuarios) y el campo `role` = `admin`. Desde el cliente nadie puede crear un admin.

El panel está en `/admin.html` (con `pnpm dev`, http://localhost:5173/admin.html). Entrás con Google y ves:
- **Jugadores**: totales, cada jugador con su alta, su récord y, sólo para el admin, su nombre y su mail (`contacts/{cuenta}`), y los botones BORRAR PUNTAJE y RESETEAR APODO (el jugador
  elige otro al volver a entrar). Los dos piden escribir ELIMINAR y después confirmar.
- **Ranking**: el top 50, con las mismas acciones.
- **Actividad**: partidas por día de los últimos 30 días, y la invitación a guardar el puntaje: vista, tocada y guardada.
- **Comunidad**: cuántos jugadores tienen perfil UNSAM, por rol y por escuela.
- **Mods** (sólo admin): nombrar mods por apodo y sacarlos.

Esconder pestañas es sólo visual: lo que cada rol puede leer o borrar lo deciden las reglas.

## Publicarlo (una sola vez)

1. Crear un proyecto en la consola de Firebase.
2. Authentication: activar **Google** y **Correo electrónico/contraseña**. Agregar el dominio de Hosting en "Dominios autorizados".
3. Firestore: crear la base (modo producción) y subir las reglas: `firebase deploy --only firestore --project <id>`.
4. Registrar una app web y copiar su config a `.env` (ver `.env.example`).
5. Para el deploy automático desde GitHub Actions: secret `FIREBASE_SERVICE_ACCOUNT` (JSON de una cuenta de servicio
   con rol "Firebase Hosting Admin") y variables `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`,
   `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`. Cada push a `main` que pasa los checks se publica.

## Pendiente antes de hacerlo público

- **Sonidos**: la música del TP (`elJabali.mp3`) se sacó. Queda `wilhelm.mp3`, el grito Wilhelm clásico, que se deja a
  propósito.
- **Marca UNSAM**: el juego no usa el logo oficial. Para llamarlo "oficial" hay que hablar con Comunicación de la UNSAM.
