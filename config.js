/**
 * CONFIGURACIÓN ACTUALIZADA DE KOKOS PIZZA
 * Generada desde el Panel Admin el 12/12/2026, 10:11:49 p.m.
 */

window.KOKOS_DEFAULT_CONFIG = {
  "version": 1,
  "negocio": {
    "nombre": "Kokos Pizza",
    "slogan": "Recién salidas del horno hasta tu puerta",
    "whatsapp": "527731509201",
    "moneda": "$",
    "direccionLocal": "Zona Centro (edita tu dirección exacta en el Panel Admin)",
    "horario": "Lunes a Domingo · 1:00 PM – 10:30 PM",
    "tiempoLocal": "25-30 min",
    "tiempoEnvio": "35–45 min",
    "etiquetaDescuento": "Zona Centro / Local (Con Descuento)",
    "etiquetaOriginal": "Precio Original (Sin Descuento)",
    "ubicacionLocal": {
      "lat": 20.533383,
      "lng": -99.634058
    },
    "radioZonaCentroKm": 2,
    "radioMaximoEnvioKm": 12
  },
  "tamanos": [
    {
      "id": "pizza-8",
      "nombre": "Chica",
      "rebanadas": 8,
      "porciones": "1–2 personas",
      "precioDescuento": 170,
      "precioOriginal": 190,
      "permiteMitad": true,
      "badge": ""
    },
    {
      "id": "pizza-12",
      "nombre": "Mediana",
      "rebanadas": 12,
      "porciones": "2–3 personas",
      "precioDescuento": 220,
      "precioOriginal": 260,
      "permiteMitad": true,
      "badge": "Popular"
    },
    {
      "id": "pizza-16",
      "nombre": "Grande",
      "rebanadas": 16,
      "porciones": "3–4 personas",
      "precioDescuento": 270,
      "precioOriginal": 320,
      "permiteMitad": true,
      "badge": "Favorita"
    },
    {
      "id": "pizza-24",
      "nombre": "Familiar Jumbo",
      "rebanadas": 24,
      "porciones": "5–7 personas",
      "precioDescuento": 340,
      "precioOriginal": 380,
      "permiteMitad": true,
      "badge": "Más rendidora"
    }
  ],
  "zonas": [
    {
      "id": "zona-centro",
      "nombre": "Zona Centro",
      "descripcion": "Primer cuadro y calles cercanas al local",
      "tipoPrecio": "descuento",
      "costoEnvio": 0
    },
    {
      "id": "zona-norte",
      "nombre": "Zona Norte / Colonias Aledañas",
      "descripcion": "Fuera de Zona Centro · Aplica precio original",
      "tipoPrecio": "original",
      "costoEnvio": 0
    },
    {
      "id": "zona-sur",
      "nombre": "Zona Sur / Periferia",
      "descripcion": "Fuera de Zona Centro · Aplica precio original",
      "tipoPrecio": "original",
      "costoEnvio": 0
    },
    {
      "id": "zona-oriente",
      "nombre": "Zona Oriente / Poniente",
      "descripcion": "Colonias extendidas · Aplica precio original",
      "tipoPrecio": "original",
      "costoEnvio": 0
    },
    {
      "id": "zona-foranea",
      "nombre": "Otras Colonias / Fraccionamientos",
      "descripcion": "Zonas alejadas · Aplica precio original sin descuento",
      "tipoPrecio": "original",
      "costoEnvio": 0
    }
  ],
  "especialidades": [
    {
      "id": "pepperoni",
      "nombre": "Pepperoni Clásica",
      "descripcion": "Salsa de tomate de la casa, abundante queso mozzarella y pepperoni dorado.",
      "emoji": "🍕",
      "tag": "Más vendida",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "hawaiana",
      "nombre": "Hawaiana",
      "descripcion": "Jamón ahumado, trozos jugosos de piña dulce y queso mozzarella fundido.",
      "emoji": "🍍",
      "tag": "Clásica",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "mexicana",
      "nombre": "Mexicana",
      "descripcion": "Chorizo, frijoles refritos, cebolla morada, jalapeño y queso derretido.",
      "emoji": "🌶️",
      "tag": "Picante",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "carnes-frias",
      "nombre": "Carnes Frías",
      "descripcion": "Pepperoni, jamón, salchicha italiana y tocino crujiente sobre salsa artesanal.",
      "emoji": "🥓",
      "tag": "Favorita",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "suprema-kokos",
      "nombre": "Suprema Kokos",
      "descripcion": "Pepperoni, jamón, champiñones frescos, pimiento verde, cebolla y aceituna negra.",
      "emoji": "⭐",
      "tag": "De la casa",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "cuatro-quesos",
      "nombre": "4 Quesos",
      "descripcion": "Mezcla cremosa de mozzarella, cheddar, parmesano y queso crema con orégano.",
      "emoji": "🧀",
      "tag": "Cremosa",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "pastor",
      "nombre": "Al Pastor",
      "descripcion": "Carne al pastor sazonada, piña asada, cebolla y cilantro fresco al salir del horno.",
      "emoji": "🔥",
      "tag": "Especial",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "champinones-jamon",
      "nombre": "Jamón con Champiñones",
      "descripcion": "Jamón seleccionado, champiñones rebanados frescos y extra mozzarella.",
      "emoji": "🍄",
      "tag": "",
      "cargoExtra": 0,
      "disponible": true
    },
    {
      "id": "vegetariana",
      "nombre": "Vegetariana",
      "descripcion": "Champiñones, pimiento, cebolla morada, tomate fresco, elote y aceitunas.",
      "emoji": "🫑",
      "tag": "Veggie",
      "cargoExtra": 0,
      "disponible": true
    }
  ],
  "extras": [
    {
      "id": "orilla-queso",
      "nombre": "Orilla rellena de queso",
      "precio": 40,
      "disponible": true
    },
    {
      "id": "extra-queso",
      "nombre": "Queso mozzarella extra",
      "precio": 30,
      "disponible": true
    },
    {
      "id": "extra-pepperoni",
      "nombre": "Pepperoni extra",
      "precio": 25,
      "disponible": true
    },
    {
      "id": "extra-tocino",
      "nombre": "Tocino crujiente",
      "precio": 25,
      "disponible": true
    },
    {
      "id": "extra-jalapeno",
      "nombre": "Chiles jalapeños",
      "precio": 15,
      "disponible": true
    },
    {
      "id": "aderezo-ranch",
      "nombre": "Aderezo Ranch",
      "precio": 15,
      "disponible": true
    },
    {
      "id": "salsa-chimichurri",
      "nombre": "Salsa Chimichurri de la casa",
      "precio": 15,
      "disponible": true
    }
  ],
  "complementos": [
    {
      "id": "alitas-8",
      "categoria": "complementos",
      "nombre": "Alitas (8 piezas)",
      "descripcion": "Bañadas en salsa BBQ, Búfalo o Mango Habanero. Incluye aderezo ranch.",
      "emoji": "🍗",
      "precioDescuento": 115,
      "precioOriginal": 125,
      "disponible": true,
      "gruposOpciones": [
        {
          "id": "salsa",
          "nombre": "Salsa",
          "requerido": true,
          "opciones": [
            { "id": "bbq", "nombre": "BBQ", "precioDelta": 0 },
            { "id": "bufalo", "nombre": "Búfalo", "precioDelta": 0 },
            { "id": "mango-habanero", "nombre": "Mango Habanero", "precioDelta": 0 }
          ]
        }
      ]
    },
    {
      "id": "boneless",
      "categoria": "complementos",
      "nombre": "Boneless (250 g)",
      "descripcion": "Trozos crujientes de pechuga con tu salsa favorita y aderezo.",
      "emoji": "🍖",
      "precioDescuento": 110,
      "precioOriginal": 120,
      "disponible": true,
      "gruposOpciones": [
        {
          "id": "salsa",
          "nombre": "Salsa",
          "requerido": true,
          "opciones": [
            { "id": "bbq", "nombre": "BBQ", "precioDelta": 0 },
            { "id": "bufalo", "nombre": "Búfalo", "precioDelta": 0 },
            { "id": "mango-habanero", "nombre": "Mango Habanero", "precioDelta": 0 }
          ]
        }
      ]
    },
    {
      "id": "pan-ajo",
      "categoria": "complementos",
      "nombre": "Pan de Ajo con Queso (6 pzas)",
      "descripcion": "Horneado con mantequilla de ajo, perejil y queso mozzarella gratinado.",
      "emoji": "🥖",
      "precioDescuento": 65,
      "precioOriginal": 75,
      "disponible": true
    },
    {
      "id": "papas-gajo",
      "categoria": "complementos",
      "nombre": "Papas Gajo Sazonadas",
      "descripcion": "Porción generosa de papas crujientes con especias y queso líquido.",
      "emoji": "🍟",
      "precioDescuento": 60,
      "precioOriginal": 65,
      "disponible": true
    },
    {
      "id": "refresco-2l",
      "categoria": "bebidas",
      "nombre": "Refresco Familiar 2 L",
      "descripcion": "Coca-Cola, Sprite, Fanta o Manzanita (bien frío).",
      "emoji": "🥤",
      "precioDescuento": 45,
      "precioOriginal": 48,
      "disponible": true,
      "gruposOpciones": [
        {
          "id": "sabor",
          "nombre": "Sabor",
          "requerido": true,
          "opciones": [
            { "id": "coca-cola", "nombre": "Coca-Cola", "precioDelta": 0 },
            { "id": "sprite", "nombre": "Sprite", "precioDelta": 0 },
            { "id": "fanta", "nombre": "Fanta", "precioDelta": 0 },
            { "id": "manzanita", "nombre": "Manzanita", "precioDelta": 0 }
          ]
        }
      ]
    },
    {
      "id": "refresco-600",
      "categoria": "bebidas",
      "nombre": "Refresco 600 ml",
      "descripcion": "Sabor a elegir al enviar tu pedido.",
      "emoji": "🧃",
      "precioDescuento": 25,
      "precioOriginal": 25,
      "disponible": true,
      "gruposOpciones": [
        {
          "id": "sabor",
          "nombre": "Sabor",
          "requerido": true,
          "opciones": [
            { "id": "coca-cola", "nombre": "Coca-Cola", "precioDelta": 0 },
            { "id": "sprite", "nombre": "Sprite", "precioDelta": 0 },
            { "id": "fanta", "nombre": "Fanta", "precioDelta": 0 },
            { "id": "manzanita", "nombre": "Manzanita", "precioDelta": 0 }
          ]
        }
      ]
    }
  ]
};
