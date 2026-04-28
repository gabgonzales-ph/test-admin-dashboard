import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';

import {
  RestrictedAccessOverlay,
  RoleGate,
  RoleBasedButton,
  useRestrictedAccess,
} from '@/components/RoleBasedAccess';

// ─── Mock AuthContext ─────────────────────────────────────────────────────────

// Mutable so individual tests can override them
let mockRole: 'admin' | 'publisher' | 'uploader' = 'uploader';
let mockCanAccess = vi.fn();

vi.mock('@/context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/context/AuthContext')>();
  return {
    ...actual,
    useAuth: () => ({
      user: { userId: 1, username: 'testuser', role: mockRole },
      canAccess: mockCanAccess,
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      hasRole: vi.fn(),
    }),
  };
});

beforeEach(() => {
  mockRole = 'uploader';
  mockCanAccess = vi.fn();
});

// ─── RestrictedAccessOverlay ──────────────────────────────────────────────────

describe('RestrictedAccessOverlay', () => {
  it('renders nothing when isVisible is false', () => {
    const { container } = render(
      <RestrictedAccessOverlay isVisible={false} onClose={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the overlay when isVisible is true', () => {
    render(
      <RestrictedAccessOverlay isVisible={true} onClose={vi.fn()} />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Restricted Access')).toBeInTheDocument();
  });

  it('shows the section name in the heading when provided', () => {
    render(
      <RestrictedAccessOverlay
        isVisible={true}
        onClose={vi.fn()}
        sectionName="User Management"
      />
    );
    expect(
      screen.getByText('"User Management" is Restricted')
    ).toBeInTheDocument();
  });

  it('shows generic heading when no section name is provided', () => {
    render(
      <RestrictedAccessOverlay isVisible={true} onClose={vi.fn()} />
    );
    expect(screen.getByText('Access Denied')).toBeInTheDocument();
  });

  it('shows required role badges', () => {
    render(
      <RestrictedAccessOverlay
        isVisible={true}
        onClose={vi.fn()}
        requiredRoles={['admin', 'publisher']}
      />
    );
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByText('Publisher')).toBeInTheDocument();
  });

  it('shows current user role pill', () => {
    mockRole = 'uploader';
    render(
      <RestrictedAccessOverlay isVisible={true} onClose={vi.fn()} />
    );
    // The "Your Role" label and the Uploader badge should both appear
    expect(screen.getByText('Your Role')).toBeInTheDocument();
    expect(screen.getByText('Uploader')).toBeInTheDocument();
  });

  it('calls onClose when the backdrop is clicked', () => {
    const onClose = vi.fn();
    render(<RestrictedAccessOverlay isVisible={true} onClose={onClose} />);
    // The backdrop is the div behind the card (aria-hidden)
    const backdrop = document.querySelector('[aria-hidden="true"]') as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the X button is clicked', () => {
    const onClose = vi.fn();
    render(<RestrictedAccessOverlay isVisible={true} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Dismiss'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when Go Back button is clicked', () => {
    const onClose = vi.fn();
    render(<RestrictedAccessOverlay isVisible={true} onClose={onClose} />);
    fireEvent.click(screen.getByText('Go Back'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not render close controls when onClose is not provided', () => {
    render(<RestrictedAccessOverlay isVisible={true} />);
    expect(screen.queryByLabelText('Dismiss')).not.toBeInTheDocument();
    expect(screen.queryByText('Go Back')).not.toBeInTheDocument();
  });
});

// ─── RoleGate ─────────────────────────────────────────────────────────────────

describe('RoleGate', () => {
  it('renders children when userRole is in allowedRoles', () => {
    render(
      <RoleGate allowedRoles={['admin']} userRole="admin">
        <span>Secret content</span>
      </RoleGate>
    );
    expect(screen.getByText('Secret content')).toBeInTheDocument();
  });

  it('renders nothing by default when userRole is not allowed', () => {
    const { container } = render(
      <RoleGate allowedRoles={['admin']} userRole="uploader">
        <span>Secret content</span>
      </RoleGate>
    );
    expect(screen.queryByText('Secret content')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('renders fallback when provided and role is denied', () => {
    render(
      <RoleGate
        allowedRoles={['admin']}
        userRole="uploader"
        fallback={<span>No access</span>}
      >
        <span>Secret content</span>
      </RoleGate>
    );
    expect(screen.getByText('No access')).toBeInTheDocument();
    expect(screen.queryByText('Secret content')).not.toBeInTheDocument();
  });

  it('renders nothing when userRole is undefined', () => {
    const { container } = render(
      <RoleGate allowedRoles={['admin']} userRole={undefined}>
        <span>Secret content</span>
      </RoleGate>
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows overlay when showOverlay is true and role is denied', () => {
    render(
      <RoleGate allowedRoles={['admin']} userRole="uploader" showOverlay>
        <span>Secret content</span>
      </RoleGate>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('Secret content')).not.toBeInTheDocument();
  });

  it('dismisses overlay and renders nothing after onClose', () => {
    render(
      <RoleGate allowedRoles={['admin']} userRole="uploader" showOverlay>
        <span>Secret content</span>
      </RoleGate>
    );
    // Dismiss via Go Back
    fireEvent.click(screen.getByText('Go Back'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('allows multiple roles in allowedRoles', () => {
    render(
      <RoleGate allowedRoles={['admin', 'publisher']} userRole="publisher">
        <span>Publisher content</span>
      </RoleGate>
    );
    expect(screen.getByText('Publisher content')).toBeInTheDocument();
  });
});

// ─── useRestrictedAccess ──────────────────────────────────────────────────────

describe('useRestrictedAccess', () => {
  it('starts with overlay hidden', () => {
    mockCanAccess.mockReturnValue(true);
    const { result } = renderHook(() => useRestrictedAccess());
    expect(result.current.isOverlayVisible).toBe(false);
  });

  it('showRestricted sets overlay visible', () => {
    const { result } = renderHook(() => useRestrictedAccess());
    act(() => result.current.showRestricted());
    expect(result.current.isOverlayVisible).toBe(true);
  });

  it('hideRestricted sets overlay hidden', () => {
    const { result } = renderHook(() => useRestrictedAccess());
    act(() => result.current.showRestricted());
    act(() => result.current.hideRestricted());
    expect(result.current.isOverlayVisible).toBe(false);
  });

  it('guardAccess returns true and keeps overlay hidden when access is granted', () => {
    mockCanAccess.mockReturnValue(true);
    const { result } = renderHook(() => useRestrictedAccess());
    let granted: boolean;
    act(() => { granted = result.current.guardAccess(['admin']); });
    expect(granted!).toBe(true);
    expect(result.current.isOverlayVisible).toBe(false);
  });

  it('guardAccess returns false and shows overlay when access is denied', () => {
    mockCanAccess.mockReturnValue(false);
    const { result } = renderHook(() => useRestrictedAccess());
    let granted: boolean;
    act(() => { granted = result.current.guardAccess(['admin']); });
    expect(granted!).toBe(false);
    expect(result.current.isOverlayVisible).toBe(true);
  });

  it('guardAccess passes the correct roles to canAccess', () => {
    mockCanAccess.mockReturnValue(true);
    const { result } = renderHook(() => useRestrictedAccess());
    act(() => result.current.guardAccess(['admin', 'publisher']));
    expect(mockCanAccess).toHaveBeenCalledWith(['admin', 'publisher']);
  });
});

// ─── RoleBasedButton ──────────────────────────────────────────────────────────

describe('RoleBasedButton', () => {
  it('renders the button with children', () => {
    mockCanAccess.mockReturnValue(true);
    render(
      <RoleBasedButton allowedRoles={['admin']} userRole="admin">
        Click me
      </RoleBasedButton>
    );
    expect(screen.getByText('Click me')).toBeInTheDocument();
  });

  it('calls onClick when user has permission', () => {
    mockCanAccess.mockReturnValue(true);
    const onClick = vi.fn();
    render(
      <RoleBasedButton allowedRoles={['admin']} userRole="admin" onClick={onClick}>
        Click me
      </RoleBasedButton>
    );
    fireEvent.click(screen.getByText('Click me'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick when user lacks permission', () => {
    mockCanAccess.mockReturnValue(false);
    const onClick = vi.fn();
    render(
      <RoleBasedButton allowedRoles={['admin']} userRole="uploader" onClick={onClick}>
        Click me
      </RoleBasedButton>
    );
    fireEvent.click(screen.getByText('Click me'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('shows overlay when user lacks permission and clicks button', () => {
    mockCanAccess.mockReturnValue(false);
    render(
      <RoleBasedButton allowedRoles={['admin']} userRole="uploader">
        Click me
      </RoleBasedButton>
    );
    fireEvent.click(screen.getByText('Click me'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('applies opacity class when user lacks permission', () => {
    mockCanAccess.mockReturnValue(false);
    render(
      <RoleBasedButton allowedRoles={['admin']} userRole="uploader">
        Click me
      </RoleBasedButton>
    );
    const button = screen.getByText('Click me');
    expect(button).toHaveClass('opacity-50', 'cursor-not-allowed');
  });

  it('shows disabledMessage as title when user lacks permission', () => {
    mockCanAccess.mockReturnValue(false);
    render(
      <RoleBasedButton
        allowedRoles={['admin']}
        userRole="uploader"
        disabledMessage="Admins only"
      >
        Click me
      </RoleBasedButton>
    );
    expect(screen.getByTitle('Admins only')).toBeInTheDocument();
  });

  it('dismisses overlay via Go Back after unauthorized click', () => {
    mockCanAccess.mockReturnValue(false);
    render(
      <RoleBasedButton allowedRoles={['admin']} userRole="uploader">
        Click me
      </RoleBasedButton>
    );
    fireEvent.click(screen.getByText('Click me'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Go Back'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});