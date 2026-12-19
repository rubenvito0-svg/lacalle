# El Barri

Juego de vida callejera en un barrio de València (prototipo, vista cenital 3D y 2D).

## Arrancar

Requiere [Node.js](https://nodejs.org) (LTS).

```
npm install
npm run dev
```

y abre la dirección que muestra (normalmente http://localhost:5173).
Al usar módulos JavaScript ya no funciona abriendo `index.html` con doble clic.

`Calle.html` es el prototipo original en un solo archivo; se conserva como referencia.

Controles: WASD/flechas para moverse, E o clic para interactuar, 1-4 para elegir opciones,
**M** para el mapa completo del barrio, **V** para cambiar entre vista 3D (por defecto) y 2D,
**T** para tratar con otro jugador, **Enter** para chatear,
**C** para tomarte algo de la bolsa o la mochila, **B** para montarte o bajarte de la bici, el patinete o el ciclomotor, **Q** para sacar el móvil, **N** para silenciar el sonido y **− / +** para el volumen.

El barrio se diseñó en 160 × 120 casillas y, con las calles ensanchadas, mide 197 × 151. El trazado (calles, avenidas, plazas, mercado, jardín,
solares y el núcleo original) está escrito a mano en `src/data/district.js`; las manzanas
normales las rellena `src/data/mapgen.js` siempre igual (sin azar), para que en el futuro el
servidor y todos los jugadores tengan exactamente el mismo mapa.

**Calles anchas** (`src/data/ensanche.js`): el trazado se sigue escribiendo como siempre (calles de 2
casillas, avenidas de 5, aceras de 1) y el mapa se genera así; luego se "estira" metiendo casillas solo
junto a las calles: una de acera a cada lado, una de calzada en las calles (2 → 3) y dos en las avenidas
(5 → 7). Edificios, plazas y carrerons quedan igual, solo cambian de sitio. Cualquier casilla escrita a mano
con el trazado de antes se pasa a la de ahora con `ox()`/`oy()` (o `coreAt()` para las del núcleo). Las
partidas guardadas con el mapa viejo se recolocan solas al cargar (`migrateWorld`/`migratePlayer` en
`src/sim/world.js`, también en el servidor) y el plano explorado del mapa también.

## Versión móvil

El mismo juego se juega en el móvil o la tableta desde el navegador, en horizontal.

- **Controles táctiles** (`src/input/tactil.js`): joystick en la mitad izquierda (sale donde pones el dedo;
  8 direcciones, como WASD), botones de pegar, usar, montar, tomar, tratar y soltar el género (este solo si te
  persiguen) y una barra abajo con pausa, mapa, móvil y chat. Los botones "pulsan" las mismas teclas que en el
  ordenador, así que la lógica no cambia. Tocar el barrio, un diálogo o el móvil es como hacer clic; en el mapa se
  arrastra con un dedo y se acerca pellizcando (o con sus botones). Hablando o con el mapa abierto se esconde lo que
  sobra. En vertical sale un cartel de "gira el móvil", y al primer toque se pone a pantalla completa.
- **Interfaz más grande**: en pantallas táctiles de poco alto el HUD se dibuja a 380 px en vez de 720 (casi el doble de grande) (`fitCanvas`
  en `main.js`), y se esconde la chuleta de teclas.
- **Calidad gráfica** (`src/ajustes.js`): **Alta** (la de siempre) o **Baja** (sin sombras ni suavizado de bordes y a
  menos resolución, para móviles flojos). Se cambia en Pausa → Opciones o con el botón "Gráficos" del menú de inicio,
  se aplica al momento (salvo el suavizado, al recargar) y se guarda en el navegador. Por defecto, alta, salvo en
  móviles con 2 GB de memoria o menos.
- **Instalable como app**: `manifest.webmanifest`, `sw.js` (sin caché: siempre baja la última versión; sin conexión
  enseña un aviso) e iconos en `lanzador/`. En Android, Chrome ofrece "Instalar app"; en iPhone, Compartir →
  "Añadir a pantalla de inicio". Se abre a pantalla completa y en horizontal.
- Para probarlo en el ordenador: `?tactil` en la dirección fuerza los controles táctiles (y `?teclado` los quita).

## Cada barrio con su ambiente

Los seis barrios ya no se ven ni suenan igual. La ficha de cada uno está en `src/data/barrios.js`
(árbol, farola, tinte de la luz y lema) y ahí mismo se genera el decorado de sus calles, siempre igual
y sin tocar la rejilla del mapa (no es sólido: el servidor y las partidas guardadas no cambian).

| Barrio | Árboles | Farolas (luz de noche) | Suelo | Decorado | Suena |
|---|---|---|---|---|---|
| Ciutat Vella | naranjos | fernandinas (ámbar) | adoquín | macetas con geranios | vencejos al atardecer, fuentes |
| L'Eixample | plátanos de sombra | isabelinas sobre columna (blanco cálido) | panot + carril bici en las avenidas | aparcabicis, jardineras | timbres de bici |
| La Sèquia | palmeras (pinos y plátanos en el jardín) | LED (fría) | adoquín rojizo en espiga | jardineras con flores, contenedores | la acequia, críos jugando |
| Sant Vicent | ficus | báculos (naranja) | baldosa gastada, rayuelas de tiza | contenedores, motos, sillas "a la fresca" | la radio del vecino, vecinas que gritan |
| El Port | palmeras | vapor de sodio, altas (naranja intenso) | hormigón, vías del tren, marcas de carga | palés, bidones, vallas y patios de contenedores | olas, chapa, pitidos de carretilla |
| Barri del Teatre | jacarandas | fernandinas | baldosa hidráulica de flor | guirnaldas de bombillas, columnas de carteles, motos | ensayos de trompeta, aplausos de noche |

Además el aire de cada barrio tiene su tinte (cálido en Ciutat Vella, salino en El Port, violeta de verbena
en el Teatre por la noche) y al cruzar de uno a otro sale abajo a la derecha su nombre con su lema.

Three.js se carga de momento desde una CDN (import map en `index.html`), así que la vista 3D
necesita conexión; sin ella el juego arranca en 2D. Con `npm install` ya queda instalado en local
y se puede quitar el import map.

## Autobuses y semáforos

- **Paradas** (`src/data/bus.js`, `src/sim/bus.js`): cada avenida es una línea de la EMT (1 Regne, 2 Port,
  3 Túria, 4 Tarongers) con su cartel en la marquesina. En una parada, E: eliges barrio (la parada principal
  de cada uno). Llega un bus por el carril de la acera, para, abre puertas y, si estás cerca, subes y se cobra
  el billete (1,50 €). Ves unos segundos de viaje desde dentro, luego un fundido con la ventanilla y el letrero
  LED (`render/fundido.js`, fx `"bus"`) y bajas en tu parada con el bus abriendo puertas. Si te alejas o te
  persigue la Local, dejas de esperar. Los buses de línea (uno por carril de acera de cada avenida) paran en
  todas sus marquesinas y a veces se sube alguien de los que esperan. En online, los buses de paso se quitan
  del cliente con `carsGone` (ver `server/snapshot.js`).
- **Semáforos** (`src/sim/semaforos.js`): en los cruces con alguna avenida. Van por el reloj del mundo (ciclo
  de 18 s; los cruces vecinos a contratiempo), así que en online no hay que mandar nada. Los coches paran en
  rojo antes del paso de cebra y en ámbar solo si no les da tiempo. Los zetas en persecución, ni caso.

## Moverse por València (fase 13)

Datos en `src/data/transporte.js`; lógica en `src/sim/transporte.js` (dos ruedas, taxi, multas, grúa y carreras)
y en `src/sim/bus.js` (bonos, colarse, revisor, carteristas y asientos).

- **Autobús**: la marquesina dice cuántos minutos faltan para el próximo (sale del reloj: cada 5 min en hora punta,
  8 de normal y 25 de noche, cuando pasan los búhos N1...N4). Al elegir destino eliges cómo pagas: billete (1,50 €),
  bono de 10 viajes (10 €), abono de 30 días (30 €) o colarte por la puerta de atrás. Dentro, eliges asiento: sentado,
  de pie o cederle el sitio a la iaia (+1 de respeto al día). En hora punta hay carteristas (de pie te birlan más) y tú
  también puedes trabajarte los bolsillos. A mitad de viaje puede subir el revisor: si te has colado, multa de 50 €,
  hacerte el sueco o bajarte corriendo en la siguiente.
- **Dos ruedas** (tecla **B**: montarte, bajarte y aparcar): Valenbisi en cada barrio (2 € el viaje o abono de 18 €;
  fuera de una estación te la recogen y te cobran 5 €), y en los talleres (Ciutat Vella y El Port) bici (90 €),
  patinete eléctrico (240 €, batería), ciclomotor de segunda mano (520 €, gasolina), candado y casco. En el taller
  se repara, se carga el patinete y se tunea el ciclomotor (+10 % y pintura nueva). Gasolineras en el Regne y en
  Tarongers. Lo tuyo va en `p.garaje` (se guarda también online); lo aparcado de todos está en `world.vehs`.
  Las bicis sin candado vuelan.
- **Taxi**: en las paradas de taxi de las plazas o parando uno por la calle (ponte delante y pulsa E). Bajada de
  bandera más la distancia; de noche, tarifa 2.
- **Normas**: con el ciclomotor, sin casco o a contramano por la calzada, multa si te ve la Local; saltarte un semáforo
  en rojo (en bici también). De noche hay controles de alcoholemia en dos avenidas. Si dejas el ciclomotor en la
  calzada, la grúa se lo lleva al depósito del Port (60 € sacarlo). Contra un coche, golpe: el taller hace chapa y pintura.
- **Carreras de motos**: en las carreras ilegales del Port, con tu ciclomotor, una vuelta de verdad por los cruces
  marcados contra el tiempo de El Rata.

## El móvil (fase 14)

Datos en `src/data/movil.js`; lógica en `src/sim/movil.js` (todo vive en `p.movil` y `p.banco`, así que va igual en online
y se guarda con la partida); la pantalla en `src/render/movil.js` (un diálogo con `speaker.phone` se dibuja como un teléfono).

- **Tecla Q**: sacar el móvil. Se empieza con un **Ladrillo** (pantalla verde, solo mensajes y llamadas, batería para días).
  En los locutorios, **Edu** y **Hassan** venden el Bazar Pro (90 €), el Taronja 12 (350 €) y el Taronja 15 Pro Max (1.200 €, +2 de
  reputación por postureo), fundas (protegen la pantalla), cambian pantallas rotas, secan móviles y cargan la batería.
- **Batería**: se gasta sola (y más con el GPS) y se carga en tu casa, en un bar o en el locutorio.
- **Mensajes**: los pedidos de los clientes llegan ahora como mensajes (sin móvil o sin batería, no llegan). Escriben también
  los amigos (lealtad alta), tu banda, la Reme y la compañía con su publicidad. Se puede bloquear a quien sea.
  Online: «Darle tu número» en el menú de la T, mensajes entre jugadores (se escriben en la caja de abajo) y grupos.
- **Llamadas**: a la Reme (te recuerda lo que tienes que hacer), a la abogada (te dice si te han pinchado el teléfono y te saca
  de la lista de fichados), a Radio Taxi (te recoge donde estés) y a tus contactos (a un cliente: «¿te hace falta algo?»).
- **Apps** (no en el Ladrillo): GPS (marca el destino en la flecha y en el mapa), Banco (ingresar hasta 200 €/día, sacar,
  mandar a otros jugadores; lo del banco no te lo quitan), Cámara y Galería (las fotos se guardan en tu navegador; una foto
  de una pelea o una persecución es una exclusiva que compra el periódico), Noticias (detenciones, fugas, mercado, bandas),
  Rastro (segunda mano: anuncias algo de la mochila y alguien lo compra; online, también otros jugadores), Lligar (perfiles y
  matches; quedar de verdad llega con la fase 15), Calendario (pedidos, deudas, alquileres, abonos) y Ajustes (tono, silencio,
  modo avión, fondo y funda).
- **Percances**: en una paliza o en el bus en hora punta te lo pueden robar (más cuanto mejor es); con un golpe en la bici se
  cae y, sin funda, se raja la pantalla; muy borracho en un bar puede acabar en el cubata (y a esperar en arroz).
- **Lado oscuro**: si suena sin silencio con un agente cerca, te oye (y si te estabas escondiendo, te encuentra). Hassan vende
  una **tarjeta de prepago** (los pedidos llegan ahí, 8 tratos) y el **escáner de la Local** (650 €, con reputación: dice dónde
  están las patrullas). Al escaparte de una persecución te **pinchan el móvil** un día: los mensajes de trato suben el calor y,
  al entregar ese pedido, a veces te espera un secreta. En un **cacheo** te quitan el escáner y te leen los mensajes de trato
  (más multa); en una detención suben la condena. Bórralos a tiempo.

## La Plaça de la Llum (zona de inicio)

- **Fútbol** (`src/data/plaza.js`, `src/sim/plaza.js`): pista pintada con tiza al este de la fuente y dos
  mochilas de portería. La pelota vive en `world.pilota`; la empujas andando contra ella, dos críos juegan
  (uno de portero). Cada 3 goles tuyos, +1 de respeto (una vez al día). En online la pelota va en la
  instantánea (`pilota`).
- **Carrito de orxata**: la orxatera vende horchata, agua o refresco; te lo tomas allí o te lo llevas a la mochila.
- **Ambiente**: partida de dominó, músico, paseante con perro, señora con carro y palomas que vuelan si te acercas.
- **Primer encargo**: el tutorial (`benvingut`) acaba llevando el abanico a la Tía Carmen, al lado del campito.

## Menú de inicio

Al abrir el juego sale la pantalla de título (`src/menu/`): el barrio de fondo con la cámara
siguiendo coches y peatones de un mundo de mentira, música callejera y dos opciones:

- **Crear personaje**: nombre y pinta (camiseta, piel, pelo, pantalón). La pinta se guarda en
  `player.look` con la acción `{ type: "look" }`, así que en online también la ven los demás.
- **Continuar partida**: en local carga la partida guardada (`src/menu/save.js` guarda el mundo
  entero en `localStorage` cada 15 s y al cerrar la pestaña). En online vuelve a tu personaje del
  servidor si aún te espera.

La música (`src/menu/music.js`) es original y sale entera de código con WebAudio (boom-bap sobre la
cadencia andaluza, sin archivos ni derechos de nadie). N la silencia; la preferencia se recuerda.

A la izquierda del menú principal hay un **tablón de novedades** (`src/menu/novedades.js`) con lo
último que se ha metido en el juego. Las entradas están en `src/data/novedades.js`: para añadir una,
se pone arriba del todo con `id`, `fecha`, `titulo` y `texto`. Lo que aún no está instalado lleva
`pronto: true` y sale al final como «EN CAMINO»; al instalarlo se le quita esa línea. Lo que el
jugador no había visto aún sale marcado como «NUEVO».

## Misiones de introducción

Antes, al crear personaje (en local y en online), salen 7 **tarjetas animadas** de bienvenida (`src/menu/tutorial.js`, solo HTML/CSS, estilo neón): moverse, hablar, compraventa, calor, peleas, mapa/día-noche y la Reme. E/→ siguiente, ←/A atrás, Esc saltar; mientras están abiertas el teclado no llega al juego.

Al crear personaje, la **Iaia Reme** (en su silla de la plaza, al lado de donde empiezas; ex-contrabandista
del Port con mucha guasa) te enseña el barrio con 10 misiones cortas. Algunas las da otro conocido:
Rafa (regatear), Nacho (escondites) y Kiko (pelear).

1. Benvingut al barri: moverse, hablar (E) y abrir el mapa (M)
2. El primer pellizco: comprarle al Rata (la Reme te adelanta 10 €)
3. A colocar el género: vender (la primera venta del tutorial no tiene secretas)
4. Regatear es un arte: Rafa te da una cadenita para que se la vendas regateando
5. Dedos de seda: mangar en una tienda
6. Un sitio pa' guardar: dejar algo en un escondite
7. El calor y la Local: meterse en un portal o local
8. Mano dura: un puñetazo al aire (Espacio)
9. Quan cau la nit: esperar a la noche
10. Un sostre propi: mirar un cartel de SE VENDE (premio final: 50 € y +2 de reputación)

Se pueden saltar hablando con la Reme ("Paso, ya me conozco el barri") y retomar luego hablando con ella.
Arriba a la izquierda sale el recuadro de la misión; el objetivo se marca con "!" encima, la estrella del
minimapa/mapa y la flecha, igual que los encargos de Lola.

- Datos (textos, pasos, recompensas): `src/data/missions.js`. Lógica: `src/sim/missions.js`. Recuadro: tarjeta de misión en `src/render/hud.js` (`missionPanel.js` queda como alternativa).
- Estado en `player.mission` (se guarda con la partida y en online viaja con el jugador y en su cuenta).
- Ganchos: `interact.js` (hablar), `actions.js` (opciones elegidas, puñetazo y acción `{ type: "seen", what: "map" }`
  que manda `input.js` al abrir el mapa), `update.js` (andar, entrar, la noche) y `trade.js` (venta segura).
- Las partidas guardadas de antes no tienen misiones (no se les fuerzan).

## Sonido ambiente y pasos

Todo el sonido de la partida sale de código con WebAudio (`src/audio/`), como la música del menú:
no hay grabaciones ni derechos de nadie. Solo lee el mundo, así que suena igual en local y en online.

- **Ambiente según el sitio y la hora** (`audio/ambiente.js`): rumor de ciudad, siseo de las avenidas,
  murmullo de gente (más cuanta más gente hay cerca; de noche aguantan los bares y las terrazas), los
  motores de los coches cercanos cada uno en su sitio, motos y ciclomotores que pasan, bocinas, perros a lo
  lejos (más de noche y en barrios obreros), palomas en las plazas, pájaros por la mañana, gaviotas y barcos
  en El Port, petardos y tracas, persianas al abrir y cerrar las tiendas, vasos y risas en las terrazas,
  pregones en el Mercat por la mañana, la guitarra del músico callejero, grillos de noche en el jardín y las
  campanas de Sant Roc (un toque cada hora y repique a las 12 y a las 19). Dentro de un local la calle se oye
  ahogada; en tu casa, el zumbido de la nevera.
- **Pasos del jugador** según el suelo: baldosa, asfalto, tierra, hierba, madera (casa) o suelo de local.
- **Peleas** (`sim/brawl.js`): golpes (`act.hurtAt`), puñetazos al aire, caídas y voces sin palabras para
  insultos, saludos y gritos (`say.mood`). También suenan "¡Piii!", "¡Alto! ¡Policía!", "¡Al ladrón!" y "¡Agua!".
- Desde la simulación se puede pedir un sonido con `world.events.push({ type: "sound", name, x, y, area })`
  (nombres en `POR_NOMBRE` de `audio/index.js`: golpe, caida, insulto, grito, bocina, petardo, traca, ladrido...).
- **Teclas en partida**: N silencia o activa el sonido; − y + bajan y suben el volumen (se recuerda). En el menú,
  N sigue silenciando la música.
- Para probar desde la consola: `calle.sonido.play("traca")`.

## Economía

Mercancías (en `src/data/economy.js`): maría, hachís, pastillas, coca, tabaco de contrabando,
móviles, joyas, perfumes y portátiles. Cada una ocupa sitio en la mochila (el tabaco, el doble), tiene su precio de
compra y venta, da más o menos calor al venderla y sube la multa si te la requisan.
**Mochilas** (`data/mochilas.js`, `sim/mochilas.js`): empiezas con la del cole (6 huecos). La Mari,
en el bazar, vende la del Decathlon (8), la de montaña (10, reputación 3) y la de repartidor (12,
reputación 8), y te descuenta algo por la vieja. El hueco de cada jugador lo da `invCap(p)` de
`sim/player.js` (`INV_CAP` de `config.js` queda como el de la mochila del cole). Salió de una idea del buzón.

Proveedores (`SELLERS`), clientes de calle y peristas (`BUYERS`) están en el mismo archivo;
algunos contactos solo aparecen en el mapa cuando otro te habla de ellos (`TIPS`).

Más formas de conseguir y colocar género (datos en `economy.js`, lógica en `sim/hustle.js` y
`sim/deals.js`):

- **Mangar en tiendas** (`SHOPLIFT`): en estancos, súpers, locutorios, farmacias, peluquerías,
  oficinas, apuestas y tiendas, habla con quien atiende y distráele. Cada tipo de local da una
  mercancía (tabaco, perfumes, móviles, portátiles, bisutería); después el local te vigila un rato.
- **Venta ambulante** (`STREET_DEMAND`, `WALKER_DEMAND`): ofrece género a la gente parada
  (terrazas, fumadores, paradas, chavales, bares, casas de apuestas...) y a los peatones. Pagan
  menos, pueden decir que no y alguno llama a la Local (sube el calor).
- **Regatear**: pide más a un cliente o perista (o rebaja a un proveedor). Si sale mal, se mosquea
  y no trata contigo durante un rato.
- **Clientela fiel**: cada pocos tratos con alguien sube su confianza: paga mejor y es menos
  probable que sea un secreta.
- **Pedidos por mensaje**: los clientes de confianza te escriben pidiendo X unidades con plazo y
  pagan un extra. Si no llegas, pierdes confianza.
- **Fiado** (`DEALS.credit`): con reputación 4, un proveedor te adelanta género con recargo. Si
  no pagas a tiempo, viene alguien a cobrar (dinero, mercancía y reputación).

Curros de la calle (`data/gigs.js`, `sim/gigs.js`): 29 sitios repartidos por los seis barrios.

- **Aparcacoches, músico callejero, limpiar parabrisas y pedir en la puerta de la iglesia:** te
  quedas en el sitio y vas ganando poco a poco (menos de noche).
- **Trile:** gana más, pero es ilegal y algún primo se da cuenta.
- **Timba de dados** en trastiendas: apuestas de 10, 25 o 50 €; con reputación, dados cargados.
- **Peleas clandestinas y carreras de motos** (solo de noche): pelear o correr tú, o apostar.
  Cuantas más ganas, mejor se te da.
- **Chatarra** (y de noche **cobre**): se la vendes al Chimo.
- **Repartos:** llevas una bolsa a una puerta del barrio antes de que se acabe el tiempo.
- **Timo de la estampita** a los peatones (más fácil con jubilados, señoras y turistas).

Cada curro con ganancias suma reputación con la banda de su barrio (`gainGangRep` de `sim/gangs.js`).

Por todo el mapa (`characters.js`, `DISTRICT_NPCS`): cada barrio tiene sus proveedores, clientes y
peristas (Bruno y Carla en L'Eixample, Paqui y Yeray en Sant Vicent, Lucas y Chimo en el Solar del
Teatre, Tomàs y Sergi en el Jardí de la Sèquia, el Gallego y los camioneros en El Port...). Se
descubren porque unos contactos te hablan de otros (`TIPS`).

Ambientación (`data/scenes.js`): alrededor de los sitios de trapicheo hay sofás viejos, bidones con
fuego, colchones, carros, cajas, mantas con género y scooters, más **aguadores** (gritan "¡Agua!"
cuando se acerca la patrulla) y **colgados** (te venden barato lo que se han "encontrado").

Más formas de producir y vender:

- **Cultivar maría** en el trastero de Nacho o en el piso de Marta: tarda unos minutos y huele
  (sube la sospecha del escondite).
- **Cortar la coca** en un escondite: de 2 gramos salen 3, pero algunos clientes se dan cuenta.
- **Lotes al por mayor** (`BULK`): el Nano, el Gallego, Lucas y Paqui venden lotes con descuento.
- **Puesto de manta** (`MANTA`): en varias plazas, monta la manta y la gente compra mientras sigas cerca.
- **Reventar pisos**: en los portales hay puertas de pisos; de día hay menos gente en casa.
- **Hora del día** (`DAY_LENGTH`, `TIME_DEMAND`): de noche la droga se paga más; de día, lo demás.

## Propiedades: el mercado de viviendas

El gran objetivo es tener casa (o casas, o el barrio entero). Datos en `src/data/properties.js`,
lógica en `src/sim/properties.js`, buzones y carteles en `src/render/homeSigns.js`.

- **Varias viviendas en cada portal**: cada finca del mapa es un portal con 2 a 4 viviendas (un bajo,
  unos pisos y, si el edificio da, un ático). Unas **647 viviendas en 203 portales**. Se eligen siempre
  igual a partir del mapa (sin azar): si cambia el mapa, cambia la lista.
- **11 tipos**: Habitación (~350 €), Pisucho, Estudio, Bajo con patio, Piso, Loft, Piso reformado,
  Dúplex, Ático, Gran apartamento (~50.000 €) y el Súper ático. Qué toca en cada planta depende del
  barrio (La Sèquia y El Port, humildes; L'Eixample y Ciutat Vella, pijos), y el precio también.
- **La casa de el boss**: súper ático en la finca más céntrica del núcleo (edificio de 9 plantas), vale
  1.000.000 € y nace a nombre de **Ruxen** (online, la cuenta `ruxen`; en local, si tu personaje se
  llama Ruxen). Cartel negro y dorado, interior de 19×13 con jacuzzi, billar, barra y tragaperras.
- **Buzones del portal** en la acera: al usarlos sale una línea por vivienda con de quién es y si se
  vende o se alquila. De cerca, debajo del cartel se lee lo mismo. Colores: verde (hay algo libre),
  azul (tuya o vives ahí), marrón (todo ocupado), negro y oro (la del boss).
- **Una vivienda, un dueño**: si es de un jugador, nadie más la puede comprar.
- **Alquilar**: cualquier jugador puede alquilar una vivienda libre a la inmobiliaria o una que su
  dueño haya puesto en alquiler. El primer pago va por adelantado y luego se cobra cada cuarto de día
  (3 % del precio por día de juego) mientras el inquilino está en el barrio; si no llega, le echan.
  Solo una vivienda alquilada por jugador. Quien vive de alquiler entra, duerme y usa el escondite.
- **Poner en alquiler** (dueño): vive un **inquilino bot** (paga mientras el dueño está por el barrio)
  hasta que la alquila un jugador, que entonces vive ahí y le paga a él (aunque el dueño no esté).
  El dueño puede echar al inquilino o quitarla del alquiler.
- **Vender** (online): el dueño elige precio (su valor, +25 %, +50 % o el doble) y durante **24 h** está
  en venta para cualquier jugador. Si nadie la compra, la inmobiliaria se la queda pagando el 90 % de su
  valor. En local (no hay más jugadores) la compra la inmobiliaria al momento.
- **Cobros sin estar conectado**: ventas y alquileres de jugadores llegan a `world.homeBank` y se
  ingresan (con un aviso) en cuanto vuelves al barrio.
- **Interior propio** amueblado según el tipo; interiores "virtuales": zona `b<100000 + n>`
  (`HOME_BID_BASE`), generados en `data/interiorgen.js`.
- **Escondite** (acceso `owner` en `sim/stashes.js`): lo usa quien vive en ella. Desde el estudio se
  puede cultivar y desde el piso hay caja fuerte. Al dejar un alquiler o vender, lo que haya vuelve a su dueño.
- **Cama**: "Echar una cabezadita" pone el calor a cero y guarda la partida. En local, además, "Dormir
  hasta las 8:00" adelanta el reloj.
- Estado: `world.homes` (dueños, alquileres y ventas), `world.homeBank`, `world.homePoints` (buzones y
  camas), `player.homes` y `player.rentHome` (salen de `world.homes`). Online, el servidor guarda el
  mercado en la clave `sys:viviendas` del almacén de cuentas (cada 10 s y al apagarse), así que dueños
  y ventas sobreviven a los reinicios. Las partidas locales de antes (18 casas sueltas) se migran solas:
  se devuelve lo pagado y lo del escondite.

## Mapa y minimapa

Todo en `src/render/mapa/` (solo dibujo: no cambia `world` ni viaja al servidor).

- **Mapa grande (M)**: plano de estilo valenciano antiguo con marco de azulejos, rosa de los vientos,
  escala y nombres de barrios, plazas y calles. Rueda = zoom, arrastrar = moverse, C = centrar en ti,
  T = ver todo. **Clic** marca un destino (o un icono: ir a ese contacto, tienda, casa...) y se dibuja la
  ruta por las aceras con la distancia; clic derecho o X lo quita. La leyenda se toca para ocultar tipos.
- **Minimapa**: redondo, con anillo de azulejo, la N, el sol o la luna dando la vuelta según la hora,
  la ruta, la calle donde estás y la distancia al destino (o al encargo, en dorado). Si la patrulla
  está cerca, el anillo parpadea en rojo y azul.
- **Niebla** (`niebla.js`): solo se ve lo que has pisado (radio de 9 casillas); se guarda en
  `localStorage` aparte de la partida y se borra al empezar una nueva. Los contactos que te han
  chivado salen aunque no hayas ido (con una «?»).
- **Día y noche**: el plano pasa a azul marino con ventanas encendidas y farolas (`plano.js`).
- Iconos (`iconos.js`): encargo, pedidos y deudas; proveedores, clientes y peristas; tiendas (por tipo,
  con zoom); casas en venta y las tuyas; escondites y sitios de manta; vecinos y otros jugadores.

## Día y noche

Un día dura `DAY_LENGTH` segundos (10 minutos) y la partida empieza a las 17:00 (`START_HOUR`).
La hora sale solo de `world.time` (ver `sim/clock.js`), así que es la misma en el servidor y en
todos los clientes. Amanece de 6:30 a 8:30 y anochece de 19:30 a 21:30: el sol cambia de altura,
dirección y color, y de noche se encienden las farolas (en 3D con luz real cerca de la cámara; en
2D con un velo azul y halos). De noche (22:00-6:00) la patrulla te ve desde más cerca, los hurtos
en la calle salen algo mejor y en los pisos suele haber alguien.

El juego es abierto: ya no termina al llegar a 250 € y 3 encargos. El HUD muestra el día de partida.

## Roces y peleas

La gente de la calle se cruza y se dice cosas (`sim/brawl.js`, frases y ajustes en `data/brawl.js`):
se saludan, se sueltan algún insulto con su bocadillo y, muy de vez en cuando, si los dos son de
pegarse (chavales, camioneros, aguadores...), la cosa acaba a golpes. Los de alrededor gritan, y si
pasa la patrulla los separa.

**Espacio** para pegar a quien tengas delante. Los más tranquilos huyen; los de mecha corta te la
devuelven. Consecuencias: calor (más cuantos más testigos), persecución si la patrulla lo ve,
reputación (+1 o +2 si ganas una pelea justa, −1 o −2 si pegas a quien no se defiende), los contactos
a los que pegas no te venden durante un buen rato, y si te dan una paliza pierdes parte del dinero.

## Bandas de barrio

Cada barrio tiene su banda (todas inventadas). Datos en `src/data/gangs.js`, lógica en `src/sim/gangs.js`.

| Barrio | Banda | Colores | Líder | Ventaja de sus miembros |
|---|---|---|---|---|
| Ciutat Vella | Els Gats del Carreró | negro y amarillo | Quimet «el Gat» | +12 % en hurtos y al mangar |
| L'Eixample | Club Quadrat | azul marino y blanco | Borja «el Notari» | la parte del día ×2,5 |
| Sant Vicent | Els Rajolers | chándal verde y naranja | La Nena Puri | proveedores un 15 % más baratos |
| Barri del Teatre | La Butaca Roja | rojo y negro | Tino «Teló» | puñetazos un 35 % más fuertes |
| La Sèquia | Les Granotes | verde lima | Neus «Granota» | las plantas crecen el doble de rápido |
| El Port | Salnitre | marino y chaleco reflectante | Ximo «Àncora» | multas un 40 % más baratas |

Rivalidades: Quadrat contra Rajolers y Gats, Butaca contra Granotes y Salnitre contra Gats (aliados: Gats-Rajolers y Quadrat-Salnitre).

- **Reputación con cada banda** (`player.gangRep`, de −50 a 100): sube con sus encargos y con cada trato con los
  contactos de su barrio (`addSale` en `deals.js`; los curros de `sim/gigs.js` llaman a `gainGangRep`). Trabajar para una
  banda baja la reputación con sus rivales.
- **Encargos de banda** (`GANG_JOBS`): llevar un paquete, cobrar una deuda (a veces hay que apretar), pintar la firma
  en una pared de territorio rival y vigilar una esquina. Usan `p.job` (giver `gang:<barrio>`), así que salen en el HUD,
  la flecha y el mapa.
- **Unirse**: con 35 de reputación con la banda y 6 en el barrio, el líder te ofrece entrar. Llevas sus colores (3D y 2D),
  cobras la parte cada día según tu rango (Novato, Soldado, Mano derecha), en tu barrio el calor baja más rápido y los
  tuyos te cubren si te pegas. Puedes quitarte los colores o dejar la banda (y te la guardan).
- **Territorio**: con los colores de una banda rival, o si una banda te la tiene jurada (−15), sus miembros te avisan,
  te piden peaje y, si te niegas, van a por ti. Pegar a uno de una banda baja la reputación con ella.
- **Mapa**: debajo de cada barrio sale de qué banda es el territorio, y los líderes salen con su escudo (categoría "Bandas").
- **Online**: todo vive en el jugador (`gang`, `gangRep`...) y se guarda en la cuenta; los demás ven tus colores
  (`gang` en `publicPlayer` de `server/snapshot.js`) y las firmas pintadas viajan en `graffiti`.

## Charlar con la gente y tratar con otros jugadores

**Con la gente del barrio** (peatones y gente parada): al hablarles sale **"Charlar…"** (`src/sim/charla.js`,
textos en `src/data/charla.js`). Cada persona recuerda cómo le caes (`p.charla[id].like`).

- **Darle palique**: frases según quién es (mayores, curritos, chavales, pijos, turistas, gente de la calle...),
  la hora, tu calor, tu fama y tus colores.
- **Fuego o un cigarro**: si fuma, te da (y te calmas un poco). Si llevas tabaco, le invitas tú y le caes mejor.
- **Preguntar por un sitio**: dónde pillar, quién compra, pisos en venta, quién manda, dónde sacar un dinerillo.
  Te lo marca en el mapa (`p.waypoint`, que `render/mapa` convierte en destino con ruta).
- **Rumores y chivatazos**: por dónde ronda la patrulla, contactos nuevos (salen en el mapa), qué se paga bien,
  cómo te ven las bandas. Si no te conoce, cobra 5 €.
- **Más…**: **ligar** (si sale bien te da su número, +1 reputación las primeras veces, y luego te escribe con
  algún chivatazo), **hacerle un favor** (le caes bien, a veces propina, y cada 3 favores +1 reputación) y
  **amenazarle** (los tranquilos sueltan pasta, los de mecha corta te la devuelven; calor, −1 reputación y a
  veces llaman a la Local).
- **Sobornar en el cacheo**: si llevas algo cuando el agente te registra, puedes ofrecerle 20, 50 o 120 €
  «para un café». Cuanto más, más fácil; si sale mal, multa doble y −2 de reputación (`BRIBE` en `data/charla.js`).

**Entre jugadores (online)** (`src/sim/social.js`, interfaz en `src/render/social.js`):

- **T** junto a otro jugador abre el menú: gestos (saludar, chocar esos cinco, abrazo, peineta), frases rápidas,
  darle dinero, venderle o regalarle género, avalarle para tu banda (hay que ser Soldado) o invitarle a tu casa.
- Lo que necesita su sí va como **oferta** (`q.offer`): le sale un diálogo con 30 s para aceptar. Al aceptar se
  comprueba todo en el servidor (distancia, dinero, sitio en la mochila). Vender en plena calle con la patrulla
  mirando es delito.
- Los **invitados** entran a tu casa por el cartel de la puerta (`world.homes[id].guests`), pero no tocan tu
  escondite ni tu cama.
- **Enter** abre el chat: lo que escribes sale en bocadillo y en el registro de abajo a la derecha. Solo lo oyen
  los que están cerca (`server/snapshot.js`).
- **Espacio** también pega a otros jugadores. Si le tumbas, te quedas parte de su cartera.

## Policía y persecuciones

La Policía Local ya no te pilla "por arte de magia": los agentes se bajan del zeta y van a por ti
(`src/sim/persecucion.js`; reglas de visión en `sim/police.js`).

- **Conos de visión**: cada patrulla ve en un cono hacia delante más un círculo pequeño alrededor
  (`CONE` e `inCone` en `police.js`). Se dibujan igual en 2D y 3D (`render/vision.js`) en estilo neón:
  azul tranquilos, ámbar si vas caliente, rojo si te ven, rojo/azul parpadeando si te persiguen
  (entonces miran a todas partes). Los agentes a pie llevan su propio cono, más corto.
- **Registro**: si vas caliente (o fichado) y entras en el cono, el coche se para, baja un agente y viene
  andando ("¡Eh, tú! ¡Quieto ahí!"). Si te quedas quieto, te cachea. Si corres o te metes en un portal,
  es desobediencia: persecución.
- **Persecución**: si te ven vender, mangar, pegar, montar la manta o mover un alijo (`crimeCheck(world, p, delito)`),
  un agente sale corriendo detrás de ti (algo más lento que tú: si no te atascas, le sacas ventaja) y el
  coche te sigue por la calzada con la sirena (si te alcanza en plena calzada, te cierra el paso). A los 7 s
  llegan refuerzos. Si un hurto, un piso o una tienda salen mal, alguien llama a la Local y viene la patrulla
  más cercana al portal.
- **Escapar**: que no te vean durante 9 s (barra "DESPÍSTALOS"). Metido en un portal o local te pierden mucho
  antes... salvo que te hayan visto entrar: entonces te esperan en la puerta. **G** tira el género (si te cogen,
  no hay nada que requisar; delante del agente que viene a registrarte, canta).
- **Consecuencias**: detenido, te requisan todo, multa (más si has corrido) y −3 de reputación. Si escapas,
  +1 de reputación (si la persecución ha sido larga), pero quedas **fichado** 90 s: cualquier patrulla que te vea va directa a por ti.
- **Música**: durante el registro y la persecución suena un drill de tensión original hecho con código
  (`src/audio/persecucion.js`, 148 BPM en Fa frigio) y la sirena del zeta en su sitio. Escondido, la música se
  ahoga y se queda en vilo; al escapar hay remate y al detenerte, caída. Consola: `calle.sonido.persecucion("chase")`.
- Estado: `world.cops` (agentes a pie), `car.mode` (`parked`, `chase`, `return`), `p.wanted` y `p.fichado`.
  En online los agentes viajan como lista (`cops` en `server/snapshot.js`) y `wanted` va con los demás jugadores.
- Hay 6 zetas en el barrio (antes 4).

## Calabozo

Cuando te detienen (persecución o secreta) te llevan al **calabozo de la Policía Local** (`src/sim/jail.js`,
datos y plano en `src/data/jail.js`). Es un interior "virtual" como las casas (zona `b200000`) con tres celdas,
sala común y zona de guardia separadas por rejas.

- **Detención**: antes de entrar hay una escena de 6,5 s (`p.arrest`, `src/render/detencion.js`): bandas de cine,
  luces de sirena, sello "¡DETENIDO!", ficha policial con tu foto de frente, delito, lo requisado, multa y condena,
  y fundido con la reja bajando. Suena un drill policiaco propio (`arrest()` en `src/audio/persecucion.js`, evento
  `arrest`) y el portazo de la reja al entrar (evento `jailIn`). Mientras dura no te puedes mover ni hacer nada.
- **Condena** según el delito (robo en vivienda 100 s, agresión 80, trapicheo 60, hurto 45, manta 35...), más
  6 s por cada punto de gravedad de lo que llevabas, +20 si corriste y +15 por cada detención anterior (de 30 a 240 s
  reales; un día de juego son 600 s). El HUD muestra lo que queda en tiempo real y en horas de juego.
- **Dentro**: los presos te cuentan su vida, te chivan contactos del barrio (salen en el mapa) y juegan al truc a 5 €.
  El guardia te dice cuánto te queda y te deja llamar a un **abogado de oficio** (pagando, te quita la mitad).
  En el catre puedes echar una cabezadita (−25 %, una vez). Si te pegas con alguien, +20 s.
  Al guardia también le puedes ofrecer **fregar la sala** (buena conducta, −15 %, una vez). De fondo se oye alguna
  reja lejana. Si por lo que sea estás en el calabozo sin condena, te sueltan solo (nunca te quedas atrapado).
- **Salir**: al cumplir sales por la puerta de la **Comisaría Policía Local** (la oficina más cercana al inicio). Las
  condenas de 90 s o más dan +1 de reputación.
- Estado: `p.jail = { left, total, crime, lawyer, nap, asked, fightCd }`. Se descuenta en el tick (no depende de
  `world.time`), así que aguanta reinicios. En online va con el jugador y se guarda en la cuenta; el catre viaja en
  `hustleSpots` y los presos y guardias como `locals`. `wanted` ya no se guarda en la cuenta (`TRANSIENT`).

## Trabajadoras de la noche

De 21:30 a 5:30 salen a la calle cinco mujeres adultas (todas pasan de los 25), cada una con su vida y su guasa.
Datos en `src/data/nocturnas.js`, lógica en `src/sim/nocturnas.js`.

| Quién | Dónde | Cómo es |
|---|---|---|
| La Yoli | Avinguda del Port (Teatre) | la veterana, ex-peluquera; si alguna tiene un problema, habla con ella |
| Desirée | Avinguda del Túria (Teatre) | canaria, ahorra para abrir su academia de baile |
| Valentina | Avinguda dels Tarongers (El Port) | estudia Enfermería; lo ve todo (chivatazos de la Local) |
| Nadia | Avinguda del Port (Solar de les Fonts) | rumana y más valencianista que nadie |
| Lady Brenda | Carrer de la Palla (Teatre) | ex-cupletista gaditana, «la Madrina» |

- **Charlar**: cada charla (una cada 45 s) sube su confianza (`p.noche.like`). Con 6 te hace precio (−25 %) y te cuenta
  rumores (`makeRumor` de `sim/charla.js`). Regatear la mosquea.
- **Pasar un rato** (60 € aprox.): todo **fuera de cámara**. El diálogo lleva `fx: "fundido"` y `render/fundido.js` pone
  la pantalla a negro con "UN RATO DESPUÉS..." y un texto con guasa. Efectos: el calor se queda en un 40 % y se curan los
  golpes. Si la patrulla te ve contratar, multa de 100 € al cliente (ordenanza), sube el calor y a ella no le hace gracia.
- **Tabaco**: si llevas, te lo pagan bien y les caes mejor.
- **El Richi (el chulo)**: algunas noches (65 %) se planta junto a una de ellas y le da la lata. Puedes asustarle (reputación
  10 o colores de banda), pagarle 60 € para que se largue o partirle la cara (pelea de `sim/brawl.js`; también vale con
  Espacio). Si le tumbas, +1 reputación y todas te tienen más confianza.
- **De día** siguen en `world.locals` con `off: true` (ni se dibujan ni se puede hablar con ellas). Así el cambio viaja en
  online como un campo más. Las partidas guardadas de antes las reciben solas (`ensureNocturnas`).
- **Aviso +18** (`src/menu/aviso18.js`): la primera vez, antes del menú principal, hay que confirmar la mayoría de edad
  (se recuerda en `localStorage`). En el menú queda una etiqueta "+18".

## Bares, pubs y discotecas

Datos en `src/data/ocio.js`, lógica en `src/sim/ocio.js` (locales) y `src/sim/consumo.js` (tomar cosas).

Algunos bares del mapa (y una nave del Port) pasan a ser locales de ocio, cada uno con su interior, su horario,
su rótulo de neón y su música (`assignVenues`, que llama `data/map.js`; se eligen sin azar, los más alejados del
centro de cada barrio para no pisar los bares de los contactos y curros):

| Local | Barrio | Tipo | Música | Horario |
|---|---|---|---|---|
| Pub La Gramola | Ciutat Vella | pub (billar, diana, gramola) | rock | 19:00-3:30 |
| Cocteleria Blau | L'Eixample | coctelería (piano) | lounge | 18:00-3:00 |
| Pub El Rogle | La Sèquia | pub | rumba | 19:00-3:30 |
| Sala Sabrosura | Sant Vicent | discoteca | dembow | 23:30-6:30 |
| Sala Neó | Barri del Teatre | discoteca | techno | 23:30-6:30 |
| Pub El Camerino | Barri del Teatre | pub | rock | 19:00-3:30 |
| La Nau | El Port (nave) | discoteca | bakalao | 23:30-6:30 |

- **Horario**: cerrados no se puede entrar (persiana bajada); al cerrar te sacan a la calle. Los bares de siempre no cierran.
- **Discotecas**: portero en la puerta (solo cuando abre). Entrada de 12 € con copa incluida; gratis con reputación 10 o
  con colores de banda. Ciego, fichado o con mucho calor, no entras.
- **La barra** (camareros de bares, pubs, coctelerías y discos): "Pedir algo…" (lo de la carta del local para tomártelo
  allí; cada bar tiene la suya: el Kebab, dürüm; la Orxateria, horchata con fartons; la Cafeteria, esmorzaret),
  "Algo para llevar…" (a la **bolsa**) e "Invitar a una ronda" (la gente lo celebra; +1 de reputación la primera de la
  noche en cada sitio). Si vas ciego, a veces no te sirven.
- **Dentro**: la pista (bailar; con pastillas cuenta doble; a la cuarta, +1 de reputación por noche; ciego, te caes),
  billar (5 o 15 €) y diana (3 €) contra un parroquiano (borracho fallas más), la gramola (1 €: cambia la canción del
  local para todos, `world.ocio.song`) y el piano de la coctelería (a veces cae propina). La gente baila (act `dance`)
  y la clientela de los locales compra género (`OCIO_DEMAND`: en las discos se piden pastillas).
- **Tecla C: tomarse algo** (`{ type: "consume" }`): lo de la bolsa (8 huecos, aparte de la mochila), abrir un cartón
  de tabaco de la mochila (te fumas uno y los otros 9 van a la bolsa: calman), las sustancias de la mochila (maría,
  hachís, pastillas, coca), **echarte perfume** (`perfume`: 150 s ligando mejor) y **ponerte o quitarte joyas** (`p.bling`,
  hasta 3: cadena, reloj y medallón en el muñeco; +4% al ligar y +3% al vender a compradores por pieza; si te detienen te
  las requisan). Si hay más de 5 opciones, el menú va por páginas con «Más…» (`consumirMas`).
- **Efectos** (`p.efx = { alc, t }`): el alcohol pasa por contentillo, pedo (andas haciendo eses) y ciego (más lento,
  vomitonas); a partir de 110 te desmayas (fundido a negro, te sacan del local y alguien te aligera la cartera). Café y
  energéticas: más rápido. Porros: más lento pero el calor baja antes. Coca y pastillas: subidón y luego **bajón**;
  mezclar con mucho alcohol puede acabar en un chungo. Comer cura golpes y baja el alcohol, el agua también.
  Tomarte algo de la mochila delante de la patrulla sube el calor, y muy pedo por la calle das el cante.
- **En pantalla** (`render/colocon.js`): panel "BOLSA" junto a la mochila con los efectos y su tiempo, vista 3D borrosa
  y balanceándose con el alcohol, colores que respiran con el subidón, gris con el bajón.
- **3D** (`render/ocio3d.js`): rótulo de neón, pista de baldosas que se encienden al ritmo, bola de espejos, láseres y
  luz de colores que late en las discotecas; lámpara de billar en los pubs; velitas en la coctelería. Nuevas poses:
  bailar, beber, fumar y vomitar (`three3d.js`).
- **Música** (`audio/locales.js`, toda hecha con código): techno, bakalao, dembow, rock, rumba y lounge. Dentro suena a
  tope; desde la calle, cerca de la puerta de un local abierto, se oye el bombo ahogado. En los bares, la radio bajita.
- **Online**: todo vive en el jugador (`bolsa`, `efx`, `ocio`) y en `world.ocio` (gramolas, viaja en la instantánea).
  El movimiento con eses y la velocidad también se predicen en el navegador (`net/client.js`) y el servidor acepta la
  velocidad extra del café o la coca.

## Interfaz ("neón de barrio")

La interfaz de partida sigue el estilo del menú de inicio: Bungee con degradado naranja-rosa, firmas en
Permanent Marker turquesa y paneles oscuros inclinados. Está en `src/render/hud.js` (lo llama `overlay.js`)
y ya no hay barra superior (`HUD_H = 0`): todo flota sobre el barrio.

- **Ficha** (arriba a la izquierda): nombre, dinero que cuenta hacia el valor nuevo y salta al cambiar,
  reputación y calor por tramos con la marca del cacheo (parpadea si te pueden cachear).
- **Reloj** (arriba en el centro): hora, arco del sol o la luna, día, visibilidad y patrulla.
- **En marcha** (izquierda): misión, encargo, pedidos, deudas y manta, cada uno con su barra de tiempo.
- **Mochila** (abajo a la izquierda): un hueco por unidad con su icono dibujado; sube si hay diálogo.
- **Avisos** (derecha, bajo el minimapa) y **carteles** grandes (nuevo día, cae la noche, nuevo rango).
  Salen de comparar el jugador entre fotogramas, así que funcionan igual en local y en online.
- **Diálogo**: etiqueta con el nombre, texto letra a letra y opciones 1-6 en rejilla (se iluminan con el ratón).
- Bordes de la pantalla en rojo con calor alto, y rojo/azul si la patrulla te ve.
- La pantalla de cuenta (`src/net/login.js`) usa el mismo estilo.

## Menú de pausa (P)

`src/menu/pause.js`: capa encima del juego con el mismo estilo neón. **P** la abre y la cierra (Esc también
cierra o vuelve atrás). Tiene Continuar, Opciones (volumen, sonido, vista 3D/2D, pantalla completa), Controles,
Créditos y Salir al menú (guarda y recarga la página). En local para el barrio (`main.js` deja de llamar a
`tick`); en online el barrio sigue y además sale **quién está conectado**: nombre, color de camiseta, banda
(si lleva los colores), ADMIN y barrio. Lo pide con `net.who()` → `{ t: "who" }` y el servidor contesta con
`whoList()` en `server/index.js`. Mientras está abierta se queda con el teclado.

## Estructura

```
src/
  config.js          constantes (tamaños, calor...)
  util.js            utilidades puras
  data/              SOLO datos: mapa, personajes, economía
    district.js      trazado del barrio a mano (calles, manzanas especiales, núcleo)
    mapgen.js        genera rejilla, edificios, zonas, cruces, carriles, coches y peatones
    names.js         nombres de tiendas y callejones, colores, tipos de peatón
    map.js           punto de acceso único a los datos del mapa
    barrios.js       ambiente de cada barrio (árboles, farolas, tinte, lema) y su decorado
    scenes.js        ambientación de los sitios de trapicheo (decoración y gente)
    properties.js    viviendas: tipos, portales, la casa de el boss, interiores y escondites
    ocio.js          pubs, coctelerías y discotecas: locales, carta, interiores y efectos
  sim/               la lógica del juego (sin dibujo, sin teclado)
    world.js         crea el estado "world" (todo serializable a JSON)
    actions.js       dispatch(world, playerId, acción): única entrada desde fuera
    update.js        tick(world, dt): avanza el mundo
    dialog.js        diálogos como datos (opciones = nombre de acción + ctx)
    jobs.js          encargos
    trade.js         compraventa: proveedores, clientes de calle y peristas
    deals.js         confianza, regateo, fiado y pedidos de clientes
    hustle.js        venta ambulante, mangar, la manta, pisos, colgados y aguadores
    gigs.js          curros de la calle: aparcacoches, músico, trile, timba, peleas, carreras...
    street.js        hurtos (tirones, terraza, escaparate)
    police.js        patrulla, conos de visión, cacheos, testigos y riesgo
    persecucion.js   agentes a pie, registros, persecuciones, escondites y detenciones
    jail.js          el calabozo: condenas, presos, guardias, abogado y salida por la comisaría
    stashes.js       escondites: acceso, alijo, sospecha, alquiler
    properties.js    mercado de viviendas: comprar, alquilar, vender en 24 h, cobros y guardado
    gangs.js         bandas de barrio: reputación, encargos, pertenencia y territorio
    nocturnas.js     trabajadoras de la noche: charla, el rato (fuera de cámara), recados y el chulo
    ocio.js          bares, pubs y discotecas: horario, portero, barra, pista, billar y gramola
    consumo.js       comer, beber y tomarse cosas: bolsa, alcohol, subidones y bajones
    random.js        azar con semilla guardada en world.rng
    clock.js         hora del día, luz del sol y número de día (a partir de world.time)
  render/            dibuja el mundo; solo lee "world"
    overlay.js       etiquetas sobre el mundo; llama a hud.js (común a 2D y 3D)
    hud.js           HUD "neón de barrio": ficha, reloj, misión, mochila, avisos y diálogo
    detencion.js     escena de la detención: sello, ficha policial con foto y fundido a la reja
    canvas2d.js      vista 2D plana con cámara que sigue al jugador
    three3d.js       vista 3D cenital inclinada (Three.js), montada por trozos
    mapLayer.js      dibujo de una región del mapa (2D completo o solo suelo para el 3D)
    groundChunks.js  trozos de 16×16 casillas: se crean al acercarse y se liberan al alejarse
    mapa/            minimapa redondo y mapa completo (M): plano, niebla, iconos y ruta
  input/             teclado/ratón → acciones
  menu/              pantalla de inicio, música y partida guardada
  audio/             sonido ambiente, pasos y peleas (WebAudio, sin archivos)
  main.js            bucle: entrada → acciones → tick → eventos → render
```

## Reglas de arquitectura

1. `src/sim` no toca el DOM, el canvas ni `Math.random()`.
2. El mundo solo cambia con `dispatch()` (acciones) y `tick()`.
3. El render solo lee `world`; lo que la simulación quiere mostrar va en `world.events`.
4. Las entidades se referencian por `id`; cada jugador está en `world.players[id]`.

Así, el paso a 3D es cambiar `src/render`, y el online es ejecutar `src/sim` en un servidor.

## Modo online

Un servidor (`server/`) ejecuta la misma simulación (`src/sim`) para todos: es la única autoridad.
Los navegadores solo mandan acciones y dibujan lo que reciben (`src/net/client.js`).

- Jugar online: basta con abrir `https://lacalle.onrender.com` y elegir "Crear personaje"
  (el nombre se pone ahí). La página que sirve el servidor entra sola en modo online; con
  `?local` se juega solo. En otras webs (Vite, el lanzador) el juego es local salvo con `?online`.
- Probar en tu PC (con Node instalado): `cd server`, `npm install`, `npm start` y abre
  `http://localhost:8080` en dos pestañas.
- El servidor también sirve los ficheros del juego, así que no hace falta Vite ni compilar nada.
- Cada jugador recibe solo lo que tiene cerca y solo lo que ha cambiado (`server/snapshot.js`).
  Si un render empieza a leer un campo que está en `SERVER_ONLY`, hay que quitarlo de esa lista.
- En online el mundo no se para con los diálogos (`world.online`). Si te desconectas, tu
  personaje te espera 10 minutos (el navegador guarda una ficha en `localStorage`).
- Inactivos: quien lleva 10 minutos conectado sin hacer nada (ni moverse, ni hablar, ni pulsar nada que
  llegue al servidor) sale del barrio solo, para dejar sitio. A los 9 minutos le sale el aviso
  "¿Sigues ahí?" (mensaje `idle`) y a los 10 se le echa (`kicked`) con el personaje guardado.
  No cuentan el `ping` ni el `who` automático del menú de pausa. Para probarlo rápido: `IDLE_KICK_S=90 npm start`.
- De momento la partida vive en memoria: si el servidor se reinicia o se duerme, el barrio empieza de cero.
- Alojamiento: `render.yaml` define el servicio gratuito `lacalle` en Render.
- Google y redes: el servidor añade a la portada título, descripción, Open Graph (imagen `server/public/og.png`)
  y datos estructurados, y sirve `/robots.txt`, `/sitemap.xml` y `/sobre` (página con texto sobre el juego,
  `server/public/sobre.html`). Variables opcionales en Render: `GOOGLE_SITE_VERIFICATION` (código de Search
  Console) y `SITE_URL` (si se usa un dominio propio).
- Administradores: las cuentas de la variable de entorno `ADMIN_USERS` (en Render, separadas por comas)
  tienen un panel con F9 (`src/net/admin.js`, órdenes en `server/admin.js`): dar dinero o reputación,
  quitar calor y persecución, cambiar la hora, ir junto a un jugador o personaje, ser invisible, mandar
  anuncios a todos y echar jugadores (también durante 30 min). El servidor comprueba cada orden.
- Actualizaciones: cada push a `main` en GitHub hace que Render publique la versión nueva. Al apagarse,
  el servidor viejo avisa a los jugadores (animación "El barrio se renueva", `src/net/update.js`), guarda
  a todos y, cuando el nuevo contesta con otra versión (`RENDER_GIT_COMMIT`), la página se recarga sola
  y vuelve a la partida sin pasar por el menú.
- Cuentas: para jugar online hay que crear usuario y contraseña (`src/net/login.js`, `server/accounts.js`).
  Una cuenta = un personaje; si entras con la misma cuenta desde otro sitio, la sesión anterior se cierra.
  Se limitan las cuentas nuevas por conexión (3 al día) y los intentos de entrar.
  El progreso del personaje se guarda en la cuenta (al salir y cada minuto).
  Con `DATABASE_URL` (Postgres, p. ej. Neon gratis) se guarda en la base de datos; sin ella, en
  `server/data/cuentas.json`, que en Render gratis se borra cuando el servidor se duerme.
