"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit,
  Trash2,
  Key,
  Search,
  X,
  Shield,
  ShieldCheck,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  UserPlus,
  AlertCircle,
  AlertTriangle,
  Lock,
  Building2,
  Check,
} from 'lucide-react';
import {
  useGetUsers,
  useCreateUser,
  useUpdateUser,
  useDeleteUser,
  useResetUserPassword,
  useVerifyPassword,
} from '@/hooks';
import { usePermissions, SECTION_KEYS, type SectionKey } from '@/context/AuthContext';

const SECTION_LABELS: Record<SectionKey, string> = {
  'banners':            'Banners',
  'news':               'News',
  'transparency':       'Transparency',
  'downloadable-forms': 'Downloadable Forms',
  'publications':       'Publications',
  'chatbot':            'Chatbot',
  'csm':                'Client Satisfaction',
  'categories':         'Categories',
  'activity-logs':      'Activity Logs',
  'user-management':    'User Management',
};

interface OfficeOption {
  id: string;
  name: string;
  slug: string;
}

interface User {
  user_id: number;
  username: string;
  role: string;
  permissions: string[];
  is_active: boolean;
  last_login: string | null;
  created_at: string;
  updated_at: string;
  office: string | null; // office slug
}

interface UserFormData {
  username: string;
  password?: string;
  role: string;
  permissions: SectionKey[];
  is_active?: boolean;
  office: string; // office slug, '' = not chosen yet
}

interface GetUsersParams {
  page: number;
  limit: number;
  search?: string;
  role?: string;
  is_active?: boolean;
}

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

// ─── Permissions dropdown ─────────────────────────────────────────────────────

function PermissionsDropdown({
  selected,
  onChange,
  disabled = false,
}: {
  selected: SectionKey[];
  onChange: (keys: SectionKey[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const toggle = (key: SectionKey) => {
    onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  };

  const allSelected = selected.length === SECTION_KEYS.length;
  const toggleAll = () => onChange(allSelected ? [] : [...SECTION_KEYS]);

  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed"
      >
        <span>
          {selected.length === 0
            ? 'No sections selected'
            : selected.length === SECTION_KEYS.length
            ? 'All sections'
            : `${selected.length} section${selected.length > 1 ? 's' : ''} selected`}
        </span>
        {open ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute z-50 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden"
          >
            <label className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 cursor-pointer border-b border-gray-100">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded"
              />
              <span className="text-sm font-semibold text-gray-700">Select All</span>
            </label>
            <div className="max-h-52 overflow-y-auto">
              {SECTION_KEYS.map((key) => (
                <label key={key} className="flex items-center gap-3 px-4 py-2 hover:bg-emerald-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selected.includes(key)}
                    onChange={() => toggle(key)}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded"
                  />
                  <span className="text-sm text-gray-700">{SECTION_LABELS[key]}</span>
                </label>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Office select dropdown ─────────────────────────────────────────────────

function OfficeSelect({
  offices, value, onChange, loading, invalid = false,
}: {
  offices: OfficeOption[];
  value: string;
  onChange: (slug: string) => void;
  loading: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = offices.find((o) => o.slug === value) ?? null;

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? offices.filter((o) => o.name.toLowerCase().includes(q)) : offices;
  }, [offices, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); setQuery(''); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (slug: string) => {
    onChange(slug);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 bg-white border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors ${
          invalid ? 'border-red-400' : 'border-gray-300'
        }`}
      >
        <span className={`truncate ${selected ? 'text-gray-800' : 'text-gray-400'}`}>
          {loading ? 'Loading offices...' : selected ? selected.name : 'Select an office...'}
        </span>
        {open ? <ChevronUp size={16} className="text-gray-400 shrink-0" /> : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute z-50 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden"
          >
            <div className="relative border-b border-gray-100">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search offices..."
                aria-label="Search offices"
                className="w-full pl-9 pr-4 py-2.5 text-sm text-gray-700 focus:outline-none"
              />
            </div>
            <ul role="listbox" className="max-h-52 overflow-y-auto py-1">
              {results.length === 0 ? (
                <li className="px-4 py-3 text-sm text-gray-400">No offices match</li>
              ) : (
                results.map((o) => (
                  <li
                    key={o.id}
                    role="option"
                    aria-selected={o.slug === value}
                    onMouseDown={(e) => { e.preventDefault(); choose(o.slug); }}
                    className={`flex items-center justify-between gap-2 px-4 py-2 text-sm cursor-pointer ${
                      o.slug === value ? 'bg-emerald-50 text-emerald-700' : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <span className="truncate">{o.name}</span>
                    {o.slug === value && <Check size={14} className="shrink-0 text-emerald-600" />}
                  </li>
                ))
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function UsersSection() {
  const { canManageUsers } = usePermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'password'>('create');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Action authorization: re-confirm the acting admin's password before
  // create / edit / delete mutations on user_accounts go through.
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [pendingAction, setPendingAction] = useState<{ label: string; run: () => Promise<void> } | null>(null);

  const [offices, setOffices] = useState<OfficeOption[]>([]);
  const [officesLoading, setOfficesLoading] = useState(true);
  const [officeError, setOfficeError] = useState(false);

  // Shown when the admin types or pastes a capital letter into the username.
  const [usernameCapsWarning, setUsernameCapsWarning] = useState(false);

  const [formData, setFormData] = useState<UserFormData>({
    username: '',
    password: '',
    role: '',
    permissions: [],
    office: '',
    is_active: true,
  });

  const { data: usersData, loading: usersLoading, error: usersError, pagination: usersPagination, execute: executeGetUsers } = useGetUsers();

  const createUserApi = useCreateUser();
  const updateUserApi = useUpdateUser();
  const deleteUserApi = useDeleteUser();
  const resetPasswordApi = useResetUserPassword();
  const verifyPasswordApi = useVerifyPassword();

  const loadUsers = useCallback(async () => {
    const params: GetUsersParams = { page: currentPage, limit: 20 };
    if (searchTerm) params.search = searchTerm;
    if (selectedStatus !== 'all') params.is_active = selectedStatus === 'active';
    await executeGetUsers(params);
  }, [executeGetUsers, searchTerm, selectedStatus, currentPage]);

  useEffect(() => {
    if (canManageUsers) loadUsers();
  }, [canManageUsers, loadUsers]);

  useEffect(() => {
    fetch('/api/offices')
      .then((r) => r.json())
      .then((res) =>
        setOffices(
          ((res.data ?? []) as OfficeOption[]).sort((a, b) => a.name.localeCompare(b.name))
        )
      )
      .catch(() => setOffices([]))
      .finally(() => setOfficesLoading(false));
  }, []);

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({ username: '', password: '', role: '', permissions: [], office: '', is_active: true });
    setOfficeError(false);
    setUsernameCapsWarning(false);
    setSelectedUser(null);
    setIsModalOpen(true);
  };

  const openEditModal = (user: User) => {
    setModalMode('edit');
    setFormData({
      // Lowercased so older mixed-case accounts are corrected when saved.
      username: user.username.toLowerCase(),
      role: user.role,
      permissions: (user.permissions ?? []) as SectionKey[],
      office: user.office ?? '',
      is_active: user.is_active,
    });
    setOfficeError(false);
    setUsernameCapsWarning(false);
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const openPasswordModal = (user: User) => {
    setModalMode('password');
    setFormData({ username: user.username, password: '', role: user.role, permissions: [], office: user.office ?? '' });
    setUsernameCapsWarning(false);
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setIsAuthModalOpen(false);
    setPendingAction(null);
    setAuthPassword('');
  }, []);

  // Converts any capitals to lowercase and flags that it happened.
  const handleUsernameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setUsernameCapsWarning(/[A-Z]/.test(raw));
    setFormData((prev) => ({ ...prev, username: raw.toLowerCase() }));
  };

  const officeName = (slug: string | null) =>
    slug ? offices.find((o) => o.slug === slug)?.name ?? slug : null;

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (modalMode === 'password') {
      setPendingAction({
        label: `reset ${selectedUser?.username ?? "this user's"} password`,
        run: async () => {
          const success = await resetPasswordApi.execute(selectedUser!.user_id, formData.password!);
          if (success) setIsModalOpen(false);
        },
      });
      setAuthPassword('');
      setIsAuthModalOpen(true);
      return;
    }

    if (!formData.office) {
      setOfficeError(true);
      return;
    }
    setOfficeError(false);

    // Safety net: always send a trimmed, lowercase username.
    const normalizedUsername = formData.username.trim().toLowerCase();

    if (modalMode === 'create') {
      setPendingAction({
        label: 'create this user',
        run: async () => {
          const success = await createUserApi.execute({
            username: normalizedUsername,
            password: formData.password!,
            role: formData.role,
            permissions: formData.permissions,
            office: formData.office,
          });
          if (success) { setIsModalOpen(false); loadUsers(); }
        },
      });
    } else if (modalMode === 'edit') {
      setPendingAction({
        label: `update ${selectedUser?.username ?? 'this user'}`,
        run: async () => {
          const success = await updateUserApi.execute(selectedUser!.user_id, {
            username: normalizedUsername,
            role: formData.role,
            permissions: formData.permissions,
            office: formData.office,
            is_active: formData.is_active,
          });
          if (success) { setIsModalOpen(false); loadUsers(); }
        },
      });
    }
    setAuthPassword('');
    setIsAuthModalOpen(true);
  }, [modalMode, formData, selectedUser, createUserApi, updateUserApi, resetPasswordApi, loadUsers]);

  const handleDelete = useCallback((userId: number, username: string) => {
    setPendingAction({
      label: `delete ${username}`,
      run: async () => {
        const success = await deleteUserApi.execute(userId);
        if (success) {
          setIsModalOpen(false);
          loadUsers();
        }
      },
    });
    setAuthPassword('');
    setIsAuthModalOpen(true);
  }, [deleteUserApi, loadUsers]);

  const handleConfirmAuth = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAction) return;

    const verified = await verifyPasswordApi.execute(authPassword);
    if (!verified) return; // error surfaced in the auth modal

    const action = pendingAction;
    setIsAuthModalOpen(false);
    setAuthPassword('');
    setPendingAction(null);
    await action.run();
  }, [pendingAction, authPassword, verifyPasswordApi]);

  const isAdminRole = formData.role === 'admin';
  const users: User[] = Array.isArray(usersData) ? usersData : [];

  if (!canManageUsers) {
    return (
      <div className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg">
        <div className="text-center py-12">
          <Shield className="mx-auto text-gray-300 mb-4" size={64} />
          <h3 className="text-xl font-semibold text-gray-800 mb-2">Access Denied</h3>
          <p className="text-gray-600">You don&apos;t have permission to access user management.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">User Management</h2>
            <p className="text-gray-500 text-sm mt-1">Manage system users and their section access</p>
          </div>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-sm transition-all shadow-md"
          >
            <Plus size={18} /> Add User
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            value={selectedStatus}
            onChange={(e) => { setSelectedStatus(e.target.value as typeof selectedStatus); setCurrentPage(1); }}
            className="px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {/* Table */}
        {usersLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-emerald-500 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">Loading users...</p>
          </div>
        ) : usersError ? (
          <div className="text-center py-12">
            <p className="text-red-500 text-sm">{usersError}</p>
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500 text-sm">No users found.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-gray-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Office</th>
                    <th className="px-4 py-3">Section Access</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {users.map((user) => (
                    <motion.tr key={user.user_id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-gray-800">{user.username}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          user.role === 'admin'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {user.role === 'admin' && <Shield size={11} />}
                          {user.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {user.office ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 size={12} className="shrink-0 text-gray-400" />
                            <span className="truncate max-w-[220px]" title={officeName(user.office) ?? undefined}>
                              {officeName(user.office)}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                            <AlertTriangle size={12} /> Not assigned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {user.role === 'admin' ? (
                          <span className="italic text-gray-400">All sections</span>
                        ) : (user.permissions ?? []).length === 0 ? (
                          <span className="italic text-gray-400">None</span>
                        ) : (user.permissions ?? []).length === SECTION_KEYS.length ? (
                          'All sections'
                        ) : (
                          <span
                            title={(user.permissions ?? []).map((p) => SECTION_LABELS[p as SectionKey] ?? p).join(', ')}
                            className="cursor-help underline decoration-dotted"
                          >
                            {(user.permissions ?? []).length} section{(user.permissions ?? []).length > 1 ? 's' : ''}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {user.is_active ? (
                          <span className="inline-flex items-center gap-1 text-xs text-green-700 font-medium">
                            <CheckCircle size={13} /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-red-500 font-medium">
                            <XCircle size={13} /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {user.last_login
                          ? new Date(user.last_login).toLocaleDateString()
                          : <span className="italic text-gray-400">Never</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEditModal(user)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit User">
                            <Edit size={15} />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {usersPagination && usersPagination.totalPages > 1 && (
              <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-200">
                <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={!usersPagination.hasPrevious || usersLoading} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">Previous</button>
                <span className="text-sm text-gray-600">Page <strong>{usersPagination.page}</strong> of <strong>{usersPagination.totalPages}</strong> <span className="text-gray-400">({usersPagination.total} users)</span></span>
                <button onClick={() => setCurrentPage((p) => Math.min(usersPagination.totalPages, p + 1))} disabled={!usersPagination.hasNext || usersLoading} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">Next</button>
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={closeModal}
          >
            <div className="flex flex-col items-center w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`bg-white rounded-t-2xl w-full shadow-2xl max-h-[90vh] flex flex-col overflow-hidden ${isAuthModalOpen ? '' : 'rounded-b-2xl'}`}
            >
              {/* Header */}
              <div className="flex items-center gap-3 px-6 py-5 border-b border-gray-100">
                <div className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${
                  modalMode === 'password' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                }`}>
                  {modalMode === 'create' && <UserPlus size={20} />}
                  {modalMode === 'edit' && <Edit size={18} />}
                  {modalMode === 'password' && <Key size={18} />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-bold text-gray-800 leading-tight">
                    {modalMode === 'create' ? 'Create New User' : modalMode === 'edit' ? 'Edit User' : 'Reset Password'}
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5 truncate">
                    {modalMode === 'create' && 'Add a new user and set their section access'}
                    {modalMode === 'edit' && (selectedUser ? `Editing ${selectedUser.username}` : 'Update account details')}
                    {modalMode === 'password' && (selectedUser ? `Set a new password for ${selectedUser.username}` : 'Set a new password')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="p-2 -mr-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors shrink-0"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Body */}
              <form id="user-form" onSubmit={handleSubmit} className="px-6 py-5 space-y-6 overflow-y-auto">

                {/* Account section */}
                <div className="space-y-4">
                  {modalMode !== 'password' && (
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Account</p>
                  )}

                  {/* Username */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Username {modalMode !== 'password' && <span className="text-red-400">*</span>}
                    </label>
                    <input
                      type="text"
                      value={formData.username}
                      onChange={handleUsernameChange}
                      disabled={modalMode === 'password'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-describedby={usernameCapsWarning ? 'username-caps-hint' : undefined}
                      className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors disabled:bg-gray-50 disabled:text-gray-500"
                      required
                    />
                    {usernameCapsWarning && (
                      <p
                        id="username-caps-hint"
                        role="status"
                        className="flex items-center gap-1.5 text-xs text-amber-600 mt-1.5"
                      >
                        <AlertTriangle size={12} className="shrink-0" />
                        Capital letters are not allowed. Your input was changed to lowercase.
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  {(modalMode === 'create' || modalMode === 'password') && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        {modalMode === 'password' ? 'New Password' : 'Password'} <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                        required minLength={6}
                      />
                      <p className="text-xs text-gray-400 mt-1.5">Minimum 6 characters</p>
                    </div>
                  )}
                </div>

                {/* Access & permissions section */}
                {modalMode !== 'password' && (
                  <div className="space-y-4 pt-1 border-t border-gray-100">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 pt-4">Access &amp; Permissions</p>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Role <span className="text-red-400">*</span>
                      </label>
                      <select
                        value={formData.role}
                        onChange={(e) => {
                          const newRole = e.target.value;
                          const newPermissions = newRole === 'admin'
                            ? [...SECTION_KEYS]
                            : formData.permissions;
                          setFormData({ ...formData, role: newRole, permissions: newPermissions });
                        }}
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                        required
                      >
                        <option value="" disabled>Select a role...</option>
                        <option value="admin">Admin</option>
                        <option value="staff">Staff</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Office <span className="text-red-400">*</span>
                      </label>
                      <OfficeSelect
                        offices={offices}
                        value={formData.office}
                        loading={officesLoading}
                        invalid={officeError}
                        onChange={(slug) => { setFormData({ ...formData, office: slug }); setOfficeError(false); }}
                      />
                      {officeError && (
                        <p className="flex items-center gap-1.5 text-xs text-red-600 mt-1.5">
                          <AlertCircle size={12} className="shrink-0" />
                          Select the office this user belongs to.
                        </p>
                      )}
                      {modalMode === 'edit' && !selectedUser?.office && !officeError && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-600 mt-1.5">
                          <AlertTriangle size={12} className="shrink-0" />
                          No office assigned yet. This user can&apos;t use Client Satisfaction until you set one.
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-sm font-medium text-gray-700">Section Access</label>
                        {isAdminRole && (
                          <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                            Admin — full access
                          </span>
                        )}
                      </div>
                      <PermissionsDropdown
                        selected={formData.permissions}
                        onChange={(keys) => setFormData({ ...formData, permissions: keys })}
                        disabled={isAdminRole}
                      />
                      {!isAdminRole && formData.permissions.length === 0 && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-600 mt-1.5">
                          <AlertTriangle size={12} className="shrink-0" />
                          No sections selected — this user won&apos;t be able to access anything.
                        </p>
                      )}
                    </div>

                    {modalMode === 'edit' && (
                      <label htmlFor="is_active" className="flex items-center justify-between gap-3 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl cursor-pointer">
                        <span className="text-sm font-medium text-gray-700">Active User</span>
                        <input
                          type="checkbox"
                          id="is_active"
                          checked={formData.is_active}
                          onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                          className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded"
                        />
                      </label>
                    )}
                  </div>
                )}

                {(createUserApi.error || updateUserApi.error || resetPasswordApi.error || deleteUserApi.error) && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
                    <p className="text-sm text-red-600">
                      {createUserApi.error || updateUserApi.error || resetPasswordApi.error || deleteUserApi.error}
                    </p>
                  </div>
                )}
              </form>

              {/* Footer */}
              <div className="flex items-center gap-3 px-6 py-4 border-t border-gray-100 bg-white shrink-0">
                {modalMode === 'edit' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openPasswordModal(selectedUser!)}
                      className="p-2.5 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors"
                      title="Reset Password"
                    >
                      <Key size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(selectedUser!.user_id, selectedUser!.username)}
                      disabled={deleteUserApi.loading}
                      className="p-2.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Delete User"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
                <div className="flex-1" />
                <button type="button" onClick={closeModal} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors">
                  Cancel
                </button>
                <button
                  type="submit"
                  form="user-form"
                  disabled={createUserApi.loading || updateUserApi.loading || resetPasswordApi.loading}
                  className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {createUserApi.loading || updateUserApi.loading || resetPasswordApi.loading
                    ? 'Saving...'
                    : modalMode === 'create' ? 'Create User'
                    : modalMode === 'edit' ? 'Update User'
                    : 'Reset Password'}
                </button>
              </div>
            </motion.div>

            {/* Password re-authorization pill — expands directly beneath the modal */}
            <AnimatePresence>
              {isAuthModalOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0, marginTop: 0, borderRadius: 999 }}
                  animate={{ opacity: 1, height: 'auto', marginTop: 12, borderRadius: 24 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0, borderRadius: 999 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="bg-white w-full shadow-2xl overflow-hidden"
                >
                  <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100">
                    <div className="flex items-center justify-center w-9 h-9 rounded-xl shrink-0 bg-emerald-50 text-emerald-600">
                      <ShieldCheck size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-gray-800 leading-tight">Password Re-verification</h4>
                      <p className="text-xs text-gray-400 mt-0.5 truncate">
                        Enter your password to {pendingAction?.label ?? 'continue'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setIsAuthModalOpen(false); setPendingAction(null); setAuthPassword(''); }}
                      className="p-1.5 -mr-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors shrink-0"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <form id="auth-form" onSubmit={handleConfirmAuth} className="px-6 py-4 space-y-3">
                    <div className="relative">
                      <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="password"
                        autoFocus
                        placeholder="Your password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                        required
                      />
                    </div>

                    {verifyPasswordApi.error && (
                      <div className="flex items-start gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg">
                        <AlertCircle size={15} className="text-red-500 shrink-0 mt-0.5" />
                        <p className="text-sm text-red-600">{verifyPasswordApi.error}</p>
                      </div>
                    )}
                  </form>

                  <div className="flex gap-3 px-6 py-4 border-t border-gray-100 bg-white shrink-0">
                    <button
                      type="button"
                      onClick={() => { setIsAuthModalOpen(false); setPendingAction(null); setAuthPassword(''); }}
                      className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      form="auth-form"
                      disabled={verifyPasswordApi.loading || !authPassword}
                      className="flex-1 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {verifyPasswordApi.loading ? 'Verifying...' : 'Confirm'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}