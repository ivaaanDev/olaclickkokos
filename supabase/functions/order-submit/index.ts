import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const allowedOrigins = (Deno.env.get("ALLOWED_ORIGINS") || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const ALLOWED_PAYMENT_METHODS = new Set(["Efectivo", "Transferencia", "Tarjeta"]);

// Llave de servicio: SUPABASE_SECRET_KEYS (JSON con llaves por nombre; se usa "default")
// y, si falta o no se puede leer, SUPABASE_SERVICE_ROLE_KEY (legacy).
function resolveServiceKey(getEnv = (name) => Deno.env.get(name)) {
  const raw = getEnv("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const key = JSON.parse(raw)?.default;
      if (typeof key === "string" && key.trim()) return key.trim();
    } catch {
      // JSON inválido: se usa el respaldo legacy.
    }
  }
  return (getEnv("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
}
const serviceKey = resolveServiceKey();

// La llave va siempre en apikey. Authorization: Bearer solo si es JWT legacy (eyJ...);
// las llaves sb_secret_ no son JWT y se rechazan ahí.
function serviceHeaders(extra = {}) {
  const headers = { apikey: serviceKey, ...extra };
  if (serviceKey.startsWith("eyJ")) headers.Authorization = `Bearer ${serviceKey}`;
  return headers;
}

// Diagnóstico solo en logs del servidor: status y cuerpo recortado. Nada de esto llega al cliente.
async function logUpstreamError(label, response) {
  const text = await response.text().catch(() => "");
  console.error(`order-submit ${label} failed:`, response.status, text.slice(0, 500));
}

const baseCorsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function resolveCors(request) {
  const origin = (request.headers.get("origin") || "").trim().replace(/\/+$/, "");
  if (!allowedOrigins.length) {
    return { allowed: true, headers: { ...baseCorsHeaders, "Access-Control-Allow-Origin": "*" } };
  }
  if (!origin) {
    return { allowed: true, headers: { ...baseCorsHeaders, Vary: "Origin" } };
  }
  if (allowedOrigins.includes(origin)) {
    return {
      allowed: true,
      headers: { ...baseCorsHeaders, "Access-Control-Allow-Origin": origin, Vary: "Origin" },
    };
  }
  return { allowed: false, headers: { ...baseCorsHeaders, Vary: "Origin" } };
}

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function jsonResponse(body, status = 200, corsHeaders = baseCorsHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function safeText(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function priceFor(config, item, discount) {
  const qty = Number(item.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw new ApiError("Cantidad inválida.");
  if (item.type === "side") {
    const side = config.complementos?.find((entry) => entry.id === item.sideId && entry.disponible !== false);
    if (!side) throw new ApiError("Producto no disponible.");
    const groups = Array.isArray(side.gruposOpciones) ? side.gruposOpciones : [];
    const variants = Array.isArray(item.variants) ? item.variants : [];
    if (variants.length > groups.length) throw new ApiError("Opciones de producto inválidas.");
    if (new Set(variants.map((variant) => variant.groupId)).size !== variants.length) {
      throw new ApiError("Opción duplicada.");
    }
    if (variants.some((variant) => !groups.some((group) => group.id === variant.groupId))) {
      throw new ApiError("Opción de producto inválida.");
    }
    let adjustment = 0;
    const seenGroups = new Set();
    for (const group of groups) {
      const selected = variants.find((variant) => variant.groupId === group.id);
      if (group.requerido && !selected) throw new ApiError(`Selecciona ${group.nombre}.`);
      if (!selected) continue;
      if (seenGroups.has(group.id)) throw new ApiError("Opción duplicada.");
      seenGroups.add(group.id);
      const option = group.opciones?.find((entry) => entry.id === selected.optionId);
      if (!option) throw new ApiError("Opción de producto inválida.");
      adjustment += Number(option.precioDelta) || 0;
    }
    const base = Number(discount ? side.precioDescuento : side.precioOriginal);
    const optionLabels = variants.map((variant) => {
      const group = groups.find((entry) => entry.id === variant.groupId);
      const option = group?.opciones?.find((entry) => entry.id === variant.optionId);
      return { group: group?.nombre, option: option?.nombre };
    });
    return {
      qty,
      unitPrice: base + adjustment,
      snapshot: { type: "side", name: side.nombre, variants: optionLabels },
    };
  }
  if (item.type === "pizza") {
    const size = config.tamanos?.find((entry) => entry.id === item.sizeId);
    const flavor = config.especialidades?.find((entry) => entry.id === item.primaryFlavorId && entry.disponible !== false);
    const second = item.splitMode === "mitad"
      ? config.especialidades?.find((entry) => entry.id === item.secondFlavorId && entry.disponible !== false)
      : null;
    if (!["completa", "mitad"].includes(item.splitMode) || !size || !flavor || (item.splitMode === "mitad" && !second)) {
      throw new ApiError("Pizza inválida.");
    }
    const base = Number(discount ? size.precioDescuento : size.precioOriginal);
    const extras = Array.isArray(item.extraIds) ? item.extraIds : [];
    if (extras.length > 12) throw new ApiError("Demasiados extras.");
    if (new Set(extras).size !== extras.length) throw new ApiError("Hay extras duplicados.");
    if (item.splitMode === "mitad" && size.permiteMitad === false) throw new ApiError("Ese tamaño no permite mitad y mitad.");
    const extrasFound = extras.map((id) => {
      const extra = config.extras?.find((entry) => entry.id === id && entry.disponible !== false);
      if (!extra) throw new ApiError("Extra inválido.");
      return extra;
    });
    const extrasTotal = extrasFound.reduce((sum, extra) => sum + (Number(extra.precio) || 0), 0);
    const flavorCharge = Math.max(Number(flavor.cargoExtra) || 0, Number(second?.cargoExtra) || 0);
    return {
      qty,
      unitPrice: base + extrasTotal + flavorCharge,
      snapshot: {
        type: "pizza",
        size: size.nombre,
        flavor: flavor.nombre,
        secondFlavor: second?.nombre || null,
        extras: extrasFound.map((entry) => entry.nombre),
        notes: safeText(item.notes, 300),
      },
    };
  }
  throw new ApiError("Tipo de producto inválido.");
}

serve(async (request) => {
  const cors = resolveCors(request);
  if (!cors.allowed) return jsonResponse({ error: "Origen no permitido." }, 403, cors.headers);
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors.headers });
  if (request.method !== "POST") return jsonResponse({ error: "Método no permitido." }, 405, cors.headers);

  try {
    if (!supabaseUrl || !serviceKey) {
      throw new ApiError("La función de pedidos no tiene configuración de Supabase.", 503);
    }
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > 100000) throw new ApiError("El pedido excede el tamaño permitido.", 413);
    const body = JSON.parse(rawBody);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotencyKey || "")) {
      throw new ApiError("Clave de pedido inválida.");
    }
    const customer = body.customer || {};
    const name = safeText(customer.name, 120);
    const phone = safeText(customer.phone, 40).replace(/\D/g, "");
    if (!name || (phone && phone.length < 8)) throw new ApiError("Datos de cliente inválidos.");
    if (!["envio", "recoger", "local"].includes(body.orderMode)) throw new ApiError("Modalidad inválida.");
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 50) throw new ApiError("Detalle de pedido inválido.");

    const configResponse = await fetch(`${supabaseUrl}/rest/v1/app_config?id=eq.main&select=config&limit=1`, {
      headers: serviceHeaders(),
    });
    if (!configResponse.ok) {
      await logUpstreamError("app_config", configResponse);
      throw new ApiError("No se pudo verificar el menú.", 502);
    }
    const [record] = await configResponse.json();
    if (!record?.config?.negocio) throw new ApiError("El menú compartido aún no está configurado.", 503);
    const config = record.config;
    const zone = config.zonas?.find((entry) => entry.id === body.zoneId);
    const gps = body.gps && Number.isFinite(body.gps.lat) && Number.isFinite(body.gps.lng)
      && Math.abs(body.gps.lat) <= 90 && Math.abs(body.gps.lng) <= 180
      ? body.gps
      : null;
    if (body.orderMode === "envio" && !zone && !gps) throw new ApiError("Zona de entrega inválida.");
    let expectedDiscount = body.orderMode !== "envio";
    if (body.orderMode === "envio") {
      if (zone) {
        expectedDiscount = zone.tipoPrecio === "descuento";
      } else {
        const store = config.negocio?.ubicacionLocal;
        if (!store || !Number.isFinite(Number(store.lat)) || !Number.isFinite(Number(store.lng))) {
          throw new ApiError("La ubicación del local no está configurada.", 503);
        }
        expectedDiscount = haversineKm(
          { lat: Number(store.lat), lng: Number(store.lng) },
          gps
        ) <= Number(config.negocio.radioZonaCentroKm || 2.5);
      }
    }
    if (body.discount !== expectedDiscount) throw new ApiError("La tarifa ya no coincide con el menú vigente.");
    const discount = expectedDiscount;
    const items = body.items.map((item) => priceFor(config, item, discount));
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const deliveryFee = body.orderMode === "envio" ? Number(zone?.costoEnvio) || 0 : 0;
    if (subtotal > 100000 || deliveryFee > 10000) throw new ApiError("El total excede el límite permitido.");

    const adminHeaders = serviceHeaders({
      "Content-Type": "application/json",
      Prefer: "return=representation",
    });
    const folio = safeText(body.folio, 20);
    if (!/^KP-[0-9A-F]{12}$/.test(folio)) throw new ApiError("Folio inválido.");
    const paymentMethod = safeText(body.paymentMethod, 40);
    if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) throw new ApiError("Método de pago inválido.");
    const details = {
      customerName: name,
      phone,
      address: safeText(body.address, 300),
      references: safeText(body.references, 300),
      orderNotes: safeText(body.orderNotes, 500),
      cashAmount: safeText(body.cashAmount, 20),
      gps: gps ? { lat: gps.lat, lng: gps.lng } : null,
      itemSnapshots: items.map((item) => ({ ...item.snapshot, quantity: item.qty })),
    };
    const rpcResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/submit_customer_order`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        payload: {
          idempotency_key: body.idempotencyKey,
          folio,
          order_mode: body.orderMode,
          zone_name: zone?.nombre || (gps ? "Ubicación GPS" : ""),
          details,
          customer: { name, phone: phone || null },
          subtotal,
          delivery_fee: deliveryFee,
          total: subtotal + deliveryFee,
          payment_method: paymentMethod,
        },
        items: items.map((item) => ({
          snapshot: item.snapshot,
          quantity: item.qty,
          unit_price: item.unitPrice,
          line_total: item.unitPrice * item.qty,
        })),
      }),
    });
    if (!rpcResponse.ok) {
      await logUpstreamError("submit_customer_order", rpcResponse);
      throw new ApiError("No se pudo guardar el pedido.", 502);
    }
    return jsonResponse(await rpcResponse.json(), 200, cors.headers);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : error instanceof SyntaxError ? 400 : 500;
    if (status >= 500) console.error("order-submit internal error:", error);
    const message = status >= 500
      ? "Error interno al registrar el pedido."
      : error instanceof Error ? error.message : "Error al registrar el pedido.";
    return jsonResponse({ error: message }, status, cors.headers);
  }
});

function haversineKm(store, point) {
  const radians = (value) => value * Math.PI / 180;
  const dLat = radians(point.lat - store.lat);
  const dLng = radians(point.lng - store.lng);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(store.lat)) * Math.cos(radians(point.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
