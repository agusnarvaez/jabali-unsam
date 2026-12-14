# Cómo colaborar

Jabalí UNSAM es un juego hecho por y para la comunidad de la UNSAM. Si querés sumar niveles, arte, sonido o código,
bienvenido.

## Sin programar

¿Tenés una idea para un enemigo, una zona del campus, un uniforme o un dibujo? Abrí un issue con
[**Proponer una idea**](https://github.com/agusnarvaez/jabali-unsam/issues/new/choose). Si la sumamos, va con tu nombre.

## 1. Hacé un fork

El repo es público: no hace falta pedir permiso. Hacé un fork (botón **Fork** en GitHub), trabajá en tu fork y desde ahí
mandá los pull requests. Para un primer aporte, elegí uno de los issues
[`good first issue`](https://github.com/agusnarvaez/jabali-unsam/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22)
y comentá que lo tomás, así nadie hace lo mismo.

## 2. Prepará tu compu

Necesitás Git y Node 24. Java 21 y `firebase-tools` sólo si vas a tocar las reglas de Firestore.

```powershell
git clone https://github.com/TU-USUARIO/jabali-unsam.git
cd jabali-unsam
git remote add upstream https://github.com/agusnarvaez/jabali-unsam.git
pnpm install
pnpm dev
```

Sin `.env` el juego corre en modo invitado (sin login ni ranking). Para probar login y ranking en tu compu usá los
emuladores (ver el README).

## 3. Trabajá en una rama que salga de dev

`main` es lo que está publicado y `dev` es donde se junta lo nuevo. Nadie pushea directo a ninguna de las dos: todo
entra por pull request. Una rama cuyo PR ya se mergeó no se vuelve a usar: lo que pushees después a esa rama no llega
a `dev` (pasó con 4 commits de la rama de íconos del menú, que hubo que mandar en otro PR). Para ver si quedó algo afuera:
`git fetch` y `git branch -a --no-merged dev`. Antes de cada cambio, traé lo último de `dev`:

```powershell
git fetch upstream
git switch -c feat/nivel-biblioteca upstream/dev
```

Nombres de rama: `feat/…` para algo nuevo, `fix/…` para arreglos, `docs/…` para documentación, `art/…` para arte.
Los commits van cortos y en el estilo del repo (`feat: …`, `fix: …`, `docs: …`).

## 4. Antes de pushear

| Comando | Cuándo |
|---|---|
| `pnpm prepush` | Siempre: typecheck, lint y tests (lo mismo que corre el CI) |
| `pnpm test:rules` | Si tocaste `firestore.rules` (necesita Java 21 y `firebase-tools`) |
| `pnpm test:e2e` | Si tocaste escenas, menús o controles |

`pnpm install` deja activos los hooks de git del repo: corren estos checks solos antes de cada commit y push, y el
pre-push rechaza cualquier push directo a `main` o `dev` (lo que va ahí entra por PR hacia `dev`). Si algo falla, se
arregla: no uses `--no-verify`.

## 5. Abrí el pull request a dev

```powershell
git push -u origin feat/nivel-biblioteca
```

Eso sube la rama a tu fork. En GitHub abrí el PR hacia el repo original con base **dev** (no `main`). El CI (job
`checks`) tiene que pasar; después lo revisamos y lo mergeamos. `main` se actualiza sólo con un PR desde `dev` cuando hay una versión lista para publicar: cada cambio en
`main` sale al aire. Un PR de otra rama a `main` falla en el CI a propósito.

## Qué tener en cuenta

- Las reglas del juego viven en `src/logic/`, sin Phaser y con tests. Las escenas de `src/scenes/` sólo dibujan el
  estado y pasan los inputs. Más detalle en la sección "Estructura" del README.
- Los números del juego (tiempo, puntos, vidas, velocidad) están en `src/config.ts`.
- Los textos del juego van en castellano rioplatense.
- Todo botón o acción lleva ícono: en las escenas, los pixel de un color de `src/scenes/icons.ts` (`textButton(..., icono)`
  y los ítems del menú); en los diálogos HTML, `data-icon="nombre"` con esos mismos íconos. Nada de emojis. La única
  excepción son las marcas, como la G de "Entrar con Google".
- Arte y sonido: propios o con licencia libre (CC0). Nada bajado de internet sin saber su licencia.
  Para arte generado con IA, los prompts con el estilo del juego están en `docs/prompts-arte.md`.
- Ideas y niveles pendientes: `docs/GDD.md` y `docs/niveles.md`.
- Nada de claves ni secretos en el repo: el `.env` no se commitea.
