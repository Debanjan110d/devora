'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setSessionToken } from '../lib/api';

const AuthContext = createContext({
  user: null,
  loading: true,
  refreshUser: async () => null,
  setUser: () => {},
  completeLogin: (userObj, sessionToken) => {},
  signOut: async () => {}
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.getMe();
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const completeLogin = useCallback((userObj, sessionToken) => {
    if (sessionToken) {
      setSessionToken(sessionToken);
    }
    setUser(userObj);
    setLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network failures during sign-out cleanup
    }
    setSessionToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, setUser, completeLogin, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
