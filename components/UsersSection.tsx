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
  User as UserIcon,
  Shield,
  Upload,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import {
  useGetUsers,
  useCreateUser,
  useUpdateUser,
  useDeleteUser,
  useResetUserPassword,
} from '@/hooks';
import { usePermissions } from '@/context/AuthContext';

type UserRole = 'admin' | 'publisher' | 'uploader';

interface User {
  user_id: number;
  username: string;
  role: UserRole;
  is_active: boolean;
  last_login: string | null;
  created_at: string;
  updated_at: string;
}

interface UserFormData {
  username: string;
  password?: string;
  role: UserRole;
  is_active?: boolean;
}

interface GetUsersParams {
  page: number;
  limit: number;
  search?: string;
  role?: UserRole;
  is_active?: boolean;
}

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

export default function UsersSection() {
  const { canManageUsers } = usePermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState<'all' | UserRole>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'password'>('create');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  
  const [formData, setFormData] = useState<UserFormData>({
    username: '',
    password: '',
    role: 'uploader',
    is_active: true,
  });

  const { 
    data: usersData, 
    loading: usersLoading, 
    error: usersError, 
    execute: executeGetUsers 
  } = useGetUsers();
  
  const createUserApi = useCreateUser();
  const updateUserApi = useUpdateUser();
  const deleteUserApi = useDeleteUser();
  const resetPasswordApi = useResetUserPassword();

  const loadUsers = useCallback(async () => {
    const params: GetUsersParams = { page: currentPage, limit: 20 };
    
    if (searchTerm) params.search = searchTerm;
    if (selectedRole !== 'all') params.role = selectedRole;
    if (selectedStatus !== 'all') params.is_active = selectedStatus === 'active';

    await executeGetUsers(params);
  }, [executeGetUsers, searchTerm, selectedRole, selectedStatus, currentPage]);

  useEffect(() => {
    if (canManageUsers) {
      loadUsers();
    }
  }, [canManageUsers, loadUsers]);

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({
      username: '',
      password: '',
      role: 'uploader',
      is_active: true,
    });
    setSelectedUser(null);
    setIsModalOpen(true);
  };

  const openEditModal = (user: User) => {
    setModalMode('edit');
    setFormData({
      username: user.username,
      role: user.role,
      is_active: user.is_active,
    });
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const openPasswordModal = (user: User) => {
    setModalMode('password');
    setFormData({
      username: user.username,
      password: '',
      role: user.role,
    });
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (modalMode === 'create') {
      const success = await createUserApi.execute({
        username: formData.username,
        password: formData.password!,
        role: formData.role,
      });

      if (success) {
        setIsModalOpen(false);
        loadUsers();
      }
    } else if (modalMode === 'edit') {
      const success = await updateUserApi.execute(selectedUser!.user_id, {
        username: formData.username,
        role: formData.role,
        is_active: formData.is_active,
      });

      if (success) {
        setIsModalOpen(false);
        loadUsers();
      }
    } else if (modalMode === 'password') {
      const success = await resetPasswordApi.execute(
        selectedUser!.user_id,
        formData.password!
      );

      if (success) {
        setIsModalOpen(false);
      }
    }
  };

  const handleDelete = async (userId: number) => {
    if (confirm('Are you sure you want to delete this user?')) {
      const success = await deleteUserApi.execute(userId);
      if (success) {
        loadUsers();
      }
    }
  };

  const getRoleIcon = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return <Shield size={16} className="text-red-600" />;
      case 'publisher':
        return <Edit size={16} className="text-blue-600" />;
      case 'uploader':
        return <Upload size={16} className="text-green-600" />;
    }
  };

  const getRoleBadgeColor = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'publisher':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'uploader':
        return 'bg-green-100 text-green-700 border-green-200';
    }
  };

  if (!canManageUsers) {
    return (
      <div className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg">
        <div className="text-center py-12">
          <Shield className="mx-auto text-gray-300 mb-4" size={64} />
          <h3 className="text-xl font-semibold text-gray-800 mb-2">Access Denied</h3>
          <p className="text-gray-600">
            You don&apos;t have permission to access user management.
          </p>
        </div>
      </div>
    );
  }

  const users: User[] = Array.isArray(usersData)
    ? usersData
    : (usersData as { data?: User[] })?.data ?? []
  
  return (
    <div className="space-y-6">
      {/* Header Section */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">User Management</h2>
            <p className="text-gray-600">Manage system users and their permissions</p>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={openCreateModal}
            className="flex items-center space-x-2 px-6 py-2 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200"
          >
            <Plus size={16} />
            <span>Add User</span>
          </motion.button>
        </div>
      </motion.div>

      {/* Search and Filters */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-4 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1 relative">
            <Search
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
              size={20}
            />
            <input
              type="text"
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => { 
                setSearchTerm(e.target.value); 
                setCurrentPage(1); 
              }}
              className="w-full pl-10 pr-4 py-3 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all duration-200"
            />
          </div>
          <select
            value={selectedRole}
            onChange={(e) => { 
              setSelectedRole(e.target.value as 'all' | UserRole); 
              setCurrentPage(1); 
            }}
            className="px-4 py-3 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admin</option>
            <option value="publisher">Publisher</option>
            <option value="uploader">Uploader</option>
          </select>
          <select
            value={selectedStatus}
            onChange={(e) => { 
              setSelectedStatus(e.target.value as 'all' | 'active' | 'inactive'); 
              setCurrentPage(1); 
            }}
            className="px-4 py-3 bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </motion.div>

      {/* Users Table */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        transition={{ delay: 0.2 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        {usersLoading ? (
          <div className="text-center py-12">
            <p className="text-gray-500">Loading users...</p>
          </div>
        ) : usersError ? (
          <div className="text-center py-12">
            <p className="text-red-600">{usersError}</p>
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-12">
            <UserIcon className="mx-auto text-gray-300 mb-4" size={64} />
            <p className="text-gray-500 text-lg">No users found.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Username</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Role</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Status</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Last Login</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Created</th>
                    <th className="text-right py-3 px-4 font-semibold text-gray-700">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user: User, index: number) => (
                    <motion.tr
                      key={user.user_id}
                      variants={fadeInUp}
                      initial="hidden"
                      animate="visible"
                      transition={{ delay: index * 0.05 }}
                      className="border-b border-gray-100 hover:bg-emerald-50/30 transition-colors"
                    >
                      <td className="py-4 px-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold">
                            {user.username.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-medium text-gray-800">{user.username}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`inline-flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-medium border ${getRoleBadgeColor(
                            user.role
                          )}`}
                        >
                          {getRoleIcon(user.role)}
                          <span className="capitalize">{user.role}</span>
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`inline-flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-medium border ${
                            user.is_active
                              ? 'bg-green-100 text-green-700 border-green-200'
                              : 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}
                        >
                          {user.is_active ? (
                            <>
                              <CheckCircle size={12} />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <XCircle size={12} />
                              <span>Inactive</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-sm text-gray-600">
                        {user.last_login
                          ? new Date(user.last_login).toLocaleDateString()
                          : 'Never'}
                      </td>
                      <td className="py-4 px-4 text-sm text-gray-600">
                        {new Date(user.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => openPasswordModal(user)}
                            className="p-2 text-gray-600 hover:text-yellow-600 hover:bg-yellow-50 rounded-lg transition-colors"
                            title="Reset Password"
                          >
                            <Key size={16} />
                          </button>
                          <button
                            onClick={() => openEditModal(user)}
                            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit User"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(user.user_id)}
                            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete User"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination UI */}
            {usersData && (usersData as { pagination?: { page: number; totalPages: number; total: number; hasPrevious: boolean; hasNext: boolean } }).pagination && (() => {
              const pagination = (usersData as { pagination: { page: number; totalPages: number; total: number; hasPrevious: boolean; hasNext: boolean } }).pagination;
              return pagination.totalPages > 1 ? (
                <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-200">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={!pagination.hasPrevious || usersLoading}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-gray-600">
                    Page <span className="font-bold">{pagination.page}</span> of{' '}
                    <span className="font-bold">{pagination.totalPages}</span>{' '}
                    <span className="text-gray-400">({pagination.total} users)</span>
                  </span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(pagination.totalPages, p + 1))}
                    disabled={!pagination.hasNext || usersLoading}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              ) : null;
            })()}
          </>
        )}
      </motion.div>

      {/* Modal Section remains the same for Create/Edit/Password resets */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setIsModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-800">
                  {modalMode === 'create'
                    ? 'Create New User'
                    : modalMode === 'edit'
                    ? 'Edit User'
                    : 'Reset Password'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Username
                  </label>
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) =>
                      setFormData({ ...formData, username: e.target.value })
                    }
                    disabled={modalMode === 'password'}
                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-100"
                    required
                  />
                </div>

                {(modalMode === 'create' || modalMode === 'password') && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {modalMode === 'password' ? 'New Password' : 'Password'}
                    </label>
                    <input
                      type="password"
                      value={formData.password}
                      onChange={(e) =>
                        setFormData({ ...formData, password: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                      minLength={6}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Minimum 6 characters
                    </p>
                  </div>
                )}

                {modalMode !== 'password' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Role
                      </label>
                      <select
                        value={formData.role}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            role: e.target.value as UserRole,
                          })
                        }
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      >
                        <option value="uploader">Uploader</option>
                        <option value="publisher">Publisher</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>

                    {modalMode === 'edit' && (
                      <div className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id="is_active"
                          checked={formData.is_active}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              is_active: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded"
                        />
                        <label
                          htmlFor="is_active"
                          className="text-sm font-medium text-gray-700"
                        >
                          Active User
                        </label>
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

                <div className="flex space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      createUserApi.loading ||
                      updateUserApi.loading ||
                      resetPasswordApi.loading
                    }
                    className="flex-1 px-4 py-3 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50"
                  >
                    {createUserApi.loading ||
                    updateUserApi.loading ||
                    resetPasswordApi.loading
                      ? 'Saving...'
                      : modalMode === 'create'
                      ? 'Create User'
                      : modalMode === 'edit'
                      ? 'Update User'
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