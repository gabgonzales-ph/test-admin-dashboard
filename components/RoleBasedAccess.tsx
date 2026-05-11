"use client";

import React, { ReactNode, useState, useCallback } from 'react';
import { UserRole } from '@/context/AuthContext';
import { useAuth } from '@/context/AuthContext';
import { Shield, Lock, X, AlertTriangle, ChevronRight } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface RoleGateProps {
  children: ReactNode;
  allowedRoles: UserRole[];
  userRole?: UserRole;
  /** If true, renders the overlay instead of a silent fallback */
  showOverlay?: boolean;
  fallback?: ReactNode;
}

interface RestrictedAccessOverlayProps {
  /** Controls visibility */
  isVisible: boolean;
  /** Called when the user dismisses the overlay */
  onClose?: () => void;
  /** The role(s) required to access the resource */
  requiredRoles?: UserRole[];
  /** Optional label for what they tried to access (e.g. "User Management") */
  sectionName?: string;
}

interface UseRestrictedAccessReturn {
  isOverlayVisible: boolean;
  showRestricted: () => void;
  hideRestricted: () => void;
  /** Runs an access check; shows the overlay and returns false if denied */
  guardAccess: (requiredRoles: UserRole[]) => boolean;
}

// ─── Role meta ────────────────────────────────────────────────────────────────

const ROLE_META: Record<
  UserRole,
  { label: string; color: string; permissions: string[] }
> = {
  admin: {
    label: 'Admin',
    color: 'text-red-600',
    permissions: [
      'User management',
      'All content operations',
      'System configuration',
      'Audit log access',
    ],
  },
  publisher: {
    label: 'Publisher',
    color: 'text-blue-600',
    permissions: [
      'Create / edit / delete articles',
      'Manage categories',
      'Upload media and documents',
    ],
  },
  uploader: {
    label: 'Uploader',
    color: 'text-green-600',
    permissions: ['Upload media and documents', 'View content'],
  },
};

const ROLE_BADGE_COLORS: Record<UserRole, string> = {
  admin: 'bg-red-50 text-red-700 border-red-200 ring-1 ring-red-200',
  publisher: 'bg-blue-50 text-blue-700 border-blue-200 ring-1 ring-blue-200',
  uploader: 'bg-green-50 text-green-700 border-green-200 ring-1 ring-green-200',
};

// ─── Overlay ──────────────────────────────────────────────────────────────────

/**
 * Full-screen overlay shown when a user attempts to access a restricted area.
 * Renders on top of the current page so the user can see what's behind the blur.
 */
export function RestrictedAccessOverlay({
  isVisible,
  onClose,
  requiredRoles,
  sectionName,
}: RestrictedAccessOverlayProps) {
  const { user } = useAuth();

  if (!isVisible) return null;

  const currentRole = user?.role;
  const currentMeta = currentRole ? ROLE_META[currentRole] : null;

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restricted-title"
    >
      {/* Blurred, dimmed background layer */}
      <div
        className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Card */}
      <div className="relative z-10 w-full max-w-md mx-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-white/95 backdrop-blur-xl border border-red-100 rounded-2xl shadow-2xl overflow-hidden">

          {/* Header stripe */}
          <div className="bg-gradient-to-r from-red-500 to-rose-500 px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 rounded-full p-1.5">
                <Lock className="text-white" size={18} />
              </div>
              <span className="text-white font-semibold text-sm tracking-wide uppercase">
                Restricted Access
              </span>
            </div>

            {onClose && (
              <button
                onClick={onClose}
                className="text-white/70 hover:text-white transition-colors rounded-full p-1 hover:bg-white/10"
                aria-label="Dismiss"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Body */}
          <div className="px-6 py-6 space-y-5">

            {/* Icon + headline */}
            <div className="flex flex-col items-center text-center gap-3">
              <div className="bg-red-50 border border-red-100 rounded-full p-4">
                <Shield className="text-red-400" size={36} />
              </div>
              <div>
                <h2
                  id="restricted-title"
                  className="text-xl font-bold text-gray-800"
                >
                  {sectionName
                    ? `"${sectionName}" is Restricted`
                    : 'Access Denied'}
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  You don't have the required permissions to view this section.
                </p>
              </div>
            </div>

            {/* Divider */}
            <div className="border-t border-gray-100" />

            {/* Current role pill */}
            {currentRole && currentMeta && (
              <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                <span className="text-xs text-gray-500 font-medium uppercase tracking-wide">
                  Your Role
                </span>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${ROLE_BADGE_COLORS[currentRole]}`}
                >
                  {currentMeta.label}
                </span>
              </div>
            )}

            {/* Required roles */}
            {requiredRoles && requiredRoles.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                  Requires one of
                </p>
                <div className="flex flex-wrap gap-2">
                  {requiredRoles.map((role) => (
                    <span
                      key={role}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${ROLE_BADGE_COLORS[role]}`}
                    >
                      <ChevronRight size={11} />
                      {ROLE_META[role].label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* What your role CAN do */}
            {currentMeta && (
              <div className="bg-blue-50/60 border border-blue-100 rounded-xl px-4 py-3 space-y-2">
                <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">
                  What you can do as {currentMeta.label}
                </p>
                <ul className="space-y-1">
                  {currentMeta.permissions.map((perm) => (
                    <li
                      key={perm}
                      className="flex items-center gap-2 text-xs text-blue-700"
                    >
                      <span className="w-1 h-1 rounded-full bg-blue-400 flex-shrink-0" />
                      {perm}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Advisory */}
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
              <AlertTriangle
                className="text-amber-400 flex-shrink-0 mt-0.5"
                size={15}
              />
              <p className="text-xs text-amber-700 leading-relaxed">
                If you believe you should have access to this section, please
                contact your system administrator.
              </p>
            </div>
          </div>

          {/* Footer */}
          {onClose && (
            <div className="px-6 pb-5">
              <button
                onClick={onClose}
                className="w-full bg-gradient-to-r from-red-500 to-rose-500 hover:from-red-600 hover:to-rose-600 text-white font-semibold text-sm py-2.5 rounded-xl transition-all duration-150 shadow-sm hover:shadow-md active:scale-[0.98]"
              >
                Go Back
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useRestrictedAccess(): UseRestrictedAccessReturn {
  const { user, isAdmin } = useAuth();
  const [isOverlayVisible, setIsOverlayVisible] = useState(false);

  const showRestricted = useCallback(() => setIsOverlayVisible(true), []);
  const hideRestricted = useCallback(() => setIsOverlayVisible(false), []);

  const guardAccess = useCallback(
    (requiredRoles: UserRole[]): boolean => {
      if (!user) { setIsOverlayVisible(true); return false; }
      if (isAdmin()) return true; // admin always passes
      if (requiredRoles.includes(user.role)) return true;
      setIsOverlayVisible(true);
      return false;
    },
    [user, isAdmin],
  );

  return { isOverlayVisible, showRestricted, hideRestricted, guardAccess };
}
// ─── RoleGate ───────────────────────────────────────────────────────

export function RoleGate({
  children,
  allowedRoles,
  userRole,
  showOverlay = false,
  fallback,
}: RoleGateProps) {
  const [overlayDismissed, setOverlayDismissed] = useState(false);

  const hasAccess = userRole && allowedRoles.includes(userRole);

  if (!hasAccess) {
    if (showOverlay && !overlayDismissed) {
      return (
        <RestrictedAccessOverlay
          isVisible={true}
          onClose={() => setOverlayDismissed(true)}
          requiredRoles={allowedRoles}
        />
      );
    }
    return <>{fallback || null}</>;
  }

  return <>{children}</>;
}

// ─── AccessDenied ────────────────────────────────────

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

// ─── RoleBasedButton ─────────────────────────────────────────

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
  disabledMessage = 'You do not have permission to perform this action',
}: RoleBasedButtonProps) {
  const { guardAccess, isOverlayVisible, hideRestricted } =
    useRestrictedAccess();

  const handleClick = () => {
    if (!guardAccess(allowedRoles)) return;
    onClick?.();
  };

  const hasPermission = userRole && allowedRoles.includes(userRole);

  return (
    <>
      <button
        onClick={handleClick}
        title={!hasPermission ? disabledMessage : undefined}
        className={`${className} ${
          !hasPermission ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      >
        {children}
      </button>

      <RestrictedAccessOverlay
        isVisible={isOverlayVisible}
        onClose={hideRestricted}
        requiredRoles={allowedRoles}
      />
    </>
  );
}

// ─── getUserCapabilities / RoleBadge ─────────────────────────────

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
        canEdit: true,
        canEditOwn: true,
        canDelete: false,
        canPublish: false,
        canManageUsers: false,
        canViewAll: false,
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

export function RoleBadge({ role }: { role?: UserRole }) {
  if (!role) return null;

  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${ROLE_BADGE_COLORS[role]}`}
    >
      {role.charAt(0).toUpperCase() + role.slice(1)}
    </span>
  );
}