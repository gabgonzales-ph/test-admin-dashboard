"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Edit, Trash2, X, Loader2, HelpCircle, Search } from 'lucide-react';
import { UserRole } from '@/context/AuthContext';
import { getUserCapabilities } from '@/components/RoleBasedAccess';
import { useGetFaqs, useCreateFaq, useUpdateFaq, useDeleteFaq } from '@/hooks/useChatbotFaqsApi';
import { FAQ, CreateFAQPayload } from '@/hooks/chatbotTypes';

const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

interface ChatbotFAQsTabProps { userRole?: UserRole }

interface FAQFormData {
  question: string;
  answer: string;
  service_id: string;
  category_id: string;
}

const EMPTY_FORM: FAQFormData = { question: '', answer: '', service_id: '', category_id: '' };

export default function ChatbotFAQsTab({ userRole }: ChatbotFAQsTabProps) {
  const [faqs, setFaqs]               = useState<FAQ[]>([]);
  const [search, setSearch]           = useState('');
  const [isModalOpen, setModalOpen]   = useState(false);
  const [modalMode, setModalMode]     = useState<'create' | 'edit'>('create');
  const [selectedFaq, setSelectedFaq] = useState<FAQ | null>(null);
  const [formData, setFormData]       = useState<FAQFormData>(EMPTY_FORM);
  const [formError, setFormError]     = useState('');

  const capabilities = getUserCapabilities(userRole);
  const getFaqsApi   = useGetFaqs();
  const createFaqApi = useCreateFaq();
  const updateFaqApi = useUpdateFaq();
  const deleteFaqApi = useDeleteFaq();

  // ── Load ────────────────────────────────────────────────────────────

  const loadFaqs = async () => {
    await getFaqsApi.execute();
  };

  useEffect(() => { loadFaqs(); }, []);

  useEffect(() => {
    const raw = getFaqsApi.data;
    if (!raw) { setFaqs([]); return; }
    setFaqs(Array.isArray(raw) ? raw : []);
  }, [getFaqsApi.data]);

  // ── Modal helpers ────────────────────────────────────────────────────

  function openCreate() {
    setModalMode('create');
    setFormData(EMPTY_FORM);
    setSelectedFaq(null);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(faq: FAQ) {
    setModalMode('edit');
    setFormData({
      question:    faq.question,
      answer:      faq.answer,
      service_id:  faq.service_id  != null ? String(faq.service_id)  : '',
      category_id: faq.category_id != null ? String(faq.category_id) : '',
    });
    setSelectedFaq(faq);
    setFormError('');
    setModalOpen(true);
  }

  // ── Submit ───────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (!formData.question.trim() || !formData.answer.trim()) {
      setFormError('Question and answer are required.');
      return;
    }

    const payload: CreateFAQPayload = {
      question:    formData.question.trim(),
      answer:      formData.answer.trim(),
      service_id:  formData.service_id  ? Number(formData.service_id)  : null,
      category_id: formData.category_id ? Number(formData.category_id) : null,
    };

    if (modalMode === 'create') {
      const res = await createFaqApi.execute(payload);
      if (!res) return;
    } else if (selectedFaq) {
      const res = await updateFaqApi.execute(selectedFaq.faq_id, payload);
      if (!res) return;
    }

    setModalOpen(false);
    loadFaqs();
  }

  // ── Delete ───────────────────────────────────────────────────────────

  async function handleDelete(id: number) {
    if (!confirm('Delete this FAQ?')) return;
    await deleteFaqApi.execute(id);
    loadFaqs();
  }

  // ── Filter ───────────────────────────────────────────────────────────

  const filtered = faqs.filter(f =>
    f.question.toLowerCase().includes(search.toLowerCase()) ||
    f.answer.toLowerCase().includes(search.toLowerCase())
  );

  const isLoading = createFaqApi.loading || updateFaqApi.loading;

  // ── Render ───────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search FAQs..."
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        {capabilities.canCreate && (
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            onClick={openCreate}
            className="flex items-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold shadow-lg transition-all"
          >
            <Plus size={16} /><span>Add <i>Tanong</i></span>
          </motion.button>
        )}
      </div>

      {/* Table */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl shadow-lg overflow-hidden"
      >
        {getFaqsApi.loading ? (
          <div className="py-16 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500 mx-auto mb-3" />
            <p className="text-gray-500">Loading FAQs...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <HelpCircle className="mx-auto text-gray-300 mb-3" size={48} />
            <p className="text-gray-500 mb-4">{search ? 'No FAQs match your search.' : 'No FAQs yet.'}</p>
            {capabilities.canCreate && !search && (
              <button onClick={openCreate}
                className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-medium transition-colors"
              >
                Add Your First FAQ
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50/60 border-b border-emerald-100">
                  <th className="text-left px-6 py-3 font-semibold text-gray-600 w-8">#</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600 w-1/3">Question</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600">Answer</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600 w-24">Service ID</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600 w-28">Category ID</th>
                  <th className="text-right px-6 py-3 font-semibold text-gray-600 w-24">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((faq, i) => (
                  <tr key={faq.faq_id} className="hover:bg-emerald-50/30 transition-colors">
                    <td className="px-6 py-4 text-gray-400">{i + 1}</td>
                    <td className="px-6 py-4 font-medium text-gray-800 max-w-xs">
                      <p className="line-clamp-2">{faq.question}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-600 max-w-sm">
                      <p className="line-clamp-2">{faq.answer}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-500">
                      {faq.service_id ?? <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-6 py-4 text-gray-500">
                      {faq.category_id ?? <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end space-x-1">
                        {(capabilities.canEdit || capabilities.canEditOwn) && (
                          <button onClick={() => openEdit(faq)}
                            className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit size={15} />
                          </button>
                        )}
                        {capabilities.canDelete && (
                          <button onClick={() => handleDelete(faq.faq_id)}
                            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={15} />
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
            onClick={() => !isLoading && setModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              {/* Modal header */}
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-gray-800">
                  {modalMode === 'create' ? 'Add New FAQ' : 'Edit FAQ'}
                </h3>
                <button onClick={() => setModalOpen(false)} disabled={isLoading}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Question */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Question <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={formData.question}
                    onChange={e => setFormData(p => ({ ...p, question: e.target.value }))}
                    disabled={isLoading}
                    placeholder="e.g. What are the office hours?"
                    className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 text-sm"
                  />
                </div>

                {/* Answer */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Answer <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={formData.answer}
                    onChange={e => setFormData(p => ({ ...p, answer: e.target.value }))}
                    disabled={isLoading}
                    placeholder="Provide a clear, helpful answer..."
                    rows={5}
                    className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 text-sm resize-none"
                  />
                </div>

                {/* Service ID + Category ID */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Service ID</label>
                    <input
                      type="number"
                      value={formData.service_id}
                      onChange={e => setFormData(p => ({ ...p, service_id: e.target.value }))}
                      disabled={isLoading}
                      placeholder="Optional"
                      className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Category ID</label>
                    <input
                      type="number"
                      value={formData.category_id}
                      onChange={e => setFormData(p => ({ ...p, category_id: e.target.value }))}
                      disabled={isLoading}
                      placeholder="Optional"
                      className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 text-sm"
                    />
                  </div>
                </div>

                {/* Error */}
                {(formError || createFaqApi.error || updateFaqApi.error) && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                    {formError || createFaqApi.error || updateFaqApi.error}
                  </div>
                )}

                {/* Actions */}
                <div className="flex space-x-3 pt-2">
                  <button type="button" onClick={() => setModalOpen(false)} disabled={isLoading}
                    className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={isLoading}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50 flex items-center justify-center space-x-2"
                  >
                    {isLoading
                      ? <><Loader2 size={16} className="animate-spin" /><span>Saving...</span></>
                      : <span>{modalMode === 'create' ? 'Create Tanong' : 'Update Tanong'}</span>
                    }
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
