-- =============================================================
--  IT Asset Management - MySQL / MariaDB schema
--  Database: ict_management
--  No sample records. Only the owner admin account and the
--  two baseline roles are inserted (see seed.sql).
-- =============================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS asset_movements;
DROP TABLE IF EXISTS asset_code_counters;
DROP TABLE IF EXISTS asset_specs;
DROP TABLE IF EXISTS assets;
DROP TABLE IF EXISTS asset_spec_fields;
DROP TABLE IF EXISTS asset_categories;
DROP TABLE IF EXISTS locations;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS branches;

SET FOREIGN_KEY_CHECKS = 1;

-- -------------------------------------------------------------
-- Units / Branches (properties)
-- -------------------------------------------------------------
CREATE TABLE branches (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code            VARCHAR(32)  NOT NULL,
  name            VARCHAR(191) NOT NULL,
  phone           VARCHAR(64)      NULL,
  logo_path       VARCHAR(255)     NULL,
  address         TEXT             NULL,
  maps_link       TEXT             NULL,
  website         VARCHAR(255)     NULL,
  primary_color   VARCHAR(9)   NOT NULL DEFAULT '#00D284',
  secondary_color VARCHAR(9)   NOT NULL DEFAULT '#1E293B',
  instagram_url   VARCHAR(255)     NULL,
  facebook_url    VARCHAR(255)     NULL,
  threads_url     VARCHAR(255)     NULL,
  tiktok_url      VARCHAR(255)     NULL,
  linkedin_url    VARCHAR(255)     NULL,
  -- Template for generated asset codes, e.g. {branch}/{dept}/{seq}/{month_roman}/{year}.
  -- NULL or empty falls back to the category-prefix scheme (PC-0001).
  asset_code_format VARCHAR(255)   NULL,
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_branches_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Roles & Users
-- -------------------------------------------------------------
CREATE TABLE roles (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(64)  NOT NULL,
  slug        VARCHAR(64)  NOT NULL,
  description VARCHAR(255)     NULL,
  permissions LONGTEXT         NULL, -- JSON array of permission keys, ["*"] = full access
  is_system   TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name          VARCHAR(191) NOT NULL,
  email         VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id       INT UNSIGNED     NULL,
  branch_id     INT UNSIGNED     NULL, -- NULL = access to every branch
  phone         VARCHAR(64)      NULL,
  job_title     VARCHAR(128)     NULL,
  avatar_path   VARCHAR(255)     NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  last_login_at DATETIME         NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY ix_users_role (role_id),
  KEY ix_users_branch (branch_id),
  CONSTRAINT fk_users_role   FOREIGN KEY (role_id)   REFERENCES roles(id)    ON DELETE SET NULL,
  CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Departments (requesting departments)
-- -------------------------------------------------------------
CREATE TABLE departments (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(128) NOT NULL,
  code       VARCHAR(32)      NULL,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order INT          NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_departments_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Locations (rooms / areas), scoped to a unit
--
-- Names repeat across units - every hotel has a "Front Office" - so the
-- uniqueness is per branch, and the pickers filter by the selected unit rather
-- than offering every location in the company.
-- -------------------------------------------------------------
CREATE TABLE locations (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  branch_id  INT UNSIGNED NOT NULL,
  name       VARCHAR(191) NOT NULL,
  code       VARCHAR(32)      NULL,
  notes      VARCHAR(255)     NULL,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order INT          NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_locations_branch_name (branch_id, name),
  KEY ix_locations_branch (branch_id),
  CONSTRAINT fk_locations_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Asset categories + the spec fields each category collects
-- -------------------------------------------------------------
CREATE TABLE asset_categories (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(128) NOT NULL,
  prefix     VARCHAR(12)      NULL, -- used to build the asset tag, e.g. PC -> PC-0001
  icon       VARCHAR(64)      NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_asset_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE asset_spec_fields (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NOT NULL,
  label       VARCHAR(128) NOT NULL,
  field_key   VARCHAR(128) NOT NULL,
  field_type  ENUM('text','number','select','date','textarea') NOT NULL DEFAULT 'text',
  options     LONGTEXT         NULL, -- JSON array of choices when field_type = select
  unit        VARCHAR(32)      NULL, -- e.g. GB, W, inch
  is_required TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order  INT          NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_asset_spec_fields (category_id, field_key),
  CONSTRAINT fk_spec_fields_category FOREIGN KEY (category_id) REFERENCES asset_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Assets
-- -------------------------------------------------------------
CREATE TABLE assets (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_tag            VARCHAR(64)  NOT NULL,
  qr_token             CHAR(32)     NOT NULL,
  name                 VARCHAR(191) NOT NULL,
  branch_id            INT UNSIGNED NOT NULL,
  category_id          INT UNSIGNED NOT NULL,
  status               ENUM('available','in_use','maintenance','retired') NOT NULL DEFAULT 'available',
  department_id        INT UNSIGNED NOT NULL, -- owning department, feeds the asset code
  holder_name          VARCHAR(191)     NULL, -- filled when status = in_use
  holder_department_id INT UNSIGNED     NULL, -- department of whoever holds it now
  brand                VARCHAR(128)     NULL,
  model                VARCHAR(128)     NULL,
  serial_number        VARCHAR(128)     NULL,
  -- Room / area, chosen from the owning unit's locations. The old free-text
  -- `location` column is kept so historical values stay readable after the
  -- migration; new writes only set location_id.
  location_id          INT UNSIGNED     NULL,
  location             VARCHAR(191)     NULL,
  purchase_date        DATE             NULL,
  purchase_cost        DECIMAL(15,2)    NULL,
  warranty_until       DATE             NULL,
  notes                TEXT             NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_assets_tag (asset_tag),
  UNIQUE KEY uq_assets_qr (qr_token),
  KEY ix_assets_branch (branch_id),
  KEY ix_assets_category (category_id),
  KEY ix_assets_status (status),
  KEY ix_assets_owner_dept (department_id),
  KEY ix_assets_location (location_id),
  CONSTRAINT fk_assets_location   FOREIGN KEY (location_id)          REFERENCES locations(id)        ON DELETE SET NULL,
  CONSTRAINT fk_assets_branch     FOREIGN KEY (branch_id)            REFERENCES branches(id)         ON DELETE RESTRICT,
  CONSTRAINT fk_assets_category   FOREIGN KEY (category_id)          REFERENCES asset_categories(id) ON DELETE RESTRICT,
  CONSTRAINT fk_assets_owner_dept FOREIGN KEY (department_id)        REFERENCES departments(id)      ON DELETE RESTRICT,
  CONSTRAINT fk_assets_department FOREIGN KEY (holder_department_id) REFERENCES departments(id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Asset code sequence: one running number per branch + department +
-- category, so KLM/ACC/NB/01 and KLM/ACC/MT/01 count independently.
-- Never resets, so a deleted asset does not free its number.
-- -------------------------------------------------------------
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

-- -------------------------------------------------------------
-- Asset movements
--
-- Both sides of every change are stored, so a row is readable on its own
-- without replaying the whole trail. asset_tag is included because moving an
-- asset re-issues its code: this table is the only record of what a sticker
-- printed last year actually said.
--
-- kind:
--   move      the asset changed location, department, holder or status
--   transfer  it changed unit, which also rebuilds the code
--   renumber  its code changed as a side effect of another asset moving, since
--             each department + category group is kept contiguous
-- -------------------------------------------------------------
CREATE TABLE asset_movements (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_id             INT UNSIGNED NOT NULL,
  kind                 ENUM('move','transfer','renumber') NOT NULL DEFAULT 'move',
  moved_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  moved_by             INT UNSIGNED     NULL, -- who recorded it

  from_asset_tag       VARCHAR(64)      NULL,
  to_asset_tag         VARCHAR(64)      NULL,
  from_branch_id       INT UNSIGNED     NULL,
  to_branch_id         INT UNSIGNED     NULL,
  from_department_id   INT UNSIGNED     NULL,
  to_department_id     INT UNSIGNED     NULL,
  from_location_id     INT UNSIGNED     NULL,
  to_location_id       INT UNSIGNED     NULL,
  -- Names are copied rather than referenced: the point of a log is that it
  -- still reads correctly after the location or department is renamed.
  from_location_name   VARCHAR(191)     NULL,
  to_location_name     VARCHAR(191)     NULL,
  from_department_name  VARCHAR(128)    NULL,
  to_department_name    VARCHAR(128)    NULL,
  from_branch_name     VARCHAR(191)     NULL,
  to_branch_name       VARCHAR(191)     NULL,
  from_holder_name     VARCHAR(191)     NULL,
  to_holder_name       VARCHAR(191)     NULL,
  from_status          VARCHAR(16)      NULL,
  to_status            VARCHAR(16)      NULL,
  note                 VARCHAR(255)     NULL,

  PRIMARY KEY (id),
  KEY ix_movements_asset (asset_id, moved_at),
  CONSTRAINT fk_movements_asset FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
  CONSTRAINT fk_movements_user  FOREIGN KEY (moved_by) REFERENCES users(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE asset_specs (
  id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_id INT UNSIGNED NOT NULL,
  field_id INT UNSIGNED NOT NULL,
  value    TEXT             NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_asset_specs (asset_id, field_id),
  CONSTRAINT fk_asset_specs_asset FOREIGN KEY (asset_id) REFERENCES assets(id)            ON DELETE CASCADE,
  CONSTRAINT fk_asset_specs_field FOREIGN KEY (field_id) REFERENCES asset_spec_fields(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
