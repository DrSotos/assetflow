import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorResponse, AuthResponse } from '@/types/api';

const ACCESS_TOKEN_KEY = 'assetflow_access_token';
const REFRESH_TOKEN_KEY = 'assetflow_refresh_token';
const REFRESH_LEAD_MS = 30_000;
let sessionGeneration = 0;
type SessionRequest = InternalAxiosRequestConfig & { sessionGeneration?: number; _retry?: boolean };

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const AUTH_REQUEST_TIMEOUT_MS = 120_000;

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

function isPublicAuthRequest(url?: string) {
  return url === '/auth/login' || url === '/auth/refresh';
}

function isAccessTokenExpiring(token: string) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now() + REFRESH_LEAD_MS;
  } catch {
    return false;
  }
}

function getRefreshedAccessToken(generation: number, previousAccessToken: string | null) {
  if (refreshInFlight?.generation === generation) return refreshInFlight.promise;

  const promise = refreshAccessToken(generation, previousAccessToken).finally(() => {
    if (refreshInFlight?.promise === promise) refreshInFlight = undefined;
  });
  refreshInFlight = { generation, promise };
  return promise;
}

function clearUnauthorizedSession() {
  if (onUnauthorizedCallback) onUnauthorizedCallback();
  else tokenStorage.clear();
}

apiClient.interceptors.request.use(async (config: SessionRequest) => {
  config.sessionGeneration ??= sessionGeneration;
  if (isPublicAuthRequest(config.url)) return config;
  if (config.sessionGeneration !== sessionGeneration) throw new axios.CanceledError('Session changed');

  let token = tokenStorage.getAccessToken();
  if (!config.headers.Authorization && token && isAccessTokenExpiring(token)) {
    token = await getRefreshedAccessToken(config.sessionGeneration, token);
    if (config.sessionGeneration !== sessionGeneration) {
      throw new axios.CanceledError('Session changed');
    }
    if (!token) {
      clearUnauthorizedSession();
      throw new axios.CanceledError('Session expired');
    }
  }

  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.url === '/auth/logout' && token) {
    config.data = { refreshToken: tokenStorage.getRefreshToken() };
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalRequest = error.config as SessionRequest | undefined;

    if (error.response?.status === 401 && originalRequest?.sessionGeneration === sessionGeneration &&
        !isPublicAuthRequest(originalRequest.url)) {
      if (originalRequest._retry) {
        clearUnauthorizedSession();
        throw error;
      }
      originalRequest._retry = true;
      const currentToken = tokenStorage.getAccessToken();
      const alreadyRefreshed = currentToken && originalRequest.headers.Authorization !== `Bearer ${currentToken}`;
      const newAccessToken = alreadyRefreshed
        ? currentToken
        : await getRefreshedAccessToken(originalRequest.sessionGeneration, currentToken);
      if (originalRequest.sessionGeneration !== sessionGeneration) throw error;
      if (newAccessToken) {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      }
      clearUnauthorizedSession();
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
      const { data } = await axios.post<AuthResponse>(`${API_BASE_URL}/auth/refresh`, { refreshToken }, {
        timeout: AUTH_REQUEST_TIMEOUT_MS,
      });
      if (generation !== sessionGeneration || tokenStorage.getRefreshToken() !== refreshToken) return null;
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch (error) {
      if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error;
      return null;
    }
  }

  // Tabs share browser storage, so only one tab can rotate the refresh token at a time.
  return navigator.locks ? await navigator.locks.request(REFRESH_TOKEN_KEY, rotate) : rotate();
}

export function extractErrorMessage(err: unknown, fallback = 'An unexpected error occurred'): string {
  if (axios.isAxiosError<ApiErrorResponse>(err)) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      return 'The server took too long to respond. Please try again.';
    }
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
