import { createCrudRouter } from '../lib/crud.js';
import { nullable, required, toBool } from '../lib/http.js';

export const departmentsRouter = createCrudRouter({
  table: 'departments',
  permission: 'settings.departments',
  orderBy: 'sort_order ASC, name ASC',
  listSql: `SELECT d.*,
                   (SELECT COUNT(*) FROM assets a WHERE a.holder_department_id = d.id) AS asset_count
            FROM departments d
            ORDER BY d.sort_order ASC, d.name ASC`,
  readBody: (body) => ({
    name: required(body.name, 'Department name'),
    code: nullable(body.code),
    sort_order: Number(body.sort_order || 0),
    is_active: toBool(body.is_active ?? 1),
  }),
});
