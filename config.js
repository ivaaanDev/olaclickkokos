/**
 * ============================================================
 * CONFIGURACIÓN DE KOKOS PIZZA
 * ============================================================
 * Puedes editar este archivo directamente o usar el Panel Admin
 * dentro de la app (botón "Admin" al pie de la página, PIN: 1234)
 * y luego descargar este archivo actualizado para publicarlo.
 */

window.KOKOS_DEFAULT_CONFIG = {
  version: 1,
  negocio: {
    nombre: "Kokos Pizza",
    slogan: "Recién salidas del horno hasta tu puerta",
    // IMPORTANTE: Cambia este número por tu WhatsApp real con código de país (sin + ni espacios).
    // Ejemplo México: 521 + 10 dígitos -> "5215512345678"
    whatsapp: "5210000000000",
    moneda: "$",
    direccionLocal: "Zona Centro (edita tu dirección exacta en el Panel Admin)",
    horario: "Lunes a Domingo · 1:00 PM – 10:30 PM",
    tiempoLocal: "15–20 min",
    tiempoEnvio: "30–45 min",
    // PIN para abrir el Panel Admin dentro de la app
    pinAdmin: "1234",
    // Etiquetas mostradas al cliente según la tarifa que aplique
    etiquetaDescuento: "Zona Centro / Local (Con Descuento)",
    etiquetaOriginal: "Precio Original (Sin Descuento)",
    // Coordenadas exactas del local (se usan para el mapa y detectar Zona Centro por GPS)
    // Puedes mover el pin exacto de tu local desde el Panel Admin -> Negocio y Mapa
    ubicacionLocal: {
      lat: 19.432608,
      lng: -99.133209
    },
    // Radio en kilómetros alrededor del local que cuenta automáticamente como Zona Centro (con descuento)
    radioZonaCentroKm: 2.5,
    // Radio máximo sugerido de reparto (si el cliente está más lejos se muestra un aviso de confirmación)
    radioMaximoEnvioKm: 12
  },

  /**
   * TAMAÑOS DE PIZZA Y PRECIOS DUALES
   * - precioDescuento: aplica cuando el pedido es Recoger en local, Comer en local o Envío en Zona Centro.
   * - precioOriginal: aplica en zonas fuera de Zona Centro (precio original sin descuento).
   */
  tamanos: [
    {
      id: "pizza-8",
      nombre: "Chica",
      rebanadas: 8,
      porciones: "1–2 personas",
      precioDescuento: 170,
      precioOriginal: 190,
      permiteMitad: true,
      badge: ""
    },
    {
      id: "pizza-12",
      nombre: "Mediana",
      rebanadas: 12,
      porciones: "2–3 personas",
      precioDescuento: 220,
      precioOriginal: 260,
      permiteMitad: true,
      badge: "Popular"
    },
    {
      id: "pizza-16",
      nombre: "Grande",
      rebanadas: 16,
      porciones: "3–4 personas",
      precioDescuento: 280,
      precioOriginal: 320,
      permiteMitad: true,
      badge: "Favorita"
    },
    {
      id: "pizza-24",
      nombre: "Familiar Jumbo",
      rebanadas: 24,
      porciones: "5–7 personas",
      precioDescuento: 340,
      precioOriginal: 370,
      permiteMitad: true,
      badge: "Más rendidora"
    }
  ],

  /**
   * ZONAS DE ENTREGA A DOMICILIO
   * tipoPrecio:
   *   - "descuento" -> Aplica precio especial Zona Centro / Local
   *   - "original"  -> Aplica precio original sin descuento
   * costoEnvio: costo adicional de envío (0 si ya va incluido en la tarifa de la zona)
   */
  zonas: [
    {
      id: "zona-centro",
      nombre: "Zona Centro",
      descripcion: "Primer cuadro y calles cercanas al local",
      tipoPrecio: "descuento",
      costoEnvio: 0
    },
    {
      id: "zona-norte",
      nombre: "Zona Norte / Colonias Aledañas",
      descripcion: "Fuera de Zona Centro · Aplica precio original",
      tipoPrecio: "original",
      costoEnvio: 0
    },
    {
      id: "zona-sur",
      nombre: "Zona Sur / Periferia",
      descripcion: "Fuera de Zona Centro · Aplica precio original",
      tipoPrecio: "original",
      costoEnvio: 0
    },
    {
      id: "zona-oriente",
      nombre: "Zona Oriente / Poniente",
      descripcion: "Colonias extendidas · Aplica precio original",
      tipoPrecio: "original",
      costoEnvio: 0
    },
    {
      id: "zona-foranea",
      nombre: "Otras Colonias / Fraccionamientos",
      descripcion: "Zonas alejadas · Aplica precio original sin descuento",
      tipoPrecio: "original",
      costoEnvio: 0
    }
  ],

  /**
   * ESPECIALIDADES DE PIZZA
   * Todas usan el precio del tamaño elegido (8, 12, 16 o 24 rebanadas).
   * cargoExtra: opcional si alguna especialidad premium lleva cargo adicional (por defecto 0).
   */
  especialidades: [
    {
      id: "pepperoni",
      nombre: "Pepperoni Clásica",
      descripcion: "Salsa de tomate de la casa, abundante queso mozzarella y pepperoni dorado.",
      emoji: "🍕",
      tag: "Más vendida",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "hawaiana",
      nombre: "Hawaiana",
      descripcion: "Jamón ahumado, trozos jugosos de piña dulce y queso mozzarella fundido.",
      emoji: "🍍",
      tag: "Clásica",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "mexicana",
      nombre: "Mexicana",
      descripcion: "Chorizo, frijoles refritos, cebolla morada, jalapeño y queso derretido.",
      emoji: "🌶️",
      tag: "Picante",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "carnes-frias",
      nombre: "Carnes Frías",
      descripcion: "Pepperoni, jamón, salchicha italiana y tocino crujiente sobre salsa artesanal.",
      emoji: "🥓",
      tag: "Favorita",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "suprema-kokos",
      nombre: "Suprema Kokos",
      descripcion: "Pepperoni, jamón, champiñones frescos, pimiento verde, cebolla y aceituna negra.",
      emoji: "⭐",
      tag: "De la casa",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "cuatro-quesos",
      nombre: "4 Quesos",
      descripcion: "Mezcla cremosa de mozzarella, cheddar, parmesano y queso crema con orégano.",
      emoji: "🧀",
      tag: "Cremosa",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "pastor",
      nombre: "Al Pastor",
      descripcion: "Carne al pastor sazonada, piña asada, cebolla y cilantro fresco al salir del horno.",
      emoji: "🔥",
      tag: "Especial",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "champinones-jamon",
      nombre: "Jamón con Champiñones",
      descripcion: "Jamón seleccionado, champiñones rebanados frescos y extra mozzarella.",
      emoji: "🍄",
      tag: "",
      cargoExtra: 0,
      disponible: true
    },
    {
      id: "vegetariana",
      nombre: "Vegetariana",
      descripcion: "Champiñones, pimiento, cebolla morada, tomate fresco, elote y aceitunas.",
      emoji: "🫑",
      tag: "Veggie",
      cargoExtra: 0,
      disponible: true
    }
  ],

  /**
   * EXTRAS Y ORILLAS PARA PIZZAS
   */
  extras: [
    { id: "orilla-queso", nombre: "Orilla rellena de queso", precio: 40, disponible: true },
    { id: "extra-queso", nombre: "Queso mozzarella extra", precio: 30, disponible: true },
    { id: "extra-pepperoni", nombre: "Pepperoni extra", precio: 25, disponible: true },
    { id: "extra-tocino", nombre: "Tocino crujiente", precio: 25, disponible: true },
    { id: "extra-jalapeno", nombre: "Chiles jalapeños", precio: 15, disponible: true },
    { id: "aderezo-ranch", nombre: "Aderezo Ranch", precio: 15, disponible: true },
    { id: "salsa-chimichurri", nombre: "Salsa Chimichurri de la casa", precio: 15, disponible: true }
  ],

  /**
   * COMPLEMENTOS Y BEBIDAS
   * categoria: "complementos" | "bebidas"
   */
  complementos: [
    {
      id: "alitas-8",
      categoria: "complementos",
      nombre: "Alitas (8 piezas)",
      descripcion: "Bañadas en salsa BBQ, Búfalo o Mango Habanero. Incluye aderezo ranch.",
      emoji: "🍗",
      precioDescuento: 115,
      precioOriginal: 125,
      disponible: true
    },
    {
      id: "boneless",
      categoria: "complementos",
      nombre: "Boneless (250 g)",
      descripcion: "Trozos crujientes de pechuga con tu salsa favorita y aderezo.",
      emoji: "🍖",
      precioDescuento: 110,
      precioOriginal: 120,
      disponible: true
    },
    {
      id: "pan-ajo",
      categoria: "complementos",
      nombre: "Pan de Ajo con Queso (6 pzas)",
      descripcion: "Horneado con mantequilla de ajo, perejil y queso mozzarella gratinado.",
      emoji: "🥖",
      precioDescuento: 65,
      precioOriginal: 75,
      disponible: true
    },
    {
      id: "papas-gajo",
      categoria: "complementos",
      nombre: "Papas Gajo Sazonadas",
      descripcion: "Porción generosa de papas crujientes con especias y queso líquido.",
      emoji: "🍟",
      precioDescuento: 60,
      precioOriginal: 65,
      disponible: true
    },
    {
      id: "refresco-2l",
      categoria: "bebidas",
      nombre: "Refresco Familiar 2 L",
      descripcion: "Coca-Cola, Sprite, Fanta o Manzanita (bien frío).",
      emoji: "🥤",
      precioDescuento: 45,
      precioOriginal: 48,
      disponible: true
    },
    {
      id: "refresco-600",
      categoria: "bebidas",
      nombre: "Refresco 600 ml",
      descripcion: "Sabor a elegir al enviar tu pedido.",
      emoji: "🧃",
      precioDescuento: 25,
      precioOriginal: 25,
      disponible: true
    }
  ]
};
