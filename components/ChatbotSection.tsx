"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Bot, HelpCircle, Briefcase, MessageSquare, RefreshCw,
  Mail, Phone, Clock, ChevronLeft, ChevronRight,
  Globe,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import ChatbotFAQsTab from '@/components/ChatbotFAQsTab';
import ChatbotServicesTab from '@/components/ChatbotServicesTab';

const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

type Tab = 'faqs' | 'services';

interface UserMessage {
  id:          number;
  created_at:  string;
  full_name:   string;
  email:       string;
  phone:       string;
  subject:     string;
  message:     string;
  source_node: string;
  ip_address:  string | null;  // ← add this
}

const TABS: { id: Tab; label: string; icon: React.ReactNode; description: string }[] = [
  { id: 'faqs',     label: 'Tanong o Suhestiyon', icon: <HelpCircle size={18} />, description: 'Frequently asked questions served by the chatbot' },
  { id: 'services', label: 'Serbisyo',             icon: <Briefcase  size={18} />, description: 'City services with links, fees, and requirements'  },
];

const PAGE_SIZE = 10;

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function ChatbotSection() {
  const { hasPermission, user } = useAuth();

  const [activeTab, setActiveTab] = useState<Tab>('faqs');
  const [messages,  setMessages]  = useState<UserMessage[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState<string | null>(null);
  const [expanded,  setExpanded]  = useState<number | null>(null);
  const [page,      setPage]      = useState(1);

  const fetchMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = sessionStorage.getItem('token');
      const res = await fetch('/api/chat/messages', {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (!res.ok) throw new Error(`Failed to fetch messages: ${res.status}`);
      const json = await res.json();
      const data: UserMessage[] = Array.isArray(json)
        ? json
        : (json?.data ?? []);
      setMessages(data);
    } catch (err) {
      console.error('Failed to fetch chat messages:', err);
      setError(err instanceof Error ? err.message : 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMessages(); }, [fetchMessages]);

  const totalPages = Math.ceil(messages.length / PAGE_SIZE);
  const paginated  = messages.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const current    = TABS.find(t => t.id === activeTab)!;

  const toggleExpand = (id: number) => setExpanded(expanded === id ? null : id);

  return (
    <div className="space-y-6">

      {/* Header */}
      <motion.div
        variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
            <Bot size={24} className="text-white" />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-gray-800">Chatbot Management</h2>
            <p className="text-gray-500 text-sm mt-0.5">Manage content served by the Juan Pablo ChatBot</p>
          </div>
        </div>
      </motion.div>

      {/* Client Inquiries Panel */}
      <motion.div
        variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.05 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <MessageSquare size={20} className="text-emerald-600" />
            <h3 className="text-base font-semibold text-gray-800">Client Inquiries</h3>
            {!loading && !error && (
              <span className="text-xs text-gray-400">{messages.length} total</span>
            )}
          </div>
          <button
            onClick={fetchMessages}
            disabled={loading}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-emerald-600 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400 text-sm gap-2">
            <RefreshCw size={16} className="animate-spin" /> Loading messages…
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
            <MessageSquare size={32} className="opacity-30" />
            <span className="text-sm text-red-500">{error}</span>
            <button
              onClick={fetchMessages}
              className="mt-2 px-4 py-1.5 text-xs bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
            <MessageSquare size={32} className="opacity-30" />
            <span className="text-sm">No messages yet.</span>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50/80 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="px-5 py-3 text-left font-medium">Name</th>
                    <th className="px-5 py-3 text-left font-medium">Message</th>
                    <th className="px-5 py-3 text-left font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginated.map(msg => (
                    <React.Fragment key={msg.id}>
                      <tr
                        onClick={() => toggleExpand(msg.id)}
                        className={`transition-colors hover:bg-emerald-50/40 cursor-pointer ${expanded === msg.id ? 'bg-emerald-50/30' : ''}`}
                      >
                        <td className="px-5 py-4 font-medium text-gray-800 whitespace-nowrap">{msg.full_name}</td>
                        <td className="px-5 py-4 text-gray-500 max-w-xs truncate">{msg.message}</td>
                        <td className="px-5 py-4 text-gray-400 whitespace-nowrap text-xs">
                          <span className="flex items-center gap-1">
                            <Clock size={11} />{formatDate(msg.created_at)}
                          </span>
                        </td>
                      </tr>

                      {expanded === msg.id && (
                        <tr className="bg-emerald-50/10">
                          <td colSpan={3} className="px-6 py-4 border-t border-emerald-100/50">
                            <div className="flex flex-col space-y-3">
                              <p className="text-xs text-emerald-700 uppercase tracking-widest font-bold">Contact Details</p>
                              <div className="flex flex-wrap gap-6">
                                <div className="flex items-center gap-2 text-sm text-gray-700 bg-white px-3 py-2 rounded-lg  ">
                                  <Mail size={14} className="text-emerald-500 shrink-0" />
                                  <a href={`mailto:${msg.email}`} className="hover:text-emerald-700 underline underline-offset-2">{msg.email}</a>
                                </div>
                                <div className="flex items-center gap-2 text-sm text-gray-700 bg-white px-3 py-2 rounded-lg  ">
                                  <Phone size={14} className="text-emerald-500 shrink-0" />
                                  <a href={`tel:${msg.phone}`} className="hover:text-emerald-700 underline underline-offset-2">{msg.phone}</a>

                                </div>
                                                                  {msg.ip_address && (
  <div className="flex items-center gap-2 text-sm text-gray-700 bg-white px-3 py-2 rounded-lg ">
    <Globe size={14} className="text-emerald-500 shrink-0" />
    <span className="font-mono text-sm">{msg.ip_address}</span>
  </div>
)}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-6 py-3 border-t border-gray-100 text-sm text-gray-500">
                <span>Page {page} of {totalPages}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => { setPage(p => p - 1); setExpanded(null); }}
                    disabled={page === 1}
                    className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                    <button
                      key={n}
                      onClick={() => { setPage(n); setExpanded(null); }}
                      className={`w-7 h-7 rounded-lg text-xs font-medium transition-colors ${
                        n === page ? 'bg-emerald-500 text-white' : 'hover:bg-gray-100 text-gray-600'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    onClick={() => { setPage(p => p + 1); setExpanded(null); }}
                    disabled={page === totalPages}
                    className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* Tabs */}
      <motion.div
        variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-4 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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
      {activeTab === 'faqs'     && <ChatbotFAQsTab />}
{activeTab === 'services' && <ChatbotServicesTab />}
      </motion.div>
    </div>
  );
}