"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";

// Import all components
import Sidebar from "@/components/Sidebar";
import Navbar from "@/components/Navbar";
import DashboardOverview from "@/components/DashboardOverview";
import DisclosurePortalSection from "@/components/DisclosurePortalSection";
import NewsSection from "@/components/NewsSection";
import PublicationsSection from "@/components/PublicationsSection";
import BannersSection from "@/components/BannerSection";
import UsersSection from "@/components/UsersSection";
import CategoriesSection from "@/components/CategoriesSection";
import ActivityLogsSection from "@/components/ActivityLogsSection";

import ChatbotSection from "@/components/ChatbotSection";
import FormsSection from "@/components/FormsSection";

export default function App() {
  const { user, isLoading, logout, isAuthenticated } = useAuth();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<string>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const handleLogout = async () => {
    await logout();
  };

  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  const renderContent = () => {
    switch (activeSection) {
      case "dashboard":
        return <DashboardOverview setActiveSection={setActiveSection} userRole={user?.role} />;
      case "disclosure-portal":
        return <DisclosurePortalSection userRole={user?.role} />;
        case "forms":
          return <FormsSection userRole={user?.role} />;
      case "news":
        return <NewsSection userRole={user?.role} />;
      case "publications":
        return <PublicationsSection userRole={user?.role} />;
      case "banners":
        return <BannersSection userRole={user?.role} />;
      case "categories":
        return <CategoriesSection />;
      case "users":
        return <UsersSection />;
      case "activity-logs":
        return <ActivityLogsSection userRole={user?.role} />;
        case "chatbot":
  return <ChatbotSection userRole={user?.role} />;
      default:
        return <DashboardOverview setActiveSection={setActiveSection} userRole={user?.role} />;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-emerald-50">
      {/* Fixed Sidebar - Desktop */}
      <div className="hidden lg:block">
        <Sidebar
          activeSection={activeSection}
          setActiveSection={setActiveSection}
          sidebarOpen={true}
          setSidebarOpen={setSidebarOpen}
          onLogout={handleLogout}
          userRole={user?.role}
        />
      </div>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="lg:hidden">
              <Sidebar
                activeSection={activeSection}
                setActiveSection={setActiveSection}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                onLogout={handleLogout}
                userRole={user?.role}
              />
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="lg:ml-80">
        <div className="min-h-screen">
          {/* Navbar */}
          <div className="sticky top-0 z-30 bg-gradient-to-br from-gray-50 via-white to-emerald-50">
            <div className="p-4">
              <Navbar
                setSidebarOpen={setSidebarOpen}
                userName={user?.username}
                userRole={user?.role}
              />
            </div>
          </div>

          {/* Page Content */}
          <div className="px-4 pb-8">
            <motion.div
              key={activeSection}
              initial="hidden"
              animate="visible"
              variants={fadeInUp}
              transition={{ duration: 0.5, staggerChildren: 0.1 }}
              className="max-w-7xl mx-auto"
            >
              {renderContent()}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}