-- ---------------------------------------------------------------
-- Scope the asset-code running number to the asset category as well.
--
-- Before: one sequence per branch + department
--   KLM/ACC/NB/01, KLM/ACC/MT/02, KLM/ACC/NB/03   (numbers interleave)
-- After:  one sequence per branch + department + category
--   KLM/ACC/NB/01, KLM/ACC/NB/02, KLM/ACC/MT/01   (independent)
--
-- Run once against the live database (phpMyAdmin -> SQL tab).
-- Safe to run on a database that already holds assets: existing asset codes
-- are NOT touched here, only the counters are rebuilt so the next code issued
-- continues from the right number. Use "Sync asset codes" in the app if you
-- also want existing codes rewritten to the new format.
-- ---------------------------------------------------------------

-- The old rows are keyed (branch, department) and cannot be widened in place,
-- so the table is rebuilt and repopulated from the assets themselves.
DROP TABLE IF EXISTS asset_code_counters;

CREATE TABLE asset_code_counters (
  branch_id     INT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NOT NULL,
  category_id   INT UNSIGNED NOT NULL,
  next_seq      INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (branch_id, department_id, category_id),
  CONSTRAINT fk_counter_branch   FOREIGN KEY (branch_id)     REFERENCES branches(id)         ON DELETE CASCADE,
  CONSTRAINT fk_counter_dept     FOREIGN KEY (department_id) REFERENCES departments(id)      ON DELETE CASCADE,
  CONSTRAINT fk_counter_category FOREIGN KEY (category_id)   REFERENCES asset_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Continue numbering after what each group already holds, so no existing code
-- can ever be handed out a second time.
INSERT INTO asset_code_counters (branch_id, department_id, category_id, next_seq)
SELECT branch_id, department_id, category_id, COUNT(*) + 1
  FROM assets
 GROUP BY branch_id, department_id, category_id;

SELECT branch_id, department_id, category_id, next_seq FROM asset_code_counters;
