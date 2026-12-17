(function () {
  "use strict";

  const config = window.KOKOS_SUPABASE_CONFIG || {};
  const storageKey = "kokos_supabase_session_v1";

  function isConfigured() {
    return Boolean(config.url && config.anonKey);
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "null");
    } catch (error) {
      console.warn("No se pudo leer la sesión de Supabase.", error);
      return null;
    }
  }

  function writeSession(session) {
    if (session) localStorage.setItem(storageKey, JSON.stringify(session));
    else localStorage.removeItem(storageKey);
  }

  async function fetchWithTimeout(url, options, timeoutMs = 10000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function authRequest(path, body) {
    if (!isConfigured()) throw new Error("Supabase aún no está configurado.");
    const response = await fetchWithTimeout(`${config.url.replace(/\/$/, "")}/auth/v1/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.anonKey },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.msg || data.message || data.error_description || "No se pudo autenticar.");
    return data;
  }

  async function getSession() {
    const session = readSession();
    if (!session) return null;
    if (session.expires_at && session.expires_at * 1000 > Date.now() + 60000) return session;
    if (!session.refresh_token) {
      writeSession(null);
      return null;
    }
    try {
      const refreshed = await authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
      refreshed.expires_at = Math.floor(Date.now() / 1000) + Number(refreshed.expires_in || 3600);
      writeSession(refreshed);
      return refreshed;
    } catch (error) {
      writeSession(null);
      throw error;
    }
  }

  async function request(path, options = {}) {
    if (!isConfigured()) throw new Error("Supabase aún no está configurado.");
    const session = options.auth === false ? null : await getSession();
    const headers = {
      apikey: config.anonKey,
      "Content-Type": "application/json",
      ...(options.headers || {})
    };
    if (session) headers.Authorization = `Bearer ${session.access_token}`;
    else headers.Authorization = `Bearer ${config.anonKey}`;
    const response = await fetchWithTimeout(`${config.url.replace(/\/$/, "")}/rest/v1/${path}`, {
      ...options,
      headers
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || data.msg || `Supabase respondió ${response.status}.`);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  async function rpc(name, args = {}) {
    return request(`rpc/${encodeURIComponent(name)}`, {
      method: "POST",
      body: JSON.stringify(args)
    });
  }

  async function signIn(email, password) {
    const session = await authRequest("token?grant_type=password", { email, password });
    session.expires_at = Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600);
    writeSession(session);
    const users = await request(`admin_users?user_id=eq.${encodeURIComponent(session.user.id)}&select=user_id&limit=1`);
    if (!users.length) {
      writeSession(null);
      throw new Error("Esta cuenta no tiene acceso de administrador.");
    }
    return session;
  }

  async function signOut() {
    const session = await getSession();
    try {
      if (session) {
        await fetchWithTimeout(`${config.url.replace(/\/$/, "")}/auth/v1/logout`, {
          method: "POST",
          headers: { apikey: config.anonKey, Authorization: `Bearer ${session.access_token}` }
        });
      }
    } finally {
      writeSession(null);
    }
  }

  async function saveOrder(order) {
    if (!isConfigured()) throw new Error("No se pudo guardar: Supabase aún no está configurado.");
    const response = await fetchWithTimeout(`${config.url.replace(/\/$/, "")}/functions/v1/order-submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.anonKey },
      body: JSON.stringify(order)
    }, 12000);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "No se pudo registrar el pedido.");
    return result;
  }

  window.KokosSupabase = {
    isConfigured,
    getSession,
    signIn,
    signOut,
    request,
    rpc,
    saveOrder
  };
})();
