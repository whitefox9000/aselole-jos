/**
 * Rebuilding a branch's asset codes from its current format.
 *
 * Shared by the "Sync codes" button on Unit / Branch and by the asset editor,
 * which re-runs it automatically whenever an asset moves between units,
 * departments or categories - the three things the code is built from.
 *
 * Numbering is redone from scratch per department + category, ordered by
 * creation, so each group always reads 01, 02, 03 with no gaps.
 */
import { renderAssetCode, shortCode } from './asset-code.js';
import { badRequest } from './http.js';

/**
 * Works out what every code in the branch should be. Returns null when the
 * branch has no format, so callers can decide whether that is an error.
 */
export async function computeBranchCodes(conn, branchId) {
  const [[branch]] = await conn.execute(
    'SELECT id, code, name, asset_code_format FROM branches WHERE id = ?',
    [branchId],
  );
  if (!branch) return null;

  const format = (branch.asset_code_format || '').trim();
  if (!format) return null;

  const [assets] = await conn.execute(
    `SELECT a.id, a.asset_tag, a.created_at, a.department_id, a.category_id,
            d.name AS dept_name, d.code AS dept_code,
            c.name AS cat_name, c.prefix AS cat_prefix
       FROM assets a
       JOIN departments d ON d.id = a.department_id
       JOIN asset_categories c ON c.id = a.category_id
      WHERE a.branch_id = ?
      ORDER BY a.department_id, a.category_id, a.created_at ASC, a.id ASC`,
    [branchId],
  );

  const counters = new Map();
  const changes = assets.map((asset) => {
    const key = `${asset.department_id}:${asset.category_id}`;
    const seq = (counters.get(key) || 0) + 1;
    counters.set(key, seq);

    const next = renderAssetCode(format, {
      branch: shortCode(branch.code, branch.name),
      dept: shortCode(asset.dept_code, asset.dept_name),
      category: shortCode(asset.cat_prefix, asset.cat_name, 2),
      seq,
      date: new Date(asset.created_at),
    });

    return {
      id: asset.id,
      from: asset.asset_tag,
      to: next,
      changed: next !== asset.asset_tag,
    };
  });

  // A format that does not distinguish the groups collapses them onto one code.
  // Catch it before touching any row rather than half-way through.
  const seen = new Set();
  const duplicate = changes.find((change) => {
    if (seen.has(change.to)) return true;
    seen.add(change.to);
    return false;
  });
  if (duplicate) {
    throw badRequest(
      `This unit's asset code format would give more than one asset the code ${duplicate.to}. Include {category} and {seq} so every asset gets a distinct code.`,
    );
  }

  return { branch, format, changes, counters };
}

/** Writes the computed codes and rebuilds the counters for the branch. */
export async function applyBranchCodes(conn, branchId, changes, counters) {
  const changed = changes.filter((change) => change.changed);

  // Park the affected rows on a temporary tag first: two assets swapping codes
  // would otherwise trip the unique index half-way through.
  for (const change of changed) {
    await conn.execute('UPDATE assets SET asset_tag = ? WHERE id = ?', [
      `~sync~${change.id}`,
      change.id,
    ]);
  }
  for (const change of changed) {
    await conn.execute('UPDATE assets SET asset_tag = ? WHERE id = ?', [
      change.to,
      change.id,
    ]);
  }

  await conn.execute('DELETE FROM asset_code_counters WHERE branch_id = ?', [
    branchId,
  ]);
  for (const [key, seq] of counters) {
    const [departmentId, categoryId] = key.split(':');
    await conn.execute(
      `INSERT INTO asset_code_counters
         (branch_id, department_id, category_id, next_seq)
       VALUES (?, ?, ?, ?)`,
      [branchId, departmentId, categoryId, seq + 1],
    );
  }

  return changed.length;
}

/**
 * Compute + apply in one go, for callers that just want the branch left
 * consistent. Silently does nothing when the branch has no format, since those
 * units use the category-prefix scheme and have nothing to rebuild.
 *
 * Returns the list of assets whose code actually changed ({ id, from, to }),
 * so the caller can log renumber events. Empty when nothing changed.
 */
export async function resyncBranch(conn, branchId) {
  const computed = await computeBranchCodes(conn, branchId);
  if (!computed) return [];
  await applyBranchCodes(conn, branchId, computed.changes, computed.counters);
  return computed.changes.filter((change) => change.changed);
}
