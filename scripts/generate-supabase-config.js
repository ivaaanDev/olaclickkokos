#!/usr/bin/env node
/**
 * Genera `supabase-config.js` (ignorado por Git) a partir de variables de entorno
 * o del archivo local `.env` para despliegues en hosting estático (Vercel, Netlify,
 * Cloudflare Pages, GitHub Pages).
 *
 * Uso:
 *   node scripts/generate-supabase-config.js
 *   node scripts/generate-supabase-config.js --strict
 */
"use strict";

const fs = require("fs");
const path = require("path");
const {
  loadDotEnv,
  readPublicSupabaseConfigFromEnv,
  buildSupabaseConfigScript
} = require("./env-utils");

const ROOT = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const strict = args.includes("--strict");
const outArg = args.find((arg) => arg.startsWith("--out="));
const outputPath = outArg
  ? path.resolve(ROOT, outArg.slice("--out=".length))
  : path.join(ROOT, "supabase-config.js");

try {
  loadDotEnv(ROOT);
  const config = readPublicSupabaseConfigFromEnv({ strict });
  const script = buildSupabaseConfigScript(config);
  fs.writeFileSync(outputPath, script, "utf8");

  const relativeOut = path.relative(ROOT, outputPath) || path.basename(outputPath);
  if (config.url && config.anonKey) {
    const host = new URL(config.url).host;
    console.log(`✅ ${relativeOut} generado correctamente para ${host}`);
  } else {
    console.log(`ℹ️  ${relativeOut} generado sin credenciales de Supabase (modo respaldo local).`);
  }
} catch (error) {
  console.error(`❌ ${error.message}`);
  process.exit(1);
}
