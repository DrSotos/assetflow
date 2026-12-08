import { HttpClient, HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ApiErrorResponse, AuthResponse } from '@/types/api';

declare global {
  interface Window { assetflowConfig?: { apiBaseUrl: string } }
}

export const API_BASE_URL = new InjectionToken<string>('AssetFlow API base URL', {
  providedIn: 'root', factory: () => window.assetflowConfig?.apiBaseUrl || '/api/v1',
});
export const AUTH_REQUEST_TIMEOUT_MS = 120_000;
const ACCESS = 'assetflow_access_token';
const REFRESH = 'assetflow_refresh_token';

interface Options {
  params?: Record<string, unknown>;
  responseType?: 'blob';
  timeout?: number;
}

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  readonly baseUrl = inject(API_BASE_URL);
  private generation = 0;
  private refreshInFlight?: { generation: number; promise: Promise<string | null> };
  onUnauthorized?: () => void;

  get accessToken() { return localStorage.getItem(ACCESS); }
  get refreshToken() { return localStorage.getItem(REFRESH); }

  startSession(tokens: Pick<AuthResponse, 'accessToken' | 'refreshToken'>) {
    this.generation++;
    this.storeTokens(tokens);
  }

  clear() {
    this.generation++;
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  }

  get<T>(path: string, options?: Options) { return this.request<T>('GET', path, undefined, options); }
  post<T>(path: string, body?: unknown, options?: Options) { return this.request<T>('POST', path, body, options); }
  put<T>(path: string, body: unknown) { return this.request<T>('PUT', path, body); }
  patch<T>(path: string, body?: unknown) { return this.request<T>('PATCH', path, body); }
  delete<T>(path: string) { return this.request<T>('DELETE', path, undefined); }

  private send<T>(method: string, path: string, body: unknown, options: Options, token?: string | null) {
    const params = Object.fromEntries(Object.entries(options.params ?? {}).map(([key, value]) => [key, String(value)]));
    const request = { body, params, timeout: options.timeout, observe: 'response' as const,
      headers: token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined };
    const url = this.baseUrl + path;
    const response = options.responseType === 'blob'
      ? firstValueFrom(this.http.request(method, url, { ...request, responseType: 'blob' }))
      : firstValueFrom(this.http.request<T>(method, url, request));
    return response.then(result => ({ data: result.body as T, headers: (result as HttpResponse<T>).headers }));
  }

  private async request<T>(method: string, path: string, body: unknown, options: Options = {}) {
    if (path === '/auth/login') return this.send<T>(method, path, body, options);
    const generation = this.generation;
    let token = this.accessToken;
    if (token && accessTokenExpiring(token)) {
      token = await this.refresh(generation, token);
      this.requireSession(generation, token);
    }
    const send = (access: string | null) => this.send<T>(method, path,
      path === '/auth/logout' && access ? { refreshToken: this.refreshToken } : body, options, access);
    try {
      return await send(token);
    } catch (error) {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || generation !== this.generation) throw error;
      const current = this.accessToken;
      const fresh = current && current !== token ? current : await this.refresh(generation, current);
      this.requireSession(generation, fresh);
      try {
        return await send(fresh);
      } catch (retryError) {
        if (retryError instanceof HttpErrorResponse && retryError.status === 401 && generation === this.generation) this.expire();
        throw retryError;
      }
    }
  }

  private storeTokens(tokens: Pick<AuthResponse, 'accessToken' | 'refreshToken'>) {
    localStorage.setItem(ACCESS, tokens.accessToken);
    localStorage.setItem(REFRESH, tokens.refreshToken);
  }

  private expire() {
    if (this.onUnauthorized) this.onUnauthorized();
    else this.clear();
  }

  private requireSession(generation: number, token: string | null) {
    if (generation !== this.generation) throw new Error('Session changed');
    if (!token) {
      this.expire();
      throw new Error('Session expired');
    }
  }

  private refresh(generation: number, previous: string | null) {
    if (this.refreshInFlight?.generation === generation) return this.refreshInFlight.promise;
    const rotate = async () => {
      if (generation !== this.generation) return null;
      const current = this.accessToken;
      if (current && current !== previous) return current;
      const refreshToken = this.refreshToken;
      if (!refreshToken) return null;
      try {
        const { data } = await this.send<AuthResponse>('POST', '/auth/refresh', { refreshToken }, { timeout: AUTH_REQUEST_TIMEOUT_MS });
        if (generation !== this.generation || this.refreshToken !== refreshToken) return null;
        this.storeTokens(data);
        return data.accessToken;
      } catch (error) {
        if (error instanceof HttpErrorResponse && error.status === 401) return null;
        throw error;
      }
    };
    const promise = Promise.resolve(navigator.locks ? navigator.locks.request(REFRESH, rotate) : rotate()).finally(() => {
      if (this.refreshInFlight?.promise === promise) this.refreshInFlight = undefined;
    });
    this.refreshInFlight = { generation, promise };
    return promise;
  }
}

function accessTokenExpiring(token: string) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1_000 <= Date.now() + 30_000;
  } catch {
    return false;
  }
}

export function extractErrorMessage(error: unknown, fallback = 'An unexpected error occurred'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0 && error.error?.type === 'timeout') return 'The server took too long to respond. Please try again.';
    const body = error.error as ApiErrorResponse | undefined;
    if (body?.fieldErrors?.length) return body.fieldErrors.map(field => `${field.field}: ${field.message}`).join(', ');
    return body?.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export function cleanParams<T extends object>(obj: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== '' && v !== null && v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}
