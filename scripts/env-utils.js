/**
 * Utilidades sin dependencias para cargar `.env`, validar credenciales públicas
 * de Supabase y generar el script de configuración del frontend.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const PLACEHOLDER_PATTERNS = [
  /TU-PROYECTO\.supabase\.co/i,
  /TU_CLAVE_PUBLICA_ANON/i
];

function stripInlineComment(raw) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && raw[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(raw[i - 1]))) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function parseEnvContent(content) {
  const result = {};
  const lines = String(content || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const withoutExport = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eqIndex = withoutExport.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = withoutExport.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = stripInlineComment(withoutExport.slice(eqIndex + 1));
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\"/g, '"');
    } else if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }
  return result;
}

function loadDotEnv(rootDir) {
  const envPath = path.join(rootDir, ".env");
  if (!fs.existsSync(envPath)) return { loaded: false, path: envPath };

  const parsed = parseEnvContent(fs.readFileSync(envPath, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  return { loaded: true, path: envPath };
}

function decodeJwtPayload(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const decoded = Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(decoded);
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

function assertNotSecretSupabaseKey(key) {
  if (!key) return;
  if (/^sb_secret_/i.test(key)) {
    throw new Error(
      "BLOQUEADO: SUPABASE_ANON_KEY contiene una clave secreta (sb_secret_*). " +
        "Nunca expongas claves secretas al navegador."
    );
  }
  const payload = decodeJwtPayload(key);
  if (payload && String(payload.role || "").toLowerCase() === "service_role") {
    throw new Error(
      "BLOQUEADO: SUPABASE_ANON_KEY contiene una llave service_role. " +
        "Usa únicamente la clave pública anon/publishable en el frontend."
    );
  }
}

function isPlaceholder(value) {
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function assertSafePublicSupabaseConfig(raw = {}, options = {}) {
  const strict = Boolean(options.strict);
  const url = String(raw.url || "").trim().replace(/\/+$/, "");
  const anonKey = String(raw.anonKey || "").trim();

  assertNotSecretSupabaseKey(anonKey);

  if (url) {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      throw new Error("SUPABASE_URL no es una URL válida.");
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error("SUPABASE_URL debe usar protocolo http:// o https://.");
    }
  }

  if (strict) {
    if (!url || !anonKey) {
      throw new Error(
        "Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY en las variables de entorno (modo --strict)."
      );
    }
    if (isPlaceholder(url) || isPlaceholder(anonKey)) {
      throw new Error(
        "SUPABASE_URL o SUPABASE_ANON_KEY aún tienen valores de ejemplo. Configura los valores reales."
      );
    }
  } else if ((url && !anonKey) || (!url && anonKey)) {
    console.warn(
      "⚠️  Configuración incompleta de Supabase: define tanto SUPABASE_URL como SUPABASE_ANON_KEY en .env."
    );
  }

  const effectiveUrl = isPlaceholder(url) ? "" : url;
  const effectiveKey = isPlaceholder(anonKey) ? "" : anonKey;
  return { url: effectiveUrl, anonKey: effectiveKey };
}

function readPublicSupabaseConfigFromEnv(options = {}) {
  return assertSafePublicSupabaseConfig(
    {
      url: process.env.SUPABASE_URL || "",
      anonKey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || ""
    },
    options
  );
}

function buildSupabaseConfigScript(config) {
  const safe = {
    url: String(config.url || ""),
    anonKey: String(config.anonKey || "")
  };
  return (
    "// Archivo generado automáticamente desde variables de entorno. No subir a Git.\n" +
    `window.KOKOS_SUPABASE_CONFIG = ${JSON.stringify(safe, null, 2)};\n`
  );
}

module.exports = {
  parseEnvContent,
  loadDotEnv,
  decodeJwtPayload,
  assertNotSecretSupabaseKey,
  assertSafePublicSupabaseConfig,
  readPublicSupabaseConfigFromEnv,
  buildSupabaseConfigScript
};
