import type { AuthResponse, AuthUserSummary } from '@/types/api';
import { AUTH_REQUEST_TIMEOUT_MS, type ApiClient } from './api-client';

export function createAuthService(client: ApiClient) {
  return {
    login: (usernameOrEmail: string, password: string) =>
      client.post<AuthResponse>('/auth/login', { usernameOrEmail, password }, {
        timeout: AUTH_REQUEST_TIMEOUT_MS,
      }).then((r) => r.data),
    logout: (refreshToken: string) =>
      client.post('/auth/logout', { refreshToken }).then((r) => r.data),
    me: () => client.get<AuthUserSummary>('/auth/me').then((r) => r.data),
    changePassword: (currentPassword: string, newPassword: string) =>
      client.post('/auth/change-password', { currentPassword, newPassword }).then((r) => r.data),
  };
}
