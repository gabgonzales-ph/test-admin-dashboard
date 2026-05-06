"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLogin } from '@/hooks';
import { useSessionTimeout } from "@/hooks/useSessionTimeout";

export type UserRole = 'admin' | 'publisher' | 'uploader';

export interface User {
  userId: number;
  username: string;
  role: UserRole;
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
  hasRole: (roles: UserRole | UserRole[]) => boolean;
  canAccess: (requiredRoles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const loginApi = useLogin();

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');
      if (token && storedUser) {
        try {
          setUser(JSON.parse(storedUser) as User);
        } catch {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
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
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ reason }),
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
      const redirectUrl = reason === 'manual' ? '/login' : `/login?reason=${reason}`;
      router.push(redirectUrl);
      router.refresh();
    }
  }, [router]);

  useSessionTimeout({
    enabled: !!user && !isLoading,
    onLogout: () => logout('idle_timeout'),
  });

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
          localStorage.setItem('token', token);
          localStorage.setItem('user', JSON.stringify(userData));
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

  const hasRole = (roles: UserRole | UserRole[]): boolean => {
    if (!user) return false;
    return (Array.isArray(roles) ? roles : [roles]).includes(user.role);
  };

  const canAccess = (requiredRoles: UserRole[]): boolean => {
    if (!user) return false;
    return requiredRoles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: !!user, isLoading, login, logout, hasRole, canAccess }}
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

interface ProtectedProps {
  children: ReactNode;
  roles: UserRole[];
  fallback?: ReactNode;
}

export function Protected({ children, roles, fallback }: ProtectedProps) {
  const { canAccess, isLoading } = useAuth();
  if (isLoading) return <div>Loading...</div>;
  if (!canAccess(roles)) return <>{fallback || <div>Access Denied</div>}</>;
  return <>{children}</>;
}

export function usePermissions() {
  const { user, hasRole, canAccess } = useAuth();
  return {
    isAdmin: hasRole('admin'),
    isPublisher: hasRole('publisher'),
    isUploader: hasRole('uploader'),
    canManageUsers: hasRole('admin'),
    canPublish: hasRole(['admin', 'publisher']),
    canUpload: hasRole(['admin', 'publisher', 'uploader']),
    canEditAll: hasRole(['admin', 'publisher']),
    canEditOwn: hasRole(['admin', 'publisher', 'uploader']),
    canDelete: hasRole(['admin', 'publisher']),
    canAccess,
    role: user?.role,
  };
}