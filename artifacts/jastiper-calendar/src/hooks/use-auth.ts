import { useState, useCallback } from "react";
import { setAuthTokenGetter } from "@workspace/api-client-react";

const TOKEN_KEY = "jt_token";
const USER_KEY = "jt_user";

export interface AuthUser {
  id: number;
  email: string;
  role: string;
}

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

// Register the auth token getter once at module load
setAuthTokenGetter(() => getStoredToken());

export function useAuth() {
  const [token, setTokenState] = useState<string | null>(getStoredToken);
  const [user, setUserState] = useState<AuthUser | null>(getStoredUser);

  const login = useCallback((newToken: string, newUser?: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setTokenState(newToken);
    if (newUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(newUser));
      setUserState(newUser);
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setTokenState(null);
    setUserState(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const current = getStoredToken();
    if (!current) return null;
    try {
      const res = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${current}` } });
      if (!res.ok) return null;
      const data = (await res.json()) as AuthUser;
      localStorage.setItem(USER_KEY, JSON.stringify(data));
      setUserState(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  return { token, user, isAuthenticated: !!token, login, logout, refreshUser };
}

/** True kalau user yang login adalah officer (bukan admin). */
export function useIsOfficer(): boolean {
  const { user } = useAuth();
  return user?.role === "officer";
}
