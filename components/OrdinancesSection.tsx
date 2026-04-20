"use client"

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  Filter,
  X,
  Save,
  AlertCircle,
  FileText,
  Upload,
  Loader2,
  ToggleLeft,
  ToggleRight,
  ExternalLink
} from "lucide-react";
import { UserRole } from "@/context/AuthContext";
import { useAuth } from "@/context/AuthContext";
import { RoleGate } from "@/components/RoleBasedAccess";
import {
  useCreateOrdinance,
  useDeleteOrdinance,
  useGetOrdinances,
  useUpdateOrdinance
} from "@/hooks/useApi";
import { uploadOrdinanceDocument } from "@/lib/supabase-upload";

interface Ordinance {
  ordinance_id: number;
  number: string;
  title: string;
  description?: string;
  date_passed?: string;
  status: 'active' | 'repealed';
  document_path?: string;
  uploaded_by?: number;
  created_at: string;
  updated_at: string;
  uploader?: {
    username: string;
  };
}

interface OrdinanceFormData {
  number: string;
  title: string;
  description: string;
  date_passed: string;
  status: 'active' | 'repealed';
  document_path: string;
}

interface OrdinancesSectionProps {
  userRole?: UserRole;
}

export default function OrdinancesSection({ userRole }: OrdinancesSectionProps) {
  const { user } = useAuth();
  const [ordinances, setOrdinances] = useState<Ordinance[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'repealed'>('all');
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedOrdinance, setSelectedOrdinance] = useState<Ordinance | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [ordinanceToDelete, setOrdinanceToDelete] = useState<Ordinance | null>(null);

  const [formData, setFormData] = useState<OrdinanceFormData>({
    number: '',
    title: '',
    description: '',
    date_passed: '',
    status: 'active',
    document_path: '',
  });

  const [uploadProgress, setUploadProgress] = useState('');
  const [documentFileName, setDocumentFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    execute: executeGetOrdinances,
    data: ordinancesData,
    loading: ordinancesLoading,
    error: ordinancesError,
    pagination: ordinancesPagination
  } = useGetOrdinances();
  
  const createOrdinanceApi = useCreateOrdinance();
  const updateOrdinanceApi = useUpdateOrdinance();
  const deleteOrdinanceApi = useDeleteOrdinance();

  const fetchOrdinances = useCallback(async () => {
    const params = filter !== 'all' ? { status: filter } : {};
    const response = await executeGetOrdinances(params);
    
    if (response?.success) {
      setOrdinances(response.data as Ordinance[]);
    } else {
      setOrdinances([]);
    }
  }, [filter, executeGetOrdinances]);

  useEffect(() => {
    fetchOrdinances();
  }, [fetchOrdinances]);

  const openCreateModal = () => {
    setModalMode('create');
    setSelectedOrdinance(null);
    setFormData({
      number: '',
      title: '',
      description: '',
      date_passed: new Date().toISOString().split('T')[0],
      status: 'active',
      document_path: '',
    });
    setDocumentFileName('');
    setUploadProgress('');
    setShowModal(true);
  };

  const openViewModal = (ordinance: Ordinance) => {
    setModalMode('view');
    setSelectedOrdinance(ordinance);
    setShowModal(true);
  };

  const openEditModal = (ordinance: Ordinance) => {
    setModalMode('edit');
    setSelectedOrdinance(ordinance);
    setFormData({
      number: ordinance.number,
      title: ordinance.title,
      description: ordinance.description || '',
      date_passed: ordinance.date_passed ? new Date(ordinance.date_passed).toISOString().split('T')[0] : '',
      status: ordinance.status,
      document_path: ordinance.document_path || '',
    });
    if (ordinance.document_path) {
      try {
        const url = new URL(ordinance.document_path);
        const pathParts = url.pathname.split('/');
        const fileName = pathParts[pathParts.length - 1];
        const decodedName = decodeURIComponent(fileName);
        const nameParts = decodedName.split('-');
        setDocumentFileName(nameParts.length > 2 ? nameParts.slice(2).join('-') : decodedName);
      } catch (e) {
        setDocumentFileName("Attached File");
      }
    } else {
      setDocumentFileName('');
    }
    setShowModal(true);
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadProgress('Uploading document...');
    try {
      const result = await uploadOrdinanceDocument(file);
      if (result.success && result.url) {
        setFormData({ ...formData, document_path: result.url });
        setDocumentFileName(file.name);
      } else {
        throw new Error(result.error || 'Failed to upload document');
      }
    } catch (error) {
      console.error('Document upload failed:', error);
      alert(error instanceof Error ? error.message : 'An unknown error occurred during upload.');
    } finally {
      setUploadProgress('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveDocument = () => {
    setFormData({ ...formData, document_path: '' });
    setDocumentFileName('');
  };

  // *** THIS IS THE CRITICAL FIX ***
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (modalMode === 'create') {
      // FIX: Only send fields allowed by CreateOrdinanceSchema
      // We explicitly *omit* the 'status' field here.
      const dataToSubmit = {
        number: formData.number,
        title: formData.title,
        description: formData.description || null,
        date_passed: formData.date_passed || null,
        document_path: formData.document_path || null
      };

      const response = await createOrdinanceApi.execute(dataToSubmit);
      if (response?.success) {
        await fetchOrdinances();
        setShowModal(false);
      }
    } else if (modalMode === 'edit' && selectedOrdinance) {
      // For edit, we send all fields, as UpdateOrdinanceSchema allows 'status'
      const dataToSubmit = {
        number: formData.number,
        title: formData.title,
        description: formData.description || null,
        date_passed: formData.date_passed || null,
        status: formData.status,
        document_path: formData.document_path || null
      };
      
      const response = await updateOrdinanceApi.execute(selectedOrdinance.ordinance_id, dataToSubmit);
      if (response?.success) {
        await fetchOrdinances();
        setShowModal(false);
      }
    }
  };
  // *** END OF FIX ***

  const handleToggleStatus = async (ordinance: Ordinance) => {
    const newStatus = ordinance.status === 'active' ? 'repealed' : 'active';
    const response = await updateOrdinanceApi.execute(ordinance.ordinance_id, { status: newStatus });
    if (response?.success) {
      await fetchOrdinances();
    } else {
      alert(`Failed to update status: ${updateOrdinanceApi.error}`);
    }
  };

  const handleDelete = async () => {
    if (!ordinanceToDelete) return;

    const response = await deleteOrdinanceApi.execute(ordinanceToDelete.ordinance_id);
    if (response?.success) {
      await fetchOrdinances();
      setShowDeleteConfirm(false);
      setOrdinanceToDelete(null);
    }
  }

  const confirmDelete = (ordinance: Ordinance) => {
    setOrdinanceToDelete(ordinance);
    setShowDeleteConfirm(true);
  };

  const canEdit = (ordinance: Ordinance) => {
    if (userRole === 'admin') return true;
    if (userRole === 'uploader' && ordinance.uploaded_by === user?.userId) return true;
    return false;
  };

  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  const filteredOrdinances = ordinances;

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <motion.div
        variants={fadeInUp}
        className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2 flex items-center gap-3">
              Ordinances Management
            </h2>
            <p className="text-gray-600">
              {userRole === 'admin' ? 'Create, edit, and manage all city ordinances' : 'View and manage your uploaded ordinances'}
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={openCreateModal}
              className="flex items-center space-x-2 px-6 py-3 bg-linear-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-lg font-semibold shadow-sm hover:shadow-md transition-all duration-200"
            >
              <Plus size={20} />
              <span>Add New Ordinance</span>
            </button>
          </div>
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div
        variants={fadeInUp}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200"
      >
        <div className="flex items-center space-x-4">
          <Filter className="text-gray-500" size={20} />
          <div className="flex space-x-2">
            {(['all', 'active', 'repealed'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilter(status)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  filter === status
                    ? 'bg-linear-to-r from-green-500 to-emerald-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
          {ordinancesPagination && (
            <span className="ml-auto text-sm text-gray-500">
              {ordinancesPagination.total} ordinance(s) found
            </span>
          )}
        </div>
      </motion.div>

      {ordinancesLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
        </div>
      )}

      {ordinancesError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-800">
            <AlertCircle className="w-5 h-5" />
            <span>Error loading ordinances: {ordinancesError}</span>
          </div>
        </div>
      )}

      {!ordinancesLoading && (
        <motion.div
          variants={fadeInUp}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200"
        >
          <div className="space-y-4">
            {filteredOrdinances.map((ordinance, index) => (
              <motion.div
                key={ordinance.ordinance_id}
                variants={fadeInUp}
                transition={{ delay: index * 0.05 }}
                className="bg-gray-50 border border-gray-200 rounded-xl p-6 hover:shadow-md hover:border-gray-300 transition-all duration-300"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-1">
                          {ordinance.title}
                        </h3>
                        <p className="text-sm text-gray-500 font-mono">
                          {ordinance.number}
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          ordinance.status === 'active'
                            ? 'bg-green-100 text-green-700 border border-green-200'
                            : 'bg-gray-100 text-gray-700 border border-gray-200'
                        }`}
                      >
                        {ordinance.status === 'active' ? 'Active' : 'Repealed'}
                      </span>
                    </div>
                    {ordinance.description && (
                      <p className="text-gray-600 mb-3 line-clamp-2">{ordinance.description}</p>
                    )}
                    <div className="flex items-center space-x-4 text-sm text-gray-500">
                      {ordinance.date_passed && (
                        <>
                          <span>
                            Passed: <span className="font-medium">{new Date(ordinance.date_passed).toLocaleDateString()}</span>
                          </span>
                          <span>•</span>
                        </>
                      )}
                      {ordinance.uploader && (
                        <>
                          <span>
                            By: <span className="font-medium">{ordinance.uploader.username}</span>
                          </span>
                          <span>•</span>
                        </>
                      )}
                      <span>
                        Updated: {new Date(ordinance.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => openViewModal(ordinance)}
                      className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                      title="View details"
                    >
                      <Eye size={18} />
                    </button>
                    {canEdit(ordinance) && (
                      <>
                        <button
                          onClick={() => openEditModal(ordinance)}
                          className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit ordinance"
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => handleToggleStatus(ordinance)}
                          className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title={ordinance.status === 'active' ? 'Set to Repealed' : 'Set to Active'}
                        >
                          {ordinance.status === 'active' ? (
                            <ToggleRight size={20} className="text-emerald-600" />
                          ) : (
                            <ToggleLeft size={20} />
                          )}
                        </button>
                        <RoleGate allowedRoles={['admin']} userRole={userRole}>
                          <button
                            onClick={() => confirmDelete(ordinance)}
                            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete ordinance"
                          >
                            <Trash2 size={18} />
                          </button>
                        </RoleGate>
                      </>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {filteredOrdinances.length === 0 && !ordinancesLoading && (
            <div className="text-center py-12">
              <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 text-lg">
                No ordinances found for the selected filter.
              </p>
            </div>
          )}
        </motion.div>
      )}

      {/* Create/Edit Modal */}
      <AnimatePresence>
        {showModal && (modalMode === 'create' || modalMode === 'edit') && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
                <h3 className="text-xl font-bold text-gray-900">
                  {modalMode === 'create' ? 'Create New Ordinance' : 'Edit Ordinance'}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Ordinance Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.number}
                      onChange={(e) => setFormData({ ...formData, number: e.target.value })}
                      className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      placeholder="e.g., ORD-2024-001"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Date Passed
                    </label>
                    <input
                      type="date"
                      value={formData.date_passed}
                      onChange={(e) => setFormData({ ...formData, date_passed: e.target.value })}
                      className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Ordinance title"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    rows={4}
                    placeholder="Detailed description of the ordinance"
                  />
                </div>
                
                {/* Status field is only shown in edit mode */}
                {modalMode === 'edit' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Status
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as 'active' | 'repealed' })}
                      className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    >
                      <option value="active">Active</option>
                      <option value="repealed">Repealed</option>
                    </select>
                  </div>
                )}


                {/* Document Upload Section */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Ordinance Document
                  </label>
                  <div className="space-y-2">
                    {documentFileName && (
                      <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                        <div className="flex items-center space-x-2">
                          <FileText className="text-green-600" size={20} />
                          <span className="text-sm text-green-800 font-medium">{documentFileName}</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveDocument}
                          className="p-1 text-red-600 hover:bg-red-100 rounded transition-colors"
                          title="Remove document"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={!!uploadProgress}
                        className="flex items-center space-x-2 px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                      >
                        {uploadProgress ? (
                          <Loader2 className="animate-spin" size={16} />
                        ) : (
                          <Upload size={16} />
                        )}
                        <span>{uploadProgress || 'Upload Document'}</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx"
                        onChange={handleDocumentUpload}
                        className="hidden"
                      />
                    </div>
                    <p className="text-xs text-gray-500">
                      Accepted formats: PDF, DOC, DOCX, XLS, XLSX (Max 10MB)
                    </p>
                  </div>
                </div>

                {(createOrdinanceApi.error || updateOrdinanceApi.error) && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <p className="text-sm text-red-800">
                      {createOrdinanceApi.error || updateOrdinanceApi.error}
                    </p>
                  </div>
                )}

                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createOrdinanceApi.loading || updateOrdinanceApi.loading}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {modalMode === 'create' ? 'Create' : 'Update'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View Modal */}
      <AnimatePresence>
        {showModal && modalMode === 'view' && selectedOrdinance && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
                <h3 className="text-xl font-bold text-gray-900">Ordinance Details</h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Ordinance Number</label>
                  <p className="text-lg font-semibold text-gray-900">{selectedOrdinance.number}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Title</label>
                  <p className="text-lg text-gray-900">{selectedOrdinance.title}</p>
                </div>

                {selectedOrdinance.description && (
                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-1">Description</label>
                    <p className="text-gray-700">{selectedOrdinance.description}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  {selectedOrdinance.date_passed && (
                    <div>
                      <label className="block text-sm font-medium text-gray-500 mb-1">Date Passed</label>
                      <p className="text-gray-900">{new Date(selectedOrdinance.date_passed).toLocaleDateString()}</p>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-1">Status</label>
                    <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                      selectedOrdinance.status === 'active'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-700'
                    }`}>
                      {selectedOrdinance.status === 'active' ? 'Active' : 'Repealed'}
                    </span>
                  </div>
                </div>

                {selectedOrdinance.uploader && (
                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-1">Uploaded By</label>
                    <p className="text-gray-900">{selectedOrdinance.uploader.username}</p>
                  </div>
                )}

                {selectedOrdinance.document_path && (
                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-2">Document</label>
                    <a
                      href={selectedOrdinance.document_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium mb-3"
                    >
                      <ExternalLink size={16} />
                      Open Document in New Tab
                    </a>
                    {selectedOrdinance.document_path.toLowerCase().endsWith('.pdf') && (
                      <div className="aspect-video bg-gray-100 rounded-lg border border-gray-200">
                        <iframe
                          src={selectedOrdinance.document_path}
                          width="100%"
                          height="100%"
                          className="rounded-lg"
                        >
                          <p>Your browser does not support PDFs. Please <a href={selectedOrdinance.document_path}>download the PDF</a>.</p>
                        </iframe>
                      </div>
                    )}
                  </div>
                )}


                <div className="pt-4 border-t border-gray-200">
                  <button
                    onClick={() => setShowModal(false)}
                    className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && ordinanceToDelete && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl max-w-md w-full p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-red-100 rounded-full">
                  <AlertCircle className="w-6 h-6 text-red-600" />
                </div>
                <h3 className="text-xl font-bold text-gray-900">Delete Ordinance</h3>
              </div>

              <p className="text-gray-600 mb-6">
                Are you sure you want to delete <strong>{ordinanceToDelete.title}</strong>?
                This action cannot be undone.
              </p>

              {deleteOrdinanceApi.error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                  <p className="text-sm text-red-800">{deleteOrdinanceApi.error}</p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setOrdinanceToDelete(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleteOrdinanceApi.loading}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {deleteOrdinanceApi.loading ? "Deleting..." : "Delete"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}