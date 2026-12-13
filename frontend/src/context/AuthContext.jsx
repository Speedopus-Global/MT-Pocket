import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const socketLoadedRef = useRef(false);

  // 1. Initial Load Refresh
  useEffect(() => {
    api
      .refresh()
      .then(({ accessToken, user }) => {
        setAccessToken(accessToken);
        setUser(user);
      })
      .catch(() => {
        // No valid session — that's fine, just means "logged out".
      })
      .finally(() => setIsLoading(false));
  }, []);

  // 2. Socket Connection Management (loaded lazily so public routes skip socket.io-client)
  useEffect(() => {
    let active = true;
    if (!accessToken) {
      if (socketLoadedRef.current) {
        import('../lib/Socket').then(({ disconnectChatSocket }) => disconnectChatSocket());
      }
      return;
    }
    socketLoadedRef.current = true;
    import('../lib/Socket').then(({ connectChatSocket }) => {
      if (active) connectChatSocket(accessToken);
    });
    return () => {
      active = false;
    };
    // Do NOT disconnect on cleanup — the socket should persist across
    // re-renders and navigation. It's only disconnected on logout (above).
  }, [accessToken]);

  const completeLogin = ({ accessToken, user }) => {
    setAccessToken(accessToken);
    setUser(user);
  };

  const updateUser = (updates) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : null));
  };

  const setRole = async (role) => {
    const result = await api.setRole(role, accessToken);
    setUser((u) => (u ? { ...u, role: result.role } : null));
  };

  const logout = async () => {
    try {
      await api.logout(accessToken);
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ accessToken, user, isLoading, completeLogin, updateUser, setRole, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      accessToken: null,
      user: null,
      isLoading: false,
      completeLogin: () => {},
      updateUser: () => {},
      setRole: async () => {},
      logout: async () => {},
    };
  }
  return ctx;
}