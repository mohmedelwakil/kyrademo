import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { connectSocket, disconnectSocket } from '../socket';

const AuthContext = createContext(null);

const TOKEN_KEY = 'kyra_token';

export function AuthProvider({ children }) {
  const [user, setUser]         = useState(null);
  const [token, setToken]       = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [loading, setLoading]   = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode]     = useState('login'); // 'login' | 'register'

  const openAuthModal = (mode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  // ── Validate token on mount ──────────────────────────────────────────────
  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem(TOKEN_KEY);
      if (storedToken) {
        try {
          const userData = await api.getMe();
          setUser(userData);
          localStorage.setItem('kyra_user', JSON.stringify(userData));
          setToken(storedToken);
        } catch (err) {
          console.warn('[Kyra Auth] Session expired or invalid token:', err.message);
          logout();
        }
      }
      setLoading(false);
    };
    initAuth();
  }, []);

  // ── Login ────────────────────────────────────────────────────────────────
  const login = async (email, password) => {
    const res = await api.login(email, password);
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem('kyra_user', JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
    setIsAuthModalOpen(false);
    return res.user;
  };

  // ── Register ─────────────────────────────────────────────────────────────
  const register = async (formData) => {
    const res = await api.register(formData);
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem('kyra_user', JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
    setIsAuthModalOpen(false);
    return res.user;
  };

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('kyra_user');
    localStorage.removeItem('kyra_gemini_key');
    disconnectSocket();
    setToken('');
    setUser(null);
  }, []);

  // Any 401 from the API (expired/revoked token) ends the session.
  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('kyra:unauthorized', onUnauthorized);
    return () => window.removeEventListener('kyra:unauthorized', onUnauthorized);
  }, [logout]);

  // Real-time connection follows the authenticated session.
  useEffect(() => {
    if (user && token) connectSocket();
    else disconnectSocket();
  }, [user, token]);

  // ── Profile ───────────────────────────────────────────────────────────────
  const updateProfile = async (fields) => {
    const updated = await api.updateProfile(fields);
    setUser((prev) => ({ ...prev, ...updated }));
    return updated;
  };

  const deleteAccount = async () => {
    await api.deleteProfile();
    logout();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        loading,
        isAuthModalOpen,
        setIsAuthModalOpen,
        authModalMode,
        setAuthModalMode,
        openAuthModal,
        login,
        register,
        logout,
        updateProfile,
        deleteAccount
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
