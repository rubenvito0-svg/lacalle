/* =====================================================================
   ECONOMÍA — mercancías, quién vende y quién compra (solo datos).
   ===================================================================== */

// Mercancías. size = sitio que ocupa en la mochila o el escondite;
// buy/sell = precio base de compra al proveedor / de venta en la calle;
// heat = calor que da cada venta; sev = gravedad si te lo encuentran
// (sube la multa al requisarlo).
export const ITEMS = {
  maria:     { name: "María",     unit: "la bolsita",  color: "#8fcf6a", size: 1, buy: 12, sell: 22, heat: 0.5, sev: 1,   kind: "droga" },
  hachis:    { name: "Hachís",    unit: "la china",    color: "#b8915a", size: 1, buy: 10, sell: 18, heat: 0.5, sev: 1,   kind: "droga" },
  pastillas: { name: "Pastillas", unit: "la pastilla", color: "#e39ad6", size: 1, buy: 18, sell: 34, heat: 0.7, sev: 2,   kind: "droga" },
  coca:      { name: "Coca",      unit: "el gramo",    color: "#f2f2f2", size: 1, buy: 42, sell: 72, heat: 0.9, sev: 3.5, kind: "droga" },
  tabaco:    { name: "Tabaco",    unit: "el cartón",   color: "#d9a05a", size: 2, buy: 14, sell: 24, heat: 0.2, sev: 0.5, kind: "contrabando" },
  movil:     { name: "Móviles",   unit: "el móvil",    color: "#6fb4ff", size: 1, buy: 0,  sell: 20, heat: 0.4, sev: 1,   kind: "robado" },
  joyas:     { name: "Joyas",     unit: "la pieza",    color: "#ffd34d", size: 1, buy: 0,  sell: 32, heat: 0.3, sev: 1.5, kind: "robado" },
  perfume:   { name: "Perfumes",  unit: "el frasco",   color: "#d6a8ff", size: 1, buy: 12,  sell: 26, heat: 0.3, sev: 0.8, kind: "robado" },
  chatarra:  { name: "Chatarra",  unit: "el saco",     color: "#9a8a78", size: 2, buy: 0,  sell: 9,  heat: 0,   sev: 0,   kind: "chatarra" },
  cobre:     { name: "Cobre",     unit: "el rollo",    color: "#d9844a", size: 1, buy: 0,  sell: 26, heat: 0.4, sev: 1,   kind: "robado" },
  portatil:  { name: "Portátiles", unit: "el portátil", color: "#a9b6c0", size: 2, buy: 48, sell: 90, heat: 0.5, sev: 2,   kind: "robado" },
};

// Proveedores: qué venden (multiplicador sobre el precio base), reputación
// mínima para tratar contigo y si a veces te la juegan.
export const SELLERS = {
  rata: { sells: { maria: 1, hachis: 1 }, scam: 0.08 },
  dani: { sells: { pastillas: 1 } },
  nano: { sells: { coca: 1 }, rep: 8,
          locked: "No sé de qué me hablas. Yo solo estoy aquí tomando el aire. (Aún no confían en ti.)" },
  mari: { sells: { tabaco: 1 } },
  // por los barrios
  bruno:   { sells: { coca: 1.12, pastillas: 1.1 }, rep: 6,
             locked: "¿Y tú quién eres? Aquí no se vende nada a desconocidos. (Aún no confían en ti.)" },
  paqui:   { sells: { tabaco: 0.9, perfume: 1 } },
  lucas:   { sells: { maria: 0.9, hachis: 0.9, pastillas: 1.05 }, scam: 0.05 },
  tomas:   { sells: { maria: 0.85 }, rep: 2,
             locked: "Lo mío es para los amigos. Tú todavía no lo eres. (Aún no confían en ti.)" },
  gallego: { sells: { tabaco: 0.7, perfume: 0.8, portatil: 1 }, rep: 4,
             locked: "Aquí solo se descargan cajas. Venga, circula. (Aún no confían en ti.)" },
};

// Compradores. wants = qué compran y cuánto pagan (multiplicador sobre el precio base).
// Clientes de calle: compran de uno en uno, se "sirven" (stock) y vuelven a querer
// pasado "restock" s; hay riesgo de que sea un secreta según la zona.
// Peristas (fence): se lo quedan todo de golpe, sin ese riesgo, pero pagan menos.
export const BUYERS = {
  toni:   { wants: { maria: 1.2, hachis: 1.15, pastillas: 1.1 }, stock: 2, restock: 45 },
  sento:  { wants: { maria: 1.0, hachis: 1.0, coca: 0.95 },      stock: 3, restock: 45 },
  alba:   { wants: { maria: 1.15, pastillas: 1.15 },             stock: 3, restock: 60 },
  quique: { wants: { pastillas: 1.3, coca: 1.3 },                stock: 2, restock: 70 },
  pili:   { wants: { tabaco: 1.1, hachis: 1.05, perfume: 1.1 },  stock: 3, restock: 50 },
  vicent: { wants: { tabaco: 1.0 },                              stock: 5, restock: 60 },
  rata:   { wants: { movil: 0.65, portatil: 0.6 }, fence: true },
  edu:    { wants: { movil: 1.0, portatil: 1.0 },  fence: true },
  rafa:   { wants: { joyas: 1.0 },  fence: true },
  mari:   { wants: { perfume: 0.8 }, fence: true },
  // clientes de los barrios
  carla:  { wants: { coca: 1.35, pastillas: 1.25, perfume: 1.15 }, stock: 2, restock: 70 },
  oscar:  { wants: { tabaco: 1.15, maria: 1.1 },                  stock: 3, restock: 60 },
  yeray:  { wants: { maria: 1.15, hachis: 1.15, pastillas: 1.1 }, stock: 3, restock: 50 },
  moncho: { wants: { coca: 1.25, tabaco: 1.1, pastillas: 1.1 },   stock: 2, restock: 60 },
  rober:  { wants: { hachis: 1.1, coca: 1.15, maria: 1.05 },      stock: 3, restock: 55 },
  sergi:  { wants: { maria: 1.2, hachis: 1.2, pastillas: 1.15 },  stock: 3, restock: 50 },
  mamen:  { wants: { tabaco: 1.15, perfume: 1.3 },                stock: 3, restock: 60 },
  paco:   { wants: { pastillas: 1.25, coca: 1.2, tabaco: 1.05 },  stock: 3, restock: 65 },
  juanma: { wants: { hachis: 1.1, maria: 1.05, tabaco: 1.1 },     stock: 4, restock: 55 },
  // peristas de los barrios
  ferran: { wants: { portatil: 1.15, joyas: 1.05, movil: 0.9 }, fence: true },
  hassan: { wants: { movil: 1.0, portatil: 0.95, joyas: 0.8 },  fence: true },
  chimo:  { wants: { portatil: 0.8, movil: 0.8, joyas: 0.85, perfume: 0.7, chatarra: 1.2, cobre: 1.1 }, fence: true },
};

// Al tratar con alguien te puede soltar dónde encontrar a otro contacto
export const TIPS = {
  rata:   [["lucas", "En el Solar del Teatre manda un tal Lucas. Más barato que yo, dicen. Mentira, claro."],
           ["alba", "Los estudiantes de la Plaça Redona siempre andan buscando. Pregunta por la Alba."],
           ["mari", "Tabaco barato lo tiene la Mari, la del bazar. Bajo el mostrador, claro."]],
  toni:   [["dani", "Si te piden pastillas, Dani se pone detrás del mercado."],
           ["yeray", "En Sant Vicent, por los carrerons, el Yeray siempre anda buscando."],
           ["sergi", "Los del skate del Jardí de la Sèquia fuman como chimeneas. Pregunta por Sergi."]],
  sento:  [["quique", "En la avenida, de noche, el Quique paga lo que sea por fiesta."],
           ["pili", "La Pili, la del carreró, siempre quiere tabaco y algo de costo."],
           ["moncho", "El Moncho se pasa el día en las apuestas del Teatre. Cuando gana, invita; cuando pierde, compra."]],
  quique: [["nano", "Lo bueno de verdad lo mueve el Nano, en el solar de les Fonts. Pero no habla con cualquiera."],
           ["bruno", "En L'Eixample hay uno, Bruno, que se lo vende a los de corbata. Muy finolis."]],
  bruno:  [["carla", "Una clienta mía, Carla, trabaja en una oficina de por aquí. Siempre quiere más de lo que le doy."],
           ["oscar", "Óscar, el portero de la finca de al lado, compra tabaco y algo de verde."]],
  dani:   [["tomas", "Tomàs, el del Jardí de la Sèquia, cultiva su propia maría. Buena y barata."]],
  tomas:  [["mamen", "La Mamen, la de la bugaderia, fuma más que yo. Y se perfuma más todavía."]],
  lucas:  [["rober", "El Rober, en la puerta de un bar del Teatre, siempre quiere algo para la noche."],
           ["chimo", "Si robas cacharros, el Chimo, al fondo del solar, compra de todo. Paga una miseria."]],
  yeray:  [["paqui", "En el mercado, la Paqui vende tabaco y colonias a precio de risa."]],
  edu:    [["hassan", "Mi primo Hassan tiene otro locutorio en Sant Vicent. También compra."]],
  nano:   [["gallego", "Lo que llega por el puerto lo saca el Gallego de una nave. Dile que vas de mi parte."],
           ["paco", "Los camioneros del Port no duermen. Paco paga bien por pastillas."]],
  gallego:[["juanma", "Juanma, el estibador, compra algo para el cuerpo al acabar el turno."]],
  rafa:   [["edu", "Los móviles y los portátiles llévaselos a Edu, el del locutorio. Te los paga mejor que el del solar."],
           ["mari", "¿Perfumes? Eso no es oro. La Mari, la del bazar, te los coge."],
           ["ferran", "Los portátiles, al Sr. Ferran, en una gestoría de L'Eixample. Paga como un señor."]],
  mari:   [["vicent", "Vicent, el del bar de la plaça de l'Església, me compra cartones. Dile que vas de mi parte."]],
};

// Todos los que comercian (para iconos, mapa y testigos)
export const TRADERS = new Set([...Object.keys(SELLERS), ...Object.keys(BUYERS)]);
// Contactos que ya conoces al empezar (los del núcleo)
export const START_KNOWN = ["rata", "toni", "sento", "rafa"];

/* =====================================================================
   BUSCARSE LA VIDA: más formas de conseguir y de colocar la mercancía
   ===================================================================== */

// Venta ambulante: lo que quiere la gente "parada" del barrio según su rol (names.js)
// y cuánto paga (multiplicador sobre el precio de venta). accept = probabilidad de
// que diga que sí; snitch = probabilidad de que, si dice que no, llame a la Local
// (sube el calor). Los roles que no salen aquí no compran nada (críos, jubilados...).
export const STREET_DEMAND = {
  terraza:  { wants: { tabaco: 0.85, perfume: 0.8, movil: 0.6, maria: 0.9 },            accept: 0.45, snitch: 0.10 },
  fumador:  { wants: { tabaco: 0.9, hachis: 0.9, maria: 0.85 },                        accept: 0.55, snitch: 0.05 },
  parada:   { wants: { movil: 0.6, perfume: 0.75, tabaco: 0.8 },                       accept: 0.35, snitch: 0.10 },
  chavales: { wants: { maria: 1.0, hachis: 1.0, pastillas: 0.9, movil: 0.55 },         accept: 0.65, snitch: 0.00 },
  musico:   { wants: { maria: 0.95, hachis: 0.95 },                                    accept: 0.6,  snitch: 0.00 },
  mecanico: { wants: { tabaco: 0.9, hachis: 0.9, portatil: 0.55 },                     accept: 0.45, snitch: 0.05 },
  barrendero:{ wants: { tabaco: 0.9 },                                                 accept: 0.5,  snitch: 0.05 },
  perro:    { wants: { perfume: 0.7, movil: 0.55 },                                    accept: 0.25, snitch: 0.15 },
  banco:    { wants: { tabaco: 0.75 },                                                 accept: 0.2,  snitch: 0.35 },
  // dentro de los locales
  camarero: { wants: { tabaco: 0.9, coca: 0.95, perfume: 0.8 },                        accept: 0.4,  snitch: 0.10 },
  cliente:  { wants: { perfume: 0.75, tabaco: 0.8, movil: 0.6 },                       accept: 0.35, snitch: 0.15 },
  jugador:  { wants: { coca: 1.0, tabaco: 0.9, movil: 0.7, joyas: 0.6 },               accept: 0.55, snitch: 0.00 },
  operario: { wants: { tabaco: 0.9, hachis: 0.9, portatil: 0.6 },                      accept: 0.45, snitch: 0.05 },
  mecanicoIn:{ wants: { tabaco: 0.9, hachis: 0.9 },                                    accept: 0.5,  snitch: 0.05 },
  vecino:   { wants: { tabaco: 0.8, perfume: 0.7 },                                    accept: 0.25, snitch: 0.2 },
  // gente de los sitios de trapicheo
  colgado:  { wants: { coca: 0.85, pastillas: 0.9, maria: 0.85, hachis: 0.85 },        accept: 0.7,  snitch: 0.00 },
  aguador:  { wants: { maria: 0.9, hachis: 0.9, tabaco: 0.85 },                        accept: 0.4,  snitch: 0.00 },
};
// Peatones por la calle: van con prisa y desconfían más
export const WALKER_DEMAND = { wants: { tabaco: 0.8, perfume: 0.7, movil: 0.55, maria: 0.85, hachis: 0.85 }, accept: 0.25, snitch: 0.15 };
// Lo que un colgado te vende "encontrado" (multiplicador sobre el precio de venta) y cada cuánto tiene algo
export const COLGADO_GOODS = { movil: 0.45, joyas: 0.5, perfume: 0.4, portatil: 0.5 };
export const COLGADO_RESTOCK = [90, 150];
// Los aguadores avisan si se acerca la patrulla (distancia en px y enfriamiento en s)
export const LOOKOUT = { range: 260, cd: 18 };
export const STREET_SALE_CD = [70, 110];   // tras ofrecerle algo, cuánto tarda en querer hablar de nuevo (s)

// Mangar en tiendas, según el tipo de local (data/interiors.js).
// loot: [mercancía, mínimo, máximo] (se elige una al azar); base: probabilidad base;
// cd: segundos que tarda el local en "olvidarte" tras intentarlo.
export const SHOPLIFT = {
  estanc:     { loot: [["tabaco", 1, 2]],                     base: 0.55, cd: [60, 90], what: "cartones de tabaco detrás del mostrador" },
  super:      { loot: [["perfume", 1, 2], ["tabaco", 1, 1]],  base: 0.6,  cd: [50, 80], what: "colonias y cartones en la caja" },
  bazar:      { loot: [["movil", 1, 1], ["perfume", 1, 2]],   base: 0.6,  cd: [50, 80], what: "móviles de saldo y perfumes en las estanterías" },
  locutorio:  { loot: [["movil", 1, 2]],                      base: 0.5,  cd: [60, 90], what: "móviles en reparación encima del mostrador" },
  farmacia:   { loot: [["perfume", 1, 2]],                    base: 0.5,  cd: [60, 90], what: "perfumes caros en la vitrina" },
  perruqueria:{ loot: [["perfume", 1, 1], ["movil", 1, 1]],   base: 0.6,  cd: [50, 80], what: "el móvil de una clienta y frascos de colonia" },
  tienda:     { loot: [["perfume", 1, 1], ["joyas", 1, 1]],   base: 0.55, cd: [50, 80], what: "bisutería y colonias junto a la caja" },
  oficina:    { loot: [["portatil", 1, 1]],                   base: 0.4,  cd: [80, 120], what: "un portátil en una mesa sin nadie" },
  apuestas:   { loot: [["movil", 1, 1]],                      base: 0.55, cd: [60, 90], what: "un móvil cargando junto a las máquinas" },
};

// Trato con los contactos: regateo, clientela fiel, fiado y pedidos
export const DEALS = {
  haggle: { gain: 0.25, base: 0.45, perRep: 0.01, perLoyal: 0.05, cd: 90, angry: 45, window: 40 },
  loyalty: { perLevel: 3, maxLevel: 5, priceBonus: 0.04, riskCut: 0.2 },   // cada 3 tratos sube un nivel
  credit: { rep: 4, markup: 1.3, time: 150, maxUnits: 3, penaltyRep: 3 },
  orders: { every: [55, 90], max: 2, minLoyal: 1, qty: [2, 4], premium: 1.4, time: [120, 170] },
};

// Tanda 2: producir, cortar, comprar por lotes, la manta y la hora del día
export const CRAFT = {
  grow: { seed: 15, time: 240, yield: [4, 6], smell: 0.08 },   // plantar maría en un escondite grande
  cut:  { from: 2, to: 3, complain: 0.4 },                     // cortar coca: rinde más, pero hay quejas
};
// Lotes al por mayor (por proveedor): mercancía, unidades, descuento y reputación necesaria
export const BULK = {
  nano:    { item: "coca",     qty: 5, mult: 0.75, rep: 10 },
  gallego: { item: "perfume",  qty: 5, mult: 0.7,  rep: 6 },
  lucas:   { item: "maria",    qty: 5, mult: 0.8,  rep: 4 },
  paqui:   { item: "tabaco",   qty: 3, mult: 0.8,  rep: 2 },
};
// Puesto de manta: qué se vende, a cuánto (× precio de venta) y cada cuánto pasa un comprador (s)
export const MANTA = { wants: { tabaco: 0.85, perfume: 0.9, movil: 0.75, joyas: 0.7 }, every: [6, 12], range: 70, heat: 0.25 };
// Hora del día: un día dura DAY_LENGTH s y la partida empieza a START_HOUR.
// De noche la droga se paga más; de día, el resto.
export const DAY_LENGTH = 600, START_HOUR = 17;
export const isNight = h => h >= 22 || h < 6;
export const TIME_DEMAND = { night: { droga: 1.2, contrabando: 0.95, robado: 0.95 }, day: { droga: 0.95, contrabando: 1.05, robado: 1.05 } };
