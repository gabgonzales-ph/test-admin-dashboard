"use client";

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, HelpCircle, Briefcase } from 'lucide-react';
import { UserRole } from '@/context/AuthContext';
import ChatbotFAQsTab     from '@/components/ChatbotFAQsTab';
import ChatbotServicesTab from '@/components/ChatbotServicesTab';

const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

type Tab = 'faqs' | 'services';

interface ChatbotSectionProps { userRole?: UserRole }

const TABS: { id: Tab; label: string; icon: React.ReactNode; description: string }[] = [
  {
    id: 'faqs',
    label: 'Tanong o Suhestiyon',
    icon: <HelpCircle size={18} />,
    description: 'Frequently asked questions served by the chatbot',
  },
  {
    id: 'services',
    label: 'Serbisyo',
    icon: <Briefcase size={18} />,
    description: 'City services with links, fees, and requirements',
  },
];

export default function ChatbotSection({ userRole }: ChatbotSectionProps) {
  const [activeTab, setActiveTab] = useState<Tab>('faqs');

  const current = TABS.find(t => t.id === activeTab)!;

  return (
    <div className="space-y-6">

      {/* Header */}
      <motion.div
        variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <Bot size={24} className="text-white" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-gray-800">Chatbot Management</h2>
              <p className="text-gray-500 text-sm mt-0.5">
                Manage content served by the Juan Pablo ChatBot
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <motion.div
        variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-4 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          {/* Tab buttons */}
          <div className="flex bg-gray-100/80 rounded-xl p-1 gap-1">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-md shadow-emerald-500/30'
                    : 'text-gray-600 hover:text-emerald-700 hover:bg-white/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Active tab description */}
          <p className="text-sm text-gray-500">{current.description}</p>
        </div>
      </motion.div>

      {/* Tab content */}
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {activeTab === 'faqs'     && <ChatbotFAQsTab     userRole={userRole} />}
        {activeTab === 'services' && <ChatbotServicesTab userRole={userRole} />}
      </motion.div>

    </div>
  );
}
