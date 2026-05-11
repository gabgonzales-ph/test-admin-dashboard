"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, Edit, Trash2, Eye, X,
  FileText, Upload, Loader2, ExternalLink, Inbox, Filter,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { uploadVacancyDocument } from "@/lib/supabase-upload";
import {
  useGetPublications,
  useCreatePublication,
  useUpdatePublication,
  useDeletePublication,
} from "@/hooks";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Publication {
  publication_id: number;
  filename:  string;
  file_path: string;
  pdf_url:   string | null;
  uploaded_by: number | null;
  created_at:  string;
  updated_at:  string;
}

interface PublicationFormData {
  filename:  string;
  file_path: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => (currentYear - i).toString());

// ─── Animation variants ───────────────────────────────────────────────────────

const fadeInUp = {
  hidden:  { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0  },
};

const listContainer = {
  hidden:  {},
  visible: { transition: { staggerChildren: 0.05 } },
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function PublicationsSection() {
  const { hasPermission, isAdmin } = useAuth();

  // Permissions derived from auth context
  const canModify = hasPermission('publications');

  // Filters
  const [filterMonth, setFilterMonth] = useState("");
  const [filterYear,  setFilterYear]  = useState(currentYear.toString());
  const [search,      setSearch]      = useState("");

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode,   setModalMode]   = useState<"create" | "edit" | "view">("create");
  const [selected,    setSelected]    = useState<Publication | null>(null);

  // Form State
  const [formData, setFormData] = useState<PublicationFormData>({
    filename:  "",
    file_path: "",
  });

  // Delete Confirm
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toDelete,          setToDelete]          = useState<Publication | null>(null);

  // Upload State
  const [uploadProgress,   setUploadProgress]   = useState("");
  const [documentFileName, setDocumentFileName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // API Hooks
  const getPublicationsApi   = useGetPublications();
  const createPublicationApi = useCreatePublication();
  const updatePublicationApi = useUpdatePublication();
  const deletePublicationApi = useDeletePublication();

  // ─── Data Loading ──────────────────────────────────────────────────────────

  const loadPublications = useCallback(async () => {
    await getPublicationsApi.execute({
      month:  filterMonth || undefined,
      year:   filterYear  || undefined,
      search: search      || undefined,
    });
  }, [filterMonth, filterYear, search]);

  useEffect(() => { loadPublications(); }, [loadPublications]);

  const publications: Publication[] = Array.isArray(getPublicationsApi.data)
    ? getPublicationsApi.data
    : [];

  // ─── Modal Helpers ─────────────────────────────────────────────────────────

  const openCreateModal = () => {
    setModalMode("create");
    setSelected(null);
    setFormData({ filename: "", file_path: "" });
    setDocumentFileName("");
    setIsModalOpen(true);
  };

  const openEditModal = (pub: Publication) => {
    setModalMode("edit");
    setSelected(pub);
    setFormData({ filename: pub.filename, file_path: pub.file_path });
    setDocumentFileName(pub.filename);
    setIsModalOpen(true);
  };

  const openViewModal = (pub: Publication) => {
    setModalMode("view");
    setSelected(pub);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelected(null);
    setUploadProgress("");
  };

  // ─── Upload Handler ────────────────────────────────────────────────────────

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadProgress("Uploading...");
    try {
      const result = await uploadVacancyDocument(file);
      if (result.success && result.path) {
        setFormData(prev => ({ ...prev, file_path: result.path! }));
        setDocumentFileName(file.name);
      } else {
        throw new Error(result.error || "Upload failed");
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Upload error");
    } finally {
      setUploadProgress("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ─── Submit Handler ────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalMode === "create") {
      const res = await createPublicationApi.execute(formData);
      if (res?.success) { loadPublications(); closeModal(); }
    } else if (modalMode === "edit" && selected) {
      const res = await updatePublicationApi.execute(selected.publication_id, formData);
      if (res?.success) { loadPublications(); closeModal(); }
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    const res = await deletePublicationApi.execute(toDelete.publication_id);
    if (res?.success) {
      loadPublications();
      setShowDeleteConfirm(false);
      setToDelete(null);
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-emerald-100 rounded-xl text-emerald-600">
              <FileText size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800">Job Publications</h2>
              <p className="text-gray-500 text-sm">CS Form No. 9 - Bulletin of Vacant Positions</p>
            </div>
          </div>
          {canModify && (
            <button
              onClick={openCreateModal}
              className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold shadow-md transition-all duration-200"
            >
              <Plus size={20} /><span>Publish New</span>
            </button>
          )}
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200"
      >
        <div className="flex flex-wrap items-center gap-4">
          <Filter className="text-gray-400" size={18} />
          <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            <option value="">All Months</option>
            {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <select value={filterYear} onChange={e => setFilterYear(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <div className="flex-1 min-w-[200px]">
            <input type="text" placeholder="Search by filename..." value={search} onChange={e => setSearch(e.target.value)}
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        </div>
      </motion.div>

      {/* Main List */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.2 }}
        className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden min-h-[400px]"
      >
        {getPublicationsApi.loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mb-4" />
            <p className="text-gray-500 font-medium">Fetching publications...</p>
          </div>
        ) : publications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-gray-400">
            <Inbox size={64} className="mb-4 opacity-20" />
            <p className="text-lg">No publications found</p>
          </div>
        ) : (
          <motion.div variants={listContainer} className="divide-y divide-gray-100">
            {publications.map(pub => (
              <motion.div key={pub.publication_id} variants={fadeInUp} className="p-4 hover:bg-gray-50 transition-colors group">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 bg-red-50 text-red-500 rounded-lg flex items-center justify-center">
                      <FileText size={20} />
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-800">{pub.filename}</h4>
                      <p className="text-xs text-gray-500">
                        Uploaded on {new Date(pub.created_at).toLocaleDateString("en-PH", {
                          month: "long", day: "numeric", year: "numeric"
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => openViewModal(pub)}
                      className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all"
                    >
                      <Eye size={18} />
                    </button>
                    {canModify && (
                      <>
                        <button onClick={() => openEditModal(pub)}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => { setToDelete(pub); setShowDeleteConfirm(true); }}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 size={18} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </motion.div>

      {/* Modal: Create/Edit/View */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          >
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-xl font-bold text-gray-800">
                  {modalMode === "view" ? "View Publication" : modalMode === "create" ? "Publish Document" : "Edit Publication"}
                </h3>
                <button onClick={closeModal} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-6">
                {modalMode === "view" && selected ? (
                  <div className="space-y-6">
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                      <div className="flex items-center space-x-3 mb-4">
                        <div className="p-2 bg-white rounded-lg border border-gray-200 text-red-500"><FileText size={24} /></div>
                        <p className="font-semibold text-gray-800 break-all">{selected.filename}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-sm text-gray-500">
                        <div><p className="text-[10px] uppercase font-bold text-gray-400">Created At</p><p>{new Date(selected.created_at).toLocaleString()}</p></div>
                        <div><p className="text-[10px] uppercase font-bold text-gray-400">Last Updated</p><p>{new Date(selected.updated_at).toLocaleString()}</p></div>
                      </div>
                    </div>
                    <div className="flex space-x-3">
                      <button onClick={closeModal} className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors">Close</button>
                      {selected.pdf_url && (
                        <a href={selected.pdf_url} target="_blank" rel="noopener noreferrer"
                          className="flex-1 flex items-center justify-center space-x-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold transition-all shadow-md"
                        >
                          <ExternalLink size={18} /><span>Open PDF</span>
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Display Name</label>
                      <input type="text" required placeholder="e.g., Bulletin of Vacant Positions - May 2024"
                        value={formData.filename} onChange={e => setFormData(prev => ({ ...prev, filename: e.target.value }))}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">PDF Document</label>
                      <div className="relative">
                        <div className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                          formData.file_path ? 'border-emerald-200 bg-emerald-50' : 'border-gray-200 hover:border-emerald-400'
                        }`}>
                          <Upload className={`mx-auto mb-3 ${formData.file_path ? 'text-emerald-500' : 'text-gray-300'}`} size={32} />
                          <p className="text-sm text-gray-600 mb-1">{documentFileName || "Select a PDF file to upload"}</p>
                          <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">PDF Only · Max 10MB</p>
                          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={!!uploadProgress}
                            className="mt-4 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-xs font-bold hover:shadow-sm transition-all"
                          >
                            {uploadProgress || (formData.file_path ? "Change File" : "Choose File")}
                          </button>
                        </div>
                        <input ref={fileInputRef} type="file" accept=".pdf" className="hidden" onChange={handleFileUpload} />
                      </div>
                    </div>

                    <div className="flex space-x-3 pt-4">
                      <button type="button" onClick={closeModal} className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors">Cancel</button>
                      <button type="submit" disabled={!!uploadProgress || !formData.file_path || createPublicationApi.loading || updatePublicationApi.loading}
                        className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all shadow-md disabled:opacity-50 flex items-center justify-center space-x-2"
                      >
                        {createPublicationApi.loading || updatePublicationApi.loading ? (
                          <><Loader2 size={18} className="animate-spin" /><span>Saving...</span></>
                        ) : (
                          <span>{modalMode === "create" ? "Publish" : "Save Changes"}</span>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {showDeleteConfirm && toDelete && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl">
              <div className="text-center">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4"><Trash2 size={32} /></div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">Delete Publication?</h3>
                <p className="text-sm text-gray-500 mb-6">This will permanently remove <b>{toDelete.filename}</b>. This action cannot be undone.</p>
                <div className="flex space-x-3">
                  <button onClick={() => setShowDeleteConfirm(false)} className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 rounded-xl font-bold">Cancel</button>
                  <button onClick={handleDelete} disabled={deletePublicationApi.loading} className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl font-bold disabled:opacity-50">
                    {deletePublicationApi.loading ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}