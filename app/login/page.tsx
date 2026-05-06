"use client";

import React, { useState, useEffect, Suspense } from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

const LOGOUT_MESSAGES: Record<string, string> = {
  idle_timeout: "You have been logged out due to inactivity.",
  absolute_timeout: "Your session has expired. Please log in again.",
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isAuthenticated, isLoading } = useAuth();
  const [credentials, setCredentials] = useState({ username: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reason = searchParams.get("reason");
  const sessionMessage = reason ? LOGOUT_MESSAGES[reason] : null;

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/");
    }
  }, [isAuthenticated, isLoading, router]);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const success = await login(credentials.username, credentials.password);
      if (!success) throw new Error("Invalid username or password");
      router.replace("/");
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-50 via-white to-green-50"></div>
      <div className="absolute top-20 left-20 w-32 h-32 bg-emerald-100 rounded-full opacity-30 blur-xl"></div>
      <div className="absolute bottom-20 right-20 w-40 h-40 bg-green-100 rounded-full opacity-40 blur-xl"></div>
      <div className="absolute top-1/2 left-1/4 w-24 h-24 bg-teal-100 rounded-full opacity-25 blur-lg"></div>

      <motion.div
        initial="hidden"
        animate="visible"
        variants={fadeInUp}
        transition={{ duration: 0.6 }}
        className="relative z-10 w-full max-w-md bg-white/70 backdrop-blur-lg border border-emerald-200/50 shadow-2xl rounded-3xl p-8"
      >
        <div className="text-center mb-8">
          <div className="relative w-[100px] h-[100px] mx-auto mb-4">
            <Image
              src="/seal.png"
              alt="San Pablo City Seal"
              fill
              className="object-contain rounded-full"
            />
          </div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">San Pablo City</h1>
          <p className="text-gray-600 text-lg">Website Dashboard</p>
        </div>

        {/* Session expiry message */}
        {sessionMessage && (
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 text-center">
            {sessionMessage}
          </div>
        )}

        <div className="space-y-6">
          <input
            type="text"
            placeholder="Username"
            value={credentials.username}
            onChange={(e) => setCredentials({ ...credentials, username: e.target.value })}
            className="w-full px-4 py-4 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all duration-200"
          />
          <input
            type="password"
            placeholder="Password"
            value={credentials.password}
            onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            className="w-full px-4 py-4 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all duration-200"
          />

          {error && (
            <p className="text-red-600 text-sm font-medium text-center">{error}</p>
          )}

          <motion.button
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleSubmit}
            disabled={loading}
            className="w-full py-4 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-lg shadow-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Logging in..." : "Login to Dashboard"}
          </motion.button>
        </div>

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
        <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}