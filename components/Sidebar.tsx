// components/Sidebar.tsx
"use client"

import React from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Home,
  FileText,
  Newspaper,
  Image as LucideImage,
  LogOut,
  UserCog,
  Shield,
  FolderTree,
  Activity,
  Briefcase,
  ClipboardList,
  Bot,
  ClipboardCheck
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Image from 'next/image';
import { useAuth, type SectionKey } from '@/context/AuthContext';

interface SidebarProps {
  activeSection: string;
  setActiveSection: (section: string) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  onLogout: () => void;
  isDesktop?: boolean;
}

interface NavigationItem {
  id: string;
  name: string;
  icon: LucideIcon;
  permissionKey?: SectionKey;
}

export default function Sidebar({
  activeSection,
  setActiveSection,
  sidebarOpen,
  setSidebarOpen,
  onLogout,
  isDesktop = false,
}: SidebarProps) {
  const [imageError, setImageError] = React.useState(false);
  const { hasPermission } = useAuth();

  const navigationItems: NavigationItem[] = [
    { id: 'dashboard',         name: 'Dashboard',          icon: Home,           permissionKey: 'dashboard'          },
    { id: 'banners',           name: 'Banners',             icon: LucideImage,   permissionKey: 'banners'            },
    { id: 'news',              name: 'News',                icon: Newspaper,     permissionKey: 'news'               },
    { id: 'transparency',      name: 'Transparency',   icon: FileText,      permissionKey: 'transparency'       },
    { id: 'forms',             name: 'Forms',  icon: ClipboardList, permissionKey: 'downloadable-forms' },
    { id: 'publications',      name: 'Publications',        icon: Briefcase,     permissionKey: 'publications'       },
    { id: 'chatbot',           name: 'Chatbot',             icon: Bot,           permissionKey: 'chatbot'            },
    { id: 'csm',               name: 'CSMS', icon: ClipboardCheck, permissionKey: 'csm'               },
    { id: 'categories',        name: 'Categories',          icon: FolderTree,    permissionKey: 'categories'         },
    { id: 'activity-logs',     name: 'Activity Logs',       icon: Activity,      permissionKey: 'activity-logs'      },
    { id: 'users',             name: 'User Management',     icon: UserCog,       permissionKey: 'user-management'    },
  ];
  
  const filteredNavigation = navigationItems.filter(
    (item) => !item.permissionKey || hasPermission(item.permissionKey),
  );

  const slideInLeft = {
    hidden:  { opacity: 0, x: -50 },
    visible: { opacity: 1, x: 0 },
  };

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={slideInLeft}
      transition={{ duration: 0.5 }}
      className={`
        fixed top-4 left-4 bottom-4 z-50 w-72
        bg-white/90 backdrop-blur-xl
        border-r border-emerald-200/30
        shadow-2xl
        transform transition-transform duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-[calc(100%+2rem)]'}
        flex flex-col
        rounded-2xl
      `}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-6 pb-4 shrink-0 border-b border-emerald-100/50">
        <div className="flex items-center space-x-3">
          {!imageError ? (
            <Image
              src="/seal.png"
              alt="SPC Logo"
              width={40}
              height={40}
              className="rounded-lg"
              onError={() => setImageError(true)}
              priority
            />
          ) : (
            <Shield className="w-10 h-10 text-emerald-600" />
          )}
          <div>
            <h2 className="text-xl font-bold text-gray-800">SPC Website</h2>
            <p className="text-xs text-gray-500">Content Management</p>
          </div>
        </div>
        {!isDesktop && (
          <button
            onClick={() => setSidebarOpen(false)}
            className="text-gray-500 hover:text-gray-700 transition-colors"
            aria-label="Close menu"
          >
            <X size={24} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-4 space-y-2">
        {filteredNavigation.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => { setActiveSection(item.id); setSidebarOpen(false); }}
              className={`
                w-full flex items-center space-x-3 px-4 py-3 rounded-xl
                transition-all duration-200
                ${activeSection === item.id
                  ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-lg shadow-emerald-500/30'
                  : 'text-gray-700 hover:bg-emerald-50 hover:text-emerald-700'}
              `}
            >
              <Icon size={20} />
              <span className="font-medium">{item.name}</span>
            </button>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="p-4 pt-0 shrink-0 border-t border-emerald-100/50">
        <button
          onClick={onLogout}
          className="w-full flex items-center justify-center space-x-2 px-4 py-3 text-red-600 hover:bg-red-50 rounded-xl transition-all duration-200 font-medium"
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </div>
    </motion.div>
  );
}