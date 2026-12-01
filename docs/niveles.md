# Niveles: recorrido por el Campus Miguelete

Plan de 18 niveles armado con el relevamiento de fotos (`art/referencias/`, fuera de git) y el plano oficial
(`art/referencias/plano-campus-2022.pdf`, `art/referencias/edificios-nuevos-2023/MASTERPLAN-EDIFICIOS-SENALADOS.jpg`).
Las fotos son sólo referencia para dibujar los fondos; no van dentro del juego.

Estado: **hecho** = fondo y obstáculos integrados; **fotos** = hay referencias para pedir el fondo;
**faltan fotos** = hace falta sacarlas o capturar Street View.

## Acto 1: se metió por las vías

| # | Lugar | Qué lo hace distinto | Mecánica propia | Estado |
|---|---|---|---|---|
| 1 | Patio del Tornavía | Anillo cerrado, foso de la tornamesa, gradas | El foso parte el patio en dos; todo el pasto entre el foso y las gradas se camina | hecho (fondo-1) |
| 2 | Vías del Mitre y estación Miguelete | Franja de vías que cruza todo el nivel | **Tren**: cada tanto pasa por las vías; asusta a los animales y si te agarra te tira | hecho (fondo-vias, con tren) |
| 3 | Vagones y restos ferroviarios | Vagones largos que cortan el espacio | **Escondites**: los animales se meten en los vagones y no se ven hasta que te acercás | faltan fotos |
| 4 | Auditorio Tanque y MicroLab | Dos edificios redondos | Sirven para acorralar. Se entra por el camino de la izquierda y se sale por el de arriba a la derecha | hecho (fondo-2) |
| 5 | Rectorado y explanada del mástil | Plaza abierta, casi sin obstáculos | Difícil acorralar: hay que usar trampas. Se entra por el camino de la derecha y se sale por el borde izquierdo, por el camino de abajo | hecho (fondo-rectorado) |
| 6 | Parque de Esculturas y anfiteatro | Esculturas sueltas, gradas | Esculturas como obstáculos chicos; se puede pasar por detrás y te tapan. Se entra por el camino de arriba | hecho (fondo-esculturas) |

## Acto 2: el corazón del campus

| # | Lugar | Qué lo hace distinto | Mecánica propia | Estado |
|---|---|---|---|---|
| 7 | Comedor Mensa | Deck con mesas, patio abierto | **Choripán**: carnada que atrae a los animales (pendiente del GDD) | hecho (fondo-3) |
| 8 | La Carpa | Carpa ovalada en el medio | Se rodea en círculo | hecho (fondo-4) |
| 9 | Edificio de Containers | Torres de containers, escaleras exteriores | Pasillos angostos | faltan fotos |
| 10 | Laboratorios (Bioseguridad e IIB) | Dos edificios, tubos de gas | Embudos entre edificios | hecho (fondo-5) |
| 11 | 3iA y Nanoatelier | Módulos chicos, canteros | Laberinto de módulos | hecho (fondo-3ia) |
| 12 | TDA y TICA | Torres altas, plaza seca | Plaza abierta con sombras | hecho (fondo-tda) |

## Acto 3: hacia la salida

| # | Lugar | Qué lo hace distinto | Mecánica propia | Estado |
|---|---|---|---|---|
| 13 | Aulario (naves A, 1, 2 y 3) | Naves paralelas con patios entre medio | Pasillos paralelos: se escapan por el de al lado | hecho (fondo-aulario) |
| 14 | Ciencias Sociales y FAN | Edificio largo, senderos arbolados | Corredor largo | hecho (fondo-sociales) |
| 15 | Edificio ITS y CEUNIM | Fachada de vidrio, borde de avenida | Esquinas marcadas | hecho (fondo-its) |
| 16 | Canchas: fútbol 5, hockey, beach vóley | Canchas abiertas, cercos, arena | **Terreno**: en el césped los animales corren más; la arena frena a todos | faltan fotos (se ven en el masterplan) |
| 17 | Estacionamientos E1 a E5 | Filas de autos | Autos como obstáculos; alguno arranca y se mueve | faltan fotos |
| 18 | Entrada de 25 de Mayo | Reja con dos portones hacia la avenida | Último embudo antes de que se escapen | hecho (fondo-6) |

Epílogo posible: calle Francia y el mural del jabalí (falta foto del mural).

## Mecánicas nuevas que piden estos niveles

1. **Tren** (nivel 2): hecho. También el **Tornabús** en Rectorado, TDA, Aulario y Ciencias Sociales.
2. **Terreno** (nivel 16): zonas que cambian la velocidad (arena lenta, césped rápido). Unas 2 h.
3. **Escondites** (nivel 3, también arbustos): animales invisibles adentro hasta que el guardia se acerca. Unas 2 h.
4. **Choripán** (nivel 7): carnada que atrae a los animales cercanos. Unas 2 h.
5. **Autos que se mueven** (nivel 17): obstáculos que cruzan el nivel. Unas 2 h.

En el juego (`src/story.ts`) los niveles siguen este orden salteando los que todavía no tienen fondo: hoy son 14 (Tornavía, Vías, Tanque, Rectorado, Esculturas, Mensa, Carpa, Laboratorios, 3iA, TDA, Aulario, Ciencias Sociales, ITS, 25 de Mayo). Después del 14 se repite el recorrido de noche ("Horas extra"), y el 20 sigue siendo Mordor.

### Entradas, salidas y rincones

- Cada zona se deja por el borde que apunta a la siguiente en el minimapa, y se entra por el borde opuesto al que se
  dejó la anterior. Si el camino dibujado entra o sale por otro lado, la zona lo dice en `entry` / `exit`
  (`src/story.ts`): borde y altura del camino (Tanque, Rectorado y Esculturas).
- Las puertas sólo se ponen donde se puede llegar caminando, y los animales y los power-ups no aparecen en rincones
  encerrados por el dibujo (árboles, faroles y bancos muy juntos): `onMainGround` en `src/logic/board.ts`.
- Lo alto del fondo que tapa a quien pasa por detrás (copas de los árboles, esculturas, el mástil del Rectorado, el
  obelisco de 25 de Mayo) se recorta aparte con `scripts/import-art.mjs`, según `src/props.json`: la forma de cada
  recorte y la altura de su base. Los árboles grandes chocan sólo por el tronco, así se puede pasar por detrás de la copa.
  Faltan las copas verdes (3iA, Tanque arriba a la derecha), las palmeras y los árboles de La Carpa: el recorte por color
  no los separa bien del pasto.
