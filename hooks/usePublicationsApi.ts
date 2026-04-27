import { useState, useEffect, useRef, useCallback as useApiCallback, useCallback } from "react";
import { useApi, ApiResponse } from "@/hooks";
import { uploadVacancyDocument } from "@/lib/supabase-upload";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Publication {
  publication_id: number;
  title: string;
  file_path: string;
  pdf_url: string | null;
  uploaded_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface PublicationFormData {
  title: string;
  file_path: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// ─── Internal API Hooks ──────────────────────────────────────────────────────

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

// ─── Main Controller Hook ────────────────────────────────────────────────────

export function usePublicationsApi() {
  const [isModalOpen, setIsModalOpen]     = useState(false);
  const [modalMode,   setModalMode]       = useState<"create" | "edit" | "view">("create");
  const [selected,    setSelected]        = useState<Publication | null>(null);
  const [formData,    setFormData]        = useState<PublicationFormData>({ title: "", file_path: "" });
  const [uploadProgress, setUploadProgress] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const getPublicationsApi  = useGetPublications();
  const createPublicationApi = useCreatePublication();
  const updatePublicationApi = useUpdatePublication();
  const deletePublicationApi = useDeletePublication();

  // Extract the execute function to provide a stable dependency for loadPublications
  const { execute: fetchPublications } = getPublicationsApi;

  const currentYear = String(new Date().getFullYear());

  const loadPublications = useCallback(async () => {
    try {
      await fetchPublications({ limit: 100, year: currentYear });
    } catch (err) {
      console.error("Error loading publications:", err);
    }
  }, [fetchPublications, currentYear]); // Stable dependency

  useEffect(() => {
    loadPublications();
  }, [loadPublications]);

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
    if (uploadProgress) return;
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
    if (!window.confirm("Are you sure you want to delete this publication?")) return;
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

  return {
    isModalOpen,
    modalMode,
    selected,
    formData,
    setFormData,
    uploadProgress,
    uploadedFileName,
    fileInputRef,
    currentYear,
    publications,
    getPublicationsApi,
    createPublicationApi,
    updatePublicationApi,
    openCreateModal,
    openEditModal,
    openViewModal,
    closeModal,
    handleFileSelect,
    handleDelete,
    handleSubmit,
    loadPublications,
  };
}