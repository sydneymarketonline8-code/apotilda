/**
 * Brand mark (D47): a tilde set in a rounded tile.
 *
 * The tilde is taken from the name itself — Apo·tilda — so the mark needs no
 * explanation and carries no borrowed meaning. It deliberately avoids a cross,
 * a mortar and pestle and the pharmacy "A": the shop holds no pharmacy licence
 * and its logo must not imply one.
 *
 * Colours are the existing palette (accent-600 tile, white stroke, primary-800
 * wordmark). Nothing new is introduced.
 */

/** Drawn on a 32×32 grid so the tile is pixel-aligned at 16px and 32px. */
export const LOGO_VIEWBOX = 32;
export const LOGO_TILE_RADIUS = 9;
export const LOGO_TILDE = "M6.5 19.5 Q 11 11, 16 16 T 25.5 12.5";
export const LOGO_STROKE_WIDTH = 3.4;

/** Literal values for contexts with no stylesheet: favicons, OG images, e-mail. */
export const LOGO_COLORS = { tile: "#c2410c", stroke: "#ffffff", word: "#232e78" } as const;

/** Standalone SVG document, for generated icon files and anywhere CSS cannot reach. */
export function logoSvg({ size = LOGO_VIEWBOX, tile = LOGO_COLORS.tile, stroke = LOGO_COLORS.stroke, padding = 0, label = "Logo" } = {}): string {
  const box = LOGO_VIEWBOX + padding * 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-padding} ${-padding} ${box} ${box}" width="${size}" height="${size}" role="img" aria-label="${label}">`,
    `<rect x="0" y="0" width="${LOGO_VIEWBOX}" height="${LOGO_VIEWBOX}" rx="${LOGO_TILE_RADIUS}" fill="${tile}"/>`,
    `<path d="${LOGO_TILDE}" fill="none" stroke="${stroke}" stroke-width="${LOGO_STROKE_WIDTH}" stroke-linecap="round"/>`,
    `</svg>`,
  ].join("");
}

/** The mark on its own. Decorative by default — the wordmark beside it carries the name. */
export function LogoMark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg
      viewBox={`0 0 ${LOGO_VIEWBOX} ${LOGO_VIEWBOX}`}
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      className="shrink-0"
    >
      <rect width={LOGO_VIEWBOX} height={LOGO_VIEWBOX} rx={LOGO_TILE_RADIUS} fill="var(--color-accent-600)" />
      <path d={LOGO_TILDE} fill="none" stroke="#fff" strokeWidth={LOGO_STROKE_WIDTH} strokeLinecap="round" />
    </svg>
  );
}
