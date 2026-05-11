"use client";

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit,
  Trash2,
  Key,
  Search,
  X,
  Shield,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  useGetUsers,
  useCreateUser,
  useUpdateUser,
  useDeleteUser,
  useResetUserPassword,
} from '@/hooks';
import { usePermissions, SECTION_KEYS, type SectionKey } from '@/context/AuthContext';

const SECTION_LABELS: Record<SectionKey, string> = {
  'dashboard':          'Dashboard',
  'banners':            'Banners',
  'news':               'News',
  'disclosure-portal':  'Disclosure Portal',
  'downloadable-forms': 'Downloadable Forms',
  'publications':       'Publications',
  'chatbot':            'Chatbot',
  'categories':         'Categories',
  'activity-logs':      'Activity Logs',
  'user-management':    'User Management',
};

interface User {
  user_id: number;
  username: string;
  role: string;
  permissions: string[];
  is_active: boolean;
  last_login: string | null;
  created_at: string;
  updated_at: string;
}

interface UserFormData {
  username: string;
  password?: string;
  role: string;
  permissions: SectionKey[];
  is_active?: boolean;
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
        className="w-full flex items-center justify-between px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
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
            className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden"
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

// ─── Main component ───────────────────────────────────────────────────────────

export default function UsersSection() {
  const { canManageUsers } = usePermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'password'>('create');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const [formData, setFormData] = useState<UserFormData>({
    username: '',
    password: '',
    role: '',
    permissions: [],
    is_active: true,
  });

  const { data: usersData, loading: usersLoading, error: usersError, pagination: usersPagination, execute: executeGetUsers } = useGetUsers();
 
 useEffect(() => {
  console.log('[USERS] usersData:', usersData, 'type:', typeof usersData, 'isArray:', Array.isArray(usersData))
}, [usersData])
 
  const createUserApi = useCreateUser();
  const updateUserApi = useUpdateUser();
  const deleteUserApi = useDeleteUser();
  const resetPasswordApi = useResetUserPassword();

  const loadUsers = useCallback(async () => {
    const params: GetUsersParams = { page: currentPage, limit: 20 };
    if (searchTerm) params.search = searchTerm;
    if (selectedStatus !== 'all') params.is_active = selectedStatus === 'active';
    await executeGetUsers(params);
  }, [executeGetUsers, searchTerm, selectedStatus, currentPage]);

  useEffect(() => {
    console.log('[RENDER] users array:', users, 'canManageUsers:', canManageUsers)

    if (canManageUsers) loadUsers();
  }, [canManageUsers, loadUsers]);

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({ username: '', password: '', role: '', permissions: [], is_active: true });
    setSelectedUser(null);
    setIsModalOpen(true);
  };

  const openEditModal = (user: User) => {
    setModalMode('edit');
    setFormData({
      username: user.username,
      role: user.role,
      permissions: (user.permissions ?? []) as SectionKey[],
      is_active: user.is_active,
    });
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const openPasswordModal = (user: User) => {
    setModalMode('password');
    setFormData({ username: user.username, password: '', role: user.role, permissions: [] });
    setSelectedUser(user);
    setIsModalOpen(true);
  };

const handleSubmit = useCallback(async (e: React.FormEvent) => {
  e.preventDefault();
  if (modalMode === 'create') {
    const success = await createUserApi.execute({
      username: formData.username,
      password: formData.password!,
      role: formData.role,
      permissions: formData.permissions,
    });
    if (success) { setIsModalOpen(false); loadUsers(); }
  } else if (modalMode === 'edit') {
    const success = await updateUserApi.execute(selectedUser!.user_id, {
      username: formData.username,
      role: formData.role,
      permissions: formData.permissions,
      is_active: formData.is_active,
    });
    if (success) { setIsModalOpen(false); loadUsers(); }
  } else if (modalMode === 'password') {
    const success = await resetPasswordApi.execute(selectedUser!.user_id, formData.password!);
    if (success) setIsModalOpen(false);
  }
}, [modalMode, formData, selectedUser, createUserApi, updateUserApi, resetPasswordApi, loadUsers]);

const handleDelete = useCallback(async (userId: number) => {
  if (confirm('Are you sure you want to delete this user?')) {
    const success = await deleteUserApi.execute(userId);
    if (success) loadUsers();
  }
}, [deleteUserApi, loadUsers]);

  const isAdminRole = formData.role.trim().toLowerCase() === 'admin';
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
      <motion.div variants={fadeInUp}   initial="hidden"      // add this
  animate="visible" className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg">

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
                          <button onClick={() => openPasswordModal(user)} className="p-2 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors" title="Reset Password">
                            <Key size={15} />
                          </button>
                          <button onClick={() => openEditModal(user)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit User">
                            <Edit size={15} />
                          </button>
                          <button onClick={() => handleDelete(user.user_id)} className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete User">
                            <Trash2 size={15} />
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
            onClick={() => setIsModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-gray-800">
                  {modalMode === 'create' ? 'Create New User' : modalMode === 'edit' ? 'Edit User' : 'Reset Password'}
                </h3>
                <button onClick={() => setIsModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">

                {/* Username */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Username</label>
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    disabled={modalMode === 'password'}
                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100"
                    required
                  />
                </div>

                {/* Password */}
                {(modalMode === 'create' || modalMode === 'password') && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {modalMode === 'password' ? 'New Password' : 'Password'}
                    </label>
                    <input
                      type="password"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required minLength={6}
                    />
                    <p className="text-xs text-gray-400 mt-1">Minimum 6 characters</p>
                  </div>
                )}

                {/* Role + Restrictions */}
                {modalMode !== 'password' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Role</label>
                      <input
                        type="text"
                        placeholder="e.g. Editor, Moderator, Uploader..."
                        value={formData.role}
                        onChange={(e) => {
                          const newRole = e.target.value;
                          const newPermissions = newRole.trim().toLowerCase() === 'admin'
                            ? [...SECTION_KEYS]
                            : formData.permissions;
                          setFormData({ ...formData, role: newRole, permissions: newPermissions });
                        }}
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        Type <strong>admin</strong> to grant full access automatically.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Section Access
                        {isAdminRole && (
                          <span className="ml-2 text-xs font-normal text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                            Admin — full access
                          </span>
                        )}
                      </label>
                      <PermissionsDropdown
                        selected={formData.permissions}
                        onChange={(keys) => setFormData({ ...formData, permissions: keys })}
                        disabled={isAdminRole}
                      />
                      {!isAdminRole && formData.permissions.length === 0 && (
                        <p className="text-xs text-amber-600 mt-1">
                          No sections selected — this user won&apos;t be able to access anything.
                        </p>
                      )}
                    </div>

                    {modalMode === 'edit' && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="checkbox"
                          id="is_active"
                          checked={formData.is_active}
                          onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                          className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded"
                        />
                        <label htmlFor="is_active" className="text-sm font-medium text-gray-700">Active User</label>
                      </div>
                    )}
                  </>
                )}

                {(createUserApi.error || updateUserApi.error || resetPasswordApi.error) && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                    <p className="text-sm text-red-600">
                      {createUserApi.error || updateUserApi.error || resetPasswordApi.error}
                    </p>
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createUserApi.loading || updateUserApi.loading || resetPasswordApi.loading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-50"
                  >
                    {createUserApi.loading || updateUserApi.loading || resetPasswordApi.loading
                      ? 'Saving...'
                      : modalMode === 'create' ? 'Create User'
                      : modalMode === 'edit' ? 'Update User'
                      : 'Reset Password'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}