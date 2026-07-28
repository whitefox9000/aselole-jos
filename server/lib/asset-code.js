/**
 * Asset code templates.
 *
 * Each branch stores a pattern such as
 *   {branch}/{dept}/{category}/{seq}/{month_roman}/{year}
 * which renders as
 *   KLM/ACC/NB/01/VII/2026
 *
 * The running number is held in `asset_code_counters`, one per branch +
 * department + category, and never resets - deleting an asset does not free
 * its number. Scoping it to the category as well is what keeps
 * KLM/ACC/NB/01 and KLM/ACC/MT/01 counting independently instead of
 * interleaving into NB/01, MT/02, NB/03.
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

/** The tokens a template may contain, in the order the help text lists them. */
export const ASSET_CODE_TOKENS = [
  { token: '{branch}', label: 'Unit / branch code', example: 'KLM' },
  { token: '{dept}', label: 'Owning department code', example: 'ACC' },
  { token: '{seq}', label: 'Running number, 2 digits', example: '01' },
  { token: '{seq:3}', label: 'Running number, 3 digits', example: '001' },
  { token: '{month_roman}', label: 'Month in Roman numerals', example: 'VII' },
  { token: '{month}', label: 'Month, 2 digits', example: '07' },
  { token: '{year}', label: 'Year, 4 digits', example: '2026' },
  { token: '{year2}', label: 'Year, 2 digits', example: '26' },
  { token: '{category}', label: 'Asset category prefix', example: 'NB' },
];

/**
 * Falls back to the first letters of a name when no explicit code is set, so a
 * department called "Accounting" still yields something usable.
 */
export function shortCode(code, name, length = 3) {
  const explicit = (code || '').trim();
  if (explicit) return explicit.toUpperCase();
  const letters = (name || '').replace(/[^A-Za-z0-9]/g, '');
  return (letters.slice(0, length) || 'GEN').toUpperCase();
}

/**
 * Renders a template. `values` carries the already-resolved parts:
 * { branch, dept, seq, category, date }.
 */
export function renderAssetCode(format, values) {
  const template = (format || '').trim() || DEFAULT_ASSET_CODE_FORMAT;
  const date = values.date instanceof Date ? values.date : new Date();
  const month = date.getMonth() + 1;
  const seq = Number(values.seq || 1);

  return template.replace(
    /\{(branch|dept|seq(?::\d+)?|month_roman|month|year2|year|category)\}/g,
    (match, token) => {
      if (token.startsWith('seq')) {
        const width = token.includes(':') ? Number(token.split(':')[1]) : 2;
        return String(seq).padStart(Math.min(Math.max(width, 1), 10), '0');
      }
      switch (token) {
        case 'branch':
          return values.branch || '';
        case 'dept':
          return values.dept || '';
        case 'category':
          return values.category || '';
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

/** Sample output for the branch form's live preview. */
export function previewAssetCode(format, branchCode) {
  return renderAssetCode(format, {
    branch: shortCode(branchCode, 'Unit'),
    dept: 'ACC',
    seq: 1,
    category: 'NB',
    date: new Date(),
  });
}
