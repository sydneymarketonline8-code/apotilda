/**
 * Regenerates the brand icon files from the single mark definition in
 * src/Logo.tsx, so the favicon can never drift from the header logo (D47).
 *
 * Run with `npm run brand:assets` after changing the mark. The output is
 * committed, so neither app needs a rasteriser at build or request time.
 */
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { brandName } from "@pharmacy/core";
import { LOGO_COLORS, LOGO_STROKE_WIDTH, LOGO_TILDE, LOGO_VIEWBOX, logoSvg } from "../src/Logo";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
// The mark itself is brand-neutral; the icon’s accessible name follows BRAND_NAME.
if (existsSync(join(repo, ".env"))) process.loadEnvFile(join(repo, ".env"));
const label = brandName();

const apps = ["shop", "care"].map((a) => join(repo, "apps", a, "src", "app"));

/**
 * iOS and Android mask the touch icon with their own shape, so that one is
 * drawn full-bleed: a rounded tile inside a mask loses its corners twice.
 */
function fullBleedSvg(size: number): string {
  const pad = 5;
  const span = LOGO_VIEWBOX + pad * 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${span} ${span}" width="${size}" height="${size}">`,
    `<rect x="${-pad}" y="${-pad}" width="${span}" height="${span}" fill="${LOGO_COLORS.tile}"/>`,
    `<path d="${LOGO_TILDE}" fill="none" stroke="${LOGO_COLORS.stroke}" stroke-width="${LOGO_STROKE_WIDTH}" stroke-linecap="round"/>`,
    `</svg>`,
  ].join("");
}

const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

for (const dir of apps) {
  await writeFile(join(dir, "icon.svg"), logoSvg({ label }) + "\n", "utf8");
  await writeFile(join(dir, "icon.png"), await png(logoSvg({ size: 512, label }), 32));
  await writeFile(join(dir, "apple-icon.png"), await png(fullBleedSvg(512), 180));
  console.log(`wrote icon.svg, icon.png, apple-icon.png to ${dir}`);
}

