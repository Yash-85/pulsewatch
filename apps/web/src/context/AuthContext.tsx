import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  authApi,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  type ApiUser,
  type ApiWorkspace,
} from '../lib/api';

interface AuthContextValue {
  user: ApiUser | null;
  workspace: ApiWorkspace | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    workspaceName?: string;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<ApiUser | null>(null);
  const [workspace, setWorkspace] = useState<ApiWorkspace | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  useEffect(() => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    authApi
      .me()
      .then((res) => {
        if (cancelled) return;
        setUser(res.user);
        setWorkspace(res.workspace);
        setToken(existingToken);
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredToken();
        setToken(null);
        setUser(null);
        setWorkspace(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setWorkspace(res.workspace);
  }, []);

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; workspaceName?: string }) => {
      const res = await authApi.register(payload);
      setStoredToken(res.token);
      setToken(res.token);
      setUser(res.user);
      setWorkspace(res.workspace);
    },
    []
  );

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
    setWorkspace(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      workspace,
      token,
      isLoading,
      isAuthenticated: Boolean(token && user),
      login,
      register,
      logout,
    }),
    [user, workspace, token, isLoading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
