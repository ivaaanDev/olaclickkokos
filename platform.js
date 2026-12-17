/**
 * Marca de la plataforma (A&I). Se mantiene fuera de config.js y de Supabase
 * para que el menú publicado por el negocio no la sobrescriba.
 *
 * TODO: completa `url` (y ajusta `nombre`/`texto` si hace falta) con los datos de A&I.
 */
(function () {
  "use strict";

  window.AI_PLATFORM = {
    nombre: "A&I",
    texto: "Plataforma de pedidos por",
    url: ""
  };

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ""), window.location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function renderPlatformCredits() {
    const platform = window.AI_PLATFORM || {};
    if (!platform.nombre) return;
    document.querySelectorAll("[data-ai-platform]").forEach((el) => {
      el.textContent = "";
      el.append(`${platform.texto || "Plataforma por"} `);
      const href = safeUrl(platform.url);
      const brand = document.createElement(href ? "a" : "strong");
      brand.textContent = platform.nombre;
      if (href) {
        brand.href = href;
        brand.target = "_blank";
        brand.rel = "noopener";
      }
      el.append(brand);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderPlatformCredits);
  } else {
    renderPlatformCredits();
  }
})();
