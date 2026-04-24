  "use client";

  import { useState, useEffect, useRef, useCallback } from "react";
  import { motion, AnimatePresence } from "framer-motion";
  import {
    Plus,
    Edit,
    Trash2,
    Eye,
    Calendar,
    X,
    FileText,
    Upload,
    Loader2,
    Briefcase,
    ExternalLink,
    Inbox,
  } from "lucide-react";
  import { UserRole } from "@/context/AuthContext";
  import { RoleGate, getUserCapabilities } from "@/components/RoleBasedAccess";
  import { uploadVacancyDocument } from "@/lib/supabase-upload";
import { useApi, ApiResponse } from "@/hooks";
  import { useCallback as useApiCallback } from "react";

  // ─── Types ───────────────────────────────────────────────────────────────────

  interface Publication {
    publication_id: number;
    title: string;
    file_path: string;
    pdf_url: string | null;
    uploaded_by: number | null;
    created_at: string;
    updated_at: string;
  }

  interface PublicationFormData {
    title: string;
    file_path: string; // Storage path — never the signed URL
  }

  interface PublicationsSectionProps {
    userRole?: UserRole;
  }

  // ─── API hooks (mirror useApi pattern from useApi.ts) ────────────────────────

  function useGetPublications() {
    const apiFunction = useApiCallback(async (params?: { page?: number; limit?: number; search?: string; year?: string }) => {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const qs = new URLSearchParams();
      if (params?.page)   qs.append("page",   String(params.page));
      if (params?.limit)  qs.append("limit",  String(params.limit));
      if (params?.search) qs.append("search", params.search);
      if (params?.year)   qs.append("year",   params.year);

      const res = await fetch(`/api/publications?${qs.toString()}`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw data;
      return data as ApiResponse<Publication[]>;
    }, []);
    return useApi(apiFunction);
  }

  function useCreatePublication() {
    const apiFunction = useApiCallback(async (body: { title: string; file_path: string }) => {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await fetch("/api/publications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw data;
      return data as ApiResponse<Publication>;
    }, []);
    return useApi(apiFunction);
  }

  function useUpdatePublication() {
    const apiFunction = useApiCallback(async (id: number, body: Partial<{ title: string; file_path: string }>) => {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await fetch(`/api/publications/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw data;
      return data as ApiResponse<Publication>;
    }, []);
    return useApi(apiFunction);
  }

  function useDeletePublication() {
    const apiFunction = useApiCallback(async (id: number) => {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const res = await fetch(`/api/publications/${id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw data;
      return data as ApiResponse<null>;
    }, []);
    return useApi(apiFunction);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

  // ─── Component ───────────────────────────────────────────────────────────────

  export default function PublicationsSection({ userRole }: PublicationsSectionProps) {
    const [isModalOpen, setIsModalOpen]     = useState(false);
    const [modalMode,   setModalMode]       = useState<"create" | "edit" | "view">("create");
    const [selected,    setSelected]        = useState<Publication | null>(null);
    const [formData,    setFormData]        = useState<PublicationFormData>({ title: "", file_path: "" });
    const [uploadProgress, setUploadProgress] = useState("");
    const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const capabilities = getUserCapabilities(userRole);

    const getPublicationsApi  = useGetPublications();
    const createPublicationApi = useCreatePublication();
    const updatePublicationApi = useUpdatePublication();
    const deletePublicationApi = useDeletePublication();

    const currentYear = String(new Date().getFullYear());

    // Load publications on mount
    useEffect(() => {
      loadPublications();
    }, []);

const loadPublications = async () => {
  try {
    const res = await getPublicationsApi.execute({ limit: 100, year: currentYear });
    
  } catch (err) {
    console.error("Error loading publications:", err);
  }
};


const publications: Publication[] = (() => {
  const raw = getPublicationsApi.data as any;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as Publication[];
  if (Array.isArray(raw?.data)) return raw.data as Publication[];
  return [];
})();


    // ── Modal helpers ─────────────────────────────────────────────────────────

    const openCreateModal = () => {
      setModalMode("create");
      setFormData({ title: "", file_path: "" });
      setUploadedFileName(null);
      setSelected(null);
      setIsModalOpen(true);
    };

    const openEditModal = (pub: Publication) => {
      setModalMode("edit");
      setFormData({ title: pub.title, file_path: pub.file_path });
      setUploadedFileName(pub.file_path.split("/").pop() || null);
      setSelected(pub);
      setIsModalOpen(true);
    };

    const openViewModal = (pub: Publication) => {
      setModalMode("view");
      setSelected(pub);
      setIsModalOpen(true);
    };

    const closeModal = () => {
      if (uploadProgress) return; // Prevent closing during upload
      setIsModalOpen(false);
      setUploadProgress("");
    };

    // ── PDF upload ────────────────────────────────────────────────────────────

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setUploadProgress("Uploading PDF...");
      try {
        const result = await uploadVacancyDocument(file);
        if (result.success && result.path) {
          setFormData((prev) => ({ ...prev, file_path: result.path! }));
          setUploadedFileName(file.name);
        } else {
          throw new Error(result.error || "Upload failed");
        }
      } catch (err) {
        console.error("PDF upload failed:", err);
        alert(err instanceof Error ? err.message : "An error occurred during upload.");
      } finally {
        setUploadProgress("");
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };

    // ── Delete ────────────────────────────────────────────────────────────────

    const handleDelete = async (id: number) => {
      if (!confirm("Are you sure you want to delete this publication?")) return;
      const res = await deletePublicationApi.execute(id);
      if (res) loadPublications();
    };

    // ── Submit ────────────────────────────────────────────────────────────────

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();

      if (!formData.file_path) {
        alert("Please upload a PDF file before saving.");
        return;
      }

      setUploadProgress("Saving...");
      try {
        let success = false;

        if (modalMode === "create") {
          const res = await createPublicationApi.execute({
            title:     formData.title,
            file_path: formData.file_path,
          });
          success = !!res;
        } else if (modalMode === "edit" && selected) {
          const changes: Partial<{ title: string; file_path: string }> = {};
          if (formData.title     !== selected.title)     changes.title     = formData.title;
          if (formData.file_path !== selected.file_path) changes.file_path = formData.file_path;

          const res = await updatePublicationApi.execute(selected.publication_id, changes);
          success = !!res;
        }

        if (success) {
          closeModal();
          loadPublications();
        }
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
  initial="hidden"
  animate="visible"
  variants={fadeInUp}
  className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold text-gray-800 mb-2">Publications</h2>
              <p className="text-gray-600">Manage job vacancy announcements and PDF uploads</p>
            </div>
            {capabilities.canCreate && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={openCreateModal}
                className="flex items-center space-x-2 px-6 py-2 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200"
              >
                <Plus size={16} />
                <span>Add Vacancy</span>
              </motion.button>
            )}
          </div>
        </motion.div>

        {/* Table */}
        <motion.div
  initial="hidden"
  animate="visible"
  variants={fadeInUp}
  transition={{ delay: 0.1 }}
  className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
>
          {/* Year badge */}
          <div className="flex items-center gap-2 mb-4">
            <Calendar size={16} className="text-emerald-600" />
            <span className="text-sm font-medium text-gray-600">Showing vacancies for</span>
            <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-700 text-sm font-semibold rounded-full">
              {currentYear}
            </span>
          </div>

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
              <p className="text-gray-500 text-lg mb-4">No publications found for {currentYear}.</p>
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
            /* Desktop table */
            <div className="overflow-hidden rounded-xl border border-gray-100">
              <table className="w-full text-sm" aria-label="Job vacancies">
                <thead>
                  <tr className="bg-emerald-50 border-b border-emerald-100">
                    <th className="px-5 py-3 text-left font-semibold text-gray-700 w-44">Date Posted</th>
                    <th className="px-5 py-3 text-left font-semibold text-gray-700">Position Title</th>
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
                      <td className="px-5 py-4 font-medium text-gray-900">{pub.title}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center space-x-1">

                          {/* View PDF */}
                          {pub.pdf_url && (
                            <a
                              href={pub.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                              title="View PDF"
                            >
                              <ExternalLink size={16} />
                            </a>
                          )}

                          {/* View details */}
                          <button
                            onClick={() => openViewModal(pub)}
                            className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <Eye size={16} />
                          </button>

                          {/* Edit */}
                          {(capabilities.canEdit || capabilities.canEditOwn) && (
                            <button
                              onClick={() => openEditModal(pub)}
                              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit"
                            >
                              <Edit size={16} />
                            </button>
                          )}

                          {/* Delete */}
                          <RoleGate allowedRoles={["admin", "publisher"]} userRole={userRole}>
                            <button
                              onClick={() => handleDelete(pub.publication_id)}
                              className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={16} />
                            </button>
                          </RoleGate>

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
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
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
                {/* Modal header */}
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-2xl font-bold text-gray-800">
                    {modalMode === "create" ? "Add Vacancy"
                      : modalMode === "edit"   ? "Edit Vacancy"
                      : "Vacancy Details"}
                  </h3>
                  <button
                    onClick={closeModal}
                    className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* ── View mode ── */}
                {modalMode === "view" && selected ? (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Position Title</h4>
                      <p className="text-gray-900 text-lg font-medium">{selected.title}</p>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Date Posted</h4>
                      <p className="text-gray-700">{formatDate(selected.created_at)}</p>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Document</h4>
                      {selected.pdf_url ? (
                        <a
                          href={selected.pdf_url}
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
                  /* ── Create / Edit form ── */
                  <form onSubmit={handleSubmit} className="space-y-5">

                    {/* Position Title */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Position Title <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                        placeholder="e.g. City Engineer III"
                        required
                        disabled={!!uploadProgress}
                      />
                    </div>

                    {/* PDF Upload */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        PDF Document <span className="text-red-500">*</span>
                      </label>

                      {/* File preview */}
                      {uploadedFileName && (
                        <div className="flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl mb-3">
                          <FileText size={20} className="text-emerald-600 shrink-0" />
                          <span className="text-sm text-emerald-800 font-medium truncate">{uploadedFileName}</span>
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
                        <span>{uploadProgress.startsWith("Uploading") ? "Uploading..." : uploadedFileName ? "Replace PDF" : "Upload PDF"}</span>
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

                    {/* API errors */}
                    {(createPublicationApi.error || updatePublicationApi.error) && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-sm text-red-600">
                          {createPublicationApi.error || updatePublicationApi.error}
                        </p>
                      </div>
                    )}

                    {/* Buttons */}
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
                          !formData.title ||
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