import type { ApiErrorResponse } from '@learnsphere/shared';

export class ApiError extends Error {
  status: number;
  code: string;
  errors?: ApiErrorResponse['errors'];

  constructor(status: number, errorData: ApiErrorResponse) {
    super(errorData.message || `API request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = errorData.code || 'UNKNOWN_ERROR';
    this.errors = errorData.errors;
  }
}

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const headers = new Headers(options.headers);

  if (options.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // Ensures same-origin session cookies are transmitted
  });

  if (!res.ok) {
    let errorData: ApiErrorResponse;
    try {
      errorData = await res.json();
    } catch {
      errorData = {
        code: `HTTP_${res.status}`,
        message: res.statusText || 'An unexpected server error occurred',
      };
    }
    throw new ApiError(res.status, errorData);
  }

  // Handle 204 No Content
  if (res.status === 204) {
    return {} as T;
  }

  return res.json() as Promise<T>;
}
