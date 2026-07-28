/**
 * Picking readable text over a branch colour.
 *
 * Units choose their own primary/secondary colours, and nothing stops them from
 * being white — which is exactly what happens by default. Hard-coding white
 * text on that gradient makes the header unreadable, so the foreground is
 * derived from the background instead.
 */

/** Expands #abc to #aabbcc and returns [r, g, b], or null if unparseable. */
function parseHex(value: string): [number, number, number] | null {
  const hex = (value || '').trim().replace(/^#/, '');
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((character) => character + character)
          .join('')
      : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(color: string): number {
  const rgb = parseHex(color);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Near-black or white, whichever reads better over the given colours. Averages
 * the stops so a gradient is judged as a whole.
 */
export function readableTextOn(...colors: string[]): string {
  const stops = colors.filter(Boolean);
  if (!stops.length) return '#ffffff';
  const average =
    stops.reduce((total, color) => total + luminance(color), 0) / stops.length;
  return average > 0.45 ? '#1e293b' : '#ffffff';
}

/** True when the colour is light enough that a white panel would vanish on it. */
export const isLightColor = (color: string) => luminance(color) > 0.75;
