/**
 * Servidor local ligero (sin dependencias) para probar Kokos Pizza.
 * Carga variables desde `.env` (ignorado por Git), sirve `/supabase-config.js`
 * en memoria y restringe estrictamente el acceso a archivos públicos permitidos.
 *
 * Ejecutar con: npm start  (o node server.js)
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const {
  loadDotEnv,
  readPublicSupabaseConfigFromEnv,
  buildSupabaseConfigScript
} = require("./scripts/env-utils");

const ROOT = __dirname;
const envInfo = loadDotEnv(ROOT);

let supabaseConfig;
try {
  supabaseConfig = readPublicSupabaseConfigFromEnv({ strict: false });
} catch (error) {
  console.error(`❌ ${error.message}`);
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp"
};

const PUBLIC_FILES = new Set([
  "/index.html",
  "/aviso-privacidad.html",
  "/styles.css",
  "/config.js",
  "/supabase-client.js",
  "/app.js",
  "/admin.js",
  "/platform.js",
  "/dashboard.html",
  "/dashboard.js"
]);

const PUBLIC_DIR_PREFIXES = ["/assets/"];

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};

function sendText(res, statusCode, message, extraHeaders = {}) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": "text/plain; charset=utf-8",
    ...extraHeaders
  });
  res.end(message);
}

function isAllowedPublicPath(pathname) {
  if (PUBLIC_FILES.has(pathname)) return true;
  if (PUBLIC_DIR_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    const segments = pathname.split("/").filter(Boolean);
    return segments.every((segment) => segment !== "." && segment !== ".." && !segment.startsWith("."));
  }
  return false;
}

function resolveInsideRoot(pathname) {
  const relativePath = pathname.replace(/^\/+/, "");
  const resolved = path.resolve(ROOT, relativePath);
  const rootWithSep = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
  if (!resolved.startsWith(rootWithSep)) return null;
  return resolved;
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "405 - Método no permitido", { Allow: "GET, HEAD" });
    return;
  }

  const rawPath = (req.url || "/").split("?")[0];
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    sendText(res, 400, "400 - Solicitud inválida");
    return;
  }

  if (decodedPath.includes("\0") || decodedPath.includes("\\")) {
    sendText(res, 400, "400 - Solicitud inválida");
    return;
  }

  const ROUTE_ALIASES = { "/": "/index.html", "/dashboard": "/dashboard.html", "/dashboard/": "/dashboard.html" };
  const normalizedPath = path.posix.normalize(ROUTE_ALIASES[decodedPath] || decodedPath);

  if (normalizedPath === "/supabase-config.js") {
    const body = buildSupabaseConfigScript(supabaseConfig);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store"
    });
    if (req.method === "HEAD") res.end();
    else res.end(body);
    return;
  }

  if (!isAllowedPublicPath(normalizedPath)) {
    sendText(res, 404, "404 - Archivo no encontrado");
    return;
  }

  const filePath = resolveInsideRoot(normalizedPath);
  if (!filePath) {
    sendText(res, 404, "404 - Archivo no encontrado");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      sendText(res, 404, "404 - Archivo no encontrado");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream"
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) sendText(res, 500, "500 - Error interno");
      else res.destroy();
    });
    stream.pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  const supabaseStatus = supabaseConfig.url && supabaseConfig.anonKey
    ? `conectado (${new URL(supabaseConfig.url).host})`
    : `sin configurar (${envInfo.loaded ? "revisa SUPABASE_URL y SUPABASE_ANON_KEY en .env" : "copia .env.example a .env"})`;
  console.log(`\n🍕 Kokos Pizza corriendo en: http://${HOST}:${PORT}`);
  console.log(`⚙️  Panel Admin directo:      http://${HOST}:${PORT}/?admin=1 (requiere Supabase Auth)`);
  console.log(`📊 Dashboard de ventas:     http://${HOST}:${PORT}/dashboard`);
  console.log(`🔐 Supabase (.env):          ${supabaseStatus}\n`);
});
