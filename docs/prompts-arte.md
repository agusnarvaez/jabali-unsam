# Prompts para sumar arte

Todo el arte del juego se hizo con un generador de imágenes (ChatGPT) a partir de estos pedidos. Si los usás tal cual,
lo que generes va a tener el mismo estilo que el resto y va a entrar al juego con `pnpm assets` sin retoques.

## Cómo se usa

1. Elegí qué querés hacer (abajo) y copiá su prompt.
2. Completá lo que está [entre corchetes] y pegalo en el generador. Cuanto más concreto, mejor: qué edificio, qué
   objeto, qué personaje.
3. Si el generador acepta imágenes, adjuntá la referencia que dice cada prompt (están en `art/`, en el repo).
4. Guardá el resultado en PNG en `art/`, con el nombre que dice cada prompt.
5. Corré `pnpm assets` y mirá cómo queda con `pnpm dev`.
6. Mandá el PR desde una rama `art/<lo-que-hiciste>` (ver [CONTRIBUTING.md](../CONTRIBUTING.md)).

Fondos de zonas que ya existen, vehículos, power-ups y polaroids entran solos. Un **personaje nuevo** o una **zona
nueva** también necesitan código: el personaje se arma por partes en `src/scenes/puppet.ts` (`RIGS`) y la zona lleva
sus obstáculos en `src/story.ts` (ver "Sumar una zona" en el README). Si no programás, mandá igual el arte en el PR y
lo armamos.

Usá sólo arte generado por vos o con licencia libre (CC0), y fotos de referencia libres (por ejemplo, de Wikimedia
Commons).

## El estilo, para todos los prompts

Cada prompt empieza con este bloque. Ya está incluido en los de abajo.

```text
Estilo: pixel art de videojuego, paleta cálida de otoño (naranjas, ocres, verdes apagados), contornos negros de 1 px,
sombreado simple de 2 o 3 tonos por color, sin texto, sin logos, sin marcas de agua. Ambientado en el campus de la
UNSAM (San Martín, Buenos Aires).
```

## Fondo de una zona

Archivo: `art/fondo-<zona>.png`. Referencias para adjuntar: una foto libre del lugar y un fondo que ya esté, por
ejemplo `art/fondo-1.png`.

```text
Estilo: pixel art de videojuego, paleta cálida de otoño (naranjas, ocres, verdes apagados), contornos negros de 1 px,
sombreado simple de 2 o 3 tonos por color, sin texto, sin logos, sin marcas de agua. Ambientado en el campus de la
UNSAM (San Martín, Buenos Aires).

Fondo de un nivel en vista cenital (mirado desde arriba, sin perspectiva ni horizonte), formato horizontal 3:2.
El lugar es [describir: qué edificios, caminos, árboles, bancos, rejas hay y dónde están], basado en la foto adjunta.
Lo importante tiene que quedar en el centro: los costados izquierdo y derecho se recortan (se usa el 83 % del ancho).
Caminos y pasto bien distintos. La mayor parte del piso tiene que quedar libre para caminar. Sin personas ni
animales. Mismo estilo que el fondo de referencia.
```

## Personaje por partes

El juego anima a los personajes como títeres: cada parte del cuerpo va suelta y el juego la rota. Se pide una hoja por
vista. Archivos: `art/<personaje>-lado.png`, `art/<personaje>-frente.png` y `art/<personaje>-espaldas.png`.
Referencia para adjuntar: `art/guardia-lado.png`, o `art/jabali-frente.png` si es un animal.

```text
Estilo: pixel art de videojuego, paleta cálida de otoño (naranjas, ocres, verdes apagados), contornos negros de 1 px,
sombreado simple de 2 o 3 tonos por color, sin texto, sin logos, sin marcas de agua. Ambientado en el campus de la
UNSAM (San Martín, Buenos Aires).

Hoja de "muñeco de papel" de [personaje: quién es, ropa, rasgos], visto [de costado mirando a la derecha / de frente /
de espaldas], sobre fondo transparente. Cada parte del cuerpo dibujada suelta, separada de las demás por espacio vacío,
sin que se toquen: cabeza, torso, brazo, antebrazo, muslo y pantorrilla (una de cada). Para un animal: cuerpo, cabeza,
cola y patas. Cada parte con un poco de más en la punta que se une (hombro, codo, cadera, rodilla) para que al rotarla
no quede un hueco. Misma escala y estilo que la hoja de referencia.
```

Que el fondo sea transparente de verdad (no blanco ni a cuadritos): `scripts/cut-parts.mjs` separa las piezas por los
huecos transparentes entre ellas.

## Vehículo

Archivo: `art/<vehiculo>.png`. Referencia para adjuntar: `art/tornabus.png`.

```text
Estilo: pixel art de videojuego, paleta cálida de otoño (naranjas, ocres, verdes apagados), contornos negros de 1 px,
sombreado simple de 2 o 3 tonos por color, sin texto, sin logos, sin marcas de agua. Ambientado en el campus de la
UNSAM (San Martín, Buenos Aires).

[Vehículo: qué es y cómo es] visto de costado, mirando a la derecha, entero, sobre fondo transparente, sin sombra en el
piso. Proporciones un poco de juguete pero que se reconozca. Mismo estilo que la referencia.
```

Un vehículo nuevo se suma también a la lista de vehículos de `scripts/import-art.mjs`.

## Ícono o power-up

Archivo: `art/<objeto>.png`. Referencia para adjuntar: `art/mate.png`.

```text
Estilo: pixel art de videojuego, paleta cálida de otoño (naranjas, ocres, verdes apagados), contornos negros de 1 px,
sombreado simple de 2 o 3 tonos por color, sin texto, sin logos, sin marcas de agua. Ambientado en el campus de la
UNSAM (San Martín, Buenos Aires).

Un solo objeto: [objeto], centrado, sobre fondo transparente, con contorno negro marcado. Tiene que entenderse a 64 px
de alto: formas simples, pocos detalles. Mismo estilo que la referencia.
```

## Polaroid

Las fotos de las bandas de los costados, con recuerdos de la historia que no están en el juego. Archivo:
`art/polaroid-<número>.png`. Referencia para adjuntar: `art/polaroid-1.png`.

```text
Estilo: pixel art de videojuego, paleta cálida de otoño (naranjas, ocres, verdes apagados), contornos negros de 1 px,
sombreado simple de 2 o 3 tonos por color, sin texto, sin logos, sin marcas de agua. Ambientado en el campus de la
UNSAM (San Martín, Buenos Aires).

Escena cuadrada 1:1, como una foto sacada en el momento (no vista desde arriba): [qué pasa en la escena, dónde y
quiénes]. Sin el marco de la polaroid: el marco lo pone el juego. Mismo estilo que la referencia.
```
