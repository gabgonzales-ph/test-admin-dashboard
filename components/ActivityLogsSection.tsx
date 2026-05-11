//admin-spc-website-main\components\ActivityLogsSection.tsx

"use client"

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, Filter, Calendar, User, ChevronDown, ChevronUp,
  Shield, Edit, Upload, Eye, Plus, Trash2, RefreshCw, Loader2,
} from "lucide-react";
import { useGetAuditLogs } from "@/hooks";
import { useAuth } from "@/context/AuthContext";

interface AuditLog {
  log_id:      number;
  user_id:     number | null;
  action:      string;
  entity_type: string | null;
  entity_id:   number | null;
  changes:     Record<string, unknown> | null;
  ip_address:  string | null;
  user_agent:  string | null;
  created_at:  string;
  user?: {
    user_id:  number;
    username: string;
    role:     'admin' | 'publisher' | 'uploader';
  };
}

// --- ANIMATION VARIANTS ---
const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

export default function ActivityLogsSection() {
  const { user, isAdmin } = useAuth();
  const [currentPage, setCurrentPage] = useState(1);
  const [filterAction, setFilterAction] = useState("");
  const [filterEntity, setFilterEntity] = useState("");
  const [expandedLog, setExpandedLog] = useState<number | null>(null);

  const getAuditLogsApi = useGetAuditLogs();

  const loadLogs = useCallback(async () => {
    await getAuditLogsApi.execute({
      page: currentPage,
      limit: 20,
      action_type: filterAction || undefined,
      entity: filterEntity || undefined,
    });
  }, [currentPage, filterAction, filterEntity]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const logs: AuditLog[] = Array.isArray(getAuditLogsApi.data) 
    ? getAuditLogsApi.data 
    : [];

  const pagination = getAuditLogsApi.pagination || {
    page: 1,
    totalPages: 1,
    total: 0,
    hasNext: false,
    hasPrevious: false,
  };

  const getActionIcon = (action: string) => {
    const act = action.toLowerCase();
    if (act.includes('create') || act.includes('add')) return <Plus size={14} className="text-emerald-500" />;
    if (act.includes('update') || act.includes('edit')) return <Edit size={14} className="text-blue-500" />;
    if (act.includes('delete') || act.includes('remove')) return <Trash2 size={14} className="text-red-500" />;
    if (act.includes('upload')) return <Upload size={14} className="text-purple-500" />;
    if (act.includes('view')) return <Eye size={14} className="text-gray-500" />;
    return <Activity size={14} className="text-gray-400" />;
  };

  const getAccessDescription = () => {
    if (isAdmin()) return "You have full access to view all system activity logs.";
    return `You are viewing activity logs associated with your ${user?.role} account.`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-emerald-100 rounded-xl">
              <Activity className="text-emerald-600" size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800">Activity Logs</h2>
              <p className="text-gray-500 text-sm">{getAccessDescription()}</p>
            </div>
          </div>
          <button
            onClick={() => loadLogs()}
            disabled={getAuditLogsApi.loading}
            className="flex items-center justify-center space-x-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw size={18} className={getAuditLogsApi.loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200"
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center space-x-2">
            <Filter size={18} className="text-gray-400" />
            <span className="text-sm font-medium text-gray-700">Filters:</span>
          </div>

          <select
            value={filterAction}
            onChange={(e) => { setFilterAction(e.target.value); setCurrentPage(1); }}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">All Actions</option>
            <option value="create">Create</option>
            <option value="update">Update</option>
            <option value="delete">Delete</option>
            <option value="login">Login</option>
          </select>

          <select
            value={filterEntity}
            onChange={(e) => { setFilterEntity(e.target.value); setCurrentPage(1); }}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">All Entities</option>
            <option value="articles">Articles</option>
            <option value="disclosure_documents">Disclosures</option>
            <option value="form_documents">Forms</option>
            <option value="vacancies">Vacancies</option>
            <option value="users">Users</option>
          </select>
        </div>
      </motion.div>

      {/* Logs Table */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        transition={{ delay: 0.2 }}
        className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Activity</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">User</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Resource</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Timestamp</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {getAuditLogsApi.loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <Loader2 size={32} className="animate-spin text-emerald-500 mx-auto mb-2" />
                    <span className="text-gray-500 font-medium">Fetching logs...</span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                    No activity logs found matching your filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <React.Fragment key={log.log_id}>
                    <tr 
                      className={`hover:bg-gray-50 transition-colors cursor-pointer ${expandedLog === log.log_id ? 'bg-emerald-50/30' : ''}`}
                      onClick={() => setExpandedLog(expandedLog === log.log_id ? null : log.log_id)}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-3">
                          <div className="p-2 bg-white rounded-lg shadow-sm border border-gray-100">
                            {getActionIcon(log.action)}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900 capitalize">
                              {log.action.replace(/_/g, ' ')}
                            </p>
                            <p className="text-xs text-gray-500 truncate max-w-[150px]">IP: {log.ip_address || 'Internal'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-2">
                          <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 text-xs font-bold">
                            {log.user?.username.charAt(0).toUpperCase() || 'S'}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900">{log.user?.username || 'System'}</p>
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">{log.user?.role || 'Service'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="px-2 py-0.5 w-fit rounded bg-gray-100 text-gray-600 text-[10px] font-bold uppercase mb-1">
                            {log.entity_type || 'System'}
                          </span>
                          <span className="text-xs text-gray-500 font-mono">ID: {log.entity_id || 'N/A'}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center text-gray-500 space-x-2">
                          <Calendar size={14} />
                          <span className="text-xs">
                            {new Date(log.created_at).toLocaleString('en-PH', {
                              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                            })}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button className="p-1.5 hover:bg-gray-200 rounded-md transition-colors">
                          {expandedLog === log.log_id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </td>
                    </tr>
                    <AnimatePresence>
                      {expandedLog === log.log_id && (
                        <tr>
                          <td colSpan={5} className="px-6 py-0 border-none">
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="py-6 px-4 bg-gray-50/50 rounded-xl mb-4 border border-gray-100">
                                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4 flex items-center">
                                  <Shield size={12} className="mr-2" /> Change Details
                                </h4>
                                {log.changes ? (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {Object.entries(log.changes).map(([key, value]) => (
                                      <div key={key} className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                                        <p className="text-[10px] font-bold text-emerald-600 uppercase mb-1">{key.replace(/_/g, ' ')}</p>
                                        <p className="text-sm text-gray-700 break-words font-mono">
                                          {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-sm text-gray-500 italic">No specific data changes were recorded for this action.</p>
                                )}
                                <div className="mt-4 pt-4 border-t border-gray-100">
                                  <p className="text-[10px] text-gray-400">User Agent: {log.user_agent || 'N/A'}</p>
                                </div>
                              </div>
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={!pagination.hasPrevious || getAuditLogsApi.loading}
              className="px-6 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Previous
            </button>

            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">
                Page <span className="font-bold text-gray-900">{pagination.page}</span> of{' '}
                <span className="font-bold text-gray-900">{pagination.totalPages}</span>
              </span>
              <span className="text-xs text-gray-500">({pagination.total} total logs)</span>
            </div>

            <button
              onClick={() => setCurrentPage(p => Math.min(pagination.totalPages, p + 1))}
              disabled={!pagination.hasNext || getAuditLogsApi.loading}
              className="px-6 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}