/* Hoja de ruta de La Calle: los datos.
   s: "h" hecha, "a" en marcha, "u" por hacer.
   Delante de una cosa: "*" = idea de la lista de Ruxen, "~" = a medias.
   nec: números de las fases que conviene tener antes. */
window.TEMPORADAS = [
 {id:"t1", t:"Temporada 1: el barrio", d:"Todo esto ya se puede jugar, en local y online. Hecho del 14 al 16 de diciembre de 2026."},
 {id:"t2", t:"Temporada 2: hacia la 1.0", d:"Lo que está en marcha y lo que viene, en el orden que tiene más sentido: primero lo que da vida, luego lo que agranda."},
 {id:"t3", t:"Temporada 3: después de la 1.0", d:"El horizonte. Ideas para cuando el barrio esté completo y haya gente de sobra jugando."}
];

window.FASES = [
/* ============================ TEMPORADA 1 ============================ */
{tp:"t1", s:"h", tam:"Grande", t:"El barrio", d:"El prototipo: un trozo de València que se puede pisar.",
 pq:"Sin barrio no hay juego. Aquí se puso el suelo, el reloj y la economía sobre la que va todo lo demás.",
 g:[
  ["El mapa", ["Mapa de 160 × 120 casillas, con el trazado hecho a mano","Seis barrios: Ciutat Vella, L'Eixample, La Sèquia, Sant Vicent, El Port y el Barri del Teatre","Calles, avenidas, plazas, mercado, jardín y solares","Manzanas rellenadas siempre igual, sin azar, para que online todos vean el mismo mapa","Portales, tiendas, bares y oficinas con su puerta"]],
  ["Ver el barrio", ["Vista 3D cenital por defecto","Vista 2D de respaldo (tecla V)","Arranca en 2D si no hay conexión para el 3D","Coches y peatones moviéndose por las calles"]],
  ["El reloj", ["Días de 10 minutos reales","Amanecer de 6:30 a 8:30 y anochecer de 19:30 a 21:30","Sol que cambia de altura, dirección y color","Farolas con luz de verdad por la noche","De noche la patrulla ve desde más cerca y en los pisos suele haber alguien"]],
  ["La economía", ["Nueve mercancías: maría, hachís, pastillas, coca, tabaco, móviles, joyas, perfumes y portátiles","Cada una con su sitio en la mochila, su precio y su calor","Proveedores, clientes y peristas en cada barrio","Contactos que solo aparecen cuando otro te habla de ellos","De noche la droga se paga más; de día, lo demás","Calor que sube al vender y baja con el tiempo"]]
 ]},
{tp:"t1", s:"h", tam:"Grande", t:"Buscarse la vida", d:"Mil maneras de sacarse un dinerillo.", nec:[1],
 pq:"Que siempre haya algo que hacer, tengas 5 € o 5.000.",
 g:[
  ["Comprar y vender", ["Venta ambulante a gente parada y a peatones","Regatear con clientes, peristas y proveedores","Clientela fiel que paga mejor","Pedidos por mensaje con plazo y extra","Fiado con recargo, y cobradores si no pagas","Lotes al por mayor con descuento","Puesto de manta en varias plazas"]],
  ["Producir", ["Cultivar maría en el trastero de Nacho o en el piso de Marta","Cortar la coca en un escondite (y que algún cliente lo note)","Plantas que huelen y suben la sospecha"]],
  ["Lo ajeno", ["Mangar en tiendas distrayendo a quien atiende","Cada tipo de tienda da una mercancía distinta","Reventar pisos en los portales","Timo de la estampita a jubilados y turistas"]],
  ["Curros de la calle", ["29 sitios repartidos por los seis barrios","Aparcacoches, músico callejero, limpiar parabrisas y pedir en la iglesia","Trile y timba de dados (con dados cargados si tienes fama)","Peleas clandestinas y carreras de motos por la noche","Chatarra y, de noche, cobre para el Chimo","Repartos contrarreloj"]],
  ["Ambientación", ["Sofás viejos, bidones con fuego y colchones junto a los sitios de trapicheo","Aguadores que gritan «¡Agua!» cuando viene la patrulla","Colgados que te venden barato lo que se han encontrado"]]
 ]},
{tp:"t1", s:"h", tam:"Mediana", t:"Tu casa", d:"Ya no hay meta de dinero: la meta es tener techo (o varios).", nec:[2],
 pq:"Un objetivo a largo plazo que se nota: de dormir en un colchón a tener jacuzzi.",
 g:[
  ["Comprar", ["18 casas en venta en seis categorías","Del pisucho de unos 500 € al gran apartamento de unos 50.000 €","Precio según el barrio: L'Eixample más caro, La Sèquia más barato","Las buenas piden reputación","Carteles de SE VENDE en la acera y casitas en el mapa"]],
  ["Vivir", ["Interior amueblado según la categoría, del colchón al billar","Escondite con más sitio y menos sospecha cuanto mejor es la casa","Caja fuerte desde el piso","Cultivar en casa desde el estudio","Cama: cabezadita que borra el calor y guarda la partida"]],
  ["Sacarle partido", ["Alquilarla a inquilinos por un 3 % al día","Vender al 80 % de lo pagado","Invitar a otros jugadores a casa"]]
 ]},
{tp:"t1", s:"h", tam:"Grande", t:"Online", d:"Que el barrio sea de todos a la vez.", nec:[1],
 pq:"La Calle es mejor con gente. Aquí nació el barrio compartido.",
 g:[
  ["Servidor", ["Servidor propio con todos en el mismo mapa","El servidor comprueba distancias, dinero y sitio en la mochila","Latido para quitar del barrio a quien cierra la ventana","Si el dueño de una casa desaparece, vuelve a estar en venta"]],
  ["Cuentas", ["Usuario y contraseña","Progreso guardado en tu cuenta","Cada pestaña es un jugador distinto","Volver a tu personaje desde Continuar partida"]],
  ["Que vaya fino", ["Tu movimiento es instantáneo","Los demás se mueven a velocidad constante","El servidor no te frena si los mensajes llegan a trompicones","Actualización en vivo con animación al publicar una versión nueva"]],
  ["Alrededor", ["Panel de administrador (F9, º o botón ADMIN)","Web lista para Google, con título, descripción e imagen","Página Sobre el juego","Lanzador para Windows con icono propio"]]
 ]},
{tp:"t1", s:"h", tam:"Mediana", t:"Bienvenida al barri", d:"Que entrar por primera vez enganche.", nec:[1],
 pq:"La primera media hora decide si alguien se queda.",
 g:[
  ["Menú de inicio", ["Pantalla de título con el barrio de fondo y la cámara siguiendo coches","Música drill original hecha con código","Pantalla de créditos","Firma y crédito de la música","Etiqueta +18"]],
  ["Tu personaje", ["Nombre y pinta: camiseta, piel, pelo y pantalón","Altura, complexión, peinado, barba y ojos","Los demás jugadores ven tu pinta"]],
  ["Aprender jugando", ["Tutorial animado en 7 tarjetas","10 misiones con la Iaia Reme, ex-contrabandista del Port","Rafa enseña a regatear, Nacho los escondites y Kiko a pelear","Se puede saltar y retomar hablando con la Reme","Premio final: 50 € y +2 de reputación"]],
  ["Imagen", ["Logo nuevo de La Calle","Icono para el lanzador"]]
 ]},
{tp:"t1", s:"h", tam:"Mediana", t:"Mapa y sonido", d:"Saber dónde estás y oírlo.", nec:[1],
 pq:"Un barrio se reconoce con los ojos y con los oídos.",
 g:[
  ["Mapa grande (M)", ["Plano de estilo valenciano antiguo con marco de azulejos","Rosa de los vientos, escala y nombres de calles","Zoom con la rueda y arrastrar para moverse","Clic para marcar destino y ruta por las aceras","Leyenda que se toca para ocultar tipos","Versión de noche en azul marino con ventanas encendidas"]],
  ["Minimapa", ["Redondo, con anillo de azulejo","Sol o luna dando la vuelta según la hora","Calle donde estás y distancia al destino","Parpadea en rojo y azul si la patrulla está cerca"]],
  ["Niebla", ["Solo ves lo que has pisado","Los contactos chivados salen con una «?»"]],
  ["Sonido", ["Todo el sonido hecho con código, sin grabaciones","Rumor de ciudad, coches, motos y bocinas","Gaviotas y barcos en El Port, palomas en las plazas","Campanas de Sant Roc cada hora","Persianas, petardos, tracas y pregones del mercado","Pasos según el suelo: baldosa, asfalto, tierra, madera","Dentro de un local la calle se oye ahogada"]]
 ]},
{tp:"t1", s:"h", tam:"Grande", t:"La calle muerde", d:"Peligro, territorio y consecuencias.", nec:[2],
 pq:"Sin riesgo no hay gracia. Aquí llegaron los golpes, las bandas y la Local.",
 g:[
  ["Peleas", ["La gente se cruza, se saluda y se insulta","A veces acaba a golpes y los de alrededor gritan","Espacio para pegar a quien tengas delante","Los tranquilos huyen; los de mecha corta te la devuelven","Reputación arriba si ganas una pelea justa, abajo si abusas","Si te dan una paliza pierdes parte del dinero"]],
  ["Bandas", ["Seis bandas inventadas, una por barrio, con líder y colores","Cada una con su ventaja: hurtos, parte del día, precios, puños, plantas o multas","Rivalidades y alianzas entre ellas","Reputación con cada banda","Encargos: paquetes, deudas, firmas en paredes rivales y vigilar esquinas","Unirse y subir de Novato a Mano derecha","Territorio con peajes y vendettas"]],
  ["Policía", ["Patrullas con conos de visión en neón","Registro y cacheo si vas caliente","Persecuciones con agente a pie y zeta por la calzada","Refuerzos a los 7 segundos","Escapar: 9 segundos sin que te vean","Tirar el género con G","Quedar fichado 90 segundos","Drill de persecución hecho con código"]]
 ]},
{tp:"t1", s:"h", tam:"Mediana", t:"Calabozo", d:"Si te pillan, se paga.", nec:[7],
 pq:"Que perder tenga su propia escena, y no solo un número que baja.",
 g:[
  ["La detención", ["Escena de cine con ficha policial y tu foto","Sello de DETENIDO y reja bajando","Música propia y portazo al entrar"]],
  ["La condena", ["Según el delito, lo que llevabas y si corriste","Más tiempo por cada detención anterior","Cuenta atrás en tiempo real y en horas de juego"]],
  ["Dentro", ["Tres celdas, sala común y zona de guardia","Presos que te cuentan su vida y chivan contactos","Truc a 5 € con los presos","Abogado de oficio que te quita media condena","Fregar la sala por buena conducta","Pelearse dentro suma tiempo","Salida por la puerta de la comisaría"]]
 ]},
{tp:"t1", s:"h", tam:"Grande", t:"Gente y noche", d:"Hablar, ligar, pagar y apañarse con otros.", nec:[4],
 pq:"Que la gente del barrio no sea decorado.",
 g:[
  ["Charlar", ["Cada persona recuerda cómo le caes","Frases según quién es, la hora, tu calor y tus colores","Pedir fuego o invitar a un cigarro","Preguntar por sitios y que te los marque en el mapa","Rumores y chivatazos (a 5 € si no te conoce)","Ligar, hacer favores o amenazar","Sobornar en el cacheo con 20, 50 o 120 €"]],
  ["Entre jugadores", ["Menú con T: saludar, chocar esos cinco, abrazo o peineta","Darle dinero, venderle o regalarle género","Avalarle para tu banda","Invitarle a tu casa","Ofertas con 30 segundos para aceptar","Chat de proximidad con bocadillos (Enter)","Pegar a otros jugadores y quedarte parte de su cartera"]],
  ["La noche", ["Cinco trabajadoras de la noche, todas adultas y con su historia","Aviso +18 la primera vez","Todo lo íntimo fuera de cámara, con fundido y guasa","Confianza que sube charlando: precio y rumores","El Richi, el chulo al que asustar, pagar o tumbar"]]
 ]},
{tp:"t1", s:"h", tam:"Grande", t:"De fiesta", d:"Bares, pubs y discotecas con su música.", nec:[9],
 pq:"La noche valenciana necesitaba sitios a los que ir.",
 g:[
  ["Los locales", ["Siete locales: tres pubs, una coctelería y tres discotecas","Horario de apertura y cierre","Porteros, entrada con copa y lista VIP por reputación","Rótulo de neón en la puerta"]],
  ["Dentro", ["Barra con carta propia en cada bar","Invitar a una ronda","Bailar en la pista","Billar, diana, gramola y piano","La clientela también te compra género"]],
  ["Tomarse algo (C)", ["Bolsa aparte de la mochila","Alcohol: contentillo, pedo, ciego y desmayo","Café y energéticas que aceleran","Porros que calman, subidón y bajón","Perfume para ligar mejor","Hasta tres joyas puestas que se ven en el muñeco"]],
  ["Ambiente", ["Pista que se enciende al ritmo, bola de espejos y láseres","Techno, bakalao, dembow, rock, rumba y lounge","El bombo se oye ahogado desde la calle","Poses nuevas: bailar, beber, fumar y vomitar","Misión secreta: los audífonos de José Enrique"]]
 ]},
{tp:"t1", s:"h", tam:"Mediana", t:"Cada barrio con su rollo", d:"Que sepas dónde estás sin mirar el mapa.", nec:[1],
 pq:"Seis barrios iguales no son seis barrios.",
 g:[
  ["Ambiente por barrio", ["Árboles propios: naranjos, plátanos, palmeras, ficus y jacarandas","Farolas propias con su color de luz","Suelo propio: adoquín, panot, baldosa hidráulica u hormigón","Decorado y sonido propios","Nombre y lema al cruzar de barrio"]],
  ["Interiores", ["Paredes ambientadas, muebles con detalle y lámparas","Farolas y bancos fuera de las puertas"]],
  ["Interfaz", ["Estilo «neón de barrio» en todo el juego","Ficha, reloj, mochila y avisos flotando sobre el barrio","Menú de pausa (P) con opciones y lista de conectados","*Tablón de novedades en el menú principal","*Consumir de todo, también tabaco, perfume y joyas","*Arreglado el parpadeo del menú de pausa"]]
 ]},

/* ============================ TEMPORADA 2 ============================ */
{tp:"t2", s:"h", tam:"Mediana", t:"Mejoras medianas", d:"Hecho el 16 de diciembre de 2026.", nec:[11],
 pq:"Tres cosas de tu lista que hacen el barrio más cómodo y la entrada más viva.",
 g:[
  ["Paradas de autobús", ["*Paradas que funcionan: eliges barrio, pagas 1,50 € y viajas","*Con animación del autobús llegando, frenando y abriendo puertas","Marquesina con banco y cartel de líneas (cuatro líneas de la EMT)","Gente esperando en la parada que se sube al bus","Viaje con ventanilla y letrero LED de próxima parada"]],
  ["Calles", ["*Carreteras y aceras más anchas","*Sin tocar el resto del barrio","Pasos de cebra y semáforos que encajen con el nuevo ancho","Las partidas guardadas se pasan solas al mapa nuevo"]],
  ["La zona de inicio", ["*Que se sienta más viva y entretenida","Campito de fútbol con los críos, mochilas de portería y goles que dan reputación","Carrito de orxata, partida de dominó, músico, palomas y gente paseando","Primer encargo cerca de la Reme: el abanico de la Tía Carmen"]]
 ]},
{tp:"t2", s:"h", tam:"Grande", t:"Moverse por València", d:"Hecho el 17 de diciembre de 2026 (PR 18).", nec:[12],
 pq:"Con el mapa creciendo, andar se queda corto. Y moverse da para mucho juego.",
 g:[
  ["Autobús", ["Líneas que unen los seis barrios usando las paradas nuevas","Horario y panel con minutos de espera","Billete sencillo, bono de 10 viajes y abono mensual","Colarse por la puerta de atrás","Revisor que multa a los que no pagan","Carteristas en hora punta (y tú puedes ser uno)","Autobús nocturno con menos frecuencia","Asientos: ir sentado, de pie o cederle el sitio a la iaia (+reputación)"]],
  ["Dos ruedas", ["Bici pública con estaciones y abono","Bici propia con candado (y ladrones de bicis)","Patinete eléctrico con batería","Ciclomotor de segunda mano","~Moto de verdad más adelante (de momento, ciclomotor)","Casco: sin él, multa","Taller para reparar y tunear"]],
  ["Coches y taxis", ["Taxi que te lleva del tirón por un precio","~Ser taxista como curro (pendiente)","Aparcar en doble fila y que te pongan multa","Grúa municipal y depósito","Gasolinera dentro de la ciudad"]],
  ["Reglas y riesgos", ["Multas por dirección prohibida o saltarte un semáforo","Controles de alcoholemia por la noche","Accidentes leves con chapa y pintura","Carreras de motos montado de verdad, con circuito por calles"]]
 ]},
{tp:"t2", s:"h", tam:"Grande", t:"El móvil", d:"Hecho el 17 de diciembre de 2026 (PR 20).", nec:[2,9],
 pq:"Hoy ya hay pedidos por mensaje y rumores. El móvil lo junta todo y abre la puerta a amigos, citas y negocios.",
 g:[
  ["El aparato", ["*Teléfono móvil propio, con su tecla","Modelos: del ladrillo de segunda mano al último modelo","Batería que se gasta y cargador en casa","Fundas y fondos de pantalla","Tonos y modo silencio (vital si estás escondido)","Que te lo roben, se te caiga o se moje"]],
  ["Llamadas y mensajes", ["*Hablar con otros personajes","*Clientes habituales que te piden género","Lista de contactos que crece al conocer gente","Llamar a la Reme, al abogado o a un taxi","Mensajes de amigos, ligues y bandas","Grupos de mensajes con otros jugadores","Bloquear a pesados"]],
  ["Aplicaciones", ["Mapa con GPS","Banco: saldo y transferencias entre jugadores","Cámara y galería de fotos del barrio","Noticias del barrio","Tienda de segunda mano para vender lo tuyo","App de citas (enlaza con la fase de amores)","Calendario con tus quedadas y entregas"]],
  ["Lado oscuro", ["Móvil de prepago para los tratos","Escáner de la Local: caro e ilegal","Que la policía te lo pinche si estás fichado","Borrar mensajes antes de que te cacheen","*Unas cuantas cosas más, según lo que vaya pidiendo el juego"]]
 ]},
{tp:"t2", s:"a", tam:"Grande", t:"Amigos, enemigos y amores", d:"La gran expansión que se avecina: que la gente del barrio se acuerde de ti de verdad.", nec:[14],
 pq:"Es la idea que convierte el barrio en una historia propia. Necesita el móvil para quedar y escribirse.",
 g:[
  ["Relaciones", ["Medidor de relación con cada personaje","*Amigos","*Mejores amigos","*Enemigos","*Pareja","*Ex","Conocidos, colegas y vecinos de toda la vida","Familia: primos, tíos y la madre que te llama"]],
  ["Quedar", ["*Quedar con ellos","Un café, un almuerzo o una paella","Cine, concierto o partido","Playa, paseo o el viejo cauce","Llegar tarde tiene sus consecuencias","Citas que salen bien, mal o fatal"]],
  ["Consecuencias", ["*Que todo tenga consecuencias","Los amigos te cubren delante de la Local","Los enemigos te delatan o te esperan en una esquina","Celos si ligas delante de tu pareja","Rupturas con escena incluida","Tu ex habla mal de ti por el barrio","Mejores amigos que te prestan dinero o te esconden en casa"]],
  ["Detalles", ["Regalos que gustan o no","Cumpleaños con fiesta","Compañeros de piso","Recordar fechas y favores","Amistades y parejas también entre jugadores"]]
 ]},
{tp:"t2", s:"u", tam:"Mediana", t:"Tu día a día", d:"Lo pequeño que hace que tu personaje sea tuyo.", nec:[3],
 pq:"Dar razones para volver a casa, gastar dinero y cuidar al personaje.",
 g:[
  ["Necesidades", ["Hambre, sueño y ducha, suaves y sin agobiar","Comer en casa sale más barato que fuera","Dormir poco te hace torpe","Oler mal baja lo de ligar y vender"]],
  ["Imagen", ["Tiendas de ropa por estilo: chándal, pijo, rockero, currante","Armario en casa con conjuntos guardados","Ropa que se ensucia y se rompe","Peluquería y barbería","Tatuajes, piercings y cicatrices de peleas","Gafas de sol y gorras para que no te reconozcan"]],
  ["Cuerpo", ["Gimnasio: fuerza y aguante para las peleas","Correr por el paseo para la resistencia","Salud que baja con los vicios"]],
  ["Hogar", ["Cocinar recetas sencillas","Comprar muebles y colocarlos","Decorar paredes con pósteres","Mascota: un perro o un gato","Vecinos que se quejan si haces fiesta"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"Que todo se mueva mejor", d:"Pulir cómo se ve La Calle en movimiento.", nec:[12],
 pq:"Llega a mitad de camino a propósito: con más cosas hechas se sabe qué hay que animar.",
 g:[
  ["Personajes", ["*Mejorar las animaciones en general","Andar, correr y girar con más peso","Parar en seco y resbalar al correr","Sentarse en bancos, terrazas y escalones","Apoyarse en paredes y fumar en la puerta","Gestos con las manos al hablar","Caras con expresiones: risa, enfado, miedo"]],
  ["Peleas", ["Combos de golpes","Esquivar y bloquear","Agarrar y empujar","Caídas que dependen del golpe","Se nota quién va ganando"]],
  ["Acciones", ["Animación de comprar, vender y mangar","Abrir puertas y subir escaleras","Cargar con bolsas y cajas","Esposar y meter en el zeta"]],
  ["Vehículos y mundo", ["Coches y motos con suspensión e intermitentes","Puertas que se abren al bajar","Árboles que se mueven con el viento","Ropa tendida y toldos ondeando"]]
 ]},
{tp:"t2", s:"u", tam:"Mediana", t:"El tiempo y el calendario", d:"Que no todos los días sean iguales.", nec:[1],
 pq:"Prepara el terreno para las fiestas, que necesitan días y fechas.",
 g:[
  ["Clima", ["Sol, nubes, lluvia y tormentas","Charcos que reflejan las farolas","Gota fría con calles inundadas y gente subida a los bancos","Calor de agosto: la gente busca la sombra y las terrazas","Viento de poniente que lo seca todo","Niebla en El Port de madrugada"]],
  ["Semana", ["Días de la semana con nombre","Mercado los sábados","Fútbol los domingos, con bares llenos","Lunes de resaca, viernes de fiesta","Tiendas que cierran el domingo"]],
  ["Año", ["Estaciones del año","Horario de verano e invierno","Rebajas en enero y julio","Vuelta al cole en septiembre"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"València en fiestas", d:"El calendario de la ciudad, a lo grande.", nec:[18],
 pq:"Nada dice València como sus fiestas. Es lo que hará que La Calle no se parezca a ningún otro juego.",
 g:[
  ["Fallas", ["Monumentos falleros en las plazas, cada año distintos","Casal fallero con verbena","Mascletà a las dos en la plaza grande","Petardos por todas partes (y críos tirándolos)","Despertà por la mañana","Ofrenda de flores","Buñuelos de calabaza y chocolate","La cremà, con bomberos y todo","Vender petardos ilegales como curro"]],
  ["Verano", ["Nit de Sant Joan en la playa con hogueras","Feria de Julio y batalla de flores","Conciertos en los jardines","Verbenas y tracas por los barrios"]],
  ["Resto del año", ["Semana Santa Marinera en El Port","9 d'Octubre con desfile","Halloween con disfraces","Navidad con luces, belenes y lotería","Nochevieja con uvas y fiesta en la plaza"]],
  ["Lo que cambia", ["Calles cortadas y más gente","Más clientes y más policía","Precios de fiesta en bares y pisos","Eventos especiales online para todos a la vez"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"Más barrio", d:"Rincones nuevos dentro de la ciudad.", nec:[12],
 pq:"Antes de doblar el mapa, llenar bien lo que ya hay.",
 g:[
  ["Parques", ["*Parques distintos","Jardín en el viejo cauce del río, con carril bici y pistas","Parque infantil, pipicán y petanca","Fuentes y estanques","Jardín botánico de pago"]],
  ["Callejones", ["*Callejones más anchos","*Con ambientación","Grafitis de verdad en las paredes","Tendederos de lado a lado","Gatos, cubos y escaleras de incendios"]],
  ["Zonas nuevas", ["*Más zonas variadas","Playa y paseo marítimo","Mercado con interior y puestos","Azoteas a las que subir","Huertos urbanos y solares okupados","Estación de tren","Estadio de fútbol de barrio"]],
  ["Interiores nuevos", ["Supermercado grande","Gimnasio","Farmacia y centro de salud","Iglesia que se puede visitar","Comisaría por dentro"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"Curros y negocios", d:"Pasar de buscavidas a empresario (o a tapadera).", nec:[3,14],
 pq:"Que haya un camino limpio, o casi, y que el dinero gordo necesite explicación.",
 g:[
  ["Curros legales", ["Repartidor en bici o en moto","Camarero en un bar","Paleta en una obra","Puesto en el mercado","Portero de discoteca","Taxista","Contrato, nómina y horario"]],
  ["Misiones de curro", ["*Misión del electricista: se va la luz en un portal y te toca arreglarla","Cuadro eléctrico como minijuego: encontrar el fusible y empalmar cables","Calambrazo si tocas el cable que no es (y risas del vecino)","Premio: unos euros, reputación con la comunidad y el contacto del electricista","Luego, enganchar la luz de la escalera como curro dudoso"]],
  ["Tu negocio", ["Comprar un local","Montar bar, kebab, peluquería, tienda o taller","Elegir carta, precios y decoración","Contratar a vecinos o a otros jugadores","Clientes que vuelven si los tratas bien","Competencia con el negocio de enfrente"]],
  ["Dinero negro", ["Dinero negro y dinero limpio por separado","Blanquear a través de tu negocio","Pagar en billetes grandes da cante","Testaferros"]],
  ["El Estado", ["Hacienda que pregunta de dónde sale tu dinero","Inspecciones de sanidad y de trabajo","Licencias y permisos","Multas y cierre del local"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"El Gran Casino", d:"Luces, moqueta y fichas: el sitio más elegante (y más turbio) de València.", nec:[10,21],
 pq:"Va justo detrás de los negocios porque un casino es el mejor sitio para mover dinero, y necesita la noche y el blanqueo ya montados. Ya hay timbas, peleas, carreras y casas de apuestas; esto es el salto a lo grande.",
 g:[
  ["El edificio", ["*Un gran casino muy bien hecho, en un edificio propio junto al Port","Fachada con letrero de neón gigante, alfombra roja y aparcacoches","Vestíbulo con lámparas de araña, moqueta y fuente","Dos plantas: sala de juego abajo y salones privados arriba","Terraza con vistas al mar para fumar y hacer tratos","Abre de 20:00 a 6:00 y los findes no cierra","Código de vestimenta: en chándal no entras (o sobornas al portero)","Música propia: lounge elegante y jazz con un punto de neón"]],
  ["Las mesas", ["Ruleta con apuestas a número, color y docena","Blackjack contra el crupier","Póker con otros jugadores online y con vecinos","Dados con la mesa gritando cada tirada","Bacarrá para los pijos del Club Quadrat","Mesas de distinto nivel: de 5 € a la mesa VIP sin límite"]],
  ["Las máquinas", ["Tragaperras con temas valencianos: la paella, la traca, la Albufera","Bote acumulado que comparten todos los jugadores online","Animación y sonido de premio gordo que oye toda la sala","Videopóker en la barra"]],
  ["Fichas y caja", ["Cambiar dinero por fichas en la caja","Fichas de colores según su valor, que van en la bolsa","Cobrar al salir (o perderlo todo por el camino)","Crédito del casino para los clientes fieles, y cobradores si no pagas","Límite diario de pérdidas en opciones, para jugar con cabeza"]],
  ["Los de dentro", ["Crupieres con su carácter y su guasa","Jefe de sala que te vigila si ganas demasiado","Seguridad en la puerta y por la sala","Camareros con cócteles y canapés","Clientela: jubilados con suerte, pijos, turistas y algún jefe de banda","El dueño, un personaje turbio con despacho arriba"]],
  ["Lo turbio", ["Blanquear dinero negro en la caja (con comisión)","Contar cartas en el blackjack, y que te echen si te pillan","Hacer trampas con fichas falsas","Préstamos de usureros en el baño","Partida ilegal de póker en el sótano, solo con invitación","Policía secreta investigando el casino"]],
  ["Golpe al casino", ["El gran golpe en grupo: la cámara acorazada","Planear: planos, uniformes de personal, horario de la caja","Hackear las cámaras o sobornar a un vigilante","Huida por el Port en lancha o en coche","Si sale mal, toda la Local en la puerta"]],
  ["Ser alguien en el casino", ["Tarjeta de socio con niveles: plata, oro y diamante","Salón VIP con barra libre","Trabajar en el casino: crupier, seguridad o camarero","Comprar parte del casino más adelante"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"Bandas de jugadores", d:"Que las bandas las lleve la gente.", nec:[7,14],
 pq:"Lo que más engancha online: tener a tu gente y un trozo de barrio que defender.",
 g:[
  ["Crear", ["Crear tu banda con nombre, escudo y colores","Rangos que decide el jefe","Reclutar a otros jugadores","Echar a los traidores"]],
  ["Territorio", ["Guerra por territorio esquina a esquina","Marcar con grafitis","Cobrar peaje a quien pasa","Alianzas y pactos entre bandas","Bandas de la casa que también defienden lo suyo"]],
  ["Sede", ["Sede de la banda en un local o un piso","Almacén común","Caja común con reparto"]],
  ["Golpes en grupo", ["Atraco al furgón blindado","El almacén del Port","El camión de tabaco","Planear: quién conduce, quién vigila, quién entra","Golpes que salen mal y hay que improvisar"]],
  ["Fama", ["Tabla de bandas por barrio","Historial de golpes","Recompensas por mantener el territorio"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"Policía y justicia", d:"Que delinquir tenga más capas.", nec:[8],
 pq:"Con bandas y negocios gordos, el calabozo se queda pequeño. Y con la policía investigando de verdad, ya tiene gracia poder ponerse el uniforme.",
 g:[
  ["Investigar", ["Cámaras de seguridad en tiendas y bancos","Testigos que te reconocen por tu ropa","Pruebas que se acumulan","Te pueden pillar días después","Policía secreta en las bandas"]],
  ["Juicio", ["Juicio con abogado, pruebas y testigos","Abogado bueno (y caro) o de oficio","Comprar o asustar testigos","Sentencia con multa, trabajos o prisión"]],
  ["Prisión", ["Prisión de verdad para condenas largas","Patio, comedor, gimnasio y talleres","Economía propia con tabaco como moneda","Bandas de dentro","Fugas muy difíciles","Visitas de amigos y pareja"]],
  ["Trabajar de policía", ["*Poder ser policía: el otro lado de la calle","Oposición a la Policía Local con examen y prueba física","Sin antecedentes recientes para entrar","Uniforme, placa, zeta y compañero de patrulla","Turnos de día y de noche con sueldo","Patrullar, poner multas, cachear y detener","Atender avisos: hurtos, peleas, ruido y accidentes","Online: jugadores policías contra jugadores que delinquen","Subir de rango: agente, oficial e inspector","Aceptar sobornos o hacer la vista gorda (y que te pille Asuntos Internos)","Mal visto por las bandas: en según qué barrios, mejor de paisano"]],
  ["Libertad", ["Fianza","Libertad condicional con normas","Antecedentes que se borran con el tiempo","Policías corruptos a sueldo","Policía Nacional para los delitos gordos"]]
 ]},
{tp:"t2", s:"u", tam:"Grande", t:"Las afueras", d:"La parada más gorda: el mapa al doble.", nec:[13,20],
 pq:"Va casi al final porque necesita transporte para recorrerlo y el barrio bien lleno antes de doblarlo.",
 g:[
  ["El mapa", ["*Ampliar el mapa al doble","*Crear las afueras","Carreteras de salida y una ronda","Señales y entradas de la ciudad"]],
  ["Campo", ["*Zonas más campestres","Huerta con alquerías y acequias","Naranjales","Caminos de tierra","Barracas y casas de campo en venta"]],
  ["Industria", ["Polígono industrial con naves","Desguace y chatarrería grande","Almacenes de transporte","Fiestas ilegales en naves"]],
  ["Vida en las afueras", ["Gasolinera de carretera","Bar de polígono con almuerzo","Mercadillo de los domingos","Campamentos y descampados","Nuevos contactos, curros y bandas"]]
 ]},
{tp:"t2", s:"u", tam:"Mediana", t:"Puesta a punto", d:"Lo que hace falta para llamarlo 1.0.", nec:[25],
 pq:"Antes de decir 1.0, que funcione bien para todos y en cualquier sitio.",
 g:[
  ["Rendimiento", ["Más jugadores a la vez en el servidor","Varios servidores si hace falta","Ajustes gráficos para ordenadores flojos","Tiempos de carga más cortos"]],
  ["Dónde jugar", ["Versión de escritorio","Controles táctiles para móvil y tablet","Soporte para mando"]],
  ["Para todos", ["Idiomas: castellano, valenciano e inglés","Subtítulos y textos más grandes","Opciones para daltónicos","Reasignar teclas"]],
  ["Comunidad sana", ["Anti-trampas en el servidor","Reportar jugadores","Silenciar y bloquear","Moderación del chat","Normas claras en la web"]]
 ]},

/* ============================ TEMPORADA 3 ============================ */
{tp:"t3", s:"u", tam:"Grande", t:"Barrio vivo", d:"Que la ciudad funcione aunque no la mires.",
 pq:"El paso de decorado a ciudad de verdad.",
 g:[
  ["Vecinos con rutina", ["Trabajan, comen y duermen a sus horas","Se mudan, se casan y tienen hijos","Abren y cierran sus tiendas","Se acuerdan de lo que pasó la semana pasada"]],
  ["Rumores", ["Lo que haces corre de boca en boca","Tu fama llega antes que tú a otro barrio","Leyendas del barrio sobre jugadores famosos"]],
  ["Medios", ["Periódico del barrio con los titulares de ayer","Radio local con locutor y música","Carteles de «se busca» con tu cara"]]
 ]},
{tp:"t3", s:"u", tam:"Grande", t:"La Albufera y la costa", d:"Salir de la ciudad sin salir del juego.",
 pq:"Lo más valenciano que queda por poner.",
 g:[
  ["La Albufera", ["Barcas y arrozales","Atardecer en el lago","Pesca de anguilas","Paella en la barraca","Contrabando por los canales"]],
  ["La costa", ["Pueblos de la costa con su gente","Dunas y pinada","Chiringuitos de verano","Puerto deportivo con yates"]]
 ]},
{tp:"t3", s:"u", tam:"Mediana", t:"Temporadas online", d:"Motivos para volver cada semana.",
 pq:"Que el online tenga ritmo y algo que perseguir.",
 g:[
  ["Eventos", ["Eventos semanales","Eventos por fiestas","Retos de barrio contra barrio"]],
  ["Progreso", ["Logros","Rankings por barrio y por banda","Temporadas con ropa y objetos de premio","Títulos para tu nombre"]]
 ]},
{tp:"t3", s:"u", tam:"Mediana", t:"Hecho por la gente", d:"Que la comunidad también tire del carro.",
 pq:"Cuanta más gente juega, más ideas salen.",
 g:[
  ["Crear", ["Modo foto con filtros","Editor de personaje más completo","Diseñar tus propios grafitis","Diseñar camisetas para tu banda"]],
  ["Jugar con los tuyos", ["Servidores privados para colegas","Partidas con reglas propias"]],
  ["Decidir", ["Ideas votadas por los jugadores en el tablón","Encuestas antes de cada fase","Créditos para quien aporta ideas que entran"]]
 ]}
];
