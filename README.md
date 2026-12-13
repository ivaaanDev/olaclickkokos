# 🍕 Kokos Pizza — App de Pedidos por WhatsApp con Tarifas por Zona

Aplicación web ligera (estilo OlaClick) pensada para compartir un link por WhatsApp y que tus clientes hagan su pedido desde el celular con detección de ubicación y precios automáticos por zona.

## ¿Qué incluye?

1. **Pregunta obligatoria al inicio ("¿Para dónde va tu pedido?")**:
   - **Envío a Domicilio**: El cliente puede tocar **Detectar mi ubicación con GPS**, marcar su casa en el **mapa interactivo** (con círculo verde que muestra tu radio de Zona Centro), o elegir su colonia/zona manualmente.
   - **Recoger en Local** y **Comer en Local**: Activan automáticamente el **Precio con Descuento**.
2. **Precios duales configurados para Kokos Pizza**:
   | Tamaño | Rebanadas | Zona Centro / Local (Con Descuento) | Otras Zonas (Precio Original) |
   | :--- | :---: | :---: | :---: |
   | **Chica** | 8 | **$170** | **$190** |
   | **Mediana** | 12 | **$220** | **$260** |
   | **Grande** | 16 | **$280** | **$320** |
   | **Familiar Jumbo** | 24 | **$340** | **$370** |
   - Si el cliente cambia de zona o cambia entre envío y recoger en local, **todo el menú y el carrito recalculan automáticamente sus precios**.
3. **Armador de Pizzas**: Tamaños, opción **Mitad y Mitad (2 sabores)**, orilla rellena de queso, ingredientes extra y notas especiales.
4. **Pedido completo por WhatsApp + Ubicación GPS**: Genera un mensaje ordenado con folio, modalidad, zona, tarifa aplicada, desglose, cambio en efectivo y **link directo de Google Maps** para el repartidor.
5. **Panel de Administración integrado**: Toca `⚙️ Panel Admin` en la parte inferior de la app (o abre `?admin=1`) con PIN inicial **`1234`** para cambiar tu número de WhatsApp, mover el pin exacto de tu local en el mapa, ajustar el radio de Zona Centro, editar precios/zonas/menú y descargar el archivo `config.js` actualizado.

---

## Cómo probarla en tu computadora

1. Abre una terminal en esta carpeta y ejecuta:
   ```powershell
   node server.js
   ```
2. Abre en tu navegador: `http://localhost:3000`

---

## Cómo publicar gratis para mandar tu link por WhatsApp

> **Importante:** Para que el botón de **GPS del celular** funcione en todos los teléfonos (Android y iPhone), la app debe abrirse desde un enlace **HTTPS** (como Netlify, Vercel o GitHub Pages).

### Opción más rápida (Netlify Drop — 1 minuto, gratis)
1. Configura tu número de WhatsApp, ubicación de tu local y menú abriendo el **Panel Admin** (`PIN: 1234`) y presiona **Descargar `config.js` actualizado** (reemplaza el `config.js` de esta carpeta).
2. Entra a [https://app.netlify.com/drop](https://app.netlify.com/drop).
3. Arrastra la carpeta completa `olaclickkokos` a la página.
4. Netlify te dará un enlace HTTPS (por ejemplo `https://kokospizza.netlify.app`) listo para mandar a todos tus clientes por WhatsApp.
