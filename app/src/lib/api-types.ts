export type AssetStatus = 'available' | 'in_use' | 'maintenance' | 'retired';

export type SpecFieldType = 'text' | 'number' | 'select' | 'date' | 'textarea';

export interface Branch {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  logo_path: string | null;
  address: string | null;
  maps_link: string | null;
  website: string | null;
  primary_color: string;
  secondary_color: string;
  instagram_url: string | null;
  facebook_url: string | null;
  threads_url: string | null;
  tiktok_url: string | null;
  linkedin_url: string | null;
  /** Template for generated asset codes; empty falls back to PC-0001. */
  asset_code_format: string | null;
  is_active: number;
  asset_count?: number;
}

export interface AssetCodeToken {
  token: string;
  label: string;
  example: string;
}

export interface AssetCodeTokens {
  tokens: AssetCodeToken[];
  default: string;
}

export interface Department {
  id: number;
  name: string;
  code: string | null;
  sort_order: number;
  is_active: number;
  asset_count?: number;
}

export interface AssetSpecField {
  id: number;
  category_id: number;
  label: string;
  field_key: string;
  field_type: SpecFieldType;
  options: string[] | null;
  unit: string | null;
  is_required: number;
  sort_order: number;
}

export interface AssetCategory {
  id: number;
  name: string;
  prefix: string | null;
  sort_order: number;
  is_active: number;
  asset_count?: number;
  fields: AssetSpecField[];
}

export interface AssetSpecValue {
  field_id: number;
  label: string;
  field_key: string;
  field_type: SpecFieldType;
  unit: string | null;
  options: string[] | null;
  value: string;
}

export interface Asset {
  id: number;
  asset_tag: string;
  qr_token: string;
  name: string;
  branch_id: number;
  branch_name: string;
  branch_code: string;
  branch_logo: string | null;
  category_id: number;
  category_name: string;
  category_prefix: string | null;
  status: AssetStatus;
  /** Owning department - the one whose code appears in the asset code. */
  department_id: number;
  department_name: string;
  department_code: string | null;
  holder_name: string | null;
  holder_department_id: number | null;
  holder_department_name: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  location: string | null;
  purchase_date: string | null;
  purchase_cost: string | null;
  warranty_until: string | null;
  notes: string | null;
  created_at: string;
  specs?: AssetSpecValue[];
}

/** Status tallies behind the overview counters. SUM() arrives as a string. */
export interface AssetSummary {
  total: number;
  available: number | string | null;
  in_use: number | string | null;
  maintenance: number | string | null;
  retired: number | string | null;
}

export interface Role {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  permissions: string[];
  is_system: number;
  user_count?: number;
}

export interface AppUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  is_active: number;
  branch_id: number | null;
  branch_name: string | null;
  role_id: number | null;
  role_name: string | null;
  role_slug: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface PermissionGroup {
  group: string;
  items: Array<{ key: string; label: string }>;
}

export interface PublicAsset {
  asset_tag: string;
  name: string;
  status: AssetStatus;
  holder_name: string | null;
  holder_department_name: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  location: string | null;
  purchase_date: string | null;
  warranty_until: string | null;
  notes: string | null;
  updated_at: string;
  branch_name: string;
  branch_code: string;
  branch_logo: string | null;
  branch_phone: string | null;
  primary_color: string;
  secondary_color: string;
  category_name: string;
  specs: Array<{ label: string; unit: string | null; value: string }>;
}
