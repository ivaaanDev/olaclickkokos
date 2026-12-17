/**
 * Dashboard de ventas (métricas de negocio) para administradores.
 * Lee agregados desde la función SQL `dashboard_metrics` (ver
 * supabase/migrations/202612170001_dashboard_metrics.sql).
 */
(function () {
  "use strict";

  const TZ = "America/Mexico_City";
  const MAX_DAYS = 366;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const api = window.KokosSupabase;
  const store = (window.KOKOS_DEFAULT_CONFIG && window.KOKOS_DEFAULT_CONFIG.negocio) || {};
  const currency = store.moneda || "$";

  const $ = (id) => document.getElementById(id);
  const moneyFmt = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const moneyShortFmt = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
  const intFmt = new Intl.NumberFormat("es-MX");
  const pctFmt = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

  let lastData = null;
  let currentRange = null;
  let requestSeq = 0;

  // ---------------------------------------------------------------------------
  // Fechas (siempre como cadenas YYYY-MM-DD en la zona horaria del negocio)
  // ---------------------------------------------------------------------------
  function todayLocal() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date());
  }

  function addDays(isoDate, days) {
    const d = new Date(`${isoDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function daysBetween(from, to) {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;
  }

  function formatDay(isoDate, opts = { day: "numeric", month: "short" }) {
    const text = new Date(`${isoDate}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", ...opts });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function presetRange(preset) {
    const today = todayLocal();
    if (preset === "today") return { from: today, to: today };
    const n = Number(preset) || 7;
    return { from: addDays(today, -(n - 1)), to: today };
  }

  function money(value) {
    return `${currency}${moneyFmt.format(Number(value) || 0)}`;
  }

  // ---------------------------------------------------------------------------
  // Vistas
  // ---------------------------------------------------------------------------
  function show(view) {
    $("dash-login").classList.toggle("hidden", view !== "login");
    $("dash-content").classList.toggle("hidden", view !== "content");
    $("dash-sign-out").classList.toggle("hidden", view !== "content");
  }

  function showError(el, message) {
    el.textContent = message || "";
    el.classList.toggle("hidden", !message);
  }

  async function init() {
    if (store.nombre) {
      $("dash-store-name").textContent = store.nombre;
      document.title = `Dashboard de ventas · ${store.nombre}`;
    }
    bindEvents();

    if (!api || !api.isConfigured()) {
      show("login");
      showError($("dash-login-error"), "Supabase aún no está configurado (revisa SUPABASE_URL y SUPABASE_ANON_KEY).");
      $("dash-login-btn").disabled = true;
      return;
    }

    let session = null;
    try {
      session = await api.getSession();
    } catch {
      session = null;
    }
    if (session) {
      enterDashboard();
    } else {
      show("login");
    }
  }

  function enterDashboard() {
    show("content");
    applyRange(presetRange("7"), "7");
  }

  function bindEvents() {
    $("dash-login-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const btn = $("dash-login-btn");
      showError($("dash-login-error"), "");
      btn.disabled = true;
      btn.textContent = "Entrando…";
      try {
        await api.signIn($("dash-email").value.trim(), $("dash-password").value);
        $("dash-password").value = "";
        enterDashboard();
      } catch (error) {
        showError($("dash-login-error"), error.message || "No se pudo iniciar sesión.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Entrar";
      }
    });

    $("dash-sign-out").addEventListener("click", async () => {
      try {
        await api.signOut();
      } finally {
        lastData = null;
        show("login");
      }
    });

    document.querySelectorAll(".dash-chip").forEach((chip) => {
      chip.addEventListener("click", () => applyRange(presetRange(chip.dataset.range), chip.dataset.range));
    });

    $("dash-custom-range").addEventListener("submit", (event) => {
      event.preventDefault();
      const from = $("dash-from").value;
      const to = $("dash-to").value;
      if (!from || !to) return;
      if (to < from) {
        showError($("dash-error"), "La fecha final debe ser igual o posterior a la inicial.");
        return;
      }
      if (daysBetween(from, to) > MAX_DAYS) {
        showError($("dash-error"), `El rango máximo es de ${MAX_DAYS} días.`);
        return;
      }
      applyRange({ from, to }, null);
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => lastData && renderChart(lastData.daily || []), 150);
    });
  }

  async function applyRange(range, preset) {
    currentRange = range;
    document.querySelectorAll(".dash-chip").forEach((chip) => {
      const active = chip.dataset.range === preset;
      chip.classList.toggle("active", active);
      chip.setAttribute("aria-pressed", String(active));
    });
    $("dash-from").value = range.from;
    $("dash-to").value = range.to;
    $("dash-range-label").textContent = range.from === range.to
      ? formatDay(range.from, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : `${formatDay(range.from, { day: "numeric", month: "short", year: "numeric" })} – ${formatDay(range.to, { day: "numeric", month: "short", year: "numeric" })}`;
    showError($("dash-error"), "");
    await loadMetrics();
  }

  async function loadMetrics() {
    const seq = ++requestSeq;
    $("dash-content").classList.add("is-loading");
    try {
      const data = await api.rpc("dashboard_metrics", { p_from: currentRange.from, p_to: currentRange.to, p_tz: TZ });
      if (seq !== requestSeq) return;
      lastData = data || {};
      renderKpis(lastData);
      renderChart(lastData.daily || []);
      renderTable(lastData.daily || []);
    } catch (error) {
      if (seq !== requestSeq) return;
      const session = await api.getSession().catch(() => null);
      if (!session) {
        show("login");
        showError($("dash-login-error"), "Tu sesión expiró. Inicia sesión de nuevo.");
        return;
      }
      showError($("dash-error"), `No se pudieron cargar las métricas: ${error.message}`);
    } finally {
      if (seq === requestSeq) $("dash-content").classList.remove("is-loading");
    }
  }

  // ---------------------------------------------------------------------------
  // KPIs
  // ---------------------------------------------------------------------------
  function renderKpis(data) {
    const cur = data.current || {};
    const prev = data.previous || {};
    const formatters = {
      sales: money,
      orders: (v) => intFmt.format(Number(v) || 0),
      avg_ticket: money
    };
    Object.keys(formatters).forEach((key) => {
      document.querySelector(`[data-kpi="${key}"]`).textContent = formatters[key](cur[key]);
      const deltaEl = document.querySelector(`[data-delta="${key}"]`);
      const now = Number(cur[key]) || 0;
      const before = Number(prev[key]) || 0;
      deltaEl.classList.remove("up", "down");
      if (!before) {
        deltaEl.textContent = now ? "Sin datos del periodo anterior" : "— vs periodo anterior";
        return;
      }
      const change = ((now - before) / before) * 100;
      const rounded = Math.round(change * 10) / 10;
      if (rounded === 0) {
        deltaEl.textContent = "= Sin cambio vs periodo anterior";
        return;
      }
      deltaEl.classList.add(rounded > 0 ? "up" : "down");
      deltaEl.textContent = `${rounded > 0 ? "▲" : "▼"} ${pctFmt.format(Math.abs(rounded))}% vs periodo anterior`;
    });
  }

  // ---------------------------------------------------------------------------
  // Gráfica de barras (SVG sin dependencias)
  // ---------------------------------------------------------------------------
  // Escala Y con pasos "redondos" (1, 2, 2.5, 5 × 10^n) y ~4 divisiones.
  function niceScale(maxValue, targetTicks = 4) {
    if (maxValue <= 0) return { max: 100, step: 25 };
    const raw = maxValue / targetTicks;
    const exp = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / exp;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
    return { max: Math.ceil(maxValue / step) * step, step };
  }

  function shortMoney(value) {
    if (value >= 1000) return `${currency}${moneyShortFmt.format(value / 1000)}k`;
    return `${currency}${moneyShortFmt.format(value)}`;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }

  function barPath(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h);
    if (h <= 0) return "";
    return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
  }

  function renderChart(daily) {
    const host = $("dash-chart");
    host.textContent = "";
    hideTooltip();

    const totalSales = daily.reduce((sum, d) => sum + (Number(d.sales) || 0), 0);
    if (!daily.length || totalSales === 0) {
      const empty = document.createElement("p");
      empty.className = "dash-empty";
      empty.textContent = "Sin ventas registradas en este periodo.";
      host.append(empty);
      host.setAttribute("aria-label", "Sin ventas en el periodo");
      return;
    }

    const width = Math.max(host.clientWidth, 280);
    const height = 260;
    const m = { top: 12, right: 8, bottom: 28, left: 52 };
    const iw = width - m.left - m.right;
    const ih = height - m.top - m.bottom;
    const scale = niceScale(Math.max(...daily.map((d) => Number(d.sales) || 0)));
    const maxY = scale.max;
    const slot = iw / daily.length;
    const gap = Math.max(2, Math.min(slot * 0.25, 12));
    const barW = Math.max(slot - gap, 1);

    const svg = svgEl("svg", { width, height, viewBox: `0 0 ${width} ${height}`, class: "dash-svg" });

    // Cuadrícula y eje Y (recesivos)
    for (let value = 0; value <= maxY + 1e-9; value += scale.step) {
      const y = m.top + ih - (value / maxY) * ih;
      svg.append(svgEl("line", { x1: m.left, x2: width - m.right, y1: y, y2: y, class: value === 0 ? "dash-axis" : "dash-grid" }));
      const label = svgEl("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", class: "dash-tick" });
      label.textContent = shortMoney(value);
      svg.append(label);
    }

    // Etiquetas del eje X (salteadas para que no choquen)
    const maxLabels = Math.max(2, Math.floor(iw / 56));
    const every = Math.ceil(daily.length / maxLabels);

    daily.forEach((d, i) => {
      const sales = Number(d.sales) || 0;
      const h = (sales / maxY) * ih;
      const x = m.left + i * slot + gap / 2;
      const y = m.top + ih - h;
      if (h > 0) svg.append(svgEl("path", { d: barPath(x, y, barW, h, 4), class: "dash-bar" }));

      if (i % every === 0) {
        const t = svgEl("text", { x: x + barW / 2, y: height - 8, "text-anchor": "middle", class: "dash-tick" });
        t.textContent = formatDay(d.day);
        svg.append(t);
      }

      // Zona de hover/focus más grande que la barra (columna completa)
      const hit = svgEl("rect", {
        x: m.left + i * slot, y: m.top, width: slot, height: ih,
        class: "dash-hit", tabindex: 0,
        "aria-label": `${formatDay(d.day, { weekday: "short", day: "numeric", month: "short" })}: ${money(sales)}, ${d.orders} pedidos`
      });
      const showIt = () => showTooltip(d, x + barW / 2, y, host, hit);
      hit.addEventListener("mouseenter", showIt);
      hit.addEventListener("focus", showIt);
      hit.addEventListener("mouseleave", hideTooltip);
      hit.addEventListener("blur", hideTooltip);
      svg.append(hit);
    });

    host.setAttribute("aria-label", `Ventas por día, total ${money(totalSales)}`);
    host.append(svg);
  }

  function showTooltip(d, cx, top, host, hit) {
    document.querySelectorAll(".dash-hit.active").forEach((el) => el.classList.remove("active"));
    hit.classList.add("active");
    const tip = $("dash-tooltip");
    tip.textContent = "";
    const title = document.createElement("strong");
    title.textContent = formatDay(d.day, { weekday: "short", day: "numeric", month: "short" });
    const sales = document.createElement("span");
    sales.textContent = `Ventas: ${money(d.sales)}`;
    const orders = document.createElement("span");
    orders.textContent = `Pedidos: ${intFmt.format(Number(d.orders) || 0)}`;
    tip.append(title, sales, orders);
    tip.classList.remove("hidden");

    const card = host.parentElement;
    const hostBox = host.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    const tipW = tip.offsetWidth;
    let left = hostBox.left - cardBox.left + cx - tipW / 2;
    left = Math.max(8, Math.min(left, cardBox.width - tipW - 8));
    const topPx = hostBox.top - cardBox.top + Math.max(top - tip.offsetHeight - 10, 0);
    tip.style.left = `${left}px`;
    tip.style.top = `${topPx}px`;
  }

  function hideTooltip() {
    $("dash-tooltip").classList.add("hidden");
    document.querySelectorAll(".dash-hit.active").forEach((el) => el.classList.remove("active"));
  }

  function renderTable(daily) {
    const body = $("dash-table-body");
    body.textContent = "";
    daily.forEach((d) => {
      const tr = document.createElement("tr");
      [formatDay(d.day, { weekday: "short", day: "numeric", month: "short" }), intFmt.format(Number(d.orders) || 0), money(d.sales)]
        .forEach((text) => {
          const td = document.createElement("td");
          td.textContent = text;
          tr.append(td);
        });
      body.append(tr);
    });
  }

  init();
})();
