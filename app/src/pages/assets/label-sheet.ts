import QRCode from 'qrcode';
import { apiAsset } from '@/lib/api';
import { Asset } from '@/lib/api-types';

const FRAME_ID = 'ict-label-print-frame';

/**
 * Canonical public host for QR labels.
 *
 * The app answers on more than one domain, and a printed label is permanent:
 * whatever host it embeds is where every future scan goes. Deriving it from
 * window.location would silently stamp whichever domain the person printing
 * happened to be signed in to, so it is pinned at build time instead.
 * Empty falls back to the current origin, which is what local development wants.
 */
const PUBLIC_BASE_URL = (import.meta.env.VITE_PUBLIC_BASE_URL ?? '')
  .trim()
  .replace(/\/$/, '');

/** Public URL a scanner lands on. */
export const assetScanUrl = (token: string) =>
  `${PUBLIC_BASE_URL || window.location.origin}/a/${token}`;

/** "MikroTik RB4011iGS" */
export const brandModel = (asset: Pick<Asset, 'brand' | 'model'>) =>
  [asset.brand, asset.model].filter(Boolean).join(' ');

export const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] as string,
  );

/* ---------------- fitting the asset code to the label ---------------- */

const MM_TO_PT = 2.834645669;
/**
 * 30mm label, minus 1mm padding and a 0.2mm border each side, minus ~0.4mm of
 * slack. Measured: the real content box is ~104px, and sizing to the full
 * 28mm put long codes about 2px over, which wrapped them onto a second line.
 */
const TAG_WIDTH_PT = 27 * MM_TO_PT;
const TAG_MAX_PT = 8;
const TAG_MIN_PT = 4.6;
const TAG_LETTER_SPACING_PT = 0.2;
const TAG_FONT = '700 100px Arial, Helvetica, sans-serif';

let measureContext: CanvasRenderingContext2D | null | undefined;

function getMeasureContext() {
  if (measureContext === undefined) {
    measureContext = document.createElement('canvas').getContext('2d');
    if (measureContext) measureContext.font = TAG_FONT;
  }
  return measureContext;
}

/**
 * Largest font size (in pt) that keeps an asset code on one line inside the
 * label. Codes have no spaces - "KLM/FO/MT/02/VII/2026" is a single unbreakable
 * word - so without this they simply get clipped by the label's overflow.
 *
 * Text width scales linearly with font size, so the string is measured once at
 * 100px and the result scaled down. Letter-spacing is not part of measureText,
 * so its total is taken off the available width first.
 */
export function fitTagFontPt(code: string): number {
  const spacing = TAG_LETTER_SPACING_PT * Math.max(code.length - 1, 0);
  const available = Math.max(TAG_WIDTH_PT - spacing, 1);

  const context = getMeasureContext();
  const widthAt100 = context ? context.measureText(code).width : 0;

  // Without canvas, fall back to Arial Bold's average advance (~0.58em).
  const fitted = widthAt100
    ? (available * 100) / widthAt100
    : available / (code.length * 0.58);

  return Math.max(TAG_MIN_PT, Math.min(TAG_MAX_PT, fitted));
}

/**
 * Logos are inlined as data URIs so the print dialog never races a network
 * request and ends up with a blank space where the logo should be.
 */
async function toDataUri(path?: string | null): Promise<string | null> {
  const url = apiAsset(path);
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

const STYLES = `
  @page { size: A4; margin: 8mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: Arial, Helvetica, sans-serif;
    color: #111;
    background: #fff;
  }
  .sheet {
    display: grid;
    grid-template-columns: repeat(auto-fill, 30mm);
    gap: 4mm;
    justify-content: start;
    background: #fff;
  }
  /* space-between pins the logo to the top edge and the text to the bottom
     edge, so no dead space is left inside the cut line. */
  .label {
    width: 30mm; height: 42mm;
    padding: 1mm 1mm 0.8mm;
    border: 0.2mm dashed #c7c7cc;
    border-radius: 1mm;
    display: flex; flex-direction: column;
    align-items: center; justify-content: space-between;
    text-align: center;
    overflow: hidden;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .logo { max-height: 7mm; max-width: 26mm; object-fit: contain; flex: none; }
  .logo-fallback { font-size: 6.5pt; font-weight: 700; color: #52525b; line-height: 7mm; flex: none; }
  .qr { width: 21mm; height: 21mm; display: block; flex: none; }
  .meta { width: 100%; flex: none; }
  /* font-size is set per label - see fitTagFontPt(). overflow-wrap is the last
     resort for a code so long it cannot fit even at the minimum size: it wraps
     rather than being clipped. */
  .tag {
    font-size: 8pt; font-weight: 700; letter-spacing: 0.2pt; line-height: 1.15;
    text-align: center; overflow-wrap: anywhere;
  }
  .category { font-size: 5.5pt; color: #6b7280; line-height: 1.2; }
  .brand {
    font-size: 5.5pt; color: #111; line-height: 1.2; word-break: break-word;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    overflow: hidden;
  }
`;

/**
 * Opens a print-ready A4 sheet of QR labels for the given assets.
 * Each label carries the unit logo, the QR code, the asset tag, its
 * category and "Brand Model".
 */
export async function printLabelSheet(assets: Asset[]) {
  if (!assets.length) return;

  // One fetch per branch, not per asset.
  const logos = new Map<string, string | null>();
  for (const asset of assets) {
    const key = asset.branch_logo ?? '';
    if (!logos.has(key)) logos.set(key, await toDataUri(asset.branch_logo));
  }

  const labels = await Promise.all(
    assets.map(async (asset) => {
      const qr = await QRCode.toDataURL(assetScanUrl(asset.qr_token), {
        width: 320,
        margin: 0,
        errorCorrectionLevel: 'M',
      });
      const logo = logos.get(asset.branch_logo ?? '');
      const hardware = brandModel(asset);

      return `
        <div class="label">
          ${
            logo
              ? `<img class="logo" src="${logo}" alt="" />`
              : `<div class="logo-fallback">${escapeHtml(asset.branch_code)}</div>`
          }
          <img class="qr" src="${qr}" alt="" />
          <div class="meta">
            <div class="tag" style="font-size:${fitTagFontPt(asset.asset_tag).toFixed(2)}pt">${escapeHtml(asset.asset_tag)}</div>
            <div class="category">${escapeHtml(asset.category_name)}</div>
            ${hardware ? `<div class="brand">${escapeHtml(hardware)}</div>` : ''}
          </div>
        </div>`;
    }),
  );

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>QR labels (${assets.length})</title>
    <style>${STYLES}</style>
  </head>
  <body><div class="sheet">${labels.join('')}</div></body>
</html>`;

  await printHtml(html);
}

/**
 * Prints a standalone document through a hidden iframe. Avoids pop-up
 * blockers, and keeps the app's own stylesheet out of the printed page.
 */
function printHtml(html: string): Promise<void> {
  return new Promise((resolve) => {
    const previous = document.getElementById(FRAME_ID);
    previous?.remove();

    const frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText =
      'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(frame);

    frame.onload = () => {
      const view = frame.contentWindow;
      if (!view) {
        resolve();
        return;
      }
      view.focus();
      view.print();
      // Keep it around briefly: removing it too early cancels the dialog.
      window.setTimeout(() => frame.remove(), 60_000);
      resolve();
    };

    frame.srcdoc = html;
  });
}
