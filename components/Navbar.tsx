"use client"

import React, { useState, useEffect, useRef } from 'react';
import {
  User, Menu, Shield, Edit, Clock, MapPin, ChevronDown,
  ShieldCheck, ShieldOff, Loader2, Check, X, Eye, EyeOff, KeyRound, ScanLine,
} from 'lucide-react';
import { UserRole } from '@/context/AuthContext';
import { authClient } from '@/lib/betterAuth/auth-client';

interface NavbarProps {
  setSidebarOpen: (open: boolean) => void;
  userName?: string;
  userRole?: UserRole;
  isTwoFactorEnabled?: boolean;
  isDesktop?: boolean;
}

type TotpStatus = 'idle' | 'loading' | 'success' | 'error';
// Steps:
//  toggle  — shows the enable/disable switch
//  password — asks for current password before enable or disable
//  verify   — shows QR + asks for TOTP code to confirm setup (enable only)
type TotpStep = 'toggle' | 'password' | 'verify';

export default function Navbar({
  setSidebarOpen,
  userName = "User",
  userRole = "staff",
  isTwoFactorEnabled = false,
  isDesktop = false,
}: NavbarProps) {
  const [currentTime, setCurrentTime]     = useState(new Date());
  const [dropdownOpen, setDropdownOpen]   = useState(false);
  const [totpEnabled, setTotpEnabled]     = useState(isTwoFactorEnabled);
  const [totpStatus, setTotpStatus]       = useState<TotpStatus>('idle');
  const [totpMessage, setTotpMessage]     = useState('');
  const [totpStep, setTotpStep]           = useState<TotpStep>('toggle');
  const [password, setPassword]           = useState('');
  const [showPassword, setShowPassword]   = useState(false);
  const [totpUri, setTotpUri]             = useState<string | null>(null);
  const [verifyCode, setVerifyCode]       = useState('');

  const dropdownRef      = useRef<HTMLDivElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const verifyInputRef   = useRef<HTMLInputElement>(null);

  // Clock
  useEffect(() => {
    const t = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Sync with prop if session updates after mount
  useEffect(() => {
    setTotpEnabled(isTwoFactorEnabled);
  }, [isTwoFactorEnabled]);

  // Auto-focus the active input when step changes
  useEffect(() => {
    if (totpStep === 'password') setTimeout(() => passwordInputRef.current?.focus(), 50);
    if (totpStep === 'verify')   setTimeout(() => verifyInputRef.current?.focus(), 50);
  }, [totpStep]);

  // Outside-click closes dropdown
  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node))
        setDropdownOpen(false);
    }
    if (dropdownOpen) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [dropdownOpen]);

  // Reset all transient state when dropdown closes
  useEffect(() => {
    if (!dropdownOpen) {
      setTotpStep('toggle');
      setPassword('');
      setShowPassword(false);
      setVerifyCode('');
      setTotpUri(null);
      setTotpStatus('idle');
      setTotpMessage('');
    }
  }, [dropdownOpen]);

  // ── Role helpers ──────────────────────────────────────────────────────────

  const getRoleIcon = () => {
    switch (userRole) {
      case 'admin': return <Shield size={14} className="text-red-600" />;
      case 'staff': return <Edit size={14} className="text-blue-600" />;
      default:      return <User size={14} className="text-gray-600" />;
    }
  };

  const getRoleBadgeColor = () => {
    switch (userRole) {
      case 'admin': return 'bg-red-100 text-red-700';
      case 'staff': return 'bg-blue-100 text-blue-700';
      default:      return 'bg-gray-100 text-gray-700';
    }
  };

  // ── Step handlers ─────────────────────────────────────────────────────────

  // Toggle clicked → ask for password
  const handleToggleClick = () => {
    setTotpStep('password');
    setTotpStatus('idle');
    setTotpMessage('');
  };

  // Password submitted
  // • If disabling → call disable(), done
  // • If enabling  → call enable(), get totpURI → move to verify step
  const handlePasswordConfirm = async () => {
    if (!password) {
      setTotpStatus('error');
      setTotpMessage('Please enter your password.');
      return;
    }
    setTotpStatus('loading');
    setTotpMessage('');

    try {
      if (totpEnabled) {
        // ── Disable flow ──────────────────────────────────────────────────
        const { error } = await authClient.twoFactor.disable({ password });
        if (error) throw new Error(error.message ?? 'Failed to disable 2FA');

        setTotpEnabled(false);
        setTotpStatus('success');
        setTotpMessage('Two-factor authentication disabled.');
        setTotpStep('toggle');
        setPassword('');
      } else {
        // ── Enable flow: step 1 — get secret + URI ────────────────────────
        const { data, error } = await authClient.twoFactor.enable({ password });
        if (error) throw new Error(error.message ?? 'Failed to start 2FA setup');

        setPassword('');
        setTotpStatus('idle');

        if (data?.totpURI) {
          setTotpUri(data.totpURI);
          setTotpStep('verify'); // → user scans QR then enters code
        } else {
          // Shouldn't happen, but handle gracefully
          setTotpEnabled(true);
          setTotpStatus('success');
          setTotpMessage('Two-factor authentication enabled.');
          setTotpStep('toggle');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      const low = msg.toLowerCase();
      setTotpStatus('error');
      setTotpMessage(
        low.includes('invalid') || low.includes('password') || low.includes('credentials')
          ? 'Incorrect password. Please try again.'
          : msg,
      );
    }
  };

  // Verify step: user enters the 6-digit code from their authenticator app
  // This is what actually sets enabled=true, verified=true, twoFactorEnabled=true in the DB
  const handleVerifyCode = async () => {
    if (verifyCode.length !== 6) {
      setTotpStatus('error');
      setTotpMessage('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setTotpStatus('loading');
    setTotpMessage('');

    try {
      const { error } = await authClient.twoFactor.verifyTotp({ code: verifyCode });
      if (error) throw new Error(error.message ?? 'Verification failed');

      setTotpEnabled(true);
      setTotpUri(null);
      setVerifyCode('');
      setTotpStatus('success');
      setTotpMessage('Two-factor authentication is now active.');
      setTotpStep('toggle');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      const low = msg.toLowerCase();
      setTotpStatus('error');
      setTotpMessage(
        low.includes('invalid') || low.includes('expired') || low.includes('code')
          ? 'Invalid or expired code. Try again.'
          : msg,
      );
      setVerifyCode('');
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 shadow-sm rounded-2xl p-4 flex items-center justify-between relative z-50">

        {/* Left */}
        <div className="flex items-center space-x-4 flex-1">
          {!isDesktop && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="text-gray-600 hover:text-emerald-600 p-2 hover:bg-emerald-50 rounded-lg transition-colors"
            aria-label="Open menu"
          >
            <Menu size={24} />
          </button>
          )}

          <div className="hidden md:flex items-center space-x-6">
            <div className="flex items-center space-x-2 text-gray-600">
              <Clock size={20} />
              <div className="font-medium">
                <span>{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="ml-2 text-sm text-gray-500">
                  {currentTime.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
                </span>
              </div>
            </div>
            <div className="flex items-center space-x-2 text-gray-600">
              <MapPin size={20} />
              <span className="font-medium">San Pablo City, Philippines</span>
            </div>
          </div>
        </div>

        {/* Right — user card + dropdown */}
        <div className="flex items-center space-x-2 sm:space-x-4 relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(p => !p)}
            className="flex items-center space-x-2 sm:space-x-3 px-2 sm:px-4 py-2 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl hover:bg-white/80 transition-colors cursor-pointer"
            aria-haspopup="true"
            aria-expanded={dropdownOpen}
          >
            <div className="w-8 h-8 bg-gradient-to-br from-emerald-500 to-green-600 rounded-full flex items-center justify-center shrink-0">
              <User size={16} className="text-white" />
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-sm font-medium text-gray-800 truncate max-w-[120px]">{userName}</p>
              <div className="flex items-center space-x-1">
                {getRoleIcon()}
                <span className={`text-xs px-2 py-0.5 rounded-full ${getRoleBadgeColor()}`}>
                  {userRole.charAt(0).toUpperCase() + userRole.slice(1)}
                </span>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`text-gray-400 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {/* Dropdown */}
          {dropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-emerald-100 rounded-2xl shadow-lg shadow-emerald-50 overflow-hidden z-50">

              {/* Header */}
              <div className="px-4 py-3 bg-gradient-to-r from-emerald-50 to-green-50 border-b border-emerald-100">
                <p className="text-sm font-semibold text-gray-800">{userName}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {userRole.charAt(0).toUpperCase() + userRole.slice(1)} Account
                </p>
              </div>

              <div className="px-4 py-3 space-y-3">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Security</p>

                {/* ── Step: toggle ── */}
                {totpStep === 'toggle' && (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="flex items-start space-x-3">
                        <div className={`mt-0.5 p-1.5 rounded-lg ${totpEnabled ? 'bg-emerald-100' : 'bg-gray-100'}`}>
                          {totpEnabled
                            ? <ShieldCheck size={16} className="text-emerald-600" />
                            : <ShieldOff size={16} className="text-gray-400" />
                          }
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-800">Two-Factor Authentication</p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {totpEnabled ? 'TOTP is active on your account' : 'Add an extra layer of security'}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={handleToggleClick}
                        aria-pressed={totpEnabled}
                        aria-label={totpEnabled ? 'Disable 2FA' : 'Enable 2FA'}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 ${totpEnabled ? 'bg-emerald-500' : 'bg-gray-200'}`}
                      >
                        <span className={`pointer-events-none inline-flex h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ease-in-out ${totpEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    {/* Success banner after enable/disable */}
                    {totpStatus === 'success' && totpMessage && (
                      <div className="flex items-start space-x-2 text-xs bg-emerald-50 text-emerald-700 rounded-lg px-3 py-2">
                        <Check size={13} className="mt-0.5 shrink-0" />
                        <span>{totpMessage}</span>
                      </div>
                    )}
                  </>
                )}

                {/* ── Step: password ── */}
                {totpStep === 'password' && (
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2 text-sm text-gray-700">
                      <KeyRound size={15} className="text-emerald-600 shrink-0" />
                      <span>{totpEnabled ? 'Confirm password to disable 2FA' : 'Confirm password to begin setup'}</span>
                    </div>

                    <div className="relative">
                      <input
                        ref={passwordInputRef}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handlePasswordConfirm()}
                        placeholder="Enter your password"
                        className="w-full pr-9 pl-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent placeholder-gray-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(p => !p)}
                        tabIndex={-1}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>

                    {totpStatus === 'error' && totpMessage && (
                      <div className="flex items-start space-x-2 text-xs bg-red-50 text-red-600 rounded-lg px-3 py-2">
                        <X size={13} className="mt-0.5 shrink-0" /><span>{totpMessage}</span>
                      </div>
                    )}

                    <div className="flex space-x-2">
                      <button
                        onClick={() => { setTotpStep('toggle'); setPassword(''); setTotpStatus('idle'); setTotpMessage(''); }}
                        className="flex-1 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handlePasswordConfirm}
                        disabled={totpStatus === 'loading' || !password}
                        className={`flex-1 py-1.5 text-xs font-medium text-white rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed ${totpEnabled ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-500 hover:bg-emerald-600'}`}
                      >
                        {totpStatus === 'loading'
                          ? <Loader2 size={13} className="animate-spin" />
                          : <span>{totpEnabled ? 'Disable 2FA' : 'Continue'}</span>
                        }
                      </button>
                    </div>
                  </div>
                )}

                {/* ── Step: verify (enable only) ── */}
                {totpStep === 'verify' && totpUri && (
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2 text-sm text-gray-700">
                      <ScanLine size={15} className="text-emerald-600 shrink-0" />
                      <span>Scan with your authenticator app</span>
                    </div>

                    {/* QR code */}
                    <div className="flex justify-center">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(totpUri)}`}
                        alt="TOTP QR code"
                        width={160}
                        height={160}
                        className="rounded-lg border border-gray-100"
                      />
                    </div>

                    <p className="text-xs text-gray-500 text-center">
                      Then enter the 6-digit code to confirm setup.
                    </p>

                    {/* Code input */}
                    <input
                      ref={verifyInputRef}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={verifyCode}
                      onChange={e => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                      onKeyDown={e => e.key === 'Enter' && handleVerifyCode()}
                      placeholder="000000"
                      className="w-full py-2 text-center text-lg font-mono tracking-[0.4em] border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent placeholder-gray-300"
                    />

                    {totpStatus === 'error' && totpMessage && (
                      <div className="flex items-start space-x-2 text-xs bg-red-50 text-red-600 rounded-lg px-3 py-2">
                        <X size={13} className="mt-0.5 shrink-0" /><span>{totpMessage}</span>
                      </div>
                    )}

                    <div className="flex space-x-2">
                      <button
                        onClick={() => { setTotpStep('toggle'); setTotpUri(null); setVerifyCode(''); setTotpStatus('idle'); setTotpMessage(''); }}
                        className="flex-1 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleVerifyCode}
                        disabled={totpStatus === 'loading' || verifyCode.length !== 6}
                        className="flex-1 py-1.5 text-xs font-medium text-white bg-emerald-500 hover:bg-emerald-600 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {totpStatus === 'loading'
                          ? <Loader2 size={13} className="animate-spin" />
                          : <span>Verify &amp; Activate</span>
                        }
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}