// login/page.tsx

"use client";

import React, { useState, useEffect, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { Eye, EyeOff } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

const LOGOUT_MESSAGES: Record<string, string> = {
  idle_timeout: "You have been logged out due to inactivity.",
  absolute_timeout: "Your session has expired. Please log in again.",
};

// Maps better-auth error codes/messages → user-friendly strings.
// better-auth returns error.message (string) on the result object.
function resolveLoginError(message: string, httpStatus?: number): string {
  const m = message.toLowerCase()

  if (httpStatus === 429 || m.includes('rate limit') || m.includes('too many') || m.includes('429'))
    return "Too many login attempts. Please wait a few minutes and try again."

  if (m.includes('invalid') && (m.includes('password') || m.includes('credentials')))
    return "Incorrect username or password. Please try again."

  if (m.includes('user not found') || m.includes('no user') || m.includes('username'))
    return "No account found with that username."

  if (m.includes('inactive') || m.includes('disabled') || m.includes('banned'))
    return "Your account has been deactivated. Please contact your administrator."

  if (m.includes('network') || m.includes('fetch') || m.includes('failed to fetch'))
    return "Unable to reach the server. Please check your connection and try again."

  if (m.includes('email not verified') || m.includes('not verified'))
    return "Your account is not yet verified. Please contact your administrator."

  // Fallback — show a generic message, never expose internal errors
  return "Login failed. Please check your credentials and try again."
}

function resolveTotpError(message: string): string {
  const m = message.toLowerCase()

  if (m.includes('rate limit') || m.includes('too many') || m.includes('429'))
    return "Too many verification attempts. Please wait a few minutes and try again."

  if (m.includes('expired') || m.includes('timeout'))
    return "Your verification session has expired. Please log in again."

  if (m.includes('invalid') || m.includes('incorrect') || m.includes('wrong'))
    return "Invalid code. Check your authenticator app and try again."

  return "Verification failed. Please try again."
}

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, verifyTotp, twoFactor, isAuthenticated, isLoading } = useAuth();

  const [credentials, setCredentials] = useState({ username: "", password: "" });
  const [totpCode, setTotpCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reason = searchParams.get("reason");
  const sessionMessage = reason ? LOGOUT_MESSAGES[reason] : null;

  useEffect(() => {
    if (!isLoading && isAuthenticated) router.replace("/");
  }, [isAuthenticated, isLoading, router]);

  const handleLogin = async () => {
    if (!credentials.username.trim()) {
      setError("Please enter your username.")
      return
    }
    if (!credentials.password) {
      setError("Please enter your password.")
      return
    }

    setLoading(true);
    setError(null);
    try {
      const result = await login(credentials.username, credentials.password);
      if (result.status === "ok") {
        router.replace("/");
        router.refresh();
      } else if (result.status === "error") {
        setError(resolveLoginError(result.message, result.httpStatus));
        return
      }
      // result.status === "totp_required" → twoFactor.required becomes true, AnimatePresence handles it
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setError(resolveLoginError(message))
    } finally {
      setLoading(false);
    }
  };

  const handleTotp = async () => {
    if (totpCode.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const ok = await verifyTotp(totpCode);
      if (!ok) throw new Error("Invalid code");
      router.replace("/");
      router.refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setError(resolveTotpError(message))
      setTotpCode("");
    } finally {
      setLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-50 via-white to-green-50" />
      <div className="absolute top-20 left-20 w-32 h-32 bg-emerald-100 rounded-full opacity-30 blur-xl" />
      <div className="absolute bottom-20 right-20 w-40 h-40 bg-green-100 rounded-full opacity-40 blur-xl" />
      <div className="absolute top-1/2 left-1/4 w-24 h-24 bg-teal-100 rounded-full opacity-25 blur-lg" />

      <motion.div
        initial="hidden"
        animate="visible"
        variants={fadeInUp}
        transition={{ duration: 0.6 }}
        className="relative z-10 w-full max-w-md bg-white/70 backdrop-blur-lg border border-emerald-200/50 shadow-2xl rounded-3xl p-8"
      >
        <div className="text-center mb-8">
          <div className="relative w-[100px] h-[100px] mx-auto mb-4">
            <Image src="/seal.png" alt="San Pablo City Seal" fill className="object-contain rounded-full" />
          </div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">San Pablo City</h1>
          <p className="text-gray-600 text-lg">Website Dashboard</p>
        </div>

        {sessionMessage && (
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 text-center">
            {sessionMessage}
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* ── Step 1: Username + password ── */}
          {!twoFactor.required && (
            <motion.div
              key="credentials"
              initial="hidden"
              animate="visible"
              exit={{ opacity: 0, y: -10 }}
              variants={fadeInUp}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <input
                type="text"
                placeholder="Username"
                value={credentials.username}
                onChange={(e) => setCredentials({ ...credentials, username: e.target.value })}
                className="w-full px-4 py-4 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all duration-200"
              />
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={credentials.password}
                  onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                  className="w-full pl-4 pr-14 py-4 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all duration-200"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 hover:text-emerald-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
                </button>
              </div>

              <AnimatePresence>
                {error && (
                  <motion.p
                    key="login-error"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-red-600 text-sm font-medium text-center"
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              <motion.button
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleLogin}
                disabled={loading}
                className="w-full py-4 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-lg shadow-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Logging in..." : "Login to Dashboard"}
              </motion.button>
            </motion.div>
          )}

          {/* ── Step 2: TOTP verification ── */}
          {twoFactor.required && (
            <motion.div
              key="totp"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-100 mb-3">
                  <svg className="w-7 h-7 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <p className="text-gray-700 font-medium">Two-factor authentication</p>
                <p className="text-gray-500 text-sm mt-1">Enter the 6-digit code from your authenticator app.</p>
              </div>

              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && handleTotp()}
                autoFocus
                className="w-full px-4 py-4 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 placeholder-gray-400 text-center text-2xl tracking-[0.5em] font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all duration-200"
              />

              <AnimatePresence>
                {error && (
                  <motion.p
                    key="totp-error"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-red-600 text-sm font-medium text-center"
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              <motion.button
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleTotp}
                disabled={loading || totpCode.length !== 6}
                className="w-full py-4 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-lg shadow-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Verifying..." : "Verify"}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500">Secure Website Portal</p>
        </div>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500" />
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}