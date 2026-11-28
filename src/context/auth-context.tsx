import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { API_BASE_URL } from '../config/api';

export interface UsuarioAuth {
  id: number;
  nombre_usuario: string;
}

interface AuthContextType {
  user: UsuarioAuth | null;
  accessToken: string | null;
  isLoggedIn: boolean;
  signIn: (userData: UsuarioAuth, accessToken: string) => void;
  signOut: () => void;
}

const STORAGE_KEY = '@pawsy_auth_user';

const AuthContext = createContext<AuthContextType>({
  user: null,
  accessToken: null,
  isLoggedIn: false,
  signIn: () => {},
  signOut: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UsuarioAuth | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed: { user?: UsuarioAuth; accessToken?: string } = JSON.parse(saved);
          if (parsed.user?.id && parsed.accessToken) {
            setUser(parsed.user);
            setAccessToken(parsed.accessToken);
            setIsLoggedIn(true);
          } else {
            window.localStorage.removeItem(STORAGE_KEY);
          }
        }
      } catch (e) {
        console.error('Error leyendo sesión:', e);
      }
    }
  }, []);

  const signIn = (userData: UsuarioAuth, token: string) => {
    setUser(userData);
    setAccessToken(token);
    setIsLoggedIn(true);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ user: userData, accessToken: token }));
    }
  };

  const signOut = () => {
    if (accessToken) {
      void fetch(`${API_BASE_URL}/api/login/sesion`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).then((response) => {
        if (!response.ok) console.error('No se pudo invalidar la sesión en el servidor.');
      }).catch((error) => {
        console.error('No se pudo invalidar la sesión en el servidor:', error);
      });
    }
    setUser(null);
    setAccessToken(null);
    setIsLoggedIn(false);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  };

  return (
    <AuthContext.Provider value={{ user, accessToken, isLoggedIn, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}