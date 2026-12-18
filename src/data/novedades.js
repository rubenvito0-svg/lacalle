/* =====================================================================
   NOVEDADES — el tablón del menú de inicio (menu/novedades.js lo pinta).

   Para añadir una: pon una entrada NUEVA ARRIBA DEL TODO (la primera es
   la más reciente). Campos:
     id:     texto único y corto (sirve para saber si el jugador ya la vio)
     fecha:  "AAAA-MM-DD"
     titulo: una línea
     texto:  una o dos frases, con guasa si se puede
     pronto: true si aún no está en el juego (sale al final, como "EN CAMINO").
             Cuando se instale, quita esa línea y ponle la fecha del día.

   Es un .js (y no un .json) para que lo sirvan igual Vite, el lanzador y
   el servidor online, que solo publica .js de src/.
   ===================================================================== */
export const NOVEDADES = [
  { id: "peleas-persecucion", fecha: "2026-12-18",
    titulo: "👊 Peleas de verdad: te persiguen y la banda se defiende",
    texto: "Se acabó pegar a alguien y que se quede tieso como una estatua de la Lonja. Si se la devuelve y sales corriendo, va detrás de ti; si corres sin parar (o te metes en un local) se rinde y vuelve a su sitio. Y ojo con tocar a uno de una banda: los colegas que estén cerca salen a defenderle. Si tú también eres de esa banda, os separan." },
  { id: "no-corre-solo", fecha: "2026-12-18",
    titulo: "🏃 Arreglado: el muñeco ya no corre solo",
    texto: "A veces, después de hablar con alguien, tu personaje se quedaba andando sin tocar nada, como si llegara tarde al Mercado Central. Ya no: al hablar o escribir se suelta el teclado, y el clic derecho ya no abre el menú del navegador. Para hablar con la gente, clic izquierdo o E." },
  { id: "mapa-arreglado", fecha: "2026-12-18",
    titulo: "🗺️ Arreglado: el mapa ya no se queda pillado",
    texto: "Abrías el mapa con M y el juego se quedaba congelado sin poder cerrarlo. Culpa nuestra: a la leyenda le faltaba el icono de Transporte y se liaba. Ya está: abre, cierra y vuelve a abrir el mapa las veces que quieras. Si lo tenías abierto, recarga la página." },
  { id: "viviendas", fecha: "2026-12-18",
    titulo: "🏠 ¡El mercado de viviendas! Compra, alquila y vende entre jugadores",
    texto: "Cada portal tiene ahora varias viviendas (647 en todo el barrio) de 11 tipos: de la habitación en piso compartido al loft, el dúplex o el gran apartamento. Si la compras, es tuya y de nadie más. Alquila la tuya a otros jugadores (mientras tanto vive un inquilino bot) o vive tú de alquiler. Y si la vendes, hay 24 h para que otro jugador te la compre; si no, se la queda la inmobiliaria. En los buzones pone de quién es cada piso. Y en pleno centro, LA CASA DE EL BOSS: súper ático de 1.000.000 € a nombre de Ruxen. Ve a pedir audiencia." },
  { id: "discord", fecha: "2026-12-18",
    titulo: "El Discord del barrio, con su Pregonero",
    texto: "Ya hay Discord con rangos (de Vecino a Jefe del Barrio) y un bot, El Pregonero: escribe /online para ver quién anda por el barrio, /novedades para lo último y /idea para mandar ideas sin entrar al juego. Enlace en el menú." },
  { id: "movil", fecha: "2026-12-17",
    titulo: "El móvil",
    texto: "Tecla Q: mensajes, llamadas, contactos, GPS, banco, cámara, noticias, Rastro de segunda mano y hasta una app para ligar. Empiezas con un ladrillo; Edu y Hassan (locutorios) venden de todo, y Hassan, bajito, un prepago para los tratos y un escáner de la Local. Ojo: si te pillan con mensajes de trato, te los leen. Y ponlo en silencio cuando te escondas." },
  { id: "moverse", fecha: "2026-12-17",
    titulo: "Moverse por València",
    texto: "Valenbisi, bici, patinete y ciclomotor (tecla B), taller, gasolineras, taxis y bonos de bus. Y de noche los críos de la plaza se van a casa, que mañana hay cole. Y también revisor, carteristas, grúa, multas y controles de alcoholemia, que esto es València y no Le Mans. Con el ciclomotor, carreras de verdad en el Port." },
  { id: "inaki", fecha: "2026-12-17",
    titulo: "Iñaki y su moto azul",
    texto: "Pelo negro, chaqueta negra y un tubo de escape que despierta a medio barrio. Va dando vueltas por todas las calles: ponte delante y pitará; háblale y se para a contarte su vida." },
  { id: "aceras-ordenadas", fecha: "2026-12-17",
    titulo: "Aceras ordenadas",
    texto: "Las vallas de obra ya van a lo largo del bordillo y no cruzando la acera, las esquinas de los pasos de cebra quedan libres y nadie se sienta encima de una moto ni fuma subido a una papelera. Ayuntamiento, toma nota." },
  { id: "autobuses", fecha: "2026-12-16",
    titulo: "Autobuses que paran (y te llevan)",
    texto: "En las marquesinas de las avenidas pide el bus, súbete con 1,50 € y bájate en otro barrio. Los de línea paran en todas, abren puertas y alguno se lleva a quien esperaba." },
  { id: "plaza-viva", fecha: "2026-12-16",
    titulo: "La Plaça de la Llum, con vidilla",
    texto: "Los críos juegan al fútbol con dos mochilas de portería (chuta tú también, que el portero no es Cañizares), hay carrito de orxata, partida de dominó, músico, palomas y gente paseando. Y tu primer encargo: el abanico de la Tía Carmen." },
  { id: "semaforos", fecha: "2026-12-16",
    titulo: "Semáforos en los cruces con avenida",
    texto: "Los coches paran en rojo antes del paso de cebra. Tú cruzas cuando quieras, que para eso eres de barrio." },
  { id: "calles-anchas", fecha: "2026-12-16",
    titulo: "Calles y aceras más anchas",
    texto: "Calzadas de tres carriles de ancho, avenidas con más sitio y aceras dobles. Los edificios, igual: el barrio ha ido al gimnasio, no al cirujano." },
  { id: "bling", fecha: "2026-12-16",
    titulo: "Perfume, joyas y cartones de tabaco",
    texto: "Con la C ya puedes echarte perfume, ponerte hasta tres joyas (se ven puestas) y fumarte un cigarro del cartón. Y el menú de pausa ya no parpadea." },
  { id: "barrios", fecha: "2026-12-15",
    titulo: "Cada barrio con su rollo",
    texto: "Árboles, farolas, suelo, luz y sonido propios en cada barrio. Ya sabrás dónde estás sin mirar el mapa." },
  { id: "bares", fecha: "2026-12-15",
    titulo: "Bares, pubs y discotecas",
    texto: "Cada local con su música. Y se puede pedir: bebidas, comida y cosas que tu madre no aprobaría." },
  { id: "interiores", fecha: "2026-12-15",
    titulo: "Interiores con más nivel",
    texto: "Paredes, muebles y luces de verdad. Se acabaron las cajas de zapatos." },
  { id: "mobiliario", fecha: "2026-12-15",
    titulo: "Farolas fuera de las puertas",
    texto: "Farolas, bancos y paradas ya no tapan la entrada de los locales. El Ayuntamiento no lo habría hecho tan rápido." },
  { id: "jose-enrique", fecha: "2026-12-15",
    titulo: "Misión secreta: José Enrique",
    texto: "Un señor de la plaza ha perdido los audífonos. Si oyes «piii» por la calle, vas bien." },
  { id: "nocturnas", fecha: "2026-12-15",
    titulo: "Trabajadoras de la noche",
    texto: "De 21:30 a 5:30 en algunas esquinas del Teatre y del Port. Cada una con su carácter (y aviso +18 al entrar)." },
  { id: "pausa", fecha: "2026-12-14",
    titulo: "Menú de pausa (P)",
    texto: "Para el juego, cambia opciones y mira quién anda conectado." },
  { id: "calabozo", fecha: "2026-12-14",
    titulo: "Calabozo y detenciones",
    texto: "Si te pilla la policía hay escena de detención, ficha y noche en la celda. Llama al abogado, que para eso cobra." },
  { id: "social", fecha: "2026-12-14",
    titulo: "Charla, gestos y sobornos",
    texto: "Chatea con otros jugadores y con la gente del barrio, choca esos cinco o unta a quien haga falta." },
  { id: "bandas", fecha: "2026-12-14",
    titulo: "Bandas del barrio",
    texto: "Cada zona tiene dueños. Pisa con cuidado en territorio ajeno." },
];
