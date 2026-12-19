/**
 * Genera las imágenes optimizadas que sirve el sitio a partir de `assets-src/`.
 * Solo es necesario al cambiar los originales: `npm install && npm run images`.
 * Las imágenes resultantes en `assets/` se versionan en Git; el build de hosting
 * NO ejecuta este script. `sharp` es devDependency; la app no la usa en runtime.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "assets-src");
const OUT = path.join(ROOT, "assets");

const HERO_WIDTHS = [640, 1080];
const LOGO_SIZES = [80, 128];
const FAVICON_SIZES = { "favicon-32.png": 32, "apple-touch-icon.png": 180 };

async function write(name, pipeline) {
  const file = path.join(OUT, name);
  await pipeline.toFile(file);
  console.log(`${String(fs.statSync(file).size).padStart(8)}  assets/${name}`);
}

async function main() {
  const hero = path.join(SRC, "hero-pizza.jpg");
  const logo = path.join(SRC, "kokos-logo.jpg");
  for (const f of [hero, logo]) {
    if (!fs.existsSync(f)) throw new Error(`Falta el original: ${path.relative(ROOT, f)}`);
  }
  fs.mkdirSync(OUT, { recursive: true });

  // Hero: se muestra a 540 px (gate) y 620 px (tienda) de ancho con object-fit: cover.
  for (const w of HERO_WIDTHS) {
    const base = () => sharp(hero).resize({ width: w, withoutEnlargement: true });
    await write(`hero-${w}.webp`, base().webp({ quality: 72, effort: 6 }));
    await write(`hero-${w}.jpg`, base().jpeg({ quality: 72, mozjpeg: true }));
  }

  // Logo: 38 px (top/dashboard) y 64 px (gate) → 80 y 128 px cubren 2x.
  for (const s of LOGO_SIZES) {
    const base = () => sharp(logo).resize(s, s, { fit: "cover" });
    await write(`logo-${s}.webp`, base().webp({ quality: 82, effort: 6 }));
    await write(`logo-${s}.jpg`, base().jpeg({ quality: 82, mozjpeg: true }));
  }

  for (const [name, size] of Object.entries(FAVICON_SIZES)) {
    await write(name, sharp(logo).resize(size, size, { fit: "cover" }).png({ compressionLevel: 9, palette: true }));
  }

  // Vista previa de WhatsApp/redes: JPG 1200x630 (recorte centrado del hero).
  await write(
    "og-kokos.jpg",
    sharp(hero).resize(1200, 630, { fit: "cover", position: "centre" }).jpeg({ quality: 78, mozjpeg: true })
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
