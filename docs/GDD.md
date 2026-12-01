# Documento de diseño: Jabalí UNSAM

## La historia real

El 14 de junio de 2018 a la tarde, un jabalí recorrió el Campus Miguelete de la UNSAM. Hubo un intento de tacleada que
falló, una foto que se volvió viral entre la comunidad universitaria, una nota de Clarín que lo recordó en 2024 y un mural
en la calle Francia, a metros de la entrada principal. El fondo del menú del juego ya muestra esa tacleada.

Reglas para usar la historia:

- Es ficción inspirada en el hecho. No se nombra a personas reales.
- El jabalí no sale lastimado: se lo **rescata** (red, jaula, trampa que lo encierra) y se lo devuelve a su lugar.
- Nada de logo oficial de la UNSAM sin permiso de Comunicación. Se puede nombrar el campus y sus edificios.

## Premisa: Operación Miguelete

Junio de 2018. Sos de seguridad del campus. Un jabalí se metió por el arroyo y anda suelto entre los edificios; detrás
vienen otros, y las ratas del comedor aprovechan el lío. Tenés que encerrarlos a todos antes de que se acabe el turno.
Cada nivel es una zona del campus y el último es la salida a la calle Francia, frente al mural.

## Reglas (versión actual, fase 1)

| Regla | Valor | Dónde |
|---|---|---|
| Tablero | 15 × 12 celdas; la fila de arriba es el HUD | `src/config.ts` |
| Movimiento | Libre en 8 direcciones (flechas, WASD o D-pad) con aceleración e inercia | `step`, `src/config.ts` |
| Trampas | 3. E o TRAMPA: te agachás 0,35 s (quieto) y la dejás adelante tuyo. Si atrapa, vuelve a tu stock | `dropTrap` |
| Enemigos | Nivel N: N jabalíes + N/3 ratas. Nunca aparecen a menos de 3 celdas tuyas | `startLevel` |
| Movimiento enemigo | Jabalí: cada uno con su ritmo y tamaño; deambula a distintas velocidades, se frena a hozar, levanta la cabeza si te ve y huye si te acercás; acorralado contra una pared se pone rojo, embiste, te tira 1 s y te saca un corazón; después queda cansado (momento de atraparlo). Rata: corre y hace piques cortos | `stepJabali`, `stepRata` |
| Atrapar | Tacle (Espacio / TACLEAR): te tirás de palomita hacia donde venías caminando (~2,5 celdas) y atrapás lo que toques en el aire; si errás quedás 0,75 s en el piso. O que pise una trampa. +20 puntos y +2 s (tope 140 s). Tocarlo no alcanza | `tackle`, `resolveContacts` |
| Zonas | Atrapás a todos y la zona queda limpia: el reloj se frena, aparece una flecha en el borde que lleva a la zona siguiente y caminás hasta ahí. Entrás a la próxima por el borde opuesto. Minimapa del campus abajo a la derecha | `leaveZone`, `edgeSpot`, `src/story.ts` (`map`) |
| Vehículos | En las Vías pasa el tren (Mitre o Tecnotren) y por algunos caminos el Tornabús. Antes parpadea el carril. En Rectorado, Laboratorios, TDA, Aulario, Sociales, ITS y 25 de Mayo baja una marcha de militantes por una calle (cruzando o de arriba a abajo), lenta y ancha, con pancarta, banderas y bombo. Si te agarra quedás tirado 1,3 s y perdés un corazón; los animales se apartan | `stepVehicle`, `lanes` en `src/story.ts` |
| Reloj | 140 s por nivel. Si llega a 0 perdés una vida y vuelve a 140 | `step` |
| Vidas | 3. Se pierde una cuando se acaba el reloj o cuando te embiste un jabalí o te agarra el tren (tirado no te pueden volver a pegar). Sin vidas, game over | `step`, `hurt` |
| Nivel 20+ | El campus se convierte en Mordor | `GameScene` |

Cambios contra el TP en Wollok: los enemigos ya no se mueven todos cada 0,25 s (se veía como un temblor), no aparecen
encima del guardia, los corazones no se dibujan fuera del tablero y se sacaron las teclas de trampa (`s`, `m`).

## Ranking

- Jugar no requiere cuenta. Para guardar el puntaje hay que entrar con Google o email y elegir un apodo
  (3 a 16 letras sin acentos, números o `_`, único, no se cambia).
- Se guarda el mejor puntaje de cada jugador. El ranking muestra el top 10 y tu posición.
- Anti-trampa (en `firestore.rules`): sólo escribís tu propio puntaje, sólo para subirlo, múltiplo de 20, acorde al nivel
  (menos de 56 × nivel × (nivel + 1), contando el combo máximo) y como mucho una vez cada 10 s. Alguien con conocimientos igual puede mandar un
  puntaje falso pero plausible; para eso está la fase 2.

## Fase 2

Hecho (v0.2):
- Sprites del TP con animación de caricatura (bamboleo, aparición con rebote, el guardia se aplasta al dar cada paso).
- Zonas del campus con tarjeta de historia al empezar cada nivel y tinte propio del fondo (`src/story.ts`).
- Los jabalíes huyen del guardia (70 % de las veces, a 3 celdas o menos). Las ratas no.
- Combo: atrapar dentro de los 3 s del anterior multiplica los puntos (x2, x3, x4).
- Power-ups cada 20 s, duran 10 s: mate (+15 s) y credencial (te devuelve una trampa ya usada: hay 3 por nivel y la que atrapa algo no vuelve).
- Pausa con botón (para celular), menú de pausa con sonido y salir; partículas al atrapar.
- Menú con la ilustración entera, INICIAR SESIÓN siempre a la vista y CONFIGURACIÓN: sonido y efectos por
  separado, pantalla completa y controles táctiles (se recuerdan en el navegador).
- El juego queda en 5:4 (1125x900). Lo que sobra alrededor muestra la ilustración del menú desenfocada y oscura
  (`src/style.css`). En pantallas anchas, las bandas de los costados muestran polaroids con recuerdos
  de la historia (`index.html`). Las fotos son `art/polaroid-N.png` (cuadradas, hechas con ChatGPT, escenas que no
  están en el juego); mientras no estén, la polaroid se ve sin revelar.
- Íconos en cada ítem del menú y de CONFIGURACIÓN; CÓMO JUGAR con las teclas dibujadas. El botón para sumarse al repo se
  llama SUMÁ CÓDIGO O ARTE (antes COLABORAR, que parecía un pedido de plata).
- RANKING con el dibujo del tacle real del 14/6/2018 (`art/hecho.png`) y GAME OVER con ese dibujo en blanco y negro y
  FALLASTE. Mientras no esté el dibujo, usan la ilustración del menú.

Pendiente, de arriba hacia abajo:

Prioridad de arriba hacia abajo.

1. **Arte**: personajes propios en `art/` (generados con ChatGPT, importados con `scripts/import-art.mjs`). Los tres
   personajes son títeres por partes con articulaciones (el guardia: cabeza, torso, brazo y antebrazo, muslo y
   pantorrilla; el jabalí y la rata: cuerpo, cabeza, cola, patas), con vista de costado, de frente y de espaldas según
   hacia dónde caminan (el jabalí todavía sin espaldas). La caminata son 4 poses por paso (contacto, flexión, paso,
   subida) unidas con una curva (`src/logic/gait.ts`). El jabalí trota, baja la cabeza al embestir y la deja caer
   cansado; el guardia bracea, se agacha antes de tirarse, rebota al caer y se tambalea si lo embisten.
   Fondos en dibujito por zona (`art/fondo-N.png`, hechos con ChatGPT a partir de fotos libres del campus en Wikimedia
   Commons), con obstáculos calcados en `src/story.ts` (tecla O en desarrollo para verlos). Hechos los 6: patio del
   Tornavía, Auditorio Tanque y MicroLab, Comedor Mensa, La Carpa, Laboratorios y la entrada de 25 de Mayo (la reja
   con dos portones es el último embudo antes de la avenida). Desde el nivel 7 vuelve el fondo viejo con tinte.
   Pendiente: jabalí de espaldas, fondos
   propios por zona (hoy es el Tornavías con tinte), música y sonidos propios o CC0.
2. **Modo historia**: viñetas tipo cómic y jefe final en calle Francia.
3. **Dinámicas**:
   - Joystick virtual en celular en vez del D-pad.
   - Polaroids que cambien con la zona (la selfie de La Carpa mientras jugás en La Carpa). Necesita que GameScene avise
     el cambio de zona: va después del PR de animación.
   - Choripán: carnada que atrae a los enemigos.
   - Jefe: "El Jabalí de Miguelete", con patrones de carga y varias vidas.
4. **Social**: ranking semanal, desafío diario con la misma semilla para todos (el RNG con semilla ya está), etiqueta de
   carrera o escuela en el perfil (hecho: escuela con perfil UNSAM verificado), compartir el puntaje como imagen.
5. **Anti-trampa fuerte**: Firebase App Check y validar la partida en una Cloud Function (requiere plan Blaze).
6. **Celular**: tablero vertical para jugar en portrait sin achicar, vibración al atrapar, PWA instalable offline.

## Dirección de arte

Pixel art cenital, paleta cálida de otoño (el hecho fue en junio), contornos negros de 1 px como el fondo del Tornavías
que ya existe. Tipografía Press Start 2P.
