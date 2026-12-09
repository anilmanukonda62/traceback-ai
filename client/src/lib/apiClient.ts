import type { ApiResponse } from '@traceback/shared';

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = getCookie('XSRF-TOKEN');
  if (existing) return existing;

  const res = await fetch('/api/v1/auth/csrf-token', {
    method: 'GET',
    credentials: 'include'
  });
  if (!res.ok) return null;
  const json = (await res.json()) as ApiResponse<{ csrfToken: string }>;
  return getCookie('XSRF-TOKEN') ?? json.data?.csrfToken ?? null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include'
  });

  const payload = (await response.json()) as ApiResponse<T>;
  if (!response.ok && response.status !== 503) {
    throw new ApiClientError(
      response.status,
      payload.error?.code ?? 'REQUEST_FAILED',
      payload.error?.message ?? 'Request failed',
      payload.error?.details
    );
  }
  return payload;
}
