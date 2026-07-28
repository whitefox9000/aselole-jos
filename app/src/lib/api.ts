import * as authHelper from '@/auth/lib/helpers';

/**
 * Where the API lives. An empty VITE_API_URL means "same origin", which is how
 * the production build runs: the Node server serves this bundle and the API.
 */
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

export const API_URL = configuredApiUrl
  ? configuredApiUrl.replace(/\/$/, '')
  : import.meta.env.DEV
    ? 'http://localhost:5100'
    : '';

/** Turns a stored relative path (branch logo, avatar) into a loadable URL. */
export const apiAsset = (path?: string | null) =>
  path ? (path.startsWith('http') ? path : `${API_URL}${path}`) : undefined;

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Payload = Record<string, unknown> | undefined;

async function request<T>(
  method: string,
  path: string,
  body?: Payload,
): Promise<T> {
  const token = authHelper.getAuth()?.access_token;

  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // A dead API server otherwise shows up as a bare "Failed to fetch".
    throw new ApiError(
      0,
      `Cannot reach the API server at ${API_URL || window.location.origin}. Start it with: npm --prefix ict/server start`,
    );
  }

  if (response.status === 204) return undefined as T;

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    // A dead session should not leave the user staring at a broken page.
    if (response.status === 401) {
      authHelper.removeAuth();
    }
    throw new ApiError(
      response.status,
      payload?.message || `Request failed (${response.status})`,
    );
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: Payload) => request<T>('POST', path, body),
  put: <T>(path: string, body?: Payload) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: Payload) => request<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
};

/** Multipart upload used by the branch logo picker. */
export async function uploadImage(file: File): Promise<string> {
  const token = authHelper.getAuth()?.access_token;
  const form = new FormData();
  form.append('file', file);

  const response = await fetch(`${API_URL}/api/uploads`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, payload?.message || 'Upload failed');
  }
  return payload.data.path as string;
}

/** Helper for endpoints that wrap their result in `{ data }`. */
export const unwrap = <T>(payload: { data: T }) => payload.data;
