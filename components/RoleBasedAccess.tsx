"use client";

import React, { ReactNode } from 'react';
import { UserRole } from '@/context/AuthContext';
import { Shield, AlertTriangle } from 'lucide-react';

interface RoleGateProps {
  children: ReactNode;
  allowedRoles: UserRole[];
  userRole?: UserRole;
  fallback?: ReactNode;
}

/**
 * Component that shows children only if user has required role
 */
export function RoleGate({ children, allowedRoles, userRole, fallback }: RoleGateProps) {
  if (!userRole) {
    return <>{fallback || null}</>;
  }

  if (!allowedRoles.includes(userRole)) {
    return <>{fallback || null}</>;
  }

  return <>{children}</>;
}

/**
 * Shows a message when user doesn't have permission
 */
export function AccessDenied({ message }: { message?: string }) {
  return (
    <div className="bg-white/80 backdrop-blur-lg border border-red-200/30 rounded-2xl p-8 shadow-lg">
      <div className="text-center py-12">
        <Shield className="mx-auto text-red-300 mb-4" size={64} />
        <h3 className="text-2xl font-bold text-gray-800 mb-2">Access Denied</h3>
        <p className="text-gray-600">
          {message || "You don't have permission to access this section."}
        </p>
      </div>
    </div>
  );
}

/**
 * Button wrapper that disables based on role
 */
interface RoleBasedButtonProps {
  children: ReactNode;
  allowedRoles: UserRole[];
  userRole?: UserRole;
  onClick?: () => void;
  className?: string;
  disabledMessage?: string;
}

export function RoleBasedButton({
  children,
  allowedRoles,
  userRole,
  onClick,
  className = '',
  disabledMessage = 'You do not have permission to perform this action'
}: RoleBasedButtonProps) {
  const hasPermission = userRole && allowedRoles.includes(userRole);

  return (
    <button
      onClick={hasPermission ? onClick : undefined}
      disabled={!hasPermission}
      title={!hasPermission ? disabledMessage : undefined}
      className={`${className} ${
        !hasPermission ? 'opacity-50 cursor-not-allowed' : ''
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Helper to get user capabilities based on role
 */
export function getUserCapabilities(role?: UserRole) {
  if (!role) {
    return {
      canCreate: false,
      canEdit: false,
      canEditOwn: false,
      canDelete: false,
      canPublish: false,
      canManageUsers: false,
      canViewAll: false,
    };
  }

  switch (role) {
    case 'admin':
      return {
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canPublish: true,
        canManageUsers: true,
        canViewAll: true,
      };
    case 'publisher':
      return {
        canCreate: true,
        canEdit: true,
        canEditOwn: true,
        canDelete: true,
        canPublish: true,
        canManageUsers: false,
        canViewAll: true,
      };
    case 'uploader':
      return {
        canCreate: true,
        canEdit: true, // Only own content
        canEditOwn: true,
        canDelete: false,
        canPublish: false,
        canManageUsers: false,
        canViewAll: false, // Only own content
      };
    default:
      return {
        canCreate: false,
        canEdit: false,
        canEditOwn: false,
        canDelete: false,
        canPublish: false,
        canManageUsers: false,
        canViewAll: false,
      };
  }
}

/**
 * Badge to show user role
 */
export function RoleBadge({ role }: { role?: UserRole }) {
  if (!role) return null;

  const colors = {
    admin: 'bg-red-100 text-red-700 border-red-200',
    publisher: 'bg-blue-100 text-blue-700 border-blue-200',
    uploader: 'bg-green-100 text-green-700 border-green-200',
  };

  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${colors[role]}`}
    >
      {role.charAt(0).toUpperCase() + role.slice(1)}
    </span>
  );
}