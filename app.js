/**
 * ============================================================
 * KOKOS PIZZA — LÓGICA PRINCIPAL DE LA APP DE PEDIDOS
 * ============================================================
 * Maneja:
 * 1. Paso inicial obligatorio: ¿Para dónde va el pedido?
 * 2. Detección por GPS / mapa interactivo o selección manual de zona
 * 3. Motor de precios duales en tiempo real (Zona Centro/Local vs Precio Original)
 * 4. Menú interactivo + Armador de Pizzas (8, 12, 16, 24 rebanadas, Mitad y Mitad, extras)
 * 5. Carrito dinámico y generación de pedido formateado para WhatsApp con link de Google Maps
 */

(function () {
  "use strict";

  const STORAGE_CONFIG_KEY = "kokos_pizza_config_v1";
  const STORAGE_CUSTOMER_KEY = "kokos_pizza_customer_v1";

  // =========================================================================
  // ESTADO GLOBAL
  // =========================================================================
  const state = {
    config: loadConfig(),
    destinationConfirmed: false,
    orderMode: null, // 'envio' | 'recoger' | 'local'
    selectedZoneId: null,
    gps: null, // { lat, lng, distanceKm, autoType: 'descuento'|'original', source: 'gps'|'map' }
    cart: [], // Items sin precio congelado: recalculan si el cliente cambia zona/modalidad
    activeCategory: "pizzas",
    searchQuery: "",
    paymentMethod: "Efectivo",

    // Estado del modal Armar Pizza
    pizzaModal: {
      sizeId: null,
      primaryFlavorId: null,
      splitMode: "completa", // 'completa' | 'mitad'
      secondFlavorId: null,
      extraIds: [],
      notes: "",
      qty: 1
    },

    // Instancias de Leaflet (mapa del cliente)
    deliveryMap: null,
    storeMarker: null,
    zoneCircle: null,
    customerMarker: null,

    // Último pedido generado
    lastTicketText: "",
    lastWhatsAppUrl: ""
  };

  // =========================================================================
  // CARGA BAJO DEMANDA (Leaflet y admin.js)
  // =========================================================================
  const LEAFLET_CSS = {
    href: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
    integrity: "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
  };
  const LEAFLET_JS = {
    src: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
    integrity: "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
  };

  function loadAsset(el, label) {
    return new Promise((resolve, reject) => {
      el.addEventListener("load", () => resolve(), { once: true });
      el.addEventListener(
        "error",
        () => {
          el.remove(); // permite reintentar más tarde con un elemento limpio
          reject(new Error(`No se pudo cargar ${label}`));
        },
        { once: true }
      );
      document.head.appendChild(el);
    });
  }

  function loadScript(src, { integrity, crossOrigin } = {}) {
    const el = document.createElement("script");
    el.src = src;
    if (integrity) el.integrity = integrity;
    if (crossOrigin !== undefined) el.crossOrigin = crossOrigin;
    return loadAsset(el, src);
  }

  function loadStyle(href, { integrity, crossOrigin } = {}) {
    const el = document.createElement("link");
    el.rel = "stylesheet";
    el.href = href;
    if (integrity) el.integrity = integrity;
    if (crossOrigin !== undefined) el.crossOrigin = crossOrigin;
    return loadAsset(el, href);
  }

  let leafletPromise = null;
  /** Carga CSS + JS de Leaflet una sola vez; si falla, un nuevo intento vuelve a probar. */
  function loadLeaflet() {
    if (typeof window.L !== "undefined") return Promise.resolve(window.L);
    if (!leafletPromise) {
      leafletPromise = Promise.all([
        loadStyle(LEAFLET_CSS.href, { integrity: LEAFLET_CSS.integrity, crossOrigin: "" }),
        loadScript(LEAFLET_JS.src, { integrity: LEAFLET_JS.integrity, crossOrigin: "" })
      ])
        .then(() => {
          if (typeof window.L === "undefined") throw new Error("Leaflet no se inicializó");
          return window.L;
        })
        .catch((error) => {
          leafletPromise = null;
          throw error;
        });
    }
    return leafletPromise;
  }

  // =========================================================================
  // UTILIDADES
  // =========================================================================
  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadConfig() {
    const base = deepClone(window.KOKOS_DEFAULT_CONFIG);
    if (window.KokosSupabase?.isConfigured()) return base;
    try {
      const saved = localStorage.getItem(STORAGE_CONFIG_KEY);
      if (!saved) return base;
      const parsed = JSON.parse(saved);
      return {
        ...base,
        ...parsed,
        negocio: {
          ...base.negocio,
          ...(parsed.negocio || {}),
          ubicacionLocal: {
            ...base.negocio.ubicacionLocal,
            ...((parsed.negocio && parsed.negocio.ubicacionLocal) || {})
          }
        },
        tamanos: Array.isArray(parsed.tamanos) && parsed.tamanos.length ? parsed.tamanos : base.tamanos,
        zonas: Array.isArray(parsed.zonas) && parsed.zonas.length ? parsed.zonas : base.zonas,
        especialidades: Array.isArray(parsed.especialidades) && parsed.especialidades.length ? parsed.especialidades : base.especialidades,
        extras: Array.isArray(parsed.extras) ? parsed.extras : base.extras,
        complementos: Array.isArray(parsed.complementos) ? parsed.complementos : base.complementos
      };
    } catch (err) {
      console.warn("No se pudo leer config guardada, usando valores por defecto.", err);
      return base;
    }
  }

  function saveConfig(newConfig) {
    state.config = deepClone(newConfig);
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(state.config));
    } catch (err) {
      console.warn("No se pudo guardar config en localStorage", err);
    }
    refreshAllUI();
  }

  async function loadPublishedConfig() {
    if (!window.KokosSupabase?.isConfigured()) return false;
    const rows = await window.KokosSupabase.request("app_config?id=eq.main&select=config&limit=1", {
      auth: false,
      cache: "no-store"
    });
    const published = rows[0]?.config;
    if (!published || !published.negocio) return false;
    state.config = {
      ...deepClone(window.KOKOS_DEFAULT_CONFIG),
      ...published,
      negocio: { ...deepClone(window.KOKOS_DEFAULT_CONFIG.negocio), ...(published.negocio || {}) },
      tamanos: Array.isArray(published.tamanos) ? published.tamanos : window.KOKOS_DEFAULT_CONFIG.tamanos,
      zonas: Array.isArray(published.zonas) ? published.zonas : window.KOKOS_DEFAULT_CONFIG.zonas,
      especialidades: Array.isArray(published.especialidades) ? published.especialidades : window.KOKOS_DEFAULT_CONFIG.especialidades,
      extras: Array.isArray(published.extras) ? published.extras : window.KOKOS_DEFAULT_CONFIG.extras,
      complementos: Array.isArray(published.complementos) ? published.complementos : window.KOKOS_DEFAULT_CONFIG.complementos
    };
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(state.config));
    } catch (error) {
      console.warn("No se pudo guardar una copia local de la configuración publicada.", error);
    }
    return true;
  }

  function resetConfigToDefault() {
    localStorage.removeItem(STORAGE_CONFIG_KEY);
    state.config = deepClone(window.KOKOS_DEFAULT_CONFIG);
    refreshAllUI();
  }

  function money(value) {
    const num = Number(value) || 0;
    const formatted = Number.isInteger(num) ? String(num) : num.toFixed(2);
    return `${state.config.negocio.moneda || "$"}${formatted}`;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Distancia Haversine en kilómetros entre dos puntos lat/lng
  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  // =========================================================================
  // MOTOR DE TARIFA Y PRECIOS DUALES
  // =========================================================================
  function getSelectedZone() {
    if (!state.selectedZoneId) return null;
    return state.config.zonas.find((z) => z.id === state.selectedZoneId) || null;
  }

  /**
   * Determina si la tarifa actual es 'descuento' (Zona Centro / Local) o 'original' (Sin Descuento).
   */
  function getPricingMode() {
    if (state.orderMode === "recoger" || state.orderMode === "local") {
      return "descuento";
    }
    if (state.orderMode === "envio") {
      const zone = getSelectedZone();
      if (zone) {
        return zone.tipoPrecio === "descuento" ? "descuento" : "original";
      }
      if (state.gps && state.gps.autoType) {
        return state.gps.autoType;
      }
      return "original";
    }
    return "descuento";
  }

  function isDiscountActive() {
    return getPricingMode() === "descuento";
  }

  function getDeliveryFee() {
    if (state.orderMode !== "envio") return 0;
    const zone = getSelectedZone();
    return zone ? Number(zone.costoEnvio) || 0 : 0;
  }

  function getSizePrice(sizeObj) {
    if (!sizeObj) return { current: 0, original: 0, discount: 0 };
    const orig = Number(sizeObj.precioOriginal) || 0;
    const desc = Number(sizeObj.precioDescuento) || 0;
    const current = isDiscountActive() ? desc : orig;
    return {
      current,
      original: orig,
      discount: isDiscountActive() ? Math.max(0, orig - desc) : 0
    };
  }

  function getSidePrice(sideObj) {
    if (!sideObj) return { current: 0, original: 0, discount: 0 };
    const orig = Number(sideObj.precioOriginal) || 0;
    const desc = Number(sideObj.precioDescuento) || 0;
    const current = isDiscountActive() ? desc : orig;
    return {
      current,
      original: orig,
      discount: isDiscountActive() ? Math.max(0, orig - desc) : 0
    };
  }

  function getMaxPizzaSavings() {
    let maxSave = 0;
    state.config.tamanos.forEach((t) => {
      const diff = (Number(t.precioOriginal) || 0) - (Number(t.precioDescuento) || 0);
      if (diff > maxSave) maxSave = diff;
    });
    return maxSave;
  }

  function getModeLabel(mode) {
    if (mode === "envio") return "Envío a Domicilio";
    if (mode === "recoger") return "Recoger en Local";
    if (mode === "local") return "Comer en Local";
    return "Sin definir";
  }

  function getModeIcon(mode) {
    if (mode === "envio") return "🛵";
    if (mode === "recoger") return "🛍️";
    if (mode === "local") return "🍕";
    return "📍";
  }

  function getDestinationSummaryText() {
    if (state.orderMode === "recoger") return "Recoger en local · " + state.config.negocio.tiempoLocal;
    if (state.orderMode === "local") return "Consumo en mesa · Precio especial";
    if (state.orderMode === "envio") {
      const zone = getSelectedZone();
      const zoneName = zone ? zone.nombre : "Ubicación GPS";
      if (state.gps && typeof state.gps.distanceKm === "number") {
        return `${zoneName} (${state.gps.distanceKm.toFixed(1)} km)`;
      }
      return zoneName;
    }
    return "Selecciona tu ubicación";
  }

  // =========================================================================
  // PASO 1: SELECTOR DE DESTINO + MAPA INTERACTIVO + GPS
  // =========================================================================
  function openDestinationGate(allowClose) {
    const gate = document.getElementById("destination-gate");
    const closeBtn = document.getElementById("gate-close-btn");
    gate.classList.remove("hidden");
    closeBtn.classList.toggle("hidden", !allowClose);
    document.body.style.overflow = "hidden";

    renderZoneSelect();
    updateGateUI();

    if (state.orderMode === "envio") {
      setTimeout(() => initOrUpdateDeliveryMap(), 120);
    }
  }

  function closeDestinationGate() {
    const gate = document.getElementById("destination-gate");
    gate.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function renderZoneSelect() {
    const select = document.getElementById("zone-select");
    if (!select) return;
    const prev = state.selectedZoneId || "";
    const options = [
      `<option value="">— Selecciona tu colonia o zona —</option>`,
      ...state.config.zonas.map((z) => {
        const badge =
          z.tipoPrecio === "descuento"
            ? "✅ Precio con Descuento"
            : "🏷️ Precio Original (Sin Descuento)";
        const feeText = Number(z.costoEnvio) > 0 ? ` · Envío +${money(z.costoEnvio)}` : "";
        return `<option value="${escapeHtml(z.id)}">${escapeHtml(z.nombre)} — ${badge}${feeText}</option>`;
      })
    ];
    select.innerHTML = options.join("");
    select.value = prev;
  }

  function selectOrderMode(mode) {
    state.orderMode = mode;
    if (mode === "envio") {
      setTimeout(() => initOrUpdateDeliveryMap(), 100);
    }
    updateGateUI();
  }

  function updateGateUI() {
    // Resaltar tarjeta activa
    document.querySelectorAll(".mode-card").forEach((card) => {
      card.classList.toggle("selected", card.dataset.mode === state.orderMode);
    });

    const deliveryPanel = document.getElementById("delivery-zone-panel");
    const previewWrap = document.getElementById("gate-tariff-preview");
    const confirmBtn = document.getElementById("btn-confirm-destination");

    const isEnvio = state.orderMode === "envio";
    deliveryPanel.classList.toggle("hidden", !isEnvio);

    // Determinar si ya se puede confirmar
    const ready =
      state.orderMode === "recoger" ||
      state.orderMode === "local" ||
      (state.orderMode === "envio" && (Boolean(state.selectedZoneId) || Boolean(state.gps)));

    confirmBtn.disabled = !ready;

    if (!ready) {
      previewWrap.classList.add("hidden");
      confirmBtn.textContent = isEnvio
        ? "Detecta tu GPS o elige tu zona para continuar"
        : "Selecciona una opción para continuar";
      return;
    }

    // Mostrar preview de tarifa y los 4 precios de pizza en vivo
    previewWrap.classList.remove("hidden");
    const discountOn = isDiscountActive();
    const banner = document.getElementById("tariff-banner");
    const miniPrices = document.getElementById("tariff-mini-prices");

    banner.className = `tariff-banner ${discountOn ? "is-discount" : "is-original"}`;

    if (discountOn) {
      const originLabel =
        state.orderMode === "envio"
          ? `Zona Centro (${getSelectedZone()?.nombre || "Dentro de radio"})`
          : getModeLabel(state.orderMode);
      banner.innerHTML = `<span>🎉</span><span>¡Aplica Precio con Descuento! · ${escapeHtml(originLabel)}</span>`;
      confirmBtn.textContent = "Ver Menú con Precio Especial →";
    } else {
      const zoneName = getSelectedZone()?.nombre || "Fuera de Zona Centro";
      const extraFee = getDeliveryFee();
      const feeNote = extraFee > 0 ? ` (+${money(extraFee)} envío)` : "";
      banner.innerHTML = `<span>🏷️</span><span>${escapeHtml(zoneName)} · Aplica Precio Original (sin descuento)${feeNote}</span>`;
      confirmBtn.textContent = "Ver Menú con mis precios →";
    }

    miniPrices.innerHTML = state.config.tamanos
      .map((t) => {
        const p = getSizePrice(t);
        const oldHtml =
          p.discount > 0 ? `<span class="mini-price-old">${money(p.original)}</span>` : "";
        return `
          <div class="mini-price-item">
            <span class="mini-price-slices">${t.rebanadas} reb.</span>
            <span class="mini-price-val">${money(p.current)}</span>
            ${oldHtml}
          </div>
        `;
      })
      .join("");
  }

  let mapWarningShown = false;

  async function initOrUpdateDeliveryMap() {
    const mapEl = document.getElementById("delivery-map");
    if (!mapEl) return;

    if (typeof window.L === "undefined") {
      try {
        await loadLeaflet();
      } catch (error) {
        console.warn("Leaflet no disponible; se usará la lista de zonas.", error);
        if (state.orderMode === "envio" && !state.deliveryMap) {
          mapEl.innerHTML =
            '<div style="padding:18px;font-size:0.82rem;color:#52525b;text-align:center;">El mapa interactivo requiere conexión a internet. Puedes usar el botón de GPS o elegir tu zona manualmente abajo.</div>';
          if (!mapWarningShown) {
            mapWarningShown = true;
            showToast("No se pudo cargar el mapa. Elige tu zona en la lista.");
          }
        }
        return;
      }
      // Durante la espera el cliente pudo cambiar de modo o ya existe el mapa (llamadas concurrentes)
      if (state.orderMode !== "envio" || state.deliveryMap) return;
    }

    const storeLat = Number(state.config.negocio.ubicacionLocal.lat) || 19.432608;
    const storeLng = Number(state.config.negocio.ubicacionLocal.lng) || -99.133209;
    const radiusMeters = (Number(state.config.negocio.radioZonaCentroKm) || 2.5) * 1000;

    if (!state.deliveryMap) {
      mapEl.innerHTML = ""; // quita el aviso de fallback de un intento anterior
      state.deliveryMap = L.map("delivery-map", {
        zoomControl: true,
        attributionControl: false
      }).setView([storeLat, storeLng], 13);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
      }).addTo(state.deliveryMap);

      const storeIcon = L.divIcon({
        className: "kokos-store-pin",
        html: '<div style="background:#18181b;color:#fff;padding:4px 8px;border-radius:999px;font-weight:800;font-size:11px;white-space:nowrap;border:2px solid #f97316;box-shadow:0 4px 10px rgba(0,0,0,.35);">🍕 Kokos Pizza</div>',
        iconSize: [106, 26],
        iconAnchor: [53, 13]
      });

      state.storeMarker = L.marker([storeLat, storeLng], { icon: storeIcon }).addTo(state.deliveryMap);

      state.zoneCircle = L.circle([storeLat, storeLng], {
        radius: radiusMeters,
        color: "#16a34a",
        weight: 2,
        fillColor: "#22c55e",
        fillOpacity: 0.16
      }).addTo(state.deliveryMap);

      // Al tocar el mapa, colocamos el pin de entrega y clasificamos la zona automáticamente
      state.deliveryMap.on("click", (e) => {
        setCustomerLocation(e.latlng.lat, e.latlng.lng, "map");
      });
    } else {
      state.storeMarker.setLatLng([storeLat, storeLng]);
      state.zoneCircle.setLatLng([storeLat, storeLng]);
      state.zoneCircle.setRadius(radiusMeters);
    }

    if (state.gps) {
      placeCustomerMarker(state.gps.lat, state.gps.lng);
    }

    setTimeout(() => {
      if (state.deliveryMap) state.deliveryMap.invalidateSize();
    }, 120);
  }

  function placeCustomerMarker(lat, lng) {
    if (!state.deliveryMap || typeof window.L === "undefined") return;
    if (!state.customerMarker) {
      const pinIcon = L.divIcon({
        className: "kokos-user-pin",
        html: '<div style="width:28px;height:28px;background:#dc2626;border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,.38);"></div>',
        iconSize: [28, 28],
        iconAnchor: [14, 28]
      });
      state.customerMarker = L.marker([lat, lng], {
        icon: pinIcon,
        draggable: true
      }).addTo(state.deliveryMap);

      state.customerMarker.on("dragend", (e) => {
        const pos = e.target.getLatLng();
        setCustomerLocation(pos.lat, pos.lng, "map");
      });
    } else {
      state.customerMarker.setLatLng([lat, lng]);
    }
    state.deliveryMap.setView([lat, lng], Math.max(state.deliveryMap.getZoom(), 14));
  }

  function setCustomerLocation(lat, lng, source) {
    const storeLat = Number(state.config.negocio.ubicacionLocal.lat);
    const storeLng = Number(state.config.negocio.ubicacionLocal.lng);
    const radioCentro = Number(state.config.negocio.radioZonaCentroKm) || 2.5;
    const radioMax = Number(state.config.negocio.radioMaximoEnvioKm) || 12;

    const distanceKm = haversineKm(storeLat, storeLng, lat, lng);
    const isCentro = distanceKm <= radioCentro;
    const autoType = isCentro ? "descuento" : "original";

    state.gps = { lat, lng, distanceKm, autoType, source };

    // Sincronizar automáticamente el selector de zonas con la tarifa detectada
    const matchingZone =
      state.config.zonas.find((z) => z.tipoPrecio === autoType) || state.config.zonas[0];
    if (matchingZone) {
      state.selectedZoneId = matchingZone.id;
      const select = document.getElementById("zone-select");
      if (select) select.value = matchingZone.id;
    }

    placeCustomerMarker(lat, lng);

    const fb = document.getElementById("gps-feedback");
    if (fb) {
      fb.classList.remove("hidden", "info", "success", "warn", "error");
      if (distanceKm > radioMax) {
        fb.classList.add("warn");
        fb.textContent = `⚠️ Ubicación a ${distanceKm.toFixed(1)} km del local (fuera de Zona Centro). Aplica Precio Original; confirma cobertura por WhatsApp.`;
      } else if (isCentro) {
        fb.classList.add("success");
        fb.textContent = `✅ ¡Estás a ${distanceKm.toFixed(1)} km del local (Zona Centro)! Aplica precio con descuento.`;
      } else {
        fb.classList.add("warn");
        fb.textContent = `📍 Estás a ${distanceKm.toFixed(1)} km (fuera de Zona Centro · radio ${radioCentro} km). Aplica Precio Original sin descuento.`;
      }
    }

    updateGateUI();
    updateCheckoutGpsUI();
    if (state.destinationConfirmed) {
      refreshPricingAndCartUI();
    }
  }

  function requestBrowserGps(onDone) {
    const fb = document.getElementById("gps-feedback");
    const btnText = document.getElementById("btn-detect-gps-text");

    if (!navigator.geolocation) {
      if (fb) {
        fb.classList.remove("hidden", "info", "success", "warn");
        fb.classList.add("error");
        fb.textContent = "Tu navegador no soporta GPS. Toca tu ubicación en el mapa o elige tu zona manualmente.";
      }
      showToast("GPS no disponible en este navegador");
      return;
    }

    if (btnText) btnText.textContent = "Obteniendo ubicación GPS...";
    if (fb) {
      fb.classList.remove("hidden", "success", "warn", "error");
      fb.classList.add("info");
      fb.textContent = "Solicitando permiso de ubicación a tu celular...";
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (btnText) btnText.textContent = "Actualizar mi ubicación GPS";
        const { latitude, longitude } = position.coords;
        setCustomerLocation(latitude, longitude, "gps");
        showToast("📍 Ubicación GPS detectada");
        if (typeof onDone === "function") onDone(true);
      },
      (err) => {
        if (btnText) btnText.textContent = "Detectar mi ubicación con GPS";
        let reason = "No pudimos leer tu GPS. Toca tu casa en el mapa o elige tu zona abajo.";
        if (err && err.code === 1) {
          reason = "Permiso de ubicación denegado. Puedes marcar tu casa en el mapa o elegir tu zona manualmente.";
        }
        if (fb) {
          fb.classList.remove("hidden", "info", "success", "warn");
          fb.classList.add("error");
          fb.textContent = reason;
        }
        showToast("Elige tu zona o toca el mapa");
        if (typeof onDone === "function") onDone(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  // =========================================================================
  // RENDERIZADO DEL MENÚ Y PRECIOS DINÁMICOS
  // =========================================================================
  function refreshAllUI() {
    const neg = state.config.negocio;

    // Textos de marca
    document.title = `${neg.nombre} · Haz tu pedido por WhatsApp`;
    setText("gate-brand-name", neg.nombre);
    setText("gate-brand-slogan", neg.slogan);
    setText("gate-store-hours", neg.horario);
    setText("hero-store-name", neg.nombre);
    setText("hero-store-slogan", neg.slogan);
    setText("hero-hours-chip", `🕐 ${neg.horario}`);
    setText("footer-store-name", neg.nombre);
    setText("footer-store-address", neg.direccionLocal);

    const maxSave = getMaxPizzaSavings();
    setText(
      "mode-recoger-desc",
      `Listo en ${neg.tiempoLocal}${maxSave > 0 ? ` · Ahorra hasta ${money(maxSave)} por pizza` : ""}`
    );

    // Banner de advertencia si WhatsApp es el de ejemplo
    const waClean = String(neg.whatsapp || "").replace(/\D/g, "");
    const setupBanner = document.getElementById("whatsapp-setup-banner");
    if (setupBanner) {
      setupBanner.classList.toggle("hidden", waClean.length >= 10 && waClean !== "5210000000000");
    }

    renderZoneSelect();
    refreshPricingAndCartUI();
  }

  function refreshPricingAndCartUI() {
    renderTopHeaderBar();
    renderActiveTariffStrip();
    renderSizesShowcase();
    renderMenuLists();
    renderFloatingCart();
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function renderTopHeaderBar() {
    const discountOn = isDiscountActive();
    setText("header-mode-label", `${getModeIcon(state.orderMode)} ${getModeLabel(state.orderMode)}`);
    setText("header-zone-sub", getDestinationSummaryText());

    const pill = document.getElementById("header-tariff-pill");
    if (pill) {
      pill.className = `tariff-pill ${discountOn ? "pill-discount" : "pill-original"}`;
      pill.textContent = discountOn ? "Con descuento" : "Precio original";
    }

    const etaChip = document.getElementById("hero-eta-chip");
    if (etaChip) {
      etaChip.textContent =
        state.orderMode === "envio"
          ? `🛵 Envío ${state.config.negocio.tiempoEnvio}`
          : `⏱️ Listo en ${state.config.negocio.tiempoLocal}`;
    }
  }

  function renderActiveTariffStrip() {
    const strip = document.getElementById("active-tariff-strip");
    if (!strip) return;
    const discountOn = isDiscountActive();
    strip.className = `active-tariff-strip ${discountOn ? "is-discount" : "is-original"}`;

    if (discountOn) {
      strip.innerHTML = `
        <div>
          <strong>🎉 ${escapeHtml(state.config.negocio.etiquetaDescuento)}</strong>
          <small>Precios con descuento activados en todo el menú (${escapeHtml(getDestinationSummaryText())}).</small>
        </div>
        <button type="button" class="btn-link-sm" id="strip-change-btn">Cambiar</button>
      `;
    } else {
      const fee = getDeliveryFee();
      const feeMsg = fee > 0 ? ` · Costo de envío adicional: ${money(fee)}.` : "";
      strip.innerHTML = `
        <div>
          <strong>🏷️ ${escapeHtml(state.config.negocio.etiquetaOriginal)}</strong>
          <small>Pedido para ${escapeHtml(getDestinationSummaryText())}: aplica precio original sin descuento.${feeMsg}</small>
        </div>
        <button type="button" class="btn-link-sm" id="strip-change-btn">Cambiar</button>
      `;
    }

    const btn = document.getElementById("strip-change-btn");
    if (btn) btn.addEventListener("click", () => openDestinationGate(true));
  }

  function renderSizesShowcase() {
    const grid = document.getElementById("sizes-grid");
    if (!grid) return;
    const discountOn = isDiscountActive();
    setText(
      "sizes-subtitle",
      discountOn
        ? "Precios con descuento Zona Centro / Local · Toca un tamaño para armar tu pizza"
        : "Precios originales para tu zona · Toca un tamaño para armar tu pizza"
    );

    grid.innerHTML = state.config.tamanos
      .map((t) => {
        const p = getSizePrice(t);
        return `
          <button type="button" class="size-showcase-card" data-quick-size="${escapeHtml(t.id)}">
            ${t.badge ? `<span class="size-badge">${escapeHtml(t.badge)}</span>` : ""}
            <span class="size-slices-tag">🍕 ${t.rebanadas} rebanadas</span>
            <span class="size-name">${escapeHtml(t.nombre)}</span>
            <span class="size-serves">${escapeHtml(t.porciones || "")}</span>
            <div class="size-price-row">
              <span class="size-price-main">${money(p.current)}</span>
              ${p.discount > 0 ? `<span class="size-price-old">${money(p.original)}</span>` : ""}
              ${p.discount > 0 ? `<span class="size-save-chip">-${money(p.discount)}</span>` : ""}
            </div>
          </button>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-quick-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const firstFlavor = state.config.especialidades.find((f) => f.disponible !== false);
        openPizzaModal(firstFlavor ? firstFlavor.id : null, btn.dataset.quickSize);
      });
    });
  }

  function renderMenuLists() {
    const q = state.searchQuery.trim().toLowerCase();

    // Precio mínimo "Desde $..."
    const minSize = state.config.tamanos.reduce((min, t) => {
      const p = getSizePrice(t).current;
      return min === null || p < min ? p : min;
    }, null);

    const minOrig = state.config.tamanos.reduce((min, t) => {
      const p = Number(t.precioOriginal) || 0;
      return min === null || p < min ? p : min;
    }, null);

    // 1. Pizzas
    const pizzasFiltered = state.config.especialidades.filter((item) => {
      if (!q) return true;
      return (
        item.nombre.toLowerCase().includes(q) ||
        (item.descripcion || "").toLowerCase().includes(q) ||
        (item.tag || "").toLowerCase().includes(q)
      );
    });

    const pizzasList = document.getElementById("pizzas-list");
    if (pizzasList) {
      pizzasList.innerHTML = pizzasFiltered
        .map((item) => {
          const soldOut = item.disponible === false;
          const extra = Number(item.cargoExtra) || 0;
          const fromPrice = (minSize || 0) + extra;
          const fromOrig = (minOrig || 0) + extra;
          return `
            <article class="product-card is-clickable ${soldOut ? "is-soldout" : ""}" data-open-pizza="${escapeHtml(item.id)}">
              <div class="product-avatar">${escapeHtml(item.emoji || "🍕")}</div>
              <div class="product-info">
                <div class="product-head">
                  <span class="product-title">${escapeHtml(item.nombre)}</span>
                  ${item.tag ? `<span class="product-tag">${escapeHtml(item.tag)}</span>` : ""}
                  ${soldOut ? `<span class="product-tag" style="background:#fee2e2;color:#b91c1c;">Agotada</span>` : ""}
                </div>
                <p class="product-desc">${escapeHtml(item.descripcion || "")}</p>
                <div class="product-price-line">
                  <span class="product-price">Desde ${money(fromPrice)}</span>
                  ${isDiscountActive() && fromOrig > fromPrice ? `<span class="product-price-old">${money(fromOrig)}</span>` : ""}
                </div>
              </div>
              <button type="button" class="btn-add-pill" data-open-pizza="${escapeHtml(item.id)}">
                + Armar
              </button>
            </article>
          `;
        })
        .join("");

      pizzasList.querySelectorAll("[data-open-pizza]").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          openPizzaModal(el.dataset.openPizza, null);
        });
      });
    }

    // 2. Complementos & 3. Bebidas
    const renderSimpleCategory = (cat, containerId) => {
      const items = state.config.complementos.filter((item) => {
        if (item.categoria !== cat) return false;
        if (!q) return true;
        return (
          item.nombre.toLowerCase().includes(q) ||
          (item.descripcion || "").toLowerCase().includes(q)
        );
      });

      const listEl = document.getElementById(containerId);
      if (!listEl) return 0;

      listEl.innerHTML = items
        .map((item) => {
          const soldOut = item.disponible === false;
          const p = getSidePrice(item);
          const groups = Array.isArray(item.gruposOpciones) ? item.gruposOpciones : [];
          const optionsHtml = groups.map((group) => `
            <label class="side-option-label">
              <span>${escapeHtml(group.nombre)}${group.requerido ? " *" : ""}</span>
              <select class="select-input" data-side-group="${escapeHtml(group.id)}">
                <option value="">${group.requerido ? "Elige una opción" : "Sin selección"}</option>
                ${(group.opciones || []).map((option) => `<option value="${escapeHtml(option.id)}">${escapeHtml(option.nombre)}${Number(option.precioDelta) ? ` (+${money(option.precioDelta)})` : ""}</option>`).join("")}
              </select>
            </label>
          `).join("");
          const cartItems = state.cart.filter((entry) => entry.type === "side" && entry.sideId === item.id);
          const cartHtml = cartItems.map((entry) => {
            const labels = entry.variants.map((variant) => {
              const group = groups.find((candidate) => candidate.id === variant.groupId);
              const option = group?.opciones?.find((candidate) => candidate.id === variant.optionId);
              return option ? `${group.nombre}: ${option.nombre}` : "";
            }).filter(Boolean).join(", ");
            return `<div class="side-cart-row"><span>${escapeHtml(labels || item.nombre)} × ${entry.qty}</span><div class="inline-stepper"><button type="button" data-side-dec="${escapeHtml(entry.uid)}" aria-label="Restar">−</button><button type="button" data-side-inc="${escapeHtml(entry.uid)}" aria-label="Sumar">+</button></div></div>`;
          }).join("");

          return `
            <article class="product-card ${groups.length ? "product-card-options" : ""} ${soldOut ? "is-soldout" : ""}">
              <div class="product-avatar">${escapeHtml(item.emoji || "🍗")}</div>
              <div class="product-info">
                <div class="product-head">
                  <span class="product-title">${escapeHtml(item.nombre)}</span>
                  ${soldOut ? `<span class="product-tag" style="background:#fee2e2;color:#b91c1c;">Agotado</span>` : ""}
                </div>
                <p class="product-desc">${escapeHtml(item.descripcion || "")}</p>
                <div class="product-price-line">
                  <span class="product-price">${money(p.current)}</span>
                  ${p.discount > 0 ? `<span class="product-price-old">${money(p.original)}</span>` : ""}
                </div>
                ${optionsHtml ? `<div class="side-options">${optionsHtml}</div>` : ""}
                ${cartHtml}
              </div>
              ${soldOut ? "" : `<button type="button" class="btn-add-pill" data-side-add="${escapeHtml(item.id)}">+ Agregar</button>`}
            </article>
          `;
        })
        .join("");

      listEl.querySelectorAll("[data-side-add]").forEach((b) => {
        b.addEventListener("click", () => addSideToCart(b.dataset.sideAdd, b.closest(".product-card")));
      });
      listEl.querySelectorAll("[data-side-inc]").forEach((b) => {
        b.addEventListener("click", () => adjustSideQty(b.dataset.sideInc, 1));
      });
      listEl.querySelectorAll("[data-side-dec]").forEach((b) => {
        b.addEventListener("click", () => adjustSideQty(b.dataset.sideDec, -1));
      });

      return items.length;
    };

    const compCount = renderSimpleCategory("complementos", "complementos-list");
    const bebCount = renderSimpleCategory("bebidas", "bebidas-list");

    // Mostrar/ocultar secciones según búsqueda o pestaña activa
    const secPizzas = document.getElementById("sec-pizzas");
    const secComp = document.getElementById("sec-complementos");
    const secBeb = document.getElementById("sec-bebidas");
    const emptyEl = document.getElementById("empty-search-state");

    if (q) {
      secPizzas.classList.toggle("hidden", pizzasFiltered.length === 0);
      secComp.classList.toggle("hidden", compCount === 0);
      secBeb.classList.toggle("hidden", bebCount === 0);
      emptyEl.classList.toggle("hidden", pizzasFiltered.length + compCount + bebCount > 0);
    } else {
      emptyEl.classList.add("hidden");
      secPizzas.classList.toggle("hidden", state.activeCategory !== "pizzas");
      secComp.classList.toggle("hidden", state.activeCategory !== "complementos");
      secBeb.classList.toggle("hidden", state.activeCategory !== "bebidas");
    }
  }

  // =========================================================================
  // MODAL: ARMAR PIZZA (TAMAÑOS, MITAD Y MITAD, EXTRAS)
  // =========================================================================
  function openPizzaModal(flavorId, preselectedSizeId) {
    const availFlavors = state.config.especialidades.filter((f) => f.disponible !== false);
    if (!availFlavors.length || !state.config.tamanos.length) return;

    const primary = availFlavors.find((f) => f.id === flavorId) || availFlavors[0];
    const defaultSize =
      state.config.tamanos.find((t) => t.id === preselectedSizeId) ||
      state.config.tamanos[1] ||
      state.config.tamanos[0];
    const secondDefault = availFlavors.find((f) => f.id !== primary.id) || primary;

    state.pizzaModal = {
      sizeId: defaultSize.id,
      primaryFlavorId: primary.id,
      splitMode: "completa",
      secondFlavorId: secondDefault.id,
      extraIds: [],
      notes: "",
      qty: 1
    };

    renderPizzaModal();
    document.getElementById("pizza-modal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function renderPizzaModal() {
    const pm = state.pizzaModal;
    const availFlavors = state.config.especialidades.filter((f) => f.disponible !== false);
    const primary = availFlavors.find((f) => f.id === pm.primaryFlavorId) || availFlavors[0];

    setText("pm-emoji", primary.emoji || "🍕");
    setText("pm-title", primary.nombre);
    setText("pm-desc", primary.descripcion || "");

    // Selector de sabor principal
    const primarySel = document.getElementById("pm-primary-flavor");
    primarySel.innerHTML = availFlavors
      .map(
        (f) =>
          `<option value="${escapeHtml(f.id)}">${escapeHtml(f.emoji || "🍕")} ${escapeHtml(f.nombre)}${Number(f.cargoExtra) > 0 ? ` (+${money(f.cargoExtra)})` : ""}</option>`
      )
      .join("");
    primarySel.value = pm.primaryFlavorId;

    // Selector de segundo sabor (Mitad y Mitad)
    const secondSel = document.getElementById("pm-second-flavor");
    secondSel.innerHTML = availFlavors
      .map(
        (f) =>
          `<option value="${escapeHtml(f.id)}">${escapeHtml(f.emoji || "🍕")} ${escapeHtml(f.nombre)}${Number(f.cargoExtra) > 0 ? ` (+${money(f.cargoExtra)})` : ""}</option>`
      )
      .join("");
    secondSel.value = pm.secondFlavorId;

    // Botones Completa / Mitad y Mitad
    document.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.split === pm.splitMode);
    });
    document
      .getElementById("pm-second-flavor-wrap")
      .classList.toggle("hidden", pm.splitMode !== "mitad");

    // Tamaños
    const sizesWrap = document.getElementById("pm-sizes-options");
    sizesWrap.innerHTML = state.config.tamanos
      .map((t) => {
        const p = getSizePrice(t);
        const sel = t.id === pm.sizeId ? "selected" : "";
        return `
          <button type="button" class="pm-size-opt ${sel}" data-pm-size="${escapeHtml(t.id)}">
            <strong>${escapeHtml(t.nombre)}</strong>
            <span class="pm-slices">${t.rebanadas} rebanadas · ${escapeHtml(t.porciones || "")}</span>
            <div class="pm-price-line">
              <span class="pm-price">${money(p.current)}</span>
              ${p.discount > 0 ? `<span class="pm-old">${money(p.original)}</span>` : ""}
            </div>
          </button>
        `;
      })
      .join("");

    sizesWrap.querySelectorAll("[data-pm-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.pizzaModal.sizeId = btn.dataset.pmSize;
        renderPizzaModal();
      });
    });

    // Extras
    const extrasWrap = document.getElementById("pm-extras-list");
    const availExtras = state.config.extras.filter((e) => e.disponible !== false);
    extrasWrap.innerHTML = availExtras
      .map((ex) => {
        const checked = pm.extraIds.includes(ex.id) ? "checked" : "";
        return `
          <label class="extra-row">
            <span class="extra-row-left">
              <input type="checkbox" value="${escapeHtml(ex.id)}" ${checked} />
              <span>${escapeHtml(ex.nombre)}</span>
            </span>
            <span class="extra-price">+${money(ex.precio)}</span>
          </label>
        `;
      })
      .join("");

    extrasWrap.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
      chk.addEventListener("change", () => {
        if (chk.checked) {
          if (!state.pizzaModal.extraIds.includes(chk.value)) {
            state.pizzaModal.extraIds.push(chk.value);
          }
        } else {
          state.pizzaModal.extraIds = state.pizzaModal.extraIds.filter((id) => id !== chk.value);
        }
        updatePizzaModalTotal();
      });
    });

    const notesEl = document.getElementById("pm-notes");
    if (notesEl.value !== pm.notes) notesEl.value = pm.notes;

    setText("pm-qty-val", String(pm.qty));
    updatePizzaModalTotal();
  }

  function calculatePizzaUnitPrice(sizeId, primaryFlavorId, splitMode, secondFlavorId, extraIds) {
    const size = state.config.tamanos.find((t) => t.id === sizeId);
    const p = getSizePrice(size);
    const f1 = state.config.especialidades.find((f) => f.id === primaryFlavorId);
    const f2 =
      splitMode === "mitad"
        ? state.config.especialidades.find((f) => f.id === secondFlavorId)
        : null;
    const flavorCharge = Math.max(Number(f1?.cargoExtra) || 0, Number(f2?.cargoExtra) || 0);

    const extrasTotal = (extraIds || []).reduce((sum, id) => {
      const ex = state.config.extras.find((e) => e.id === id);
      return sum + (Number(ex?.precio) || 0);
    }, 0);

    return {
      unitCurrent: p.current + flavorCharge + extrasTotal,
      unitOriginal: p.original + flavorCharge + extrasTotal,
      unitDiscount: p.discount
    };
  }

  function updatePizzaModalTotal() {
    const pm = state.pizzaModal;
    const calc = calculatePizzaUnitPrice(
      pm.sizeId,
      pm.primaryFlavorId,
      pm.splitMode,
      pm.secondFlavorId,
      pm.extraIds
    );
    const total = calc.unitCurrent * pm.qty;
    setText("pm-add-btn", `Agregar al pedido · ${money(total)}`);
  }

  function addConfiguredPizzaToCart() {
    const pm = state.pizzaModal;
    state.cart.push({
      uid: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      type: "pizza",
      sizeId: pm.sizeId,
      primaryFlavorId: pm.primaryFlavorId,
      splitMode: pm.splitMode,
      secondFlavorId: pm.splitMode === "mitad" ? pm.secondFlavorId : null,
      extraIds: [...pm.extraIds],
      notes: (pm.notes || "").trim(),
      qty: pm.qty
    });

    closeModal("pizza-modal");
    renderFloatingCart();
    showToast("🍕 Pizza agregada a tu pedido");
  }

  // =========================================================================
  // CARRITO Y CÁLCULOS EN TIEMPO REAL
  // =========================================================================
  function addSideToCart(sideId, card) {
    const product = state.config.complementos.find((entry) => entry.id === sideId);
    const groups = Array.isArray(product?.gruposOpciones) ? product.gruposOpciones : [];
    const variants = [];
    for (const group of groups) {
      const optionId = card.querySelector(`[data-side-group="${CSS.escape(group.id)}"]`)?.value || "";
      if (group.requerido && !optionId) {
        showToast(`Elige ${group.nombre.toLowerCase()}`);
        return;
      }
      if (optionId) variants.push({ groupId: group.id, optionId });
    }
    const variantKey = JSON.stringify(variants);
    const existing = state.cart.find((entry) =>
      entry.type === "side" && entry.sideId === sideId && JSON.stringify(entry.variants || []) === variantKey
    );
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({
        uid: "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        type: "side",
        sideId,
        variants,
        qty: 1
      });
    }
    renderMenuLists();
    renderFloatingCart();
    showToast("Agregado a tu pedido");
  }

  function adjustSideQty(uid, delta) {
    const idx = state.cart.findIndex((c) => c.type === "side" && c.uid === uid);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    }
    renderMenuLists();
    renderFloatingCart();
  }

  function adjustCartItemQty(uid, delta) {
    const idx = state.cart.findIndex((c) => c.uid === uid);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    }
    renderMenuLists();
    renderFloatingCart();
    renderCheckoutContent();
    if (state.cart.length === 0) {
      closeModal("checkout-modal");
    }
  }

  function evaluateCart() {
    let subtotalCurrent = 0;
    let subtotalOriginal = 0;
    let totalItems = 0;

    const lines = state.cart
      .map((item) => {
        if (item.type === "pizza") {
          const size = state.config.tamanos.find((t) => t.id === item.sizeId);
          const f1 = state.config.especialidades.find((f) => f.id === item.primaryFlavorId);
          const f2 =
            item.splitMode === "mitad"
              ? state.config.especialidades.find((f) => f.id === item.secondFlavorId)
              : null;
          if (!size || !f1) return null;

          const extrasObjs = (item.extraIds || [])
            .map((id) => state.config.extras.find((e) => e.id === id))
            .filter(Boolean);

          const calc = calculatePizzaUnitPrice(
            item.sizeId,
            item.primaryFlavorId,
            item.splitMode,
            item.secondFlavorId,
            item.extraIds
          );

          const lineCurrent = calc.unitCurrent * item.qty;
          const lineOriginal = calc.unitOriginal * item.qty;
          subtotalCurrent += lineCurrent;
          subtotalOriginal += lineOriginal;
          totalItems += item.qty;

          const flavorText =
            item.splitMode === "mitad" && f2 && f2.id !== f1.id
              ? `Mitad ${f1.nombre} / Mitad ${f2.nombre}`
              : f1.nombre;

          return {
            uid: item.uid,
            qty: item.qty,
            title: `Pizza ${size.nombre} (${size.rebanadas} reb.)`,
            flavorText,
            extrasText: extrasObjs.map((e) => `${e.nombre} (+${money(e.precio)})`).join(", "),
            notes: item.notes,
            lineCurrent,
            lineOriginal,
            lineSavings: Math.max(0, lineOriginal - lineCurrent)
          };
        }

        if (item.type === "side") {
          const side = state.config.complementos.find((s) => s.id === item.sideId);
          if (!side) return null;
          const p = getSidePrice(side);
          const variants = (item.variants || []).map((variant) => {
            const group = side.gruposOpciones?.find((entry) => entry.id === variant.groupId);
            return group?.opciones?.find((entry) => entry.id === variant.optionId);
          }).filter(Boolean);
          const adjustment = variants.reduce((sum, option) => sum + (Number(option.precioDelta) || 0), 0);
          const lineCurrent = (p.current + adjustment) * item.qty;
          const lineOriginal = (p.original + adjustment) * item.qty;
          subtotalCurrent += lineCurrent;
          subtotalOriginal += lineOriginal;
          totalItems += item.qty;

          return {
            uid: item.uid,
            qty: item.qty,
            title: side.nombre,
            flavorText: variants.map((option) => option.nombre).join(", "),
            extrasText: "",
            notes: "",
            lineCurrent,
            lineOriginal,
            lineSavings: Math.max(0, lineOriginal - lineCurrent)
          };
        }
        return null;
      })
      .filter(Boolean);

    const deliveryFee = getDeliveryFee();
    const totalSavings = Math.max(0, subtotalOriginal - subtotalCurrent);
    const grandTotal = subtotalCurrent + deliveryFee;

    return {
      lines,
      totalItems,
      subtotalCurrent,
      subtotalOriginal,
      totalSavings,
      deliveryFee,
      grandTotal
    };
  }

  function renderFloatingCart() {
    const bar = document.getElementById("floating-cart-bar");
    if (!bar) return;
    const summary = evaluateCart();

    if (summary.totalItems === 0) {
      bar.classList.add("hidden");
      return;
    }

    bar.classList.remove("hidden");
    setText("cart-count-badge", String(summary.totalItems));
    setText("cart-total-label", money(summary.grandTotal));

    const hint = document.getElementById("cart-savings-hint");
    if (hint) {
      if (summary.totalSavings > 0) {
        hint.textContent = `🎉 Ahorras ${money(summary.totalSavings)} (Zona Centro / Local)`;
      } else {
        hint.textContent =
          state.orderMode === "envio"
            ? `Tarifa: Precio Original · ${getSelectedZone()?.nombre || "Envío"}`
            : "Listo para enviar por WhatsApp";
      }
    }
  }

  // =========================================================================
  // CHECKOUT Y GENERACIÓN DE TICKET WHATSAPP
  // =========================================================================
  function openCheckoutModal() {
    if (state.cart.length === 0) {
      showToast("Agrega al menos un producto primero");
      return;
    }
    loadSavedCustomerFields();
    document.getElementById("checkout-form-view").classList.remove("hidden");
    document.getElementById("checkout-footer").classList.remove("hidden");
    document.getElementById("checkout-success-view").classList.add("hidden");
    document.getElementById("co-error-msg").classList.add("hidden");

    renderCheckoutContent();
    document.getElementById("checkout-modal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function renderCheckoutContent() {
    const summary = evaluateCart();
    const discountOn = isDiscountActive();

    setText("co-dest-icon", getModeIcon(state.orderMode));
    setText(
      "co-dest-mode",
      `${getModeLabel(state.orderMode)}${state.orderMode === "envio" ? ` · ${getSelectedZone()?.nombre || "GPS"}` : ""}`
    );
    setText(
      "co-dest-tariff",
      discountOn ? state.config.negocio.etiquetaDescuento : state.config.negocio.etiquetaOriginal
    );

    // Mostrar/ocultar sección de dirección
    document
      .getElementById("co-delivery-fields")
      .classList.toggle("hidden", state.orderMode !== "envio");

    updateCheckoutGpsUI();

    // Lista de productos
    const listEl = document.getElementById("co-items-list");
    listEl.innerHTML = summary.lines
      .map((line) => {
        const metaParts = [];
        if (line.flavorText) metaParts.push(line.flavorText);
        if (line.extrasText) metaParts.push(`Extras: ${line.extrasText}`);
        if (line.notes) metaParts.push(`Nota: "${line.notes}"`);

        return `
          <div class="co-item">
            <div class="co-item-info">
              <div class="co-item-title">${escapeHtml(line.title)}</div>
              ${metaParts.length ? `<div class="co-item-meta">${escapeHtml(metaParts.join(" · "))}</div>` : ""}
              <div class="co-item-price">
                <span>${money(line.lineCurrent)}</span>
                ${line.lineSavings > 0 ? `<span class="product-price-old">${money(line.lineOriginal)}</span>` : ""}
              </div>
            </div>
            <div class="co-item-actions">
              <button type="button" class="co-qty-btn" data-co-dec="${escapeHtml(line.uid)}">−</button>
              <strong>${line.qty}</strong>
              <button type="button" class="co-qty-btn" data-co-inc="${escapeHtml(line.uid)}">+</button>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-co-dec]").forEach((b) => {
      b.addEventListener("click", () => adjustCartItemQty(b.dataset.coDec, -1));
    });
    listEl.querySelectorAll("[data-co-inc]").forEach((b) => {
      b.addEventListener("click", () => adjustCartItemQty(b.dataset.coInc, 1));
    });

    // Desglose de totales
    const totalsCard = document.getElementById("co-totals-card");
    const envRow =
      state.orderMode === "envio"
        ? `<div class="tot-row"><span>Envío (${escapeHtml(getSelectedZone()?.nombre || "Domicilio")})</span><span>${summary.deliveryFee > 0 ? money(summary.deliveryFee) : "Incluido"}</span></div>`
        : "";

    const saveRow =
      summary.totalSavings > 0
        ? `<div class="tot-row tot-savings"><span>🎉 Ahorro Zona Centro / Local</span><span>-${money(summary.totalSavings)}</span></div>`
        : `<div class="tot-row"><span>Tarifa aplicada</span><span>${discountOn ? "Con descuento" : "Precio original"}</span></div>`;

    totalsCard.innerHTML = `
      <div class="tot-row">
        <span>Subtotal (${summary.totalItems} ${summary.totalItems === 1 ? "artículo" : "artículos"})</span>
        <span>${money(summary.subtotalOriginal)}</span>
      </div>
      ${saveRow}
      ${envRow}
      <div class="tot-row tot-grand">
        <span>Total a pagar</span>
        <span>${money(summary.grandTotal)}</span>
      </div>
    `;

    setText("btn-wa-total", money(summary.grandTotal));
  }

  function updateCheckoutGpsUI() {
    const box = document.getElementById("co-gps-box");
    const status = document.getElementById("co-gps-status");
    const coords = document.getElementById("co-gps-coords");
    const btn = document.getElementById("co-btn-gps");
    if (!box || !status || !coords || !btn) return;

    if (state.gps) {
      box.classList.add("has-gps");
      status.textContent = `✅ Ubicación GPS lista (${state.gps.distanceKm.toFixed(1)} km del local)`;
      coords.textContent = `Se enviará el enlace directo de Google Maps al repartidor (${state.gps.lat.toFixed(5)}, ${state.gps.lng.toFixed(5)}).`;
      btn.textContent = "🔄 Actualizar GPS";
    } else {
      box.classList.remove("has-gps");
      status.textContent = "📍 Adjunta tu ubicación GPS (recomendado)";
      coords.textContent = "Así el repartidor abre tu casa directo en Google Maps sin perderse.";
      btn.textContent = "📍 Usar GPS";
    }
  }

  function loadSavedCustomerFields() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_CUSTOMER_KEY) || "{}");
      const nameEl = document.getElementById("co-name");
      const phoneEl = document.getElementById("co-phone");
      const addrEl = document.getElementById("co-address");
      const refEl = document.getElementById("co-references");
      if (nameEl && !nameEl.value && saved.name) nameEl.value = saved.name;
      if (phoneEl && !phoneEl.value && saved.phone) phoneEl.value = saved.phone;
      if (addrEl && !addrEl.value && saved.address) addrEl.value = saved.address;
      if (refEl && !refEl.value && saved.references) refEl.value = saved.references;
    } catch (_) {}
  }

  function saveCustomerFields(data) {
    try {
      localStorage.setItem(STORAGE_CUSTOMER_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function validateAndBuildOrder() {
    const errEl = document.getElementById("co-error-msg");
    errEl.classList.add("hidden");

    const name = document.getElementById("co-name").value.trim();
    const phone = document.getElementById("co-phone").value.trim();
    const address = document.getElementById("co-address").value.trim();
    const references = document.getElementById("co-references").value.trim();
    const cashAmount = document.getElementById("co-cash-amount").value.trim();
    const orderNotes = document.getElementById("co-order-notes").value.trim();

    if (!name) {
      showCheckoutError("Por favor escribe tu nombre para identificar el pedido.");
      document.getElementById("co-name").focus();
      return null;
    }
    if (state.orderMode === "envio") {
      if (!address && !state.gps) {
        showCheckoutError("Por favor ingresa tu calle y número, o adjunta tu ubicación GPS.");
        document.getElementById("co-address").focus();
        return null;
      }
      if (!references && !address) {
        showCheckoutError("Agrega alguna referencia de tu domicilio para el repartidor.");
        document.getElementById("co-references").focus();
        return null;
      }
    }

    const summary = evaluateCart();
    const discountOn = isDiscountActive();
    const uuid = window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
          const random = Math.random() * 16 | 0;
          return (char === "x" ? random : (random & 3 | 8)).toString(16);
        });
    const folio = `KP-${uuid.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
    const lines = [
      `🍕 *${state.config.negocio.nombre} · #${folio}*`,
      `📦 ${getModeLabel(state.orderMode)}${state.orderMode === "envio" ? ` · ${getSelectedZone()?.nombre || "GPS"}` : ""}`
    ];
    summary.lines.forEach((item) => {
      const options = [item.flavorText, item.extrasText, item.notes].filter(Boolean).join("; ");
      lines.push(`• ${item.qty}× ${item.title}${options ? ` (${options})` : ""} — ${money(item.lineCurrent)}`);
    });
    if (state.orderMode === "envio" && address) lines.push(`🏠 ${address}${references ? ` · Ref: ${references}` : ""}`);
    if (state.orderMode === "envio" && state.gps) {
      lines.push(`📍 https://maps.google.com/?q=${state.gps.lat.toFixed(6)},${state.gps.lng.toFixed(6)}`);
    }
    lines.push(`✅ *Total: ${money(summary.grandTotal)}*`);
    let payText = state.paymentMethod;
    if (state.paymentMethod === "Efectivo" && cashAmount) {
      const paid = Number(cashAmount);
      payText += ` · paga con ${money(paid)}${paid > summary.grandTotal ? `, cambio ${money(paid - summary.grandTotal)}` : ""}`;
    }
    lines.push(`💳 ${payText} · 👤 ${name}${phone ? ` · ${phone}` : ""}`);
    if (orderNotes) lines.push(`📝 ${orderNotes}`);

    const ticketText = lines.join("\n");
    const waNumber = String(state.config.negocio.whatsapp || "").replace(/\D/g, "");
    const waUrl = waNumber
      ? `https://wa.me/${waNumber}?text=${encodeURIComponent(ticketText)}`
      : `https://wa.me/?text=${encodeURIComponent(ticketText)}`;

    const orderPayload = {
      idempotencyKey: uuid,
      folio,
      customer: { name, phone },
      orderMode: state.orderMode,
      zoneId: state.orderMode === "envio" ? state.selectedZoneId : null,
      zoneName: state.orderMode === "envio" ? getSelectedZone()?.nombre || "" : "",
      discount: discountOn,
      address,
      references,
      orderNotes,
      paymentMethod: state.paymentMethod,
      cashAmount,
      gps: state.gps ? { lat: state.gps.lat, lng: state.gps.lng } : null,
      items: state.cart.map((item) => ({
        type: item.type,
        qty: item.qty,
        sideId: item.sideId,
        variants: item.variants || [],
        sizeId: item.sizeId,
        primaryFlavorId: item.primaryFlavorId,
        splitMode: item.splitMode,
        secondFlavorId: item.secondFlavorId,
        extraIds: item.extraIds || [],
        notes: item.notes || ""
      }))
    };
    return { ticketText, waUrl, orderPayload };
  }

  function showCheckoutError(msg) {
    const errEl = document.getElementById("co-error-msg");
    errEl.textContent = msg;
    errEl.classList.remove("hidden");
  }

  async function handleSendWhatsApp() {
    const result = validateAndBuildOrder();
    if (!result) return;
    if (!document.getElementById("co-data-consent").checked) {
      showCheckoutError("Autoriza el uso de tus datos para gestionar este pedido y su historial.");
      document.getElementById("co-data-consent").focus();
      return;
    }
    saveCustomerFields({
      name: document.getElementById("co-name").value.trim(),
      phone: document.getElementById("co-phone").value.trim(),
      address: document.getElementById("co-address").value.trim(),
      references: document.getElementById("co-references").value.trim()
    });

    state.lastTicketText = result.ticketText;
    state.lastWhatsAppUrl = result.waUrl;

    // Mostrar pantalla de confirmación y abrir WhatsApp
    document.getElementById("checkout-form-view").classList.add("hidden");
    document.getElementById("checkout-footer").classList.add("hidden");
    document.getElementById("checkout-success-view").classList.remove("hidden");
    document.getElementById("success-ticket-preview").textContent = result.ticketText;
    document.getElementById("btn-reopen-whatsapp").href = result.waUrl;
    const status = document.getElementById("order-save-status");
    status.textContent = "Guardando el pedido de forma segura…";

    window.open(result.waUrl, "_blank", "noopener");
    try {
      const saved = await window.KokosSupabase.saveOrder(result.orderPayload);
      status.textContent = `✅ Pedido guardado${saved.folio ? ` · ${saved.folio}` : ""}.`;
    } catch (error) {
      console.error("No se pudo guardar el pedido.", error);
      status.textContent = `⚠️ No se guardó en la base de datos. El mensaje de WhatsApp sigue disponible. ${error.message}`;
    }
  }

  function copyTextToClipboard(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(okMsg || "Copiado al portapapeles"))
        .catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(okMsg || "Copiado al portapapeles");
    } catch (_) {
      showToast("No se pudo copiar automáticamente");
    }
    document.body.removeChild(ta);
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
    if (document.getElementById("destination-gate").classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  // =========================================================================
  // EVENTOS Y ARRANQUE
  // =========================================================================
  function bindEvents() {
    // Paso 1: Tarjetas de modalidad
    document.querySelectorAll(".mode-card").forEach((card) => {
      card.addEventListener("click", () => selectOrderMode(card.dataset.mode));
    });

    // GPS en Paso 1
    document.getElementById("btn-detect-gps").addEventListener("click", () => requestBrowserGps());

    // Selector manual de zona
    document.getElementById("zone-select").addEventListener("change", (e) => {
      state.selectedZoneId = e.target.value || null;
      updateGateUI();
    });

    // Confirmar destino y entrar al menú
    document.getElementById("btn-confirm-destination").addEventListener("click", () => {
      state.destinationConfirmed = true;
      closeDestinationGate();
      refreshPricingAndCartUI();
      showToast(
        isDiscountActive()
          ? "🎉 Precio con descuento Zona Centro / Local activado"
          : "📍 Precios originales aplicados para tu zona"
      );
    });

    // Cerrar gate si ya había confirmado antes
    document.getElementById("gate-close-btn").addEventListener("click", () => {
      closeDestinationGate();
    });

    // Cambiar destino desde barra superior o checkout
    document.getElementById("btn-change-destination").addEventListener("click", () => {
      openDestinationGate(true);
    });

    document.getElementById("co-change-dest-btn").addEventListener("click", () => {
      closeModal("checkout-modal");
      openDestinationGate(true);
    });

    // Pestañas de categorías
    document.querySelectorAll(".cat-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        state.activeCategory = tab.dataset.category;
        document.querySelectorAll(".cat-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        renderMenuLists();
      });
    });

    // Búsqueda
    const searchInput = document.getElementById("menu-search");
    const clearSearch = document.getElementById("clear-search-btn");
    searchInput.addEventListener("input", () => {
      state.searchQuery = searchInput.value;
      clearSearch.classList.toggle("hidden", !state.searchQuery);
      renderMenuLists();
    });
    clearSearch.addEventListener("click", () => {
      state.searchQuery = "";
      searchInput.value = "";
      clearSearch.classList.add("hidden");
      renderMenuLists();
    });

    // Modal Armar Pizza
    document.getElementById("pm-primary-flavor").addEventListener("change", (e) => {
      state.pizzaModal.primaryFlavorId = e.target.value;
      renderPizzaModal();
    });
    document.getElementById("pm-second-flavor").addEventListener("change", (e) => {
      state.pizzaModal.secondFlavorId = e.target.value;
      updatePizzaModalTotal();
    });
    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.pizzaModal.splitMode = btn.dataset.split;
        renderPizzaModal();
      });
    });
    document.getElementById("pm-notes").addEventListener("input", (e) => {
      state.pizzaModal.notes = e.target.value;
    });
    document.getElementById("pm-qty-minus").addEventListener("click", () => {
      if (state.pizzaModal.qty > 1) {
        state.pizzaModal.qty -= 1;
        setText("pm-qty-val", String(state.pizzaModal.qty));
        updatePizzaModalTotal();
      }
    });
    document.getElementById("pm-qty-plus").addEventListener("click", () => {
      state.pizzaModal.qty += 1;
      setText("pm-qty-val", String(state.pizzaModal.qty));
      updatePizzaModalTotal();
    });
    document.getElementById("pm-add-btn").addEventListener("click", addConfiguredPizzaToCart);

    // Abrir Checkout
    document.getElementById("btn-open-checkout").addEventListener("click", openCheckoutModal);

    // Vaciar carrito
    document.getElementById("co-clear-cart-btn").addEventListener("click", () => {
      state.cart = [];
      renderMenuLists();
      renderFloatingCart();
      closeModal("checkout-modal");
      showToast("Carrito vaciado");
    });

    // GPS directo en Checkout
    document.getElementById("co-btn-gps").addEventListener("click", () => {
      requestBrowserGps(() => {
        renderCheckoutContent();
      });
    });

    // Método de pago
    document.querySelectorAll(".pay-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paymentMethod = btn.dataset.payment;
        document.querySelectorAll(".pay-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        document
          .getElementById("co-cash-change-wrap")
          .classList.toggle("hidden", state.paymentMethod !== "Efectivo");
      });
    });

    // Enviar por WhatsApp / Copiar
    document.getElementById("btn-send-whatsapp").addEventListener("click", handleSendWhatsApp);
    document.getElementById("btn-copy-order-direct").addEventListener("click", () => {
      const res = validateAndBuildOrder();
      if (!res) return;
      copyTextToClipboard(res.ticketText, "📋 Pedido copiado al portapapeles");
    });

    document.getElementById("btn-copy-ticket").addEventListener("click", () => {
      copyTextToClipboard(state.lastTicketText, "📋 Pedido copiado");
    });

    document.getElementById("btn-new-order").addEventListener("click", () => {
      state.cart = [];
      renderMenuLists();
      renderFloatingCart();
      closeModal("checkout-modal");
      showToast("Listo para un nuevo pedido");
    });

    // Compartir link de la tienda
    document.getElementById("btn-share-store").addEventListener("click", () => {
      const shareUrl = window.location.href.split("?")[0];
      const msg = `🍕 ¡Haz tu pedido en *${state.config.negocio.nombre}* desde tu celular!\nPizzas de 8, 12, 16 y 24 rebanadas. Haz tu orden aquí:\n${shareUrl}`;
      if (navigator.share) {
        navigator.share({ title: state.config.negocio.nombre, text: msg, url: shareUrl }).catch(() => {});
      } else {
        copyTextToClipboard(msg, "🔗 Link y mensaje copiados para pegar en WhatsApp");
      }
    });

    // Cerrar modales por backdrop o botón X
    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => closeModal(el.dataset.closeModal));
    });
  }

  // Exponer API interna limpia para admin.js
  window.KokosApp = {
    getConfig: () => deepClone(state.config),
    saveConfig,
    resetConfigToDefault,
    showToast,
    copyTextToClipboard,
    closeModal,
    openDestinationGate,
    closeDestinationGate,
    loadLeaflet
  };

  async function init() {
    bindEvents();
    if (window.KokosSupabase?.isConfigured()) {
      try {
        const loaded = await loadPublishedConfig();
        if (!loaded) showToast("No hay menú publicado en Supabase; se muestra la configuración inicial.");
      } catch (error) {
        console.error("No se pudo cargar el menú compartido.", error);
        showToast("No se pudo cargar el menú compartido; se muestra la configuración inicial.");
      }
    }
    refreshAllUI();

    // Si la URL incluye ?admin=1, abrir directamente el Panel Admin para el dueño
    const params = new URLSearchParams(window.location.search);
    if (params.get("admin") === "1") {
      state.orderMode = "recoger";
      state.destinationConfirmed = true;
      closeDestinationGate();
      refreshPricingAndCartUI();
      // admin.js solo se descarga aquí (depende de window.KokosApp y window.KokosSupabase, ya definidos)
      loadScript("admin.js")
        .then(() => window.KokosAdmin.open())
        .catch((error) => {
          console.error("No se pudo cargar el panel de administración.", error);
          showToast("No se pudo cargar el panel de administración. Recarga la página.");
        });
    } else {
      // SIEMPRE preguntar primero para dónde va el pedido
      openDestinationGate(false);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
