"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLogin, useLogout } from '@/hooks/useApi';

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
  logout: () => Promise<void>;
  hasRole: (roles: UserRole | UserRole[]) => boolean;
  canAccess: (requiredRoles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const loginApi = useLogin();
  const logoutApi = useLogout();

  // Check if user is already logged in on mount
  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');
      
      if (token && storedUser) {
        try {
          // Parse and set stored user
          const parsedUser = JSON.parse(storedUser) as User;
          setUser(parsedUser);
        } catch (error) {
          console.error('Failed to parse stored user:', error);
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        }
      }
      
      setIsLoading(false);
    };

    initAuth();
  }, []);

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
          // Store token and user data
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

  const logout = async () => {
    try {
      await logoutApi.execute();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // Always clear local state and storage
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
      
      // Redirect to login page
      router.push('/login');
      router.refresh();
    }
  };

  const hasRole = (roles: UserRole | UserRole[]): boolean => {
    if (!user) return false;

    const roleArray = Array.isArray(roles) ? roles : [roles];
    return roleArray.includes(user.role);
  };

  const canAccess = (requiredRoles: UserRole[]): boolean => {
    if (!user) return false;
    return requiredRoles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        hasRole,
        canAccess,
      }}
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

// Role-based access control component
interface ProtectedProps {
  children: ReactNode;
  roles: UserRole[];
  fallback?: ReactNode;
}

export function Protected({ children, roles, fallback }: ProtectedProps) {
  const { canAccess, isLoading } = useAuth();

  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (!canAccess(roles)) {
    return <>{fallback || <div>Access Denied</div>}</>;
  }

  return <>{children}</>;
}

// Hook to check permissions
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