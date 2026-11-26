// app/page.tsx

"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, type SectionKey } from "@/context/AuthContext";
import { useRouter } from "next/navigation";

import Sidebar from "@/components/Sidebar";
import Navbar from "@/components/Navbar";
import DashboardOverview from "@/components/DashboardOverview";
import TransparencySection from "@/components/TransparencySection";
import NewsSection from "@/components/NewsSection";
import PublicationsSection from "@/components/PublicationsSection";
import BannersSection from "@/components/BannerSection";
import UsersSection from "@/components/UsersSection";
import CategoriesSection from "@/components/CategoriesSection";
import ActivityLogsSection from "@/components/ActivityLogsSection";
import ChatbotSection from "@/components/ChatbotSection";
import FormsSection from "@/components/FormsSection";
import CSMSection from "@/components/CSMSection";

// Viewport width (px) from which the sidebar is permanently visible.
const DESKTOP_MIN_WIDTH = 1460;

// Sidebar section id -> required permission, in sidebar order.
const SECTION_PERMISSIONS: { id: string; key: SectionKey }[] = [
  { id: "dashboard",     key: "dashboard" },
  { id: "banners",       key: "banners" },
  { id: "news",          key: "news" },
  { id: "transparency",  key: "transparency" },
  { id: "forms",         key: "downloadable-forms" },
  { id: "publications",  key: "publications" },
  { id: "chatbot",       key: "chatbot" },
  { id: "csm",           key: "csm" },
  { id: "categories",    key: "categories" },
  { id: "activity-logs", key: "activity-logs" },
  { id: "users",         key: "user-management" },
];

export default function App() {
  const { user, isLoading, logout, isAuthenticated, hasPermission } = useAuth();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<string>("dashboard");
  const [csmInitialTab, setCsmInitialTab] = useState<"report" | "entry">("report");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  // true only when viewport >= DESKTOP_MIN_WIDTH (fixed sidebar). Below it: drawer.
  const [isDesktop, setIsDesktop] = useState(false);

  // Ensures the client's first render matches the server's render exactly.
  // useSession() can resolve isLoading synchronously on the client before
  // hydration finishes, which caused a hydration mismatch (server always
  // renders the loading branch, client was skipping straight to content).
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Track the viewport width. Below DESKTOP_MIN_WIDTH the sidebar is a drawer;
  // crossing into desktop range also closes any open drawer.
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`);
    const sync = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) setSidebarOpen(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // If the active section is not allowed (e.g. no Dashboard permission),
  // move to the first section the user can open.
  useEffect(() => {
    if (isLoading || !user) return;
    const current = SECTION_PERMISSIONS.find((s) => s.id === activeSection);
    if (current && hasPermission(current.key)) return;
    const first = SECTION_PERMISSIONS.find((s) => hasPermission(s.key));
    if (first) setActiveSection(first.id);
  }, [activeSection, hasPermission, isLoading, user]);

  const handleLogout = async () => await logout();

  // Quick Actions: open the CSM section directly on a given tab.
  const openCsm = (tab: "report" | "entry" = "report") => {
    setCsmInitialTab(tab);
    setActiveSection("csm");
  };

  // Sidebar navigation: opening CSM from the sidebar always starts on Dashboard.
  const handleSidebarSelect = (section: string) => {
    if (section === "csm") setCsmInitialTab("report");
    setActiveSection(section);
  };

  const fadeInUp = {
    hidden:  { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  const renderContent = () => {
    const required = SECTION_PERMISSIONS.find((s) => s.id === activeSection);
    if (!required || !hasPermission(required.key)) {
      return (
        <div className="bg-white/80 border border-emerald-200/30 rounded-2xl p-10 text-center shadow-lg">
          <h3 className="text-xl font-semibold text-gray-800 mb-2">No access</h3>
          <p className="text-gray-600">Your account has no sections assigned. Contact an administrator.</p>
        </div>
      );
    }
    switch (activeSection) {
      case "dashboard":         return <DashboardOverview setActiveSection={setActiveSection} openCsmEntry={() => openCsm("entry")} />;
      case "transparency":      return <TransparencySection />;
      case "forms":             return <FormsSection />;
      case "news":              return <NewsSection />;
case "publications": return <PublicationsSection />;
      case "banners":           return <BannersSection />;
      case "categories":        return <CategoriesSection />;
      case "users":             return <UsersSection />;
case "activity-logs": return <ActivityLogsSection userRole={user?.role} />;
      case "chatbot":           return <ChatbotSection />;
      case "csm":               return <CSMSection initialTab={csmInitialTab} />;
      default:                  return <DashboardOverview setActiveSection={setActiveSection} openCsmEntry={() => openCsm("entry")} />;
    }
  };

  if (!mounted || isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-emerald-50">
      {/* Desktop Sidebar */}
      {isDesktop && (
      <div>
        <Sidebar
          activeSection={activeSection}
          setActiveSection={handleSidebarSelect}
          sidebarOpen={true}
          isDesktop
          setSidebarOpen={setSidebarOpen}
          onLogout={handleLogout}
        />
      </div>
      )}

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {!isDesktop && sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-40 backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            <div>
              <Sidebar
                activeSection={activeSection}
                setActiveSection={handleSidebarSelect}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                onLogout={handleLogout}
              />
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className={isDesktop ? "ml-80" : ""}>
        <div className="min-h-screen">
          <div className="sticky top-0 z-30 bg-gradient-to-br from-gray-50 via-white to-emerald-50">
            <div className="p-4">
              <Navbar
                  setSidebarOpen={setSidebarOpen}
  userName={user?.username}
  userRole={user?.role}
isTwoFactorEnabled={user?.twoFactorEnabled ?? false}
                  isDesktop={isDesktop}
              />
            </div>
          </div>
          <div className=" px-7 pb-8">
            <motion.div
              key={activeSection}
              initial="hidden"
              animate="visible"
              variants={fadeInUp}
              transition={{ duration: 0.5, staggerChildren: 0.1 }}
              className="max-w-8xl mx-auto"
            >
              {renderContent()}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}