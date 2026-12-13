/**
 * ============================================================
 * KOKOS PIZZA — PANEL DE ADMINISTRACIÓN PARA EL DUEÑO
 * ============================================================
 * Permite editar negocio, WhatsApp, ubicación exacta del local en mapa,
 * radio de Zona Centro, precios duales por tamaño, zonas y menú,
 * y descargar el archivo config.js actualizado para publicar.
 */

(function () {
  "use strict";

  let draft = null;
  let unlocked = false;
  let adminMap = null;
  let adminMarker = null;
  let adminCircle = null;

  function escapeAttr(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function openAdminModal() {
    draft = window.KokosApp.getConfig();
    const modal = document.getElementById("admin-modal");
    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";

    if (unlocked) {
      showAdminWorkspace();
    } else {
      document.getElementById("admin-lock-screen").classList.remove("hidden");
      document.getElementById("admin-content").classList.add("hidden");
      document.getElementById("admin-pin-error").classList.add("hidden");
      const pinInput = document.getElementById("admin-pin-input");
      pinInput.value = "";
      setTimeout(() => pinInput.focus(), 80);
    }
  }

  function tryUnlock() {
    const input = document.getElementById("admin-pin-input").value.trim();
    const expected = String(draft.negocio.pinAdmin || "1234").trim();
    if (input === expected) {
      unlocked = true;
      showAdminWorkspace();
    } else {
      document.getElementById("admin-pin-error").classList.remove("hidden");
    }
  }

  function showAdminWorkspace() {
    document.getElementById("admin-lock-screen").classList.add("hidden");
    document.getElementById("admin-content").classList.remove("hidden");
    populateBusinessForm();
    renderSizesEditor();
    renderZonesEditor();
    renderMenuEditors();
    updateSharePreview();
    setTimeout(() => initOrUpdateAdminMap(), 140);
  }

  function switchAdminTab(tabName) {
    document.querySelectorAll(".admin-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.adminTab === tabName);
    });
    document.querySelectorAll(".admin-pane").forEach((pane) => {
      pane.classList.toggle("hidden", pane.id !== `admin-tab-${tabName}`);
    });
    if (tabName === "negocio") {
      setTimeout(() => initOrUpdateAdminMap(), 100);
    }
    if (tabName === "publicar") {
      collectBusinessForm();
      updateSharePreview();
    }
  }

  // =========================================================================
  // TAB 1: NEGOCIO Y MAPA
  // =========================================================================
  function populateBusinessForm() {
    const n = draft.negocio;
    document.getElementById("adm-nombre").value = n.nombre || "";
    document.getElementById("adm-whatsapp").value = n.whatsapp || "";
    document.getElementById("adm-slogan").value = n.slogan || "";
    document.getElementById("adm-direccion").value = n.direccionLocal || "";
    document.getElementById("adm-horario").value = n.horario || "";
    document.getElementById("adm-tiempo-local").value = n.tiempoLocal || "";
    document.getElementById("adm-tiempo-envio").value = n.tiempoEnvio || "";
    document.getElementById("adm-pin").value = n.pinAdmin || "1234";
    document.getElementById("adm-radio-centro").value = n.radioZonaCentroKm ?? 2.5;
    document.getElementById("adm-radio-max").value = n.radioMaximoEnvioKm ?? 12;
    document.getElementById("adm-lat").value = n.ubicacionLocal?.lat ?? 19.432608;
    document.getElementById("adm-lng").value = n.ubicacionLocal?.lng ?? -99.133209;
  }

  function collectBusinessForm() {
    const n = draft.negocio;
    n.nombre = document.getElementById("adm-nombre").value.trim() || "Kokos Pizza";
    n.whatsapp = document.getElementById("adm-whatsapp").value.replace(/\D/g, "");
    n.slogan = document.getElementById("adm-slogan").value.trim();
    n.direccionLocal = document.getElementById("adm-direccion").value.trim();
    n.horario = document.getElementById("adm-horario").value.trim();
    n.tiempoLocal = document.getElementById("adm-tiempo-local").value.trim() || "15–20 min";
    n.tiempoEnvio = document.getElementById("adm-tiempo-envio").value.trim() || "30–45 min";
    n.pinAdmin = document.getElementById("adm-pin").value.trim() || "1234";
    n.radioZonaCentroKm = Math.max(0.2, parseFloat(document.getElementById("adm-radio-centro").value) || 2.5);
    n.radioMaximoEnvioKm = Math.max(1, parseFloat(document.getElementById("adm-radio-max").value) || 12);
    n.ubicacionLocal = {
      lat: parseFloat(document.getElementById("adm-lat").value) || 19.432608,
      lng: parseFloat(document.getElementById("adm-lng").value) || -99.133209
    };
  }

  function initOrUpdateAdminMap() {
    const el = document.getElementById("admin-store-map");
    if (!el) return;
    if (typeof window.L === "undefined") {
      el.innerHTML =
        '<div style="padding:16px;font-size:0.8rem;color:#52525b;">Mapa no disponible sin internet. Puedes escribir latitud y longitud manualmente abajo.</div>';
      return;
    }

    const lat = parseFloat(document.getElementById("adm-lat").value) || 19.432608;
    const lng = parseFloat(document.getElementById("adm-lng").value) || -99.133209;
    const rad = (parseFloat(document.getElementById("adm-radio-centro").value) || 2.5) * 1000;

    if (!adminMap) {
      adminMap = L.map("admin-store-map", {
        zoomControl: true,
        attributionControl: false
      }).setView([lat, lng], 13);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
      }).addTo(adminMap);

      adminMarker = L.marker([lat, lng], { draggable: true }).addTo(adminMap);
      adminCircle = L.circle([lat, lng], {
        radius: rad,
        color: "#16a34a",
        weight: 2,
        fillColor: "#22c55e",
        fillOpacity: 0.18
      }).addTo(adminMap);

      const moveStore = (newLat, newLng) => {
        document.getElementById("adm-lat").value = newLat.toFixed(6);
        document.getElementById("adm-lng").value = newLng.toFixed(6);
        adminMarker.setLatLng([newLat, newLng]);
        adminCircle.setLatLng([newLat, newLng]);
      };

      adminMap.on("click", (e) => moveStore(e.latlng.lat, e.latlng.lng));
      adminMarker.on("dragend", (e) => {
        const p = e.target.getLatLng();
        moveStore(p.lat, p.lng);
      });
    } else {
      adminMarker.setLatLng([lat, lng]);
      adminCircle.setLatLng([lat, lng]);
      adminCircle.setRadius(rad);
      adminMap.setView([lat, lng]);
    }

    setTimeout(() => adminMap && adminMap.invalidateSize(), 100);
  }

  // =========================================================================
  // TAB 2: TAMAÑOS Y PRECIOS DUALES
  // =========================================================================
  function renderSizesEditor() {
    const wrap = document.getElementById("adm-sizes-list");
    wrap.innerHTML = draft.tamanos
      .map(
        (t, idx) => `
        <div class="adm-item-card" data-size-idx="${idx}">
          <div class="adm-item-top">
            <strong>🍕 Tamaño #${idx + 1} (${t.rebanadas} rebanadas)</strong>
            <button type="button" class="btn-link-danger" data-del-size="${idx}">Eliminar</button>
          </div>
          <div class="admin-grid-3">
            <div class="form-row">
              <label class="field-label">Nombre</label>
              <input type="text" class="text-input" data-sf="nombre" value="${escapeAttr(t.nombre)}" />
            </div>
            <div class="form-row">
              <label class="field-label">Rebanadas</label>
              <input type="number" class="text-input" data-sf="rebanadas" value="${t.rebanadas}" />
            </div>
            <div class="form-row">
              <label class="field-label">Porciones</label>
              <input type="text" class="text-input" data-sf="porciones" value="${escapeAttr(t.porciones || "")}" />
            </div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label class="field-label">✅ Precio Zona Centro / Local ($)</label>
              <input type="number" class="text-input" data-sf="precioDescuento" value="${t.precioDescuento}" />
            </div>
            <div class="form-row">
              <label class="field-label">🏷️ Precio Original sin descuento ($)</label>
              <input type="number" class="text-input" data-sf="precioOriginal" value="${t.precioOriginal}" />
            </div>
          </div>
        </div>
      `
      )
      .join("");

    wrap.querySelectorAll("[data-del-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (draft.tamanos.length <= 1) {
          window.KokosApp.showToast("Debe haber al menos 1 tamaño de pizza");
          return;
        }
        collectSizesEditor();
        draft.tamanos.splice(Number(btn.dataset.delSize), 1);
        renderSizesEditor();
      });
    });
  }

  function collectSizesEditor() {
    const cards = document.querySelectorAll("#adm-sizes-list [data-size-idx]");
    cards.forEach((card, idx) => {
      const item = draft.tamanos[idx];
      if (!item) return;
      item.nombre = card.querySelector('[data-sf="nombre"]').value.trim() || "Pizza";
      item.rebanadas = Number(card.querySelector('[data-sf="rebanadas"]').value) || 8;
      item.porciones = card.querySelector('[data-sf="porciones"]').value.trim();
      item.precioDescuento = Number(card.querySelector('[data-sf="precioDescuento"]').value) || 0;
      item.precioOriginal = Number(card.querySelector('[data-sf="precioOriginal"]').value) || 0;
    });
  }

  // =========================================================================
  // TAB 3: ZONAS DE ENTREGA
  // =========================================================================
  function renderZonesEditor() {
    const wrap = document.getElementById("adm-zones-list");
    wrap.innerHTML = draft.zonas
      .map(
        (z, idx) => `
        <div class="adm-item-card" data-zone-idx="${idx}">
          <div class="adm-item-top">
            <strong>📍 ${escapeAttr(z.nombre)}</strong>
            <button type="button" class="btn-link-danger" data-del-zone="${idx}">Eliminar</button>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label class="field-label">Nombre de zona / colonia</label>
              <input type="text" class="text-input" data-zf="nombre" value="${escapeAttr(z.nombre)}" />
            </div>
            <div class="form-row">
              <label class="field-label">Tarifa que aplica</label>
              <select class="select-input" data-zf="tipoPrecio">
                <option value="descuento" ${z.tipoPrecio === "descuento" ? "selected" : ""}>✅ Precio con Descuento (Zona Centro)</option>
                <option value="original" ${z.tipoPrecio !== "descuento" ? "selected" : ""}>🏷️ Precio Original (Sin Descuento)</option>
              </select>
            </div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label class="field-label">Descripción corta</label>
              <input type="text" class="text-input" data-zf="descripcion" value="${escapeAttr(z.descripcion || "")}" />
            </div>
            <div class="form-row">
              <label class="field-label">Cargo envío extra ($ opcional)</label>
              <input type="number" class="text-input" data-zf="costoEnvio" value="${Number(z.costoEnvio) || 0}" />
            </div>
          </div>
        </div>
      `
      )
      .join("");

    wrap.querySelectorAll("[data-del-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (draft.zonas.length <= 1) {
          window.KokosApp.showToast("Debe existir al menos 1 zona");
          return;
        }
        collectZonesEditor();
        draft.zonas.splice(Number(btn.dataset.delZone), 1);
        renderZonesEditor();
      });
    });
  }

  function collectZonesEditor() {
    document.querySelectorAll("#adm-zones-list [data-zone-idx]").forEach((card, idx) => {
      const z = draft.zonas[idx];
      if (!z) return;
      z.nombre = card.querySelector('[data-zf="nombre"]').value.trim() || "Zona";
      z.tipoPrecio = card.querySelector('[data-zf="tipoPrecio"]').value;
      z.descripcion = card.querySelector('[data-zf="descripcion"]').value.trim();
      z.costoEnvio = Number(card.querySelector('[data-zf="costoEnvio"]').value) || 0;
    });
  }

  // =========================================================================
  // TAB 4: MENÚ (ESPECIALIDADES, EXTRAS, COMPLEMENTOS)
  // =========================================================================
  function renderMenuEditors() {
    // Especialidades
    const flavorsWrap = document.getElementById("adm-flavors-list");
    flavorsWrap.innerHTML = draft.especialidades
      .map(
        (f, idx) => `
        <div class="adm-item-card" data-flavor-idx="${idx}">
          <div class="adm-item-top">
            <label class="adm-check-label">
              <input type="checkbox" data-ff="disponible" ${f.disponible !== false ? "checked" : ""} />
              Disponible
            </label>
            <button type="button" class="btn-link-danger" data-del-flavor="${idx}">Eliminar</button>
          </div>
          <div class="admin-grid-3">
            <div class="form-row">
              <label class="field-label">Nombre</label>
              <input type="text" class="text-input" data-ff="nombre" value="${escapeAttr(f.nombre)}" />
            </div>
            <div class="form-row">
              <label class="field-label">Etiqueta</label>
              <input type="text" class="text-input" data-ff="tag" value="${escapeAttr(f.tag || "")}" placeholder="Ej. Más vendida" />
            </div>
            <div class="form-row">
              <label class="field-label">Emoji</label>
              <input type="text" class="text-input" data-ff="emoji" value="${escapeAttr(f.emoji || "🍕")}" />
            </div>
          </div>
          <div class="form-row">
            <label class="field-label">Ingredientes / descripción</label>
            <input type="text" class="text-input" data-ff="descripcion" value="${escapeAttr(f.descripcion || "")}" />
          </div>
        </div>
      `
      )
      .join("");

    flavorsWrap.querySelectorAll("[data-del-flavor]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectMenuEditors();
        draft.especialidades.splice(Number(btn.dataset.delFlavor), 1);
        renderMenuEditors();
      });
    });

    // Extras
    const extrasWrap = document.getElementById("adm-extras-list");
    extrasWrap.innerHTML = draft.extras
      .map(
        (ex, idx) => `
        <div class="adm-item-card" data-extra-idx="${idx}">
          <div class="adm-item-top">
            <label class="adm-check-label">
              <input type="checkbox" data-ef="disponible" ${ex.disponible !== false ? "checked" : ""} />
              Disponible
            </label>
            <button type="button" class="btn-link-danger" data-del-extra="${idx}">Eliminar</button>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label class="field-label">Nombre del extra</label>
              <input type="text" class="text-input" data-ef="nombre" value="${escapeAttr(ex.nombre)}" />
            </div>
            <div class="form-row">
              <label class="field-label">Precio ($)</label>
              <input type="number" class="text-input" data-ef="precio" value="${Number(ex.precio) || 0}" />
            </div>
          </div>
        </div>
      `
      )
      .join("");

    extrasWrap.querySelectorAll("[data-del-extra]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectMenuEditors();
        draft.extras.splice(Number(btn.dataset.delExtra), 1);
        renderMenuEditors();
      });
    });

    // Complementos y bebidas
    const sidesWrap = document.getElementById("adm-sides-list");
    sidesWrap.innerHTML = draft.complementos
      .map(
        (s, idx) => `
        <div class="adm-item-card" data-side-idx="${idx}">
          <div class="adm-item-top">
            <label class="adm-check-label">
              <input type="checkbox" data-cf="disponible" ${s.disponible !== false ? "checked" : ""} />
              Disponible
            </label>
            <button type="button" class="btn-link-danger" data-del-side="${idx}">Eliminar</button>
          </div>
          <div class="admin-grid-3">
            <div class="form-row">
              <label class="field-label">Nombre</label>
              <input type="text" class="text-input" data-cf="nombre" value="${escapeAttr(s.nombre)}" />
            </div>
            <div class="form-row">
              <label class="field-label">Categoría</label>
              <select class="select-input" data-cf="categoria">
                <option value="complementos" ${s.categoria === "complementos" ? "selected" : ""}>🍗 Complementos</option>
                <option value="bebidas" ${s.categoria === "bebidas" ? "selected" : ""}>🥤 Bebidas</option>
              </select>
            </div>
            <div class="form-row">
              <label class="field-label">Emoji</label>
              <input type="text" class="text-input" data-cf="emoji" value="${escapeAttr(s.emoji || "🍗")}" />
            </div>
          </div>
          <div class="form-row">
            <label class="field-label">Descripción</label>
            <input type="text" class="text-input" data-cf="descripcion" value="${escapeAttr(s.descripcion || "")}" />
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label class="field-label">✅ Precio Zona Centro / Local ($)</label>
              <input type="number" class="text-input" data-cf="precioDescuento" value="${Number(s.precioDescuento) || 0}" />
            </div>
            <div class="form-row">
              <label class="field-label">🏷️ Precio Original ($)</label>
              <input type="number" class="text-input" data-cf="precioOriginal" value="${Number(s.precioOriginal) || 0}" />
            </div>
          </div>
        </div>
      `
      )
      .join("");

    sidesWrap.querySelectorAll("[data-del-side]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectMenuEditors();
        draft.complementos.splice(Number(btn.dataset.delSide), 1);
        renderMenuEditors();
      });
    });
  }

  function collectMenuEditors() {
    document.querySelectorAll("#adm-flavors-list [data-flavor-idx]").forEach((card, idx) => {
      const f = draft.especialidades[idx];
      if (!f) return;
      f.disponible = card.querySelector('[data-ff="disponible"]').checked;
      f.nombre = card.querySelector('[data-ff="nombre"]').value.trim() || "Especialidad";
      f.tag = card.querySelector('[data-ff="tag"]').value.trim();
      f.emoji = card.querySelector('[data-ff="emoji"]').value.trim() || "🍕";
      f.descripcion = card.querySelector('[data-ff="descripcion"]').value.trim();
    });

    document.querySelectorAll("#adm-extras-list [data-extra-idx]").forEach((card, idx) => {
      const ex = draft.extras[idx];
      if (!ex) return;
      ex.disponible = card.querySelector('[data-ef="disponible"]').checked;
      ex.nombre = card.querySelector('[data-ef="nombre"]').value.trim() || "Extra";
      ex.precio = Number(card.querySelector('[data-ef="precio"]').value) || 0;
    });

    document.querySelectorAll("#adm-sides-list [data-side-idx]").forEach((card, idx) => {
      const s = draft.complementos[idx];
      if (!s) return;
      s.disponible = card.querySelector('[data-cf="disponible"]').checked;
      s.nombre = card.querySelector('[data-cf="nombre"]').value.trim() || "Producto";
      s.categoria = card.querySelector('[data-cf="categoria"]').value;
      s.emoji = card.querySelector('[data-cf="emoji"]').value.trim() || "🍗";
      s.descripcion = card.querySelector('[data-cf="descripcion"]').value.trim();
      s.precioDescuento = Number(card.querySelector('[data-cf="precioDescuento"]').value) || 0;
      s.precioOriginal = Number(card.querySelector('[data-cf="precioOriginal"]').value) || 0;
    });
  }

  // =========================================================================
  // GUARDAR, EXPORTAR config.js Y COMPARTIR LINK POR WHATSAPP
  // =========================================================================
  function collectAllDraft() {
    collectBusinessForm();
    collectSizesEditor();
    collectZonesEditor();
    collectMenuEditors();
  }

  function buildConfigJsSource() {
    collectAllDraft();
    return (
      `/**\n` +
      ` * CONFIGURACIÓN ACTUALIZADA DE ${draft.negocio.nombre.toUpperCase()}\n` +
      ` * Generada desde el Panel Admin el ${new Date().toLocaleString("es-MX")}\n` +
      ` */\n\n` +
      `window.KOKOS_DEFAULT_CONFIG = ${JSON.stringify(draft, null, 2)};\n`
    );
  }

  function updateSharePreview() {
    const cleanUrl = window.location.href.split("?")[0];
    const msg =
      `🍕 *¡Pide en ${draft.negocio.nombre} desde tu celular!*\n` +
      `Elige tu pizza (8, 12, 16 o 24 rebanadas), selecciona tu ubicación y mándanos tu orden en segundos por WhatsApp 👇\n` +
      `${cleanUrl}`;
    const ta = document.getElementById("adm-share-preview");
    if (ta) ta.value = msg;
  }

  function downloadConfigJs() {
    const content = buildConfigJsSource();
    const blob = new Blob([content], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "config.js";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    window.KokosApp.showToast("⬇️ Archivo config.js descargado");
  }

  function bindAdminEvents() {
    document.querySelectorAll("[data-open-admin]").forEach((btn) => {
      btn.addEventListener("click", openAdminModal);
    });

    document.getElementById("btn-admin-unlock").addEventListener("click", tryUnlock);
    document.getElementById("admin-pin-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") tryUnlock();
    });

    document.querySelectorAll(".admin-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchAdminTab(btn.dataset.adminTab));
    });

    // Actualizar círculo del mapa al cambiar radio o coordenadas
    ["adm-radio-centro", "adm-lat", "adm-lng"].forEach((id) => {
      document.getElementById(id).addEventListener("change", () => initOrUpdateAdminMap());
    });

    // Botón GPS para fijar la ubicación del local
    document.getElementById("adm-btn-my-loc").addEventListener("click", () => {
      if (!navigator.geolocation) {
        window.KokosApp.showToast("GPS no disponible");
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          document.getElementById("adm-lat").value = pos.coords.latitude.toFixed(6);
          document.getElementById("adm-lng").value = pos.coords.longitude.toFixed(6);
          initOrUpdateAdminMap();
          window.KokosApp.showToast("📍 Ubicación de tu local actualizada");
        },
        () => window.KokosApp.showToast("No se pudo obtener el GPS; toca el mapa manualmente"),
        { enableHighAccuracy: true, timeout: 9000 }
      );
    });

    // Agregar ítems nuevos
    document.getElementById("adm-add-size-btn").addEventListener("click", () => {
      collectSizesEditor();
      draft.tamanos.push({
        id: "pizza-" + Date.now(),
        nombre: "Nuevo Tamaño",
        rebanadas: 10,
        porciones: "2–3 personas",
        precioDescuento: 200,
        precioOriginal: 230,
        permiteMitad: true,
        badge: ""
      });
      renderSizesEditor();
    });

    document.getElementById("adm-add-zone-btn").addEventListener("click", () => {
      collectZonesEditor();
      draft.zonas.push({
        id: "zona-" + Date.now(),
        nombre: "Nueva Colonia",
        descripcion: "Aplica precio original",
        tipoPrecio: "original",
        costoEnvio: 0
      });
      renderZonesEditor();
    });

    document.getElementById("adm-add-flavor-btn").addEventListener("click", () => {
      collectMenuEditors();
      draft.especialidades.push({
        id: "sabor-" + Date.now(),
        nombre: "Nueva Especialidad",
        descripcion: "Describe los ingredientes aquí",
        emoji: "🍕",
        tag: "Nueva",
        cargoExtra: 0,
        disponible: true
      });
      renderMenuEditors();
    });

    document.getElementById("adm-add-extra-btn").addEventListener("click", () => {
      collectMenuEditors();
      draft.extras.push({
        id: "extra-" + Date.now(),
        nombre: "Nuevo Extra",
        precio: 20,
        disponible: true
      });
      renderMenuEditors();
    });

    document.getElementById("adm-add-side-btn").addEventListener("click", () => {
      collectMenuEditors();
      draft.complementos.push({
        id: "side-" + Date.now(),
        categoria: "complementos",
        nombre: "Nuevo Producto",
        descripcion: "Descripción del producto",
        emoji: "🍟",
        precioDescuento: 60,
        precioOriginal: 65,
        disponible: true
      });
      renderMenuEditors();
    });

    // Guardar cambios y aplicar inmediatamente
    document.getElementById("adm-save-all").addEventListener("click", () => {
      collectAllDraft();
      window.KokosApp.saveConfig(draft);
      updateSharePreview();
      window.KokosApp.showToast("✅ Cambios guardados y aplicados");
      window.KokosApp.closeModal("admin-modal");
    });

    // Exportar / Copiar config.js
    document.getElementById("adm-download-config").addEventListener("click", downloadConfigJs);
    document.getElementById("adm-copy-config").addEventListener("click", () => {
      window.KokosApp.copyTextToClipboard(buildConfigJsSource(), "📋 Código de config.js copiado");
    });

    // Compartir mensaje por WhatsApp
    document.getElementById("adm-share-wa").addEventListener("click", () => {
      updateSharePreview();
      const msg = document.getElementById("adm-share-preview").value;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    });
    document.getElementById("adm-copy-share").addEventListener("click", () => {
      updateSharePreview();
      const msg = document.getElementById("adm-share-preview").value;
      window.KokosApp.copyTextToClipboard(msg, "📋 Mensaje con link copiado");
    });

    // Restaurar valores originales
    document.getElementById("adm-reset-config").addEventListener("click", () => {
      if (window.confirm("¿Seguro que quieres restaurar los valores originales de config.js?")) {
        window.KokosApp.resetConfigToDefault();
        draft = window.KokosApp.getConfig();
        showAdminWorkspace();
        window.KokosApp.showToast("Valores originales restaurados");
      }
    });
  }

  window.KokosAdmin = { open: openAdminModal };
  document.addEventListener("DOMContentLoaded", bindAdminEvents);
})();
