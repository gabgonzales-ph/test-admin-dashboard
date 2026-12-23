//admin-spc-website-main\components\ActivityLogsSection.tsx

"use client"

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Activity, Filter, Calendar, User, ChevronDown, ChevronUp,
  Shield, Edit, Eye, Plus, Trash2, RefreshCw,
} from "lucide-react";
import { useGetAuditLogs } from "@/hooks";
import { UserRole } from "@/context/AuthContext";

interface AuditLog {
  log_id:      number;
  user_id:     number | null;
  action:      string;        // ← was action_type
  entity_type: string | null; // ← was entity
  entity_id:   number | null;
  changes:     Record<string, unknown> | null; // ← was details
  ip_address:  string | null;
  user_agent:  string | null;
  created_at:  string;        // ← was timestamp
  user?: {
    user_id:  number;
    username: string;
    role:     string;
  };
}

interface ActivityLogsSectionProps {
  userRole?: UserRole;
}

// --- ANIMATION VARIANTS ---
const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

export default function ActivityLogsSection({ userRole }: ActivityLogsSectionProps) {
  const [filters, setFilters] = useState({
    action_type: '',
    entity: '',
    from_date: '',
    to_date: '',
    user_id: '',
  });
  const [showFilters, setShowFilters] = useState(true);
  const [expandedLog, setExpandedLog] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const getAuditLogsApi = useGetAuditLogs();

  // FIX: Destructure execute to get a stable reference,
  // preventing getAuditLogsApi object churn from causing infinite loops
  const { execute: executeAuditLogs } = getAuditLogsApi;

  const logs: AuditLog[] = Array.isArray(getAuditLogsApi.data)
    ? getAuditLogsApi.data as AuditLog[]
    : (getAuditLogsApi.data as { data?: AuditLog[] })?.data ?? [];

  const pagination = getAuditLogsApi.pagination;

  // FIX: Stable callback — depends on primitives and stable executeAuditLogs ref
  const fetchLogs = useCallback(async () => {
    const params: Record<string, unknown> = { page: currentPage, limit: 50 };
    if (filters.action_type) params.action_type = filters.action_type;
    if (filters.entity)      params.entity      = filters.entity;
    if (filters.from_date)   params.from_date   = filters.from_date;
    if (filters.to_date)     params.to_date     = filters.to_date;
    if (filters.user_id)     params.user_id     = parseInt(filters.user_id);
    await executeAuditLogs(params);
  }, [
    currentPage,
    filters.action_type,
    filters.entity,
    filters.from_date,
    filters.to_date,
    filters.user_id,
    executeAuditLogs,
  ]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setFilters({ action_type: '', entity: '', from_date: '', to_date: '', user_id: '' });
    setCurrentPage(1);
  };

  const getActionIcon = (actionType: string) => {
    switch (actionType.toUpperCase()) {
      case 'CREATE': return <Plus   className="w-5 h-5 text-green-600" />;
      case 'UPDATE': return <Edit   className="w-5 h-5 text-blue-600"  />;
      case 'DELETE': return <Trash2 className="w-5 h-5 text-red-600"   />;
      case 'READ':   return <Eye    className="w-5 h-5 text-gray-600"  />;
      default:       return <Activity className="w-5 h-5 text-purple-600" />;
    }
  };

  const getActionColor = (actionType: string) => {
    switch (actionType.toUpperCase()) {
      case 'CREATE': return 'bg-green-50 border-green-200 text-green-800';
      case 'UPDATE': return 'bg-blue-50 border-blue-200 text-blue-800';
      case 'DELETE': return 'bg-red-50 border-red-200 text-red-800';
      case 'READ':   return 'bg-gray-50 border-gray-200 text-gray-800';
      default:       return 'bg-purple-50 border-purple-200 text-purple-800';
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin': return <Shield className="w-4 h-4 text-red-600"  />;
      case 'staff': return <User   className="w-4 h-4 text-blue-600" />;
      default:      return <User   className="w-4 h-4 text-gray-600" />;
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-700';
      case 'staff': return 'bg-blue-100 text-blue-700';
      default:      return 'bg-gray-100 text-gray-700';
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return {
      date: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
  };

  const ENTITY_LABELS: Record<string, string> = {
    csm_response: 'New CSM Response Encoded',
  };

  const formatEntity = (entity: string) =>
    ENTITY_LABELS[entity] ??
    entity.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  const getAccessDescription = () => {
    switch (userRole) {
      case 'admin': return 'You can view all system activities from all users';
      case 'staff': return 'You can view your own activities';
      default:      return 'You can view your own activities';
    }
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
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Activity Logs</h1>
            <p className="text-gray-600 mt-1">{getAccessDescription()}</p>
          </div>
          <button
            onClick={fetchLogs}
            disabled={getAuditLogsApi.loading}
            className="flex items-center space-x-2 px-6 py-3 bg-linear-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-lg font-semibold shadow-sm hover:shadow-md transition-all duration-200 disabled:opacity-50"
          >
            <RefreshCw size={16} className={getAuditLogsApi.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {pagination && (
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Logs',    value: pagination.total      },
              { label: 'Current Page', value: pagination.page       },
              { label: 'Total Pages',  value: pagination.totalPages },
              { label: 'Logs on Page', value: logs.length           },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white rounded-lg p-4 border border-emerald-200">
                <p className="text-sm text-gray-600">{label}</p>
                <p className="text-2xl font-bold text-gray-900">{value}</p>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Filters */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
      >
        <button
          onClick={() => setShowFilters(v => !v)}
          className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Filter className="w-5 h-5 text-gray-600" />
            <span className="text-lg font-semibold text-gray-900">Filters</span>
          </div>
          {showFilters ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>

        {showFilters && (
          <div className="px-6 pb-6 border-t border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Action Type</label>
                <select
                  value={filters.action_type}
                  onChange={e => handleFilterChange('action_type', e.target.value)}
                  className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                >
                  <option value="">All Actions</option>
                  <option value="CREATE">Create</option>
                  <option value="UPDATE">Update</option>
                  <option value="DELETE">Delete</option>
                  <option value="READ">Read</option>
                  <option value="LOGIN_SUCCESS">Login</option>
                  <option value="LOGOUT">Logout</option>
                  <option value="STATUS_CHANGE">Status Change</option>
                  <option value="FILE_UPLOAD">File Upload</option>
                  <option value="FILE_DELETE">File Delete</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Entity</label>
                <input
                  type="text"
                  value={filters.entity}
                  onChange={e => handleFilterChange('entity', e.target.value)}
                  placeholder="e.g., article, category"
                  className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">From Date</label>
                <input
                  type="date"
                  value={filters.from_date}
                  onChange={e => handleFilterChange('from_date', e.target.value)}
                  className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">To Date</label>
                <input
                  type="date"
                  value={filters.to_date}
                  onChange={e => handleFilterChange('to_date', e.target.value)}
                  className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-4">
              <button
                onClick={fetchLogs}
                className="flex-1 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors font-medium"
              >
                Apply Filters
              </button>
              <button
                onClick={clearFilters}
                className="px-6 py-2 text-emerald-600 border border-emerald-600 rounded-lg hover:bg-emerald-50 transition-colors font-medium"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </motion.div>

      {/* Logs Table */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        transition={{ delay: 0.2 }}
        className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
      >
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Activity Timeline</h2>
        </div>

        {getAuditLogsApi.loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-emerald-600 mx-auto mb-4" />
              <p className="text-gray-600 text-lg">Loading activity logs...</p>
            </div>
          </div>
        ) : getAuditLogsApi.error ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <p className="text-red-600 font-medium text-lg mb-3">{getAuditLogsApi.error}</p>
            <button
              onClick={fetchLogs}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <Activity className="w-20 h-20 text-gray-300 mb-4" />
            <p className="text-gray-600 font-medium text-lg">No activity logs found</p>
            <p className="text-gray-400 mt-1">Try adjusting your filters or check back later</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {logs.map((log, index) => {
              const { date, time } = formatTimestamp(log.created_at);
              const isExpanded = expandedLog === log.log_id;
              const controlNo =
                typeof log.changes?.control_no === 'string' ? log.changes.control_no : null;

              return (
                <motion.div
                  key={log.log_id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className="p-6 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex gap-4">
                    <div className="shrink-0">
                      <div className={`p-3 rounded-xl border ${getActionColor(log.action)}`}>
                        {getActionIcon(log.action)}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <span className={`px-3 py-1 rounded-lg text-sm font-bold ${getActionColor(log.action)}`}>
                              {log.action}
                            </span>
                            <span className="text-lg font-semibold text-gray-900">
                              {formatEntity(log.entity_type ?? '')}
                            </span>
                            {log.entity_id && (
                              <span className="text-sm text-gray-500">
                                {controlNo ?? `ID: #${log.entity_id}`}
                              </span>
                            )}
                          </div>

                          {log.user && (
                            <div className="flex items-center gap-2">
                              <User className="w-4 h-4 text-gray-400" />
                              <span className="text-sm font-medium text-gray-700">{log.user.username}</span>
                              <span className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getRoleBadgeColor(log.user.role)}`}>
                                {getRoleIcon(log.user.role)}
                                {log.user.role}
                              </span>
                            </div>
                          )}

                          {log.entity_type === 'csm_response' && (
                            <p className="mt-1 text-sm text-gray-600">
                              {String(log.changes?.service ?? 'No service specified')} · {String(log.changes?.office_name ?? '')}
                            </p>
                          )}
                        </div>

                        <button
                          onClick={() => setExpandedLog(isExpanded ? null : log.log_id)}
                          className="p-2 hover:bg-gray-200 rounded-lg transition-colors shrink-0"
                        >
                          {isExpanded
                            ? <ChevronUp   className="w-5 h-5 text-gray-600" />
                            : <ChevronDown className="w-5 h-5 text-gray-600" />}
                        </button>
                      </div>

                      <div className="flex items-center gap-3 text-sm text-gray-500">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          <span>{date}</span>
                        </div>
                        <span>•</span>
                        <span>{time}</span>
                      </div>

                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="mt-4"
                        >
                          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                            <p className="text-sm font-semibold text-gray-700 mb-2">Activity Details:</p>
                            <pre className="text-xs text-gray-600 overflow-x-auto whitespace-pre-wrap font-mono">
                              {JSON.stringify(log.changes, null, 2)}
                            </pre>
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="p-6 border-t border-gray-200 bg-gray-50">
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
        )}
      </motion.div>
    </div>
  );
}