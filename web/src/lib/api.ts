const TOKEN_KEY = 'megapos_token';
const BRANCH_KEY = 'megapos_branch_id';

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;

  constructor(message: string, status: number, errors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export const authStorage = {
  getToken: (): string | null => localStorage.getItem(TOKEN_KEY),
  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clearToken: () => localStorage.removeItem(TOKEN_KEY),
  getBranchId: (): string | null => localStorage.getItem(BRANCH_KEY),
  setBranchId: (id: number | string) => localStorage.setItem(BRANCH_KEY, String(id)),
};

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { query?: Record<string, string | number | undefined | null> } = {}
): Promise<T> {
  const { query, headers, body, ...rest } = options;

  let url = `/api/v1${path}`;
  if (query) {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        params.set(k, String(v));
      }
    });
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const reqHeaders = new Headers(headers);
  reqHeaders.set('Accept', 'application/json');
  const token = authStorage.getToken();
  if (token) reqHeaders.set('Authorization', `Bearer ${token}`);
  const branchId = authStorage.getBranchId();
  if (branchId) reqHeaders.set('X-Branch-Id', branchId);

  const isFormData = body instanceof FormData;
  if (!isFormData && body && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...rest, headers: reqHeaders, body });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { message: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && onUnauthorized) {
      onUnauthorized();
    }
    const errors = json.errors as Record<string, string[]> | undefined;
    const firstFieldError = errors ? Object.values(errors)[0]?.[0] : undefined;
    const msg = firstFieldError || (json.message as string) || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, errors);
  }

  return json as T;
}
