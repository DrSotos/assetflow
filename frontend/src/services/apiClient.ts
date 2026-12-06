import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorResponse, AuthResponse } from '@/types/api';

const ACCESS_TOKEN_KEY = 'assetflow_access_token';
const REFRESH_TOKEN_KEY = 'assetflow_refresh_token';
let sessionGeneration = 0;
type SessionRequest = InternalAxiosRequestConfig & { sessionGeneration?: number; _retry?: boolean };

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: (accessToken: string, refreshToken: string) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear: () => {
    sessionGeneration++;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshInFlight: { generation: number; promise: Promise<string | null> } | undefined;
let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedCallback = handler;
}

apiClient.interceptors.request.use((config: SessionRequest) => {
  config.sessionGeneration ??= sessionGeneration;
  const token = tokenStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalRequest = error.config as SessionRequest | undefined;

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/refresh');

    if (error.response?.status === 401 && originalRequest?.sessionGeneration === sessionGeneration && !isAuthEndpoint) {
      if (originalRequest._retry) {
        onUnauthorizedCallback?.();
        throw error;
      }
      originalRequest._retry = true;
      const currentToken = tokenStorage.getAccessToken();
      const alreadyRefreshed = currentToken && originalRequest.headers.Authorization !== `Bearer ${currentToken}`;
      if (!alreadyRefreshed && refreshInFlight?.generation !== sessionGeneration) {
        const generation = sessionGeneration;
        refreshInFlight = { generation, promise: refreshAccessToken(generation, currentToken).finally(() => {
          if (refreshInFlight?.generation === generation) refreshInFlight = undefined;
        }) };
      }
      const newAccessToken = alreadyRefreshed ? currentToken : await refreshInFlight?.promise;
      if (originalRequest.sessionGeneration !== sessionGeneration) throw error;
      if (newAccessToken) {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        if (originalRequest.url === '/auth/logout') {
          originalRequest.data = { refreshToken: tokenStorage.getRefreshToken() };
        }
        return apiClient(originalRequest);
      }
      if (onUnauthorizedCallback) onUnauthorizedCallback();
      else tokenStorage.clear();
    }

    return Promise.reject(error);
  }
);

async function refreshAccessToken(generation: number, previousAccessToken: string | null): Promise<string | null> {
  async function rotate() {
    if (generation !== sessionGeneration) return null;
    const currentAccessToken = tokenStorage.getAccessToken();
    if (currentAccessToken && currentAccessToken !== previousAccessToken) return currentAccessToken;

    const refreshToken = tokenStorage.getRefreshToken();
    if (!refreshToken) return null;

    try {
      const { data } = await axios.post<AuthResponse>(`${API_BASE_URL}/auth/refresh`, { refreshToken });
      if (generation !== sessionGeneration || tokenStorage.getRefreshToken() !== refreshToken) return null;
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    }
  }

  // Tabs share browser storage, so only one tab can rotate the refresh token at a time.
  return navigator.locks ? await navigator.locks.request(REFRESH_TOKEN_KEY, rotate) : rotate();
}

export function extractErrorMessage(err: unknown, fallback = 'An unexpected error occurred'): string {
  if (axios.isAxiosError<ApiErrorResponse>(err)) {
    const apiErr = err.response?.data;
    if (apiErr?.fieldErrors && apiErr.fieldErrors.length > 0) {
      return apiErr.fieldErrors.map((f) => `${f.field}: ${f.message}`).join(', ');
    }
    if (apiErr?.message) {
      return apiErr.message;
    }
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
