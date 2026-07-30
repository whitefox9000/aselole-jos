/**
 * Recording asset movements.
 *
 * Every row in `asset_movements` stores both sides of a change, so the trail is
 * readable without replaying history. Names are copied alongside ids because a
 * log that silently rewrites itself when a location is renamed is not a log.
 *
 * kind:
 *   move      the asset changed location, owning department, holder or status
 *   transfer  it changed unit, which also rebuilds the code
 *   renumber  its code changed as a side effect of another asset moving out of
 *             the same department + category group
 */

/** Everything a movement row snapshots, joined to its readable names. */
const SNAPSHOT_SQL = `
  SELECT a.asset_tag, a.branch_id, a.department_id, a.location_id,
         a.holder_name, a.status,
         b.name AS branch_name, d.name AS department_name, l.name AS location_name
    FROM assets a
    JOIN branches b ON b.id = a.branch_id
    JOIN departments d ON d.id = a.department_id
    LEFT JOIN locations l ON l.id = a.location_id
   WHERE a.id = ?`;

/** Reads an asset's placement as it stands right now, inside a transaction. */
export async function snapshotAsset(conn, assetId) {
  const [[row]] = await conn.execute(SNAPSHOT_SQL, [assetId]);
  return row || null;
}

const PLACEMENT_FIELDS = [
  'branch_id',
  'department_id',
  'location_id',
  'holder_name',
  'status',
];

/** True when any tracked placement field, or the code itself, differs. */
export function placementChanged(before, after) {
  if (!before || !after) return true;
  if (before.asset_tag !== after.asset_tag) return true;
  return PLACEMENT_FIELDS.some(
    (field) => String(before[field] ?? '') !== String(after[field] ?? ''),
  );
}

/** Writes one movement row from a before/after snapshot pair. */
export async function recordMovement(
  conn,
  { assetId, kind, movedBy = null, before, after, note = null },
) {
  const from = before || {};
  const to = after || {};
  await conn.execute(
    `INSERT INTO asset_movements (
       asset_id, kind, moved_by, note,
       from_asset_tag, to_asset_tag,
       from_branch_id, to_branch_id, from_branch_name, to_branch_name,
       from_department_id, to_department_id, from_department_name, to_department_name,
       from_location_id, to_location_id, from_location_name, to_location_name,
       from_holder_name, to_holder_name, from_status, to_status
     ) VALUES (?, ?, ?, ?,  ?, ?,  ?, ?, ?, ?,  ?, ?, ?, ?,  ?, ?, ?, ?,  ?, ?, ?, ?)`,
    [
      assetId,
      kind,
      movedBy,
      note,
      from.asset_tag ?? null,
      to.asset_tag ?? null,
      from.branch_id ?? null,
      to.branch_id ?? null,
      from.branch_name ?? null,
      to.branch_name ?? null,
      from.department_id ?? null,
      to.department_id ?? null,
      from.department_name ?? null,
      to.department_name ?? null,
      from.location_id ?? null,
      to.location_id ?? null,
      from.location_name ?? null,
      to.location_name ?? null,
      from.holder_name ?? null,
      to.holder_name ?? null,
      from.status ?? null,
      to.status ?? null,
    ],
  );
}

/**
 * Records `renumber` rows for the assets whose codes changed as a side effect
 * of some other asset moving. The asset that actually moved is excluded - its
 * own change is captured as a move/transfer row instead.
 */
export async function logRenumbers(
  conn,
  { changes, movedBy = null, excludeId = null },
) {
  for (const change of changes) {
    if (excludeId != null && Number(change.id) === Number(excludeId)) continue;
    await conn.execute(
      `INSERT INTO asset_movements
         (asset_id, kind, moved_by, from_asset_tag, to_asset_tag, note)
       VALUES (?, 'renumber', ?, ?, ?, 'Code renumbered')`,
      [change.id, movedBy, change.from, change.to],
    );
  }
}
