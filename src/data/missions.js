/* =====================================================================
   MISIONES DE INTRODUCCIÓN — solo datos.
   Al empezar partida nueva, la Iaia Reme (y algún conocido del barrio) te
   enseña a buscarte la vida. La lógica está en sim/missions.js.

   Cada misión:
     id, title, giver (id del NPC que la da), intro (lo que te dice al empezar),
     give (dinero que te adelanta al empezar), steps, reward { money, rep }, outro.
   Cada paso:
     text    → lo que sale en el indicador de objetivo
     hint    → una pista más larga (la repite la Reme si le hablas)
     goal    → cuándo se cumple:
       { type: "moved", tiles }            andar esa distancia desde donde empezaste
       { type: "talk", npc }               hablar con ese NPC (dice "say")
       { type: "ui", what: "map" }         abrir el mapa con M
       { type: "act", acts, need? }        elegir una de esas opciones de diálogo;
                                           need: "items+" (ganas mercancía), "money+" (ganas dinero),
                                           "less" (dejas dinero o mercancía)
       { type: "punch" }                   pegar con Espacio (aunque sea al aire)
       { type: "inside" }                  meterte en un portal o un local
       { type: "night", from }             que sea de noche (desde la hora "from")
       { type: "use", kind, use? }         usar algo de ese tipo (p. ej. un cartel de SE VENDE)
     target  → a quién o qué marca el mapa ("npc:<id>", "stash:<id>" o "sign" = el SE VENDE más cercano)
     say     → (talk) lo que dice el NPC; then: true → luego sigue la conversación normal con él;
               gift → te da una unidad de esa mercancía (si te cabe en la mochila)
   ===================================================================== */

export const MENTOR = "reme";

export const MENTOR_LINES = [
  "Tú hazme caso a mí, que yo pasaba tabaco de Gibraltar cuando tu madre aún iba en pañales.",
  "Xe, qué calor. Ni el abanico da abasto, nano.",
  "Si ves a la Local, tú tranquilito, que el que corre es el que tiene algo que esconder.",
  "Aquí en la plaza me entero de todo. De TODO, ¿eh? Así que pórtate.",
  "Una horchata y una partida de cinquillo: eso es vida. Lo demás, bacores.",
];

export const MISSIONS = [
  {
    id: "benvingut", title: "Benvingut al barri", giver: "reme",
    intro: "¡Ehhh, tú! ¡Nano! Sí, tú, el de la cara de perdido. Ven p'acá, que no muerdo... bueno, solo los martes. " +
           "Soy la Reme, la Iaia Reme pa' los amigos. Mueve el esqueleto (WASD o las flechas) y ven a hablar conmigo.",
    steps: [
      { text: "Camina un poco (WASD o flechas)", hint: "Con WASD o las flechas te mueves. Venga, que no tengo todo el día.",
        goal: { type: "moved", tiles: 1.5 } },
      { text: "Habla con la Iaia Reme (acércate y pulsa E)", hint: "Acércate a mí y pulsa E, o haz clic encima. Así se habla con la gente.",
        goal: { type: "talk", npc: "reme" }, target: "npc:reme", choice: true,
        say: "Mira, nano: en este barrio o espabilas o te comen. Yo en los ochenta movía más tabaco por el Port que la Tabacalera, " +
             "y nunca me pillaron. Bueno, una vez. Pero aquel guardia acabó siendo mi segundo marido. " +
             "Si quieres, te enseño cómo va esto. ¿Qué me dices?" },
      { text: "Abre el mapa con M", hint: "Pulsa M para ver el barrio entero. Los contactos que conoces salen marcados; la estrella es adonde tienes que ir.",
        goal: { type: "ui", what: "map" } },
      // primer encargo, aquí mismo: el abanico de la Tía Carmen (está en el banco de la plaza, a cuatro pasos)
      { text: "Primer encargo: llévale el abanico a la Tía Carmen", hint: "La Tía Carmen está en el banco de la plaza, al lado de la fuente. Se dejó el abanico en mi silla. Sigue la estrella.",
        goal: { type: "talk", npc: "carmen" }, target: "npc:carmen",
        say: "¡Mi abanico! ¿Te lo ha dado la Reme? Ay, esa mujer... Me lo quitó pa' darse aire y luego dice que me lo dejé yo. " +
             "Gracias, cariño. Toma, pa' una orxata, que la de la plaza es de la bona. Y mira a los críos del campito: si les metes un gol, te hacen la ola." },
    ],
    reward: { money: 8 },
    outro: "¿Has visto? El barrio es grande, pero las calles son siempre las mismas. La estrella del mapa te dice adónde ir. " +
           "Y ya has hecho tu primer encargo: así se empieza. Toma, ocho euritos pa' un café y una orxata. No te los gastes en tonterías... o sí, que es tu vida.",
  },
  {
    id: "pellizco", title: "El primer pellizco", giver: "reme", give: 10,
    intro: "Con veinte euros no vas a ninguna parte, así que te adelanto diez. Ve al solar a ver al Rata. " +
           "Es un poco paranoico, pero tiene género barato. Cómprale algo y no le mires mucho a los ojos, que se pone nervioso.",
    steps: [
      { text: "Busca al Rata en el solar", hint: "El Rata está en el solar, al sur de la plaza. Mira la estrella del mapa (M).",
        goal: { type: "talk", npc: "rata" }, target: "npc:rata", then: true,
        say: "¿Quién te manda? ¿La Reme? ...Vale, vale. Esa señora me da más miedo que la Local. " +
             "Mira lo que tengo, pero rapidito, que aquí no ha pasado nadie." },
      { text: "Cómprale algo al Rata", hint: "Habla con el Rata (E) y elige qué comprar. El número de la opción también vale (1-4).",
        goal: { type: "act", acts: ["buyItem", "buyBulk"], need: "items+" }, target: "npc:rata" },
    ],
    reward: { rep: 1 },
    outro: "¡Ya tienes mercancía! Mira la mochila arriba: tiene sitio limitado, así que no te emociones. " +
           "Ahora toca sacarle beneficio.",
  },
  {
    id: "colocar", title: "A colocar el género", giver: "reme",
    intro: "Lo que se compra barato se vende caro, que eso no lo inventé yo, pero casi. " +
           "En el banco de la plaza está el Toni: habla bajito y paga bien. Los que llevan un € verde encima te compran algo de lo que llevas.",
    steps: [
      { text: "Vende algo (el Toni, en la plaza, te lo compra)", hint: "Busca a alguien con un € verde encima y véndele. El Toni está en el banco de la plaza. También puedes ofrecérselo a la gente parada por la calle.",
        goal: { type: "act", acts: ["sellItem", "offerGoods", "deliverOrder"], need: "money+" }, target: "npc:toni" },
    ],
    reward: { money: 10 },
    outro: "¡Mira qué bien! Tu primer negocio. Ojo, que vender en la calle da calor: la barra de arriba. " +
           "Cuanto más llena, más se fija la Local en ti. Toma diez euros de propina, que hoy estoy espléndida.",
  },
  {
    id: "regateo", title: "Regatear es un arte", giver: "rafa",
    intro: "Ve al Compro Oro a ver a Rafa. Ese hombre le regatearía la hora al reloj de la catedral. Que te enseñe.",
    steps: [
      { text: "Ve a ver a Rafa al Compro Oro", hint: "Rafa está dentro del Compro Oro, en el cruce. Entra por la puerta y habla con él.",
        goal: { type: "talk", npc: "rafa" }, target: "npc:rafa", then: true, gift: "joyas",
        say: "¡Hombre! Un amigo de la Reme es amigo mío... a medias. Te cuento el secreto, gratis, que hoy estoy tonto: " +
             "el primer precio es pa' los guiris. Siempre pide más cuando vendes y menos cuando compras. " +
             "Pero con cabeza, ¿eh? Si te pasas de listo, la gente se mosquea y no te vuelve a hablar en un rato. " +
             "Mira, toma esta cadenita de mi cuñado. Véndemela otra vez, pero regateando, a ver qué tal se te da." },
      { text: "Regatea con alguien (opción Regatear)", hint: "Véndele a Rafa la cadenita y elige \"Regatear\" (vale con cualquier contacto al comprar o vender). Puede salir bien... o mosquearle.",
        goal: { type: "act", acts: ["haggle"] } },
    ],
    reward: { money: 10 },
    outro: "Eso es, nano: el que no llora no mama. Y el que llora demasiado se queda sin teta. Equilibrio.",
  },
  {
    id: "dedos", title: "Dedos de seda", giver: "reme",
    intro: "Ahora una de la vieja escuela. En los estancos, súpers, bazares, farmacias y locutorios, " +
           "habla con quien atiende y distráele mientras te llevas algo. No te pases de valiente: si te pillan, calor y a correr.",
    steps: [
      { text: "Manga algo en una tienda (habla con el dependiente)", hint: "Entra en una tienda (estanco, súper, bazar, farmacia...) y habla con quien atiende: tendrás la opción de distraerle.",
        goal: { type: "act", acts: ["shoplift"] } },
    ],
    reward: { rep: 1 },
    outro: "¡Ay, qué arte! Bueno, salga como salga, ya sabes cómo va. Las tiendas donde mangas te vigilan un rato, " +
           "así que no vuelvas a la misma enseguida, que no son tontos.",
  },
  {
    id: "escondite", title: "Un sitio pa' guardar", giver: "nacho",
    intro: "Lo que llevas encima te lo pueden quitar en un cacheo. Habla con Nacho, el del Taller Moto: él te explica lo de los escondites.",
    steps: [
      { text: "Habla con Nacho en el Taller Moto", hint: "Nacho está en el Taller Moto, al suroeste de la plaza.",
        goal: { type: "talk", npc: "nacho" }, target: "npc:nacho",
        say: "La Reme, ¿eh? Esa mujer me arregló la moto con una horquilla del pelo. Escucha: no lleves todo encima. " +
             "Tienes el contenedor del solar, gratis pero ahí rebuscan los yonquis. O mi trastero, al fondo del taller: " +
             "20 euros y nadie pregunta. Si te cachean, lo que esté escondido no te lo quitan." },
      { text: "Guarda dinero o mercancía en un escondite", hint: "El contenedor del solar es gratis; el trastero de Nacho cuesta 20 €. Úsalo con E y deja algo.",
        goal: { type: "act", acts: ["stashGoods", "stashMoney"], need: "less" }, target: "stash:contenedor" },
    ],
    reward: { money: 10 },
    outro: "Buen chaval. Acuérdate: cuanto más usas un escondite, más sospecha. Si la sospecha sube, alguien lo encuentra.",
  },
  {
    id: "calor", title: "El calor y la Local", giver: "reme",
    intro: "Escucha bien, que esto es lo más importante. La barra de calor de arriba: si pasa la rayita y la patrulla te ve, " +
           "te cachean y te quitan lo que lleves. Arriba a la derecha ves si la patrulla anda cerca. " +
           "El truco: métete en un portal o en un bar. Dentro, la patrulla no te ve y el calor baja tranquilamente.",
    steps: [
      { text: "Métete en un portal o un local", hint: "Acércate a cualquier puerta y pulsa E. Dentro la patrulla no te ve.",
        goal: { type: "inside" } },
    ],
    reward: { money: 5 },
    outro: "Eso. Y si llevas calor, no te metas en un portal con la patrulla mirando, que eso canta más que un fallero en la mascletà.",
  },
  {
    id: "punos", title: "Mano dura", giver: "kiko",
    intro: "En la calle, a veces la cosa se calienta. El Kiko, el de la esquina de la plaza, hizo kickboxing en el polideportivo. Que te dé una lección.",
    steps: [
      { text: "Habla con Kiko en la esquina de la plaza", hint: "Kiko está en la esquina este de la plaza.",
        goal: { type: "talk", npc: "kiko" }, target: "npc:kiko",
        say: "¿La Reme te manda? Esa mujer me pegó con la zapatilla en 2009 y aún me duele. A ver: con Espacio pegas al que tengas delante. " +
             "Pero ojo: si le pegas a alguien que no se defiende eres un abusón y pierdes reputación. " +
             "Si ganas una pelea justa, la ganas. Y si la Local lo ve, al calabozo. Venga, enséñame ese puño. Al aire, ¿eh? ¡No a mí!" },
      { text: "Lanza un puñetazo al aire (Espacio)", hint: "Pulsa Espacio. Mejor sin nadie delante, que no queremos líos.",
        goal: { type: "punch" } },
    ],
    reward: { rep: 1 },
    outro: "¡Fiuuu! Con ese gancho asustas hasta a las palomas de la plaza. Pero acuérdate: la mejor pelea es la que no se tiene.",
  },
  {
    id: "nit", title: "Quan cau la nit", giver: "reme",
    intro: "El barrio de día y de noche son dos barrios distintos. De noche la droga se paga más, en los pisos hay gente " +
           "y la patrulla ve menos lejos. Ve haciendo tus cosas y espera a que caiga la noche (mira la hora arriba).",
    steps: [
      { text: "Espera a que se haga de noche (21:00)", hint: "Un día entero dura diez minutos. Mientras, sigue buscándote la vida.",
        goal: { type: "night", from: 21 } },
    ],
    reward: { money: 10 },
    outro: "Mira qué bonito, las farolas encendidas. Ahora es cuando sale la fiesta. Y los problemas. Los dos de la mano, como siempre.",
  },
  {
    id: "sostre", title: "Un sostre propi", giver: "reme",
    intro: "Última lección, nano. Aquí todo el mundo quiere lo mismo: un piso propio. Por el barrio verás carteles verdes de SE VENDE. " +
           "Ve a mirar uno, aunque solo sea pa' soñar. Del pisucho al ático con jacuzzi, todo se puede.",
    steps: [
      { text: "Mira un cartel de SE VENDE (pulsa E)", hint: "Los carteles verdes de SE VENDE están en las aceras, junto a los portales. En el mapa salen como casitas.",
        goal: { type: "use", kind: "home", use: "sign" }, target: "sign" },
    ],
    reward: { money: 50, rep: 2 },
    outro: "¡Ya está, nano! Ya sabes moverte por el barri. Ahora es cosa tuya: Lola, la del kiosco, siempre tiene recados, " +
           "y los contactos te irán hablando de otros. Toma cincuenta euros pa' empezar con buen pie. " +
           "Y si un día te compras el ático, me invitas a una paella. ¡Que no se te olvide!",
  },
];

// Lo que dice la Reme cuando ya has acabado las misiones o las has saltado
export const MENTOR_DONE = "¿Qué tal, nano? Ya sabes todo lo que yo sé... bueno, casi todo. Lo demás se aprende a golpes.";
export const MENTOR_SKIPPED = "¿Al final quieres que te enseñe? Venga, que yo no le digo que no a nadie.";
