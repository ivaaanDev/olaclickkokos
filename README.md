# Kokos Pizza — pedidos por WhatsApp

Aplicación web estática para consultar el menú, armar pedidos con precios por zona y enviarlos por WhatsApp. Supabase publica el menú para todos los clientes, protege la administración y conserva pedidos e historial de clientes.

## Desarrollo local

Requiere Node.js, sin dependencias de npm:

```sh
node server.js
```

Abre `http://localhost:3000`. El GPS del navegador requiere HTTPS o localhost.

## Configurar Supabase

1. Crea un proyecto en Supabase y ejecuta `supabase/migrations/202612160001_initial_schema.sql` desde SQL Editor. Si usas Supabase CLI, vincula el proyecto y aplica migraciones con `supabase db push`.
2. En **Authentication → Providers / Sign in**, desactiva los registros públicos. Invita o crea la cuenta del administrador desde el panel de Supabase Auth.
3. Registra esa cuenta como administradora, reemplazando el correo:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'admin@tu-dominio.com'
   on conflict (user_id) do nothing;
   ```

4. Copia la **Project URL** y la **anon/public key** a `supabase-config.js`:

   ```js
   window.KOKOS_SUPABASE_CONFIG = {
     url: "https://TU-PROYECTO.supabase.co",
     anonKey: "TU_CLAVE_PUBLICA_ANON"
   };
   ```

   Esta clave es pública y está limitada por RLS; nunca pongas la `service_role` key en los archivos del sitio.
5. Instala Supabase CLI, inicia sesión y vincula el proyecto:

   ```sh
   supabase login
   supabase link --project-ref TU_PROJECT_REF
   supabase functions deploy order-submit --no-verify-jwt
   ```

   La función acepta pedidos de clientes sin sesión, recalcula importes a partir del menú publicado y guarda el cliente, pedido y sus líneas en una transacción. `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` se leen del entorno seguro de Edge Functions; no se exponen al navegador. El endpoint tiene validaciones de forma/cantidad y clave idempotente para reintentos.
6. Despliega la carpeta estática en el hosting HTTPS habitual y abre `/?admin=1`. Inicia sesión con la cuenta invitada. En **Publicar**, guarda el menú inicial. Desde entonces, las ediciones del dashboard se comparten desde el mismo link sin reemplazar `config.js`.

La tabla `app_config` se inicializa vacía: hasta guardar la configuración por primera vez, el sitio muestra `config.js` como menú de respaldo. Si Supabase no está configurado o no responde, los pedidos aún pueden continuar hacia WhatsApp, y el estado indica explícitamente si no se guardaron.

## Administración y privacidad

- Solo cuentas incluidas en `admin_users` pueden publicar el menú o consultar pedidos/clientes. La tabla de pedidos y clientes no permite lectura pública; Row Level Security está habilitado por la migración.
- El botón de administración no se muestra en el menú del cliente. El panel se abre con `/?admin=1` y exige inicio de sesión.
- Los pedidos se almacenan al enviarlos y contienen los datos de entrega necesarios, detalle/precios y datos de contacto. Se requiere marcar el consentimiento del checkout antes de enviar/guardar. El texto implementado es informativo y debe revisarse con el negocio: agrega su aviso de privacidad y define un periodo de retención antes del despliegue público.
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

- Confirmar que el mismo menú publicado carga en un navegador sin sesión y en otro dispositivo.
- Probar login válido/inválido y comprobar que una cuenta no administradora no entra al panel.
- Probar pedidos de complemento con y sin variante requerida, precios adicionales, tarifa por zona y envío por WhatsApp.
- Confirmar que el pedido y su detalle aparecen en el historial y que reintentar la misma clave no duplica el registro.
- Desconectar Supabase y verificar que se avisa del fallo sin impedir el envío por WhatsApp.
