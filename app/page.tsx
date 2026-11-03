// app/page.tsx

"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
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

export default function App() {
  const { user, isLoading, logout, isAuthenticated, hasPermission } = useAuth();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<string>("dashboard");
  const [csmInitialTab, setCsmInitialTab] = useState<"report" | "entry">("report");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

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

  // If active section is no longer accessible, fall back to dashboard
  useEffect(() => {
    const sectionPermissionMap: Record<string, string> = {
      'banners':            'banners',
      'news':               'news',
      'transparency':       'transparency',
      'forms':              'downloadable-forms',
      'publications':       'publications',
      'chatbot':            'chatbot',
      'csm':                'csm',
      'categories':         'categories',
      'activity-logs':      'activity-logs',
      'users':              'user-management',
    };
    const requiredKey = sectionPermissionMap[activeSection];
    if (requiredKey && !hasPermission(requiredKey as any)) {
      setActiveSection('dashboard');
    }
  }, [activeSection, hasPermission]);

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
      <div className="hidden lg:block">
        <Sidebar
          activeSection={activeSection}
          setActiveSection={handleSidebarSelect}
          sidebarOpen={true}
          setSidebarOpen={setSidebarOpen}
          onLogout={handleLogout}
        />
      </div>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="lg:hidden">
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
      <div className="lg:ml-80">
        <div className="min-h-screen">
          <div className="sticky top-0 z-30 bg-gradient-to-br from-gray-50 via-white to-emerald-50">
            <div className="p-4">
              <Navbar
                  setSidebarOpen={setSidebarOpen}
  userName={user?.username}
  userRole={user?.role}
isTwoFactorEnabled={user?.twoFactorEnabled ?? false}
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