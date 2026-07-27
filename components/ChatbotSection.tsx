"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Bot, HelpCircle, Briefcase, MessageSquare, RefreshCw,
  Mail, Phone, Globe, Clock, Send, X,
  CheckCheck, Circle, Tag, ChevronLeft, ChevronRight,
  Paperclip, FileText, Download, ImageIcon
} from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { useAuth } from '@/context/AuthContext';
import ChatbotFAQsTab from '@/components/ChatbotFAQsTab';
import ChatbotServicesTab from '@/components/ChatbotServicesTab';

const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

const supabaseRealtime = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// ── Types ─────────────────────────────────────────────────────────────────

type ConvStatus = 'open' | 'assigned' | 'closed';
type Tab = 'faqs' | 'services';

interface ChatMessageRow {
  id:              number;
  conversation_id: number;
  sender_type:     'visitor' | 'agent';
  sender_id:       string | null;
  content:         string;
  is_read:         boolean;
  created_at:      string;
  attachment_url:  string | null;
  attachment_type: string | null;
  attachment_size: number | null;
}

const ACCEPTED_ATTACHMENT_TYPES = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_ATTACHMENT_SIZE       = 10 * 1024 * 1024; // 10MB, mirrors chat_messages_attachment_size_check

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface Conversation {
  id:           number;
  created_at:   string;
  full_name:    string;
  email:        string;
  phone:        string;
  subject:      string;
  source_node:  string;
  ip_address:   string | null;
  status:       ConvStatus;
  assigned_to:  string | null;
  closed_at:    string | null;
  last_message: ChatMessageRow | null;
  unread_count: number;
}

// ── Constants ─────────────────────────────────────────────────────────────

const ITEMS_PER_PAGE = 10;

const TABS: { id: Tab; label: string; icon: React.ReactNode; description: string }[] = [
  { id: 'faqs',     label: 'Tanong o Suhestiyon', icon: <HelpCircle size={18} />, description: 'Frequently asked questions served by the chatbot' },
  { id: 'services', label: 'Serbisyo',             icon: <Briefcase  size={18} />, description: 'City services with links, fees, and requirements'  },
];

const STATUS_STYLES: Record<ConvStatus, string> = {
  open:     'bg-blue-100 text-blue-700',
  assigned: 'bg-amber-100 text-amber-700',
  closed:   'bg-gray-100 text-gray-500',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-PH', {
    hour: '2-digit', minute: '2-digit',
  });
}

function authHeaders() {
  const token = sessionStorage.getItem('token');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

// Omit Content-Type so the browser sets the multipart boundary itself
function authHeadersMultipart() {
  const token = sessionStorage.getItem('token');
  return { Authorization: `Bearer ${token}` };
}

// ── Dedup helper ──────────────────────────────────────────────────────────

function mergeMessage(prev: ChatMessageRow[], incoming: ChatMessageRow): ChatMessageRow[] {
  if (prev.find(m => m.id === incoming.id)) return prev;
  return [...prev, incoming];
}

// ── Main Component ────────────────────────────────────────────────────────

export default function ChatbotSection() {
  const { user } = useAuth();

  const [conversations,  setConversations]  = useState<Conversation[]>([]);
  const [selectedConv,   setSelectedConv]   = useState<Conversation | null>(null);
  const [messages,       setMessages]       = useState<ChatMessageRow[]>([]);
  const [loadingConvs,   setLoadingConvs]   = useState(true);
  const [loadingMsgs,    setLoadingMsgs]    = useState(false);
  const [convError,      setConvError]      = useState<string | null>(null);
  const [statusFilter,   setStatusFilter]   = useState<ConvStatus | 'all'>('all');
  const [replyText,      setReplyText]      = useState('');
  const [sending,        setSending]        = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [activeTab,      setActiveTab]      = useState<Tab>('faqs');

  // Attachment state
  const [attachedFile,    setAttachedFile]    = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  // Pagination State
  const [currentPage,    setCurrentPage]    = useState(1);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef   = useRef<HTMLInputElement>(null);
  const channelRef     = useRef<ReturnType<typeof supabaseRealtime.channel> | null>(null);
  const convChannelRef = useRef<ReturnType<typeof supabaseRealtime.channel> | null>(null);

  // Reset pagination page whenever the status filter changes
  const handleFilterChange = (status: ConvStatus | 'all') => {
    setStatusFilter(status);
    setSelectedConv(null);
    setCurrentPage(1);
  };

  // ── Fetch conversations ───────────────────────────────────────────────

  const fetchConversations = useCallback(async () => {
    setLoadingConvs(true);
    setConvError(null);
    try {
      const url = statusFilter === 'all'
        ? '/api/chat/conversations'
        : `/api/chat/conversations?status=${statusFilter}`;
      const res  = await fetch(url, { headers: authHeaders() });
      if (!res.ok) throw new Error(`${res.status}`);
      const json = await res.json();
      setConversations(json?.data ?? []);
    } catch (e) {
      setConvError(e instanceof Error ? e.message : 'Failed to load conversations');
    } finally {
      setLoadingConvs(false);
    }
  }, [statusFilter]);

  useEffect(() => { fetchConversations(); }, [fetchConversations]);

  // ── Fetch messages for selected conversation ──────────────────────────

  const fetchMessages = useCallback(async (convId: number) => {
    setLoadingMsgs(true);
    try {
      const res  = await fetch(`/api/chat/conversations/${convId}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`${res.status}`);
      const json = await res.json();
      setMessages(json?.data?.messages ?? []);
      fetchConversations();
    } catch {
      setMessages([]);
    } finally {
      setLoadingMsgs(false);
    }
  }, [fetchConversations]);

  useEffect(() => {
    if (selectedConv) fetchMessages(selectedConv.id);
  }, [selectedConv?.id]);

  // ── Scroll to bottom ──────────────────────────────────────────────────

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  // ── Realtime: messages in selected conversation ───────────────────────

  useEffect(() => {
    if (!selectedConv) return;

    if (channelRef.current) supabaseRealtime.removeChannel(channelRef.current);

    const channel = supabaseRealtime
      .channel(`admin-conv-${selectedConv.id}`)
      .on(
        'postgres_changes',
        {
          event:  'INSERT',
          schema: 'public',
          table:  'chat_messages',
        },
        (payload) => {
          const row = payload.new as ChatMessageRow;
          if (row.conversation_id !== selectedConv.id) return;
          setMessages(prev => mergeMessage(prev, row));
        }
      )
      .subscribe((status) => {

      });

    channelRef.current = channel;
    return () => { supabaseRealtime.removeChannel(channel); channelRef.current = null; };
  }, [selectedConv?.id]);

  // ── Realtime: new/updated conversations ──────────────────────────────

  useEffect(() => {
    if (convChannelRef.current) supabaseRealtime.removeChannel(convChannelRef.current);

    const channel = supabaseRealtime
      .channel('admin-conversations')
      .on('postgres_changes', {
        event:  '*',
        schema: 'public',
        table:  'conversations',
      }, () => {
        fetchConversations();
      })
      .subscribe((status) => {
      
      });

    convChannelRef.current = channel;
    return () => { supabaseRealtime.removeChannel(channel); convChannelRef.current = null; };
  }, [fetchConversations]);

  useEffect(() => {
    return () => {
      if (channelRef.current)     supabaseRealtime.removeChannel(channelRef.current);
      if (convChannelRef.current) supabaseRealtime.removeChannel(convChannelRef.current);
    };
  }, []);

  // ── Attachments ────────────────────────────────────────────────────────

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;

    setAttachmentError(null);

    if (!ACCEPTED_ATTACHMENT_TYPES.split(',').includes(file.type)) {
      setAttachmentError('Only JPEG, PNG, WEBP images or PDF files are allowed.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_SIZE) {
      setAttachmentError('File is too large. Max size is 10MB.');
      return;
    }

    setAttachedFile(file);
    if (file.type.startsWith('image/')) {
      setAttachmentPreview(URL.createObjectURL(file));
    } else {
      setAttachmentPreview(null);
    }
  }

  function clearAttachment() {
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
    setAttachedFile(null);
    setAttachmentPreview(null);
    setAttachmentError(null);
  }

  // ── Send reply ────────────────────────────────────────────────────────

  async function handleSendReply() {
    const content = replyText.trim();
    if ((!content && !attachedFile) || !selectedConv || sending) return;

    setSending(true);
    const fileToSend = attachedFile;
    setReplyText('');
    clearAttachment();

    try {
      const formData = new FormData();
      if (content) formData.append('content', content);
      if (fileToSend) formData.append('file', fileToSend);

      const res = await fetch(`/api/chat/conversations/${selectedConv.id}/reply`, {
        method:  'POST',
        headers: authHeadersMultipart(),
        body:    formData,
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const json = await res.json();

      setMessages(prev => mergeMessage(prev, json.data));

      if (selectedConv.status === 'open') {
        setSelectedConv(prev => prev ? { ...prev, status: 'assigned' } : prev);
        setConversations(prev =>
          prev.map(c => c.id === selectedConv.id ? { ...c, status: 'assigned' } : c)
        );
      }
    } catch {
      setReplyText(content);
      setAttachedFile(fileToSend);
      if (fileToSend?.type.startsWith('image/')) {
        setAttachmentPreview(URL.createObjectURL(fileToSend));
      }
    } finally {
      setSending(false);
    }
  }

  // ── Update status ─────────────────────────────────────────────────────

  async function handleStatusChange(status: ConvStatus) {
    if (!selectedConv || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/chat/conversations/${selectedConv.id}`, {
        method:  'PUT',
        headers: authHeaders(),
        body:    JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      setSelectedConv(prev => prev ? { ...prev, status } : prev);
      setConversations(prev =>
        prev.map(c => c.id === selectedConv.id ? { ...c, status } : c)
      );
    } catch {
      // silent
    } finally {
      setUpdatingStatus(false);
    }
  }

  // ── Derived & Pagination Data ─────────────────────────────────────────

  const totalUnread = conversations.reduce((n, c) => n + c.unread_count, 0);
  const current     = TABS.find(t => t.id === activeTab)!;

  const totalPages  = Math.ceil(conversations.length / ITEMS_PER_PAGE) || 1;
  const paginatedConversations = conversations.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* Header */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <Bot size={24} className="text-white" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-gray-800">Chatbot Management</h2>
              <p className="text-gray-500 text-sm mt-0.5">Manage content served by the Juan Pablo ChatBot</p>
            </div>
          </div>
          {totalUnread > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-xl">
              <Circle size={8} className="fill-red-500 text-red-500" />
              <span className="text-sm font-semibold text-red-600">{totalUnread} unread</span>
            </div>
          )}
        </div>
      </motion.div>

      {/* Live Inbox */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.05 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl shadow-lg overflow-hidden"
      >
        {/* Responsive Header Container */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-4 sm:px-6 py-4 border-b border-gray-100 gap-3">
          <div className="flex items-center gap-3">
            <MessageSquare size={20} className="text-emerald-600" />
            <h3 className="text-base font-semibold text-gray-800">Live Inbox</h3>
            {!loadingConvs && (
              <span className="text-xs text-gray-400">{conversations.length} conversations</span>
            )}
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 text-xs overflow-x-auto max-w-[80vw] sm:max-w-none scrollbar-none">
              {(['all', 'open', 'assigned', 'closed'] as const).map(s => (
                <button key={s}
                  onClick={() => handleFilterChange(s)}
                  className={`px-2.5 py-1 rounded-md capitalize font-medium transition-colors whitespace-nowrap ${
                    statusFilter === s
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <button onClick={fetchConversations} disabled={loadingConvs}
              className="flex items-center gap-1 text-xs text-gray-500 hover:text-emerald-600 transition-colors disabled:opacity-50 px-2 py-1 shrink-0"
            >
              <RefreshCw size={13} className={loadingConvs ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        <div className="flex h-[540px]">

          {/* Left — conversation list container (Responsive Toggle) */}
          <div className={`w-full md:w-72 shrink-0 md:border-r border-gray-100 flex flex-col justify-between bg-white/40 ${
            selectedConv ? 'hidden md:flex' : 'flex'
          }`}>
            <div className="flex-1 overflow-y-auto">
              {loadingConvs ? (
                <div className="flex items-center justify-center h-full text-gray-400 text-sm gap-2">
                  <RefreshCw size={14} className="animate-spin" /> Loading…
                </div>
              ) : convError ? (
                <div className="flex flex-col items-center justify-center h-full gap-2 p-4">
                  <span className="text-sm text-red-500 text-center">{convError}</span>
                  <button onClick={fetchConversations}
                    className="px-3 py-1.5 text-xs bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
                  >Retry</button>
                </div>
              ) : paginatedConversations.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
                  <MessageSquare size={28} className="opacity-30" />
                  <span className="text-sm">No conversations yet.</span>
                </div>
              ) : (
                paginatedConversations.map(conv => (
                  <button key={conv.id}
                    onClick={() => setSelectedConv(conv)}
                    className={`w-full text-left px-4 py-3.5 border-b border-gray-50 transition-colors hover:bg-emerald-50/40 ${
                      selectedConv?.id === conv.id ? 'bg-emerald-50/60 border-l-2 border-l-emerald-500' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-gray-800 truncate">{conv.full_name}</span>
                          {conv.unread_count > 0 && (
                            <span className="shrink-0 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                              {conv.unread_count}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 truncate mt-0.5 flex items-center gap-1">
                          {conv.last_message?.attachment_url && !conv.last_message?.content && (
                            <>
                              {conv.last_message.attachment_type?.startsWith('image/')
                                ? <ImageIcon size={11} className="shrink-0" />
                                : <FileText size={11} className="shrink-0" />}
                              <span>{conv.last_message.attachment_type?.startsWith('image/') ? 'Photo' : 'File'}</span>
                            </>
                          )}
                          {!(conv.last_message?.attachment_url && !conv.last_message?.content) &&
                            (conv.last_message?.content ?? conv.subject)}
                        </p>
                      </div>
                      <span className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-full font-medium ${STATUS_STYLES[conv.status]}`}>
                        {conv.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-1.5 text-[10px] text-gray-400">
                      <Clock size={9} />
                      {formatDate(conv.created_at)}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Pagination Controls at the Bottom of Left Pane */}
            {conversations.length > ITEMS_PER_PAGE && (
              <div className="flex items-center justify-between px-3 py-2 border-t border-gray-100 bg-gray-50/70 select-none shrink-0">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  className="p-1 text-gray-500 hover:text-emerald-600 disabled:opacity-30 disabled:hover:text-gray-500 transition-colors rounded-md hover:bg-gray-200/50"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-[11px] font-medium text-gray-500">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  className="p-1 text-gray-500 hover:text-emerald-600 disabled:opacity-30 disabled:hover:text-gray-500 transition-colors rounded-md hover:bg-gray-200/50"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Right — message thread (Responsive Toggle) */}
          <div className={`flex-1 flex flex-col min-w-0 ${
            selectedConv ? 'flex' : 'hidden md:flex'
          }`}>
            {!selectedConv ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
                <MessageSquare size={32} className="opacity-20" />
                <span className="text-sm">Select a conversation</span>
              </div>
            ) : (
              <>
                {/* Thread header */}
                <div className="px-4 sm:px-5 py-3 border-b border-gray-100 flex items-center justify-between gap-4 shrink-0 bg-white">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Meta Messenger Style Back Arrow Key on Mobile View */}
                    <button
                      onClick={() => setSelectedConv(null)}
                      className="p-1 -ml-1 text-gray-500 hover:text-emerald-600 md:hidden rounded-lg hover:bg-gray-100 transition-colors shrink-0"
                    >
                      <ChevronLeft size={22} />
                    </button>
                    
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-800 text-sm truncate">{selectedConv.full_name}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${STATUS_STYLES[selectedConv.status]}`}>
                          {selectedConv.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-400 flex-wrap overflow-hidden max-w-[50vw] sm:max-w-none">
                        <span className="flex items-center gap-1 truncate"><Mail size={10} className="shrink-0" />{selectedConv.email}</span>
                        <span className="flex items-center gap-1 truncate sm:inline-flex hidden"><Phone size={10} className="shrink-0" />{selectedConv.phone}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedConv.status !== 'closed' && (
                      <button onClick={() => handleStatusChange('closed')} disabled={updatingStatus}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <CheckCheck size={12} /> <span className="hidden sm:inline">Close</span>
                      </button>
                    )}
                    {selectedConv.status === 'closed' && (
                      <button onClick={() => handleStatusChange('open')} disabled={updatingStatus}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Tag size={12} /> <span className="hidden sm:inline">Reopen</span>
                      </button>
                    )}
                    <button onClick={() => setSelectedConv(null)}
                      className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors hidden md:block"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-gray-50/30">
                  {loadingMsgs ? (
                    <div className="flex items-center justify-center h-full text-gray-400 text-sm gap-2">
                      <RefreshCw size={14} className="animate-spin" /> Loading messages…
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                      No messages yet.
                    </div>
                  ) : (
                    messages.map((msg, index) => (
                      <div key={`${msg.id}-${index}`}
                        className={`flex ${msg.sender_type === 'agent' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className={`max-w-[85%] sm:max-w-[75%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          msg.sender_type === 'agent'
                            ? 'bg-emerald-500 text-white rounded-br-sm'
                            : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                        }`}>
                          {msg.attachment_url && msg.attachment_type?.startsWith('image/') && (
                            <a href={msg.attachment_url} target="_blank" rel="noopener noreferrer" className="block mb-2">
                              <img
                                src={msg.attachment_url}
                                alt="Attachment"
                                className="max-w-full max-h-56 rounded-lg object-cover border border-black/10"
                              />
                            </a>
                          )}
                          {msg.attachment_url && msg.attachment_type === 'application/pdf' && (
                            <a
                              href={msg.attachment_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`flex items-center gap-2 mb-2 px-2.5 py-2 rounded-lg border transition-colors ${
                                msg.sender_type === 'agent'
                                  ? 'bg-white/15 border-white/20 hover:bg-white/25'
                                  : 'bg-white border-gray-200 hover:bg-gray-50'
                              }`}
                            >
                              <FileText size={16} className="shrink-0" />
                              <span className="text-xs truncate underline underline-offset-2">
                                {msg.attachment_url.split('/').pop()}
                              </span>
                              <Download size={12} className="shrink-0 ml-auto opacity-70" />
                            </a>
                          )}
                          {msg.content && <p className="whitespace-pre-wrap">{msg.content}</p>}
                          <p className={`text-[10px] mt-1 ${
                            msg.sender_type === 'agent' ? 'text-emerald-100' : 'text-gray-400'
                          }`}>
                            {formatTime(msg.created_at)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply box */}
                <div className="px-4 py-3 border-t border-gray-100 shrink-0 bg-white">
                  {selectedConv.status === 'closed' ? (
                    <p className="text-xs text-gray-400 text-center py-1">
                      This conversation is closed. Reopen it to reply.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {attachmentError && (
                        <p className="text-xs text-red-500 px-1">{attachmentError}</p>
                      )}

                      {attachedFile && (
                        <div className="flex items-center gap-2 px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg w-fit max-w-full">
                          {attachmentPreview ? (
                            <img src={attachmentPreview} alt="Preview" className="w-8 h-8 rounded object-cover shrink-0" />
                          ) : (
                            <FileText size={16} className="text-gray-500 shrink-0" />
                          )}
                          <span className="text-xs text-gray-600 truncate max-w-[160px]">{attachedFile.name}</span>
                          <span className="text-[10px] text-gray-400 shrink-0">{formatFileSize(attachedFile.size)}</span>
                          <button onClick={clearAttachment} className="shrink-0 p-0.5 text-gray-400 hover:text-red-500 transition-colors">
                            <X size={13} />
                          </button>
                        </div>
                      )}

                      <div className="flex items-end gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={ACCEPTED_ATTACHMENT_TYPES}
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          disabled={sending}
                          title="Attach image or PDF"
                          className="shrink-0 p-2.5 text-gray-500 hover:text-emerald-600 hover:bg-gray-100 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Paperclip size={16} />
                        </button>
                        <textarea
                          value={replyText}
                          onChange={e => setReplyText(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSendReply();
                            }
                          }}
                          placeholder="Type a reply…"
                          rows={1}
                          className="flex-1 resize-none text-sm px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white text-gray-800 placeholder:text-gray-400 max-h-24 overflow-y-auto"
                        />
                        <button onClick={handleSendReply}
                          disabled={(!replyText.trim() && !attachedFile) || sending}
                          className="shrink-0 p-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {sending
                            ? <RefreshCw size={16} className="animate-spin" />
                            : <Send size={16} />
                          }
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-4 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex bg-gray-100/80 rounded-xl p-1 gap-1 w-full sm:w-auto overflow-x-auto scrollbar-none">
            {TABS.map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 whitespace-nowrap w-full sm:w-auto justify-center ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-md shadow-emerald-500/30'
                    : 'text-gray-600 hover:text-emerald-700 hover:bg-white/60'
                }`}
              >
                {tab.icon}<span>{tab.label}</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-gray-500 hidden sm:block">{current.description}</p>
        </div>
      </motion.div>

      {/* Tab content */}
      <motion.div key={activeTab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        {activeTab === 'faqs'     && <ChatbotFAQsTab />}
        {activeTab === 'services' && <ChatbotServicesTab />}
      </motion.div>
    </div>
  );
}