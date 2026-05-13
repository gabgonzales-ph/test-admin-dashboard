"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLogin } from '@/hooks';

export type UserRole = typeof USER_ROLES[number];

export const SECTION_KEYS = [

  'banners',
  'news',
  'disclosure-portal',
  'downloadable-forms',
  'publications',
  'chatbot',
  'categories',
  'activity-logs',
  'user-management',
] as const;

export type SectionKey = typeof SECTION_KEYS[number];

export interface User {
  userId: number;
  username: string;
  role: UserRole;
  permissions: string[];
  is_active?: boolean;
  last_login?: string;
  created_at?: string;
}

interface LoginResponse {
  token: string;
  user: User;
}

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: (reason?: 'manual' | 'idle_timeout' | 'absolute_timeout') => Promise<void>;
  hasPermission: (section: SectionKey) => boolean;
  isAdmin: () => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const loginApi = useLogin();

  useEffect(() => {
    const initAuth = async () => {
      const token = sessionStorage.getItem('token');
      const storedUser = sessionStorage.getItem('user');
      if (token && storedUser) {
        try {
          const parsed = JSON.parse(storedUser) as User;
          if (!Array.isArray(parsed.permissions)) parsed.permissions = [];
          setUser(parsed);
        } catch {
          sessionStorage.removeItem('token');
          sessionStorage.removeItem('user');
        }
      }
      setIsLoading(false);
    };
    initAuth();
  }, []);

  const logout = useCallback(async (reason: 'manual' | 'idle_timeout' | 'absolute_timeout' = 'manual') => {
    try {
      await fetch('/api/users/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionStorage.getItem('token')}`,
        },
        body: JSON.stringify({ reason }),
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
      setUser(null);
      const redirectUrl = reason === 'manual' ? '/login' : `/login?reason=${reason}`;
      router.push(redirectUrl);
      router.refresh();
    }
  }, [router]);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const response = (await loginApi.execute({ username, password })) as
        | LoginResponse
        | { data?: LoginResponse }
        | null
        | undefined;

      if (response) {
        const token =
          (response as LoginResponse).token ||
          (response as { data?: LoginResponse }).data?.token;
        const userData =
          (response as LoginResponse).user ||
          (response as { data?: LoginResponse }).data?.user;

        if (token && userData) {
          if (!Array.isArray(userData.permissions)) userData.permissions = [];
          sessionStorage.setItem('token', token);
          sessionStorage.setItem('user', JSON.stringify(userData));
          setUser(userData);
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Login error:', error);
      return false;
    }
  };

  const isAdmin = (): boolean => user?.role === 'admin';

const hasPermission = (section: SectionKey): boolean => {
  if (!user) return false;
  if (isAdmin()) return true;
  if (section === 'dashboard') return true;
  return user.permissions.includes(section);
};

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: !!user, isLoading, login, logout, hasPermission, isAdmin }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function usePermissions() {
  const { user, hasPermission, isAdmin } = useAuth();
  return {
    isAdmin: isAdmin(),
    canManageUsers: isAdmin(),
    hasPermission,
    role: user?.role,
    permissions: user?.permissions ?? [],
  };
}

export const USER_ROLES = ['admin', 'staff'] as const;

