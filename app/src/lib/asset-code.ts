/**
 * Renders an asset code template for the branch form's live preview.
 *
 * This mirrors `server/lib/asset-code.js`, which is what actually issues codes.
 * Keep the two in step when adding a token - the token list itself is served
 * from `/api/branches/asset-code-tokens`, so only the rendering is duplicated.
 */

export const DEFAULT_ASSET_CODE_FORMAT =
  '{branch}/{dept}/{category}/{seq}/{month_roman}/{year}';

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

export function shortCode(
  code: string | null | undefined,
  name: string,
  length = 3,
): string {
  const explicit = (code || '').trim();
  if (explicit) return explicit.toUpperCase();
  const letters = (name || '').replace(/[^A-Za-z0-9]/g, '');
  return (letters.slice(0, length) || 'GEN').toUpperCase();
}

export function renderAssetCode(
  format: string,
  values: {
    branch: string;
    dept: string;
    seq: number;
    category: string;
    date?: Date;
  },
): string {
  const template = (format || '').trim() || DEFAULT_ASSET_CODE_FORMAT;
  const date = values.date ?? new Date();
  const month = date.getMonth() + 1;

  return template.replace(
    /\{(branch|dept|seq(?::\d+)?|month_roman|month|year2|year|category)\}/g,
    (match, token: string) => {
      if (token.startsWith('seq')) {
        const width = token.includes(':') ? Number(token.split(':')[1]) : 2;
        return String(values.seq).padStart(Math.min(Math.max(width, 1), 10), '0');
      }
      switch (token) {
        case 'branch':
          return values.branch;
        case 'dept':
          return values.dept;
        case 'category':
          return values.category;
        case 'month_roman':
          return ROMAN_MONTHS[month - 1];
        case 'month':
          return String(month).padStart(2, '0');
        case 'year':
          return String(date.getFullYear());
        case 'year2':
          return String(date.getFullYear()).slice(-2);
        default:
          return match;
      }
    },
  );
}

/** Sample output shown under the format field. */
export const previewAssetCode = (format: string, branchCode: string) =>
  renderAssetCode(format, {
    branch: shortCode(branchCode, 'Unit'),
    dept: 'ACC',
    seq: 1,
    category: 'NB',
  });
