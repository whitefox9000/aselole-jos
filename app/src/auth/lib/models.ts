/** The session token kept in local storage. */
export interface AuthModel {
  access_token: string;
}

/** The signed-in user as returned by /api/auth/me. */
export interface UserModel {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  avatar_path: string | null;
  is_active: boolean;
  branch_id: number | null;
  branch_name: string | null;
  role_id: number | null;
  role_name: string | null;
  role_slug: string | null;
  permissions: string[];
  is_admin: boolean;
  last_login_at: string | null;
  created_at: string;
}
