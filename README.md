# Kokos Pizza — pedidos por WhatsApp

Aplicación web estática para consultar el menú, armar pedidos con precios por zona y enviarlos por WhatsApp. Supabase publica el menú para todos los clientes, protege la administración y conserva pedidos e historial de clientes.

## Desarrollo local

Requiere Node.js 18+. La app **no tiene dependencias de npm en tiempo de ejecución** (`npm install` solo hace falta para regenerar imágenes, ver más abajo):

```sh
cp .env.example .env
# Edita .env con tu SUPABASE_URL y SUPABASE_ANON_KEY (nunca service_role)
npm start
```

Abre `http://127.0.0.1:3000`. El GPS del navegador requiere HTTPS o `localhost` / `127.0.0.1`.

- `server.js` lee `.env` automáticamente, sirve `/supabase-config.js` en memoria (sin escribir llaves en archivos versionados) y solo permite acceso a archivos públicos explícitos (bloquea `.env`, `.git/`, `supabase/`, `scripts/`, `assets-src/` y `server.js`).
- Si detecta accidentalmente una clave `service_role` o `sb_secret_*` en `SUPABASE_ANON_KEY`, el servidor y el script de build se detienen para evitar exponerla al navegador.

## Rendimiento de la primera carga

- **Imágenes**: los originales viven en `assets-src/` (no se sirven). `npm install && npm run images` ejecuta `scripts/optimize-images.js` (usa `sharp`, solo devDependency) y genera en `assets/` las variantes WebP + JPG de respaldo (hero 640/1080 px, logo 80/128 px), `favicon-32.png`, `apple-touch-icon.png` y `og-kokos.jpg` (1200×630). **Las imágenes optimizadas se versionan en Git; el build del hosting NO ejecuta `npm run images`.** El HTML las usa con `<picture>`, `width`/`height` y `srcset`.
- **`admin.js`** ya no se carga para los clientes: `app.js` lo inyecta solo cuando la URL trae `?admin=1`.
- **Leaflet** (CSS + JS desde unpkg, con `integrity`) se carga bajo demanda desde `app.js` (`loadLeaflet()`, expuesto en `window.KokosApp` y reutilizado por el panel Admin) la primera vez que se necesita un mapa. Si unpkg falla, se avisa con un mensaje y el cliente elige su zona por lista; el pedido se completa igual.
- Pendiente de rendimiento: las fuentes de Google (Outfit y Plus Jakarta Sans) siguen cargándose desde `fonts.googleapis.com`; conviene alojarlas en el propio sitio (self-host).
- Pendiente antes de producción: `og:image` usa una ruta relativa (`assets/og-kokos.jpg`); las vistas previas de WhatsApp suelen requerir URL absoluta con el dominio final.

## Configurar Supabase

1. Crea un proyecto en Supabase y ejecuta `supabase/migrations/202612160001_initial_schema.sql` desde SQL Editor. Si usas Supabase CLI, vincula el proyecto y aplica migraciones con `supabase db push`.
2. En **Authentication → Providers / Sign in**, desactiva los registros públicos. Invita o crea la cuenta del administrador desde el panel de Supabase Auth.
3. Registra esa cuenta como administradora, reemplazando el correo:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'admin@tu-dominio.com'
   on conflict (user_id) do nothing;
   ```

4. Configura las variables de entorno (**Project URL** y **anon / publishable key**):
   - **En local**: copia `.env.example` a `.env` (ignorado por Git) y define `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
   - **En producción (hosting estático como Vercel, Netlify, Cloudflare Pages o GitHub Pages)**: configura `SUPABASE_URL` y `SUPABASE_ANON_KEY` en las variables de entorno del proveedor y define el comando de build:

     ```sh
     npm run build
     ```

     Esto ejecuta `node scripts/generate-supabase-config.js --strict`, que genera `supabase-config.js` (ignorado por Git) durante el despliegue sin guardar credenciales en el repositorio.

   > **Nota de seguridad**: `SUPABASE_ANON_KEY` es pública por diseño para navegadores y está limitada por Row Level Security (RLS). **Nunca** pongas `SUPABASE_SERVICE_ROLE_KEY` ni llaves `sb_secret_*` en `.env` del frontend ni en variables públicas de build.

5. Despliega la Edge Function `order-submit` (acepta pedidos de clientes sin sesión). Elige una de estas dos formas:

   **a) Con la CLI** (no requiere instalar nada global):

   ```sh
   npx supabase login
   npx supabase link --project-ref TU_PROJECT_REF
   npx supabase secrets set ALLOWED_ORIGINS=https://tu-dominio.com,http://127.0.0.1:3000,http://localhost:3000
   npx supabase functions deploy order-submit --no-verify-jwt
   ```

   **b) Desde el editor del dashboard de Supabase**: *Edge Functions → Deploy a new function → Via Editor*.
   - Nombre exacto: `order-submit`.
   - Archivo: `index.ts`; pega el contenido completo de `supabase/functions/order-submit/index.ts`.
   - Apaga **Verify JWT** (los clientes no tienen sesión).
   - Define `ALLOWED_ORIGINS` en *Edge Functions → Secrets* (lista separada por comas, como arriba) y pulsa **Deploy**.

   **Llaves de Supabase**: la función obtiene la llave de servicio de `SUPABASE_SECRET_KEYS` (JSON con llaves por nombre; usa la llave `default`), que Supabase inyecta automáticamente en proyectos con las llaves nuevas (`sb_publishable_` / `sb_secret_`). Si no existe o no se puede leer, usa `SUPABASE_SERVICE_ROLE_KEY` como respaldo para proyectos con llaves legacy. No necesitas crear secretos para ellas; `SUPABASE_URL` también viene del entorno. Con `sb_secret_` la llave se envía solo en el header `apikey` (no son JWT); con una llave legacy (`eyJ...`) se envía además como `Authorization: Bearer`. Ninguna llave se expone al navegador.

   Si el pedido responde 502, revisa *Edge Functions → order-submit → Logs*: la función registra el status y el cuerpo (recortado a 500 caracteres) de la respuesta fallida de Supabase; al cliente solo le llega un mensaje genérico.

   La función valida el origen contra `ALLOWED_ORIGINS` (cuando está configurado), recalcula importes a partir del menú publicado y guarda el cliente, pedido y sus líneas en una transacción.

6. Abre `/?admin=1` en tu despliegue HTTPS e inicia sesión con la cuenta administradora invitada. En **Publicar**, guarda el menú inicial. Desde entonces, las ediciones del dashboard se comparten desde el mismo link sin reemplazar `config.js`.

La tabla `app_config` se inicializa vacía: hasta guardar la configuración por primera vez, el sitio muestra `config.js` como menú de respaldo. Si Supabase no está configurado o no responde, los pedidos aún pueden continuar hacia WhatsApp, y el estado indica explícitamente si no se guardaron.

## Dashboard de ventas

Página aparte para el administrador con KPIs (ventas, número de pedidos y ticket promedio, comparados contra el periodo anterior de igual duración) y una gráfica de ventas por día. Filtros: Hoy, 7 días, 30 días o rango personalizado (máximo 366 días). Los días se agrupan en horario `America/Mexico_City`.

1. Ejecuta `supabase/migrations/202612170001_dashboard_metrics.sql` en SQL Editor (o `supabase db push`). Crea la función `dashboard_metrics`, que solo responde a cuentas registradas en `admin_users` y devuelve únicamente datos agregados.
2. Abre `/dashboard` en local (`npm start`) o `/dashboard.html` en hosting estático (o agrega una regla de rewrite `/dashboard → /dashboard.html`). También hay un botón **📊 Abrir dashboard de ventas** en la pestaña Pedidos del panel Admin.
3. Inicia sesión con la misma cuenta administradora del panel.

## Marca de la plataforma (A&I)

El pie de la tienda y del dashboard muestra “Plataforma de pedidos por A&I”. Los datos viven en `platform.js` (fuera de `config.js` y de Supabase para que el menú publicado no los reemplace). Completa ahí `url` (y ajusta `nombre`/`texto` si hace falta); si `url` está vacío se muestra solo el nombre, sin enlace.

## Administración y privacidad

- Solo cuentas incluidas en `admin_users` pueden publicar el menú o consultar pedidos/clientes. La tabla de pedidos y clientes no permite lectura pública; Row Level Security está habilitado por la migración.
- El botón de administración no se muestra en el menú del cliente. El panel se abre con `/?admin=1` y exige inicio de sesión.
- Los pedidos se almacenan al enviarlos y contienen los datos de entrega necesarios, detalle/precios y datos de contacto. Se requiere marcar el consentimiento del checkout antes de enviar/guardar. Completa los campos entre corchetes de `aviso-privacidad.html` antes del despliegue público.
- El historial del panel muestra hasta 100 pedidos recientes y permite filtrar por folio, nombre o teléfono.
- Los grupos de opciones de complementos/bebidas se editan por producto como JSON. Ejemplo:

  ```json
  [
    {
      "id": "salsa",
      "nombre": "Salsa",
      "requerido": true,
      "opciones": [
        { "id": "bbq", "nombre": "BBQ", "precioDelta": 0 },
        { "id": "mango", "nombre": "Mango Habanero", "precioDelta": 5 }
      ]
    }
  ]
  ```

- El mensaje de WhatsApp se mantiene compacto con folio, productos/opciones, total, modalidad, contacto y dirección/ubicación cuando aplica.

## Comprobaciones antes de abrir pedidos

- Confirmar que `.env` y `supabase-config.js` no aparecen en `git status` ni en commits de GitHub.
- Mergear esta rama a `dev`/`main` para retirar el antiguo `pinAdmin` de la versión anterior.
- Confirmar que `ALLOWED_ORIGINS` está configurado en Supabase Secrets y que `aviso-privacidad.html` ya no tiene campos entre corchetes.
- Confirmar que el mismo menú publicado carga en un navegador sin sesión y en otro dispositivo.
- Probar login válido/inválido y comprobar que una cuenta no administradora no entra al panel.
- Probar pedidos de complemento con y sin variante requerida, precios adicionales, tarifa por zona y envío por WhatsApp.
- Confirmar que el pedido y su detalle aparecen en el historial y que reintentar la misma clave no duplica el registro.
- Desconectar Supabase y verificar que se avisa del fallo sin impedir el envío por WhatsApp.
