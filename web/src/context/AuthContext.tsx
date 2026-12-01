import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, authStorage, setUnauthorizedHandler } from '../lib/api';
import type { AuthUser, Branch } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  activeBranch: Branch | null;
  currency: string;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: Record<string, string>) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  switchBranch: (branchId: number) => void;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(authStorage.getToken()));
  const [branchId, setBranchId] = useState<number | null>(() => {
    const saved = authStorage.getBranchId();
    return saved ? Number(saved) : null;
  });

  const applyUser = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
    if (nextUser && nextUser.branches.length > 0) {
      const savedId = authStorage.getBranchId();
      const valid = nextUser.branches.find((b) => String(b.id) === savedId);
      const chosen = valid || nextUser.branches.find((b) => b.id === nextUser.branch_id) || nextUser.branches[0];
      authStorage.setBranchId(chosen.id);
      setBranchId(chosen.id);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!authStorage.getToken()) {
      applyUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/me');
      applyUser(res.user);
    } catch {
      authStorage.clearToken();
      applyUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyUser]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      authStorage.clearToken();
      applyUser(null);
      queryClient.clear();
    });
    void refreshUser();
  }, [applyUser, queryClient, refreshUser]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, device_name: 'megapos-web' }),
    });
    authStorage.setToken(res.token);
    applyUser(res.user);
    return res.user;
  };

  const register = async (payload: Record<string, string>): Promise<AuthUser> => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    authStorage.setToken(res.token);
    applyUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout cleanup
    }
    authStorage.clearToken();
    applyUser(null);
    queryClient.clear();
  };

  const switchBranch = (id: number) => {
    authStorage.setBranchId(id);
    setBranchId(id);
    void queryClient.invalidateQueries();
  };

  const can = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.is_super_admin || user.role === 'owner') return true;
      return user.permissions.includes(permission);
    },
    [user]
  );

  const activeBranch = user?.branches.find((b) => b.id === branchId) || user?.branches[0] || null;
  const currency = user?.business?.currency_symbol || 'Rs';

  return (
    <AuthContext.Provider
      value={{ user, loading, activeBranch, currency, login, register, logout, refreshUser, switchBranch, can }}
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
