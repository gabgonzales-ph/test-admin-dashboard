"use client";

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  FileText, Newspaper, Image as ImageIcon, TrendingUp, LucideIcon,
  Users, Activity, Eye, Edit, Trash2, Plus, FolderTree, Upload,
  MessageCircle,
  Book,
  PenLine,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  useGetArticlesManage, useGetBannersManage, useGetAuditLogs,
  useGetUsers, useGetCategories, useGetTransparencyDocuments,
} from "@/hooks";

type StatCardData = {
  icon: LucideIcon;
  title: string;
  value: string;
  subtitle: string;
  colorName: "green" | "blue" | "purple" | "amber" | "indigo";
  trend?: string;
  loading: boolean;
};

interface AuditLog {
  log_id: number;
  user_id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  changes: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
  user?: { username: string };
}

interface DashboardStats {
  total_users: number;
  total_articles: number;
  total_categories: number;
  total_transparency_documents: number;
  active_banners: number;
}

interface DashboardOverviewProps {
  setActiveSection: (section: string) => void;
  openCsmEntry: () => void;
}

const colorMap = {
  green:  { bg: "bg-green-100",  text: "text-green-600"  },
  blue:   { bg: "bg-blue-100",   text: "text-blue-600"   },
  purple: { bg: "bg-purple-100", text: "text-purple-600" },
  amber:  { bg: "bg-amber-100",  text: "text-amber-600"  },
  indigo: { bg: "bg-indigo-100", text: "text-indigo-600" },
};

export default function DashboardOverview({ setActiveSection, openCsmEntry }: DashboardOverviewProps) {
  const { user, hasPermission, isAdmin } = useAuth();

  const canManageNews        = hasPermission('news');
  const canManageBanners     = hasPermission('banners');
  const canManageCategories  = hasPermission('categories');
  const canManageTransparency = hasPermission('transparency');
  const canManageUsers       = isAdmin();
  const canManageChat        = hasPermission('chatbot');
  const canManagePublisher = hasPermission('publications');
  const canManageTransparencyPortal = hasPermission('transparency');
  const canManageForms       = hasPermission('downloadable-forms');
  const canManageCsm         = hasPermission('csm');

  const [auditLogs,      setAuditLogs]      = useState<AuditLog[]>([]);
  const [currentPage,    setCurrentPage]    = useState(1);
  const [totalPages,     setTotalPages]     = useState(1);
  const [dashboardStats, setDashboardStats] = useState<Partial<DashboardStats>>({});
  const [isLoadingStats, setIsLoadingStats] = useState(true);

  const getArticlesApi   = useGetArticlesManage();
  const getBannersApi    = useGetBannersManage();
  const getAuditLogsApi  = useGetAuditLogs();
  const getUsersApi      = useGetUsers();
  const getCategoriesApi = useGetCategories();
  const getTransparencyApi = useGetTransparencyDocuments();

  const fetchDashboardData = useCallback(async () => {
    if (currentPage === 1) setIsLoadingStats(true);

    const [articlesResponse, bannersResponse, auditResponse] = await Promise.all([
      currentPage === 1 && canManageNews    ? getArticlesApi.execute({ status: 'published' }) : Promise.resolve(null),
      currentPage === 1 && canManageBanners ? getBannersApi.execute({ active: true })         : Promise.resolve(null),
      getAuditLogsApi.execute({ limit: 3, page: currentPage }),
    ]);

    if (articlesResponse && bannersResponse) {
      setDashboardStats(prev => ({
        ...prev,
        total_articles: articlesResponse?.pagination?.total || 0,
        active_banners: bannersResponse?.pagination?.total  || 0,
      }));
    }

    if (auditResponse?.data) {
      const logs = Array.isArray(auditResponse.data) ? (auditResponse.data as AuditLog[]) : [];
      setAuditLogs(logs);
      setTotalPages(Math.min(auditResponse.pagination?.totalPages || 1, 3));
    }

    if (currentPage === 1) {
      if (canManageUsers) {
        const [usersResponse, categoriesResponse, transparencyResponse] = await Promise.all([
          getUsersApi.execute(),
          getCategoriesApi.execute(),
          getTransparencyApi.execute({ status: 'active' }),
        ]);
        setDashboardStats(prev => ({
          ...prev,
          total_users:                usersResponse?.pagination?.total     || 0,
          total_categories:           categoriesResponse?.pagination?.total || 0,
          total_transparency_documents: transparencyResponse?.pagination?.total || 0,
        }));
      } else if (canManageTransparency) {
        const transparencyResponse = await getTransparencyApi.execute();
        setDashboardStats(prev => ({
          ...prev,
          total_transparency_documents: transparencyResponse?.pagination?.total || 0,
        }));
      }
      setIsLoadingStats(false);
    }
  }, [currentPage, canManageUsers, canManageTransparency, canManageNews, canManageBanners]);

  useEffect(() => { fetchDashboardData(); }, [fetchDashboardData]);

  const fadeInUp = {
    hidden:  { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0  },
  };

  const getStatsCards = (): StatCardData[] => {
    const cards: StatCardData[] = [];

    if (canManageTransparency) {
      cards.push({
        icon:      FileText,
        title:     canManageUsers ? "Active Documents" : "My Documents",
        value:     dashboardStats.total_transparency_documents?.toString() || "0",
        subtitle:  canManageUsers ? "Active transparency documents" : "Your uploaded documents",
        colorName: "green",
        loading:   isLoadingStats,
      });
    }

    if (canManageNews) {
      cards.push({
        icon:      Newspaper,
        title:     "Published Articles",
        value:     dashboardStats.total_articles?.toString() || "0",
        subtitle:  "Total articles",
        colorName: "blue",
        loading:   isLoadingStats,
      });
    }

    if (canManageBanners) {
      cards.push({
        icon:      ImageIcon,
        title:     "Active Banners",
        value:     dashboardStats.active_banners?.toString() || "0",
        subtitle:  "On homepage carousel",
        colorName: "purple",
        loading:   isLoadingStats,
      });
    }

    if (canManageUsers) {
      cards.push(
        {
          icon:      Users,
          title:     "Total Users",
          value:     dashboardStats.total_users?.toString() || "0",
          subtitle:  "System users",
          colorName: "amber",
          loading:   isLoadingStats,
        },
        {
          icon:      FolderTree,
          title:     "Categories",
          value:     dashboardStats.total_categories?.toString() || "0",
          subtitle:  "Content categories",
          colorName: "indigo",
          loading:   isLoadingStats,
        }
      );
    }

    return cards;
  };

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'CREATE':        return <Plus     className="w-4 h-4 text-green-600"  />;
      case 'UPDATE':        return <Edit     className="w-4 h-4 text-blue-600"   />;
      case 'DELETE':        return <Trash2   className="w-4 h-4 text-red-600"    />;
      case 'READ':          return <Eye      className="w-4 h-4 text-gray-600"   />;
      case 'FILE_UPLOAD':   return <Upload   className="w-4 h-4 text-amber-600"  />;
      case 'LOGIN_SUCCESS': return <Activity className="w-4 h-4 text-indigo-600" />;
      default:              return <Activity className="w-4 h-4 text-gray-600"   />;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'CREATE':        return 'bg-green-100 text-green-800';
      case 'UPDATE':        return 'bg-blue-100 text-blue-800';
      case 'DELETE':        return 'bg-red-100 text-red-800';
      case 'READ':          return 'bg-gray-100 text-gray-800';
      case 'FILE_UPLOAD':   return 'bg-amber-100 text-amber-800';
      case 'LOGIN_SUCCESS': return 'bg-indigo-100 text-indigo-800';
      default:              return 'bg-gray-100 text-gray-800';
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const normalized =
      timestamp.endsWith('Z') || timestamp.includes('+')
        ? timestamp
        : timestamp + 'Z';

    const date     = new Date(normalized);
    const now      = new Date();
    const diffMs   = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1)  return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;

    const diffHours = Math.floor(diffMs / 3600000);
    if (diffHours < 24) return `${diffHours}h ago`;

    const diffDays = Math.floor(diffMs / 86400000);
    if (diffDays < 7)  return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
  };

  const formatEntityType = (entityType: string) =>
    entityType === 'csm_response'
      ? 'CSM Written Entry'
      : entityType?.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || '';

  const statsCards = getStatsCards();

  return (
    <div className="space-y-6">
      <motion.div
        variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-linear-to-r from-green-600 to-emerald-600 rounded-2xl p-6 shadow-lg text-white"
      >
        <h1 className="text-3xl font-bold mb-2">Welcome back! 👋</h1>
        <p className="text-blue-100">
          {canManageUsers
            ? "You have full access to all system features."
            : canManageNews
            ? "You can create, edit, and publish content."
            : "You can create and manage your content submissions."}
        </p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-6">
        {statsCards.map((card, index) => (
          <motion.div
            key={card.title}
            variants={fadeInUp} initial="hidden" animate="visible"
            transition={{ delay: index * 0.05 }}
            className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 hover:shadow-md hover:scale-[1.02] transition-all duration-200"
          >
            <div className="flex items-start justify-between mb-4">
              <div className={`p-3 ${colorMap[card.colorName].bg} rounded-lg`}>
                <card.icon className={`${colorMap[card.colorName].text} w-6 h-6`} />
              </div>
              <span className="text-3xl font-bold text-gray-900">
                {card.loading ? '...' : card.value}
              </span>
            </div>
            <h3 className="text-gray-900 font-semibold text-base mb-1">{card.title}</h3>
            <p className="text-gray-500 text-sm">{card.subtitle}</p>
            {card.trend && (
              <div className="flex items-center gap-1 mt-3">
                <TrendingUp className="w-3 h-3 text-green-600" />
                <span className="text-xs text-green-600 font-medium">{card.trend}</span>
              </div>
            )}
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.3 }}
          className="lg:col-span-2 bg-white rounded-xl p-6 shadow-sm border border-gray-200 flex flex-col"
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Activity className="text-green-600 w-5 h-5" />
              Recent Activity
            </h3>
            <button
              onClick={() => setActiveSection("activity-logs")}
              className="text-sm text-green-600 hover:text-green-700 font-medium"
            >
              View All
            </button>
          </div>

          {getAuditLogsApi.loading ? (
            <div className="grow flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="grow text-center py-8 text-gray-500 flex flex-col items-center justify-center">
              <Activity className="w-12 h-12 text-gray-300 mx-auto mb-2" />
              <p>No recent activity</p>
            </div>
          ) : (
            <div className="grow flex flex-col justify-between">
              <div className="space-y-3">
                {auditLogs.map((log, index) => (
                  <div
                    key={`${log.log_id}-${index}`}
                    className="flex items-start gap-3 p-3 hover:bg-gray-50 rounded-lg transition-colors"
                  >
                    <div className="shrink-0 mt-1">{getActionIcon(log.action)}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getActionColor(log.action)}`}>
                          {log.action}
                        </span>
                        <span className="text-sm font-medium text-gray-900">
                          {formatEntityType(log.entity_type)}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600">
                        by <span className="font-medium">{log.user?.username || 'System'}</span>
                        {log.entity_id && ` • ID: ${log.entity_id}`}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">{formatTimestamp(log.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-200">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1 || getAuditLogsApi.loading}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-gray-700">Page {currentPage} of {totalPages}</span>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage >= totalPages || getAuditLogsApi.loading}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.div>

        <motion.div
          variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.4 }}
          className="bg-white rounded-xl p-6 shadow-sm border border-gray-200"
        >
          <h3 className="text-xl font-bold text-gray-900 mb-6">Quick Actions</h3>
          <div className="space-y-3">
            {canManageTransparency && (
              <button
                onClick={() => setActiveSection("transparency")}
                className="w-full p-4 bg-linear-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-lg font-semibold transition-all duration-200 shadow-sm hover:shadow-md flex items-center justify-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Add Transparency Document
              </button>
            )}

            {canManageNews && (
              <button
                onClick={() => setActiveSection("news")}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <Newspaper className="w-5 h-5" />
                {hasPermission('news') && canManageUsers ? 'Publish News Article' : 'Create News Draft'}
              </button>
            )}

            {canManageBanners && (
              <button
                onClick={() => setActiveSection("banners")}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <ImageIcon className="w-5 h-5" />
                Add New Banner
              </button>
            )}

            {canManageCategories && (
              <button
                onClick={() => setActiveSection("categories")}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <FolderTree className="w-5 h-5" />
                Manage Categories
              </button>
            )}

            {canManageChat && (
              <button
                onClick={() => setActiveSection("chatbot")}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-5 h-5" />
                Manage Chat
              </button>
            )}


            {canManageForms && (
              <button
                onClick={() => setActiveSection("downloadable-forms")}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <FileText className="w-5 h-5" />
                Manage Downloadable Forms
              </button>
            )}

            {canManagePublisher&& (
              <button
                onClick={() => setActiveSection("publications")}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <Book className="w-5 h-5" />
                Manage Publications
              </button>
            )}

            {canManageCsm && (
              <button
                onClick={openCsmEntry}
                className="w-full p-4 bg-white border-2 border-green-500 hover:bg-green-50 text-green-600 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2"
              >
                <PenLine className="w-5 h-5" />
                Encode On-site CSM Responses
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}