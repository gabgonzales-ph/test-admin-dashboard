"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, Edit, Trash2, Eye, X,
  FileText, Upload, Loader2, ExternalLink, Inbox, Filter,
} from "lucide-react";

import { getUserCapabilities } from "@/components/RoleBasedAccess";
import {
  useGetPublications,
  useCreatePublication,
  useUpdatePublication,
  useDeletePublication,
  useUploadPublicationFile,
} from "@/hooks";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Publication {
  publication_id: number;
  filename:    string;
  file_path:   string;
  pdf_url:     string | null;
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
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => String(currentYear - i));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric",
  });
}

const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

// ─── Component ────────────────────────────────────────────────────────────────
export default function PublicationsSection() {  // no prop needed

  const [filterYear,     setFilterYear]     = useState("");
  const [filterMonth,    setFilterMonth]    = useState("");
  const [isModalOpen,    setIsModalOpen]    = useState(false);
  const [modalMode,      setModalMode]      = useState<"create" | "edit" | "view">("create");
  const [selected,       setSelected]       = useState<Publication | null>(null);
  const [formData,       setFormData]       = useState<PublicationFormData>({ filename: "", file_path: "" });
  const [uploadProgress, setUploadProgress] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const capabilities = getUserCapabilities();

  const getPublicationsApi    = useGetPublications();
  const createPublicationApi  = useCreatePublication();
  const updatePublicationApi  = useUpdatePublication();
  const deletePublicationApi  = useDeletePublication();
  const uploadPublicationFile = useUploadPublicationFile();

  const { execute: executeGetPublications } = getPublicationsApi;

  const loadPublications = useCallback(async () => {
    try {
      await executeGetPublications({
        limit: 100,
        ...(filterYear  && { year:  filterYear }),
        ...(filterMonth && { month: filterMonth }),
      });
    } catch (err) {
      console.error("Error loading publications:", err);
    }
  }, [executeGetPublications, filterYear, filterMonth]);

  useEffect(() => { loadPublications(); }, [loadPublications]);

  const publications: Publication[] = Array.isArray(getPublicationsApi.data)
    ? (getPublicationsApi.data as Publication[])
    : ((getPublicationsApi.data as { data?: Publication[] })?.data ?? []);

  const filterLabel = [
    filterMonth ? MONTHS[parseInt(filterMonth) - 1] : "",
    filterYear,
  ].filter(Boolean).join(" ");

  // ── Modal helpers ─────────────────────────────────────────────────────────

  const openCreateModal = () => {
    setModalMode("create");
    setFormData({ filename: "", file_path: "" });
    setSelected(null);
    setIsModalOpen(true);
  };

  const openEditModal = (pub: Publication) => {
    setModalMode("edit");
    setFormData({ filename: pub.filename, file_path: pub.file_path });
    setSelected(pub);
    setIsModalOpen(true);
  };

  const openViewModal = (pub: Publication) => {
    setModalMode("view");
    setSelected(pub);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (uploadProgress) return;
    setIsModalOpen(false);
    setUploadProgress("");
  };

  // ── PDF upload ─────────────────────────────────────────────────────────────
  // Uploads through the backend (/api/upload/publications), same flow as the
  // forms section, instead of uploading directly to Supabase from the client.

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadProgress("Uploading PDF...");
    try {
      const result = await uploadPublicationFile.execute(file);
      // apiUpload resolves the full ApiResponse envelope ({ success, data, message }),
      // not the raw payload — the actual { path, fileName } lives under .data.
      const path = (result as { data?: { path?: string } } | null)?.data?.path;

      if (path) {
        setFormData((prev) => ({
          ...prev,
          file_path: path,
          filename:  file.name,
        }));
      } else {
        throw new Error(uploadPublicationFile.error || "Upload failed");
      }
    } catch (err) {
      console.error("PDF upload failed:", err);
      alert(err instanceof Error ? err.message : "An error occurred during upload.");
    } finally {
      setUploadProgress("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this publication?")) return;
    const res = await deletePublicationApi.execute(id);
    if (res) loadPublications();
  };

  // ── Submit ─────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.file_path) {
      alert("Please upload a PDF file before saving.");
      return;
    }

    if (modalMode === "edit" && selected) {
      if (formData.file_path === selected.file_path) {
        closeModal();
        return;
      }
    }

    setUploadProgress("Saving...");
    try {
      let success = false;

      if (modalMode === "create") {
        const res = await createPublicationApi.execute({
          filename:  formData.filename,
          file_path: formData.file_path,
        });
        success = !!res;
      } else if (modalMode === "edit" && selected) {
        const res = await updatePublicationApi.execute(selected.publication_id, {
          file_path: formData.file_path,
          filename:  formData.filename,
        });
        success = !!res;
      }

      if (success) { closeModal(); loadPublications(); }
    } catch (err) {
      console.error("Error saving publication:", err);
      alert(`Failed to save: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setUploadProgress("");
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* Header */}
      <motion.div
        initial="hidden" animate="visible" variants={fadeInUp}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">Publications</h2>
            <p className="text-gray-600">Manage job vacancy announcements and PDF uploads</p>
          </div>
          {capabilities.canCreate && (
            <motion.button
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={openCreateModal}
              className="flex items-center space-x-2 px-6 py-2 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200"
            >
              <Plus size={16} />
              <span>Add Vacancy</span>
            </motion.button>
          )}
        </div>
      </motion.div>

      {/* Filters + Table */}
      <motion.div
        initial="hidden" animate="visible" variants={fadeInUp} transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <div className="flex items-center gap-1.5 text-sm font-medium text-gray-500">
            <Filter size={15} className="text-emerald-600" />
            Filter:
          </div>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <option value="">All years</option>
            {YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <option value="">All months</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1)}>{m}</option>
            ))}
          </select>

          {(filterYear || filterMonth) && (
            <button
              onClick={() => { setFilterYear(""); setFilterMonth(""); }}
              className="text-xs text-gray-400 hover:text-red-500 underline transition-colors"
            >
              Clear
            </button>
          )}
        </div>

        {/* States */}
        {getPublicationsApi.loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4" />
            <p className="text-gray-500">Loading publications...</p>
          </div>

        ) : getPublicationsApi.error ? (
          <div className="text-center py-12">
            <p className="text-red-600">{getPublicationsApi.error}</p>
            <button
              onClick={loadPublications}
              className="mt-4 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
            >
              Retry
            </button>
          </div>

        ) : publications.length === 0 ? (
          <div className="text-center py-12">
            <Inbox className="mx-auto text-gray-300 mb-4" size={64} />
            <p className="text-gray-500 text-lg mb-4">
              No publications found{filterYear || filterMonth ? ` for ${filterLabel}` : ""}.
            </p>
            {capabilities.canCreate && (
              <button
                onClick={openCreateModal}
                className="px-6 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
              >
                Add First Vacancy
              </button>
            )}
          </div>

        ) : (
          <div className="overflow-hidden rounded-xl border border-gray-100">
            <table className="w-full text-sm" aria-label="Job vacancies">
              <thead>
                <tr className="bg-emerald-50 border-b border-emerald-100">
                  <th className="px-5 py-3 text-left font-semibold text-gray-700 w-44">Date Posted</th>
                  <th className="px-5 py-3 text-left font-semibold text-gray-700">Filename</th>
                  <th className="px-5 py-3 text-center font-semibold text-gray-700 w-40">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {publications.map((pub, i) => (
                  <tr
                    key={pub.publication_id}
                    className={`transition-colors hover:bg-emerald-50/50 ${i % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}
                  >
                    <td className="px-5 py-4 text-gray-500 whitespace-nowrap">
                      {formatDate(pub.created_at)}
                    </td>
                    <td className="px-5 py-4 font-medium text-gray-900">{pub.filename}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-center space-x-1">

                        {pub.pdf_url && (
                          
                          <a  href={pub.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="View PDF"
                          >
                            <ExternalLink size={16} />
                          </a>
                        )}

                        <button
                          onClick={() => openViewModal(pub)}
                          className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye size={16} />
                        </button>

                        {capabilities.canEdit && (
                          <button
                            onClick={() => openEditModal(pub)}
                            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit size={16} />
                          </button>
                        )}

{capabilities.canDelete && (
  <button
    onClick={() => handleDelete(pub.publication_id)}
    className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
    title="Delete"
  >
    <Trash2 size={16} />
  </button>
)}

                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-800">
                  {modalMode === "create" ? "Add Vacancy"
                    : modalMode === "edit" ? "Edit Vacancy"
                    : "Vacancy Details"}
                </h3>
                <button
                  onClick={closeModal}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* View mode */}
              {modalMode === "view" && selected ? (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Filename</h4>
                    <p className="text-gray-900 text-lg font-medium">{selected.filename}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Date Posted</h4>
                    <p className="text-gray-700">{formatDate(selected.created_at)}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Document</h4>
                    {selected.pdf_url ? (
                      
                     <a   href={selected.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors"
                      >
                        <FileText size={16} />
                        View PDF
                        <ExternalLink size={14} />
                      </a>
                    ) : (
                      <p className="text-gray-400 text-sm">No PDF available</p>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Last Updated</h4>
                    <p className="text-gray-600 text-sm">{new Date(selected.updated_at).toLocaleString()}</p>
                  </div>
                </div>

              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      PDF Document <span className="text-red-500">*</span>
                    </label>

                    {formData.file_path && (
                      <div className="flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl mb-3">
                        <FileText size={20} className="text-emerald-600 shrink-0" />
                        <span className="text-sm text-emerald-800 font-medium truncate">
                          {formData.filename}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={!!uploadProgress}
                      className="flex items-center space-x-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
                    >
                      {uploadProgress.startsWith("Uploading") ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Upload size={16} />
                      )}
                      <span>
                        {uploadProgress.startsWith("Uploading") ? "Uploading..."
                          : formData.file_path ? "Replace PDF"
                          : "Upload PDF"}
                      </span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    <p className="text-xs text-gray-500 mt-2">PDF only, max 10MB</p>
                  </div>

                  {(createPublicationApi.error || updatePublicationApi.error) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-600">
                        {createPublicationApi.error || updatePublicationApi.error}
                      </p>
                    </div>
                  )}

                  <div className="flex space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={!!uploadProgress}
                      className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        !!uploadProgress ||
                        !formData.file_path ||
                        createPublicationApi.loading ||
                        updatePublicationApi.loading
                      }
                      className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                    >
                      {uploadProgress || createPublicationApi.loading || updatePublicationApi.loading ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>{uploadProgress || "Saving..."}</span>
                        </>
                      ) : (
                        <span>{modalMode === "create" ? "Create Vacancy" : "Save Changes"}</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}