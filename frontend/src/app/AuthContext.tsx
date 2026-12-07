import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/domainServices';
import { setOnUnauthorizedHandler, tokenStorage } from '@/services/apiClient';
import type { AuthUserSummary, RoleName } from '@/types/api';

interface AuthContextValue {
  user: AuthUserSummary | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signedOut: boolean;
  login: (usernameOrEmail: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasRole: (role: RoleName) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const SESSION_RESTORE_WAIT_MS = 4_000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(tokenStorage.getAccessToken()));
  const [signedOut, setSignedOut] = useState(false);
  const profileRequest = useRef(0);

  const clearAuth = useCallback(() => {
    profileRequest.current++;
    tokenStorage.clear();
    queryClient.clear();
    setUser(null);
    setIsLoading(false);
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    const request = ++profileRequest.current;
    if (!tokenStorage.getAccessToken()) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (request === profileRequest.current) setIsLoading(false);
    }, SESSION_RESTORE_WAIT_MS);
    try {
      const me = await authService.me();
      if (request === profileRequest.current) setUser(me);
    } catch {
      if (request === profileRequest.current) clearAuth();
    } finally {
      window.clearTimeout(timer);
      if (request === profileRequest.current) setIsLoading(false);
    }
  }, [clearAuth]);

  useEffect(() => {
    setOnUnauthorizedHandler(clearAuth);
    void refreshProfile();
    return () => setOnUnauthorizedHandler(null);
  }, [clearAuth, refreshProfile]);

  const login = async (usernameOrEmail: string, password: string) => {
    profileRequest.current++;
    setIsLoading(false);
    const auth = await authService.login(usernameOrEmail, password);
    tokenStorage.clear();
    queryClient.clear();
    tokenStorage.setTokens(auth.accessToken, auth.refreshToken);
    setSignedOut(false);
    setUser(auth.user);
  };

  const logout = async () => {
    setSignedOut(true);
    const rt = tokenStorage.getRefreshToken();
    try {
      if (rt) await authService.logout(rt);
    } finally {
      clearAuth();
    }
  };

  const hasPermission = useCallback(
    (permission: string) => Boolean(user?.permissions.includes(permission)),
    [user]
  );

  const hasRole = useCallback(
    (role: RoleName) => Boolean(user?.roles.includes(role)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        signedOut,
        login,
        logout,
        refreshProfile,
        hasPermission,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
