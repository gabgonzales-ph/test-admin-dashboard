// spc-dev-team/admin-spc-website/SPC-Dev-Team-admin-spc-website-312b4ca0407f2780a1cd1a5611cdc5527ee3116b/components/Navbar.tsx
"use client"

import React, { useState, useEffect } from 'react';
import {
    User,
    Menu,
    Shield,
    Edit,
    Upload,
    Clock,
    MapPin
} from 'lucide-react';
import { UserRole } from '@/context/AuthContext';

interface NavbarProps {
  setSidebarOpen: (open: boolean) => void;
  userName?: string;
  userRole?: UserRole;
}

export default function Navbar({
  setSidebarOpen,
  userName = "User",
  userRole = "uploader"
}: NavbarProps) {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000); // Update every second

    return () => {
      clearInterval(timer);
    };
  }, []);

  const getRoleIcon = () => {
    switch (userRole) {
      case 'admin':
        return <Shield size={14} className="text-red-600" />;
      case 'publisher':
        return <Edit size={14} className="text-blue-600" />;
      case 'uploader':
        return <Upload size={14} className="text-green-600" />;
      default:
        return <User size={14} className="text-gray-600" />;
    }
  };

  const getRoleBadgeColor = () => {
    switch (userRole) {
      case 'admin':
        return 'bg-red-100 text-red-700';
      case 'publisher':
        return 'bg-blue-100 text-blue-700';
      case 'uploader':
        return 'bg-green-100 text-green-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <>
      {/* Desktop Navbar */}
      <div className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 shadow-sm rounded-2xl p-4 flex items-center justify-between relative z-50">
        {/* Left Section */}
        <div className="flex items-center space-x-4 flex-1">
          {/* Mobile Menu Button */}
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-gray-600 hover:text-emerald-600 p-2 hover:bg-emerald-50 rounded-lg transition-colors"
            aria-label="Open menu"
          >
            <Menu size={24} />
          </button>

          {/* Time and Location */}
          <div className="hidden md:flex items-center space-x-6">
            <div className="flex items-center space-x-2 text-gray-600">
              <Clock size={20} />
              <div className="font-medium">
                <span>
                  {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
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
        
        {/* Right Section */}
        <div className="flex items-center space-x-2 sm:space-x-4">
          {/* Profile */}
          <div className="flex items-center space-x-2 sm:space-x-3 px-2 sm:px-4 py-2 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl hover:bg-white/80 transition-colors cursor-pointer">
            <div className="w-8 h-8 bg-linear-to-br from-emerald-500 to-green-600 rounded-full flex items-center justify-center shrink-0">
              <User size={16} className="text-white" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-medium text-gray-800 truncate max-w-[120px]">
                {userName}
              </p>
              <div className="flex items-center space-x-1">
                {getRoleIcon()}
                <span className={`text-xs px-2 py-0.5 rounded-full ${getRoleBadgeColor()}`}>
                  {userRole.charAt(0).toUpperCase() + userRole.slice(1)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}