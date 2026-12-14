import { createContext, useContext, useMemo, useState } from 'react';
import * as authService from '../services/authService.js';
import { syncOrderDraftForAccount } from '../utils/orderDraft.js';

const AuthContext = createContext(null);

function normalizeSessionUser(user) {
  if (!user || user.tipoCuenta !== 'Cliente') return user;
  return { ...user, roles: ['Cliente'] };
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => window.localStorage.getItem('cinegold_token'));
  const [user, setUser] = useState(() => {
    const raw = window.localStorage.getItem('cinegold_user');
    return raw ? normalizeSessionUser(JSON.parse(raw)) : null;
  });

  async function signIn(credentials) {
    const response = await authService.login(credentials);
    const normalizedResponse = { ...response, user: normalizeSessionUser(response.user) };
    window.localStorage.setItem('cinegold_token', response.token);
    window.localStorage.setItem('cinegold_user', JSON.stringify(normalizedResponse.user));
    setToken(response.token);
    setUser(normalizedResponse.user);
    await syncOrderDraftForAccount();
    return normalizedResponse;
  }

  function signOut() {
    window.localStorage.removeItem('cinegold_token');
    window.localStorage.removeItem('cinegold_user');
    setToken(null);
    setUser(null);
  }

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      loading: false,
      signIn,
      signOut,
    }),
    [token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
