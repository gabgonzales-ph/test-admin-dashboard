//admin-spc-website-main\components\ChatbotFAQsTab.tsx

"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Edit, Trash2, X, Loader2, Briefcase, Search, ExternalLink } from 'lucide-react';
import { UserRole } from '@/context/AuthContext';
import { getUserCapabilities } from '@/components/RoleBasedAccess';
import { useGetServices, useCreateService, useUpdateService, useDeleteService } from '@/hooks/useChatbotServicesApi';
import { Service, CreateServicePayload } from '@/hooks/chatbotTypes';

const fadeInUp = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } };

interface ChatbotServicesTabProps { userRole?: UserRole }

interface ServiceFormData {
  name: string;
  slug: string;
  description: string;
  requirements: string;
  fees: string;
  processing_time: string;
  online_application_url: string;
}

const EMPTY_FORM: ServiceFormData = {
  name: '', slug: '', description: '', requirements: '',
  fees: '', processing_time: '', online_application_url: '',
};

function toSlug(str: string) {
  return str.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

export default function ChatbotServicesTab({ userRole }: ChatbotServicesTabProps) {
  const [services, setServices]             = useState<Service[]>([]);
  const [search, setSearch]                 = useState('');
  const [isModalOpen, setModalOpen]         = useState(false);
  const [modalMode, setModalMode]           = useState<'create' | 'edit' | 'view'>('create');
  const [selectedService, setSelected]      = useState<Service | null>(null);
  const [formData, setFormData]             = useState<ServiceFormData>(EMPTY_FORM);
  const [formError, setFormError]           = useState('');

  const capabilities     = getUserCapabilities(userRole);
  const getServicesApi   = useGetServices();
  const createServiceApi = useCreateService();
  const updateServiceApi = useUpdateService();
  const deleteServiceApi = useDeleteService();

  // ── Load ────────────────────────────────────────────────────────────

  const loadServices = async () => { await getServicesApi.execute(); };

  useEffect(() => { loadServices(); }, []);

  useEffect(() => {
    const raw = getServicesApi.data;
    if (!raw) { setServices([]); return; }
    setServices(Array.isArray(raw) ? raw : []);
  }, [getServicesApi.data]);

  // ── Modal helpers ────────────────────────────────────────────────────

  function openCreate() {
    setModalMode('create');
    setFormData(EMPTY_FORM);
    setSelected(null);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(svc: Service) {
    setModalMode('edit');
    setFormData({
      name:                   svc.name,
      slug:                   svc.slug,
      description:            svc.description            ?? '',
      requirements:           svc.requirements           ?? '',
      fees:                   svc.fees                   ?? '',
      processing_time:        svc.processing_time        ?? '',
      online_application_url: svc.online_application_url ?? '',
    });
    setSelected(svc);
    setFormError('');
    setModalOpen(true);
  }

  function openView(svc: Service) {
    setModalMode('view');
    setSelected(svc);
    setModalOpen(true);
  }

  // ── Auto-slug ────────────────────────────────────────────────────────

  function handleNameChange(value: string) {
    setFormData(p => ({
      ...p,
      name: value,
      ...(modalMode === 'create' ? { slug: toSlug(value) } : {}),
    }));
  }

  // ── Submit ───────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim() || !formData.slug.trim()) {
      setFormError('Name and slug are required.');
      return;
    }

    const payload: CreateServicePayload = {
      name:                   formData.name.trim(),
      slug:                   formData.slug.trim(),
      description:            formData.description.trim()            || null,
      requirements:           formData.requirements.trim()           || null,
      fees:                   formData.fees.trim()                   || null,
      processing_time:        formData.processing_time.trim()        || null,
      online_application_url: formData.online_application_url.trim() || null,
    };

    if (modalMode === 'create') {
      const res = await createServiceApi.execute(payload);
      if (!res) return;
    } else if (selectedService) {
      const res = await updateServiceApi.execute(selectedService.service_id, payload);
      if (!res) return;
    }

    setModalOpen(false);
    loadServices();
  }

  // ── Delete ───────────────────────────────────────────────────────────

  async function handleDelete(id: number) {
    if (!confirm('Delete this service? This may affect chatbot content.')) return;
    await deleteServiceApi.execute(id);
    loadServices();
  }

  // ── Filter ───────────────────────────────────────────────────────────

  const filtered = services.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.slug.toLowerCase().includes(search.toLowerCase())
  );

  const isLoading = createServiceApi.loading || updateServiceApi.loading;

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
            placeholder="Search services..."
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        {capabilities.canCreate && (
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            onClick={openCreate}
            className="flex items-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold shadow-lg transition-all"
          >
            <Plus size={16} /><span>Add <i>Serbisyo</i></span>
          </motion.button>
        )}
      </div>

      {/* Table */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl shadow-lg overflow-hidden"
      >
        {getServicesApi.loading ? (
          <div className="py-16 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500 mx-auto mb-3" />
            <p className="text-gray-500">Loading services...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Briefcase className="mx-auto text-gray-300 mb-3" size={48} />
            <p className="text-gray-500 mb-4">{search ? 'No services match your search.' : 'No services yet.'}</p>
            {capabilities.canCreate && !search && (
              <button onClick={openCreate}
                className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-medium transition-colors"
              >
                Add Your First Service
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50/60 border-b border-emerald-100">
                  <th className="text-left px-6 py-3 font-semibold text-gray-600">Name</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600">Slug</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600">Fees</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600">Processing Time</th>
                  <th className="text-left px-6 py-3 font-semibold text-gray-600">URL</th>
                  <th className="text-right px-6 py-3 font-semibold text-gray-600 w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(svc => (
                  <tr key={svc.service_id} className="hover:bg-emerald-50/30 transition-colors">
                    <td className="px-6 py-4 font-medium text-gray-800">
                      <p className="line-clamp-1">{svc.name}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-md font-mono text-xs">
                        {svc.slug}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600 max-w-[140px]">
                      <p className="line-clamp-1">{svc.fees ?? <span className="text-gray-300">—</span>}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      {svc.processing_time ?? <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-6 py-4">
                      {svc.online_application_url ? (
                        <a href={svc.online_application_url} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-600 hover:underline text-xs"
                        >
                          <ExternalLink size={12} /> Link
                        </a>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end space-x-1">
                        <button onClick={() => openView(svc)}
                          className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="View"
                        >
                          <ExternalLink size={15} />
                        </button>
                        {(capabilities.canEdit || capabilities.canEditOwn) && (
                          <button onClick={() => openEdit(svc)}
                            className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit size={15} />
                          </button>
                        )}
                        {capabilities.canDelete && (
                          <button onClick={() => handleDelete(svc.service_id)}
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
              className="bg-white rounded-2xl p-6 w-full max-w-xl shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-gray-800">
                  {modalMode === 'create' ? 'Add New Service' : modalMode === 'edit' ? 'Edit Service' : 'View Service'}
                </h3>
                <button onClick={() => setModalOpen(false)} disabled={isLoading}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                >
                  <X size={20} />
                </button>
              </div>

              {/* View mode */}
              {modalMode === 'view' && selectedService ? (
                <div className="space-y-4 text-sm">
                  {[
                    ['Name',             selectedService.name],
                    ['Slug',             selectedService.slug],
                    ['Description',      selectedService.description],
                    ['Requirements',     selectedService.requirements],
                    ['Fees',             selectedService.fees],
                    ['Processing Time',  selectedService.processing_time],
                    ['Application URL',  selectedService.online_application_url],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{label}</p>
                      {value
                        ? label === 'Application URL'
                          ? <a href={value!} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:underline break-all">{value}</a>
                          : <p className="text-gray-800 whitespace-pre-wrap">{value}</p>
                        : <p className="text-gray-400 italic">Not set</p>
                      }
                    </div>
                  ))}
                </div>
              ) : (
                /* Create / Edit form */
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Name <span className="text-red-500">*</span>
                      </label>
                      <input value={formData.name} onChange={e => handleNameChange(e.target.value)}
                        disabled={isLoading} placeholder="Citizens Charter"
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Slug <span className="text-red-500">*</span>
                      </label>
                      <input value={formData.slug} onChange={e => setFormData(p => ({ ...p, slug: toSlug(e.target.value) }))}
                        disabled={isLoading} placeholder="citizens-charter"
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {[
                    { key: 'description',            label: 'Description',         rows: 3, placeholder: 'Brief description of the service' },
                    { key: 'requirements',           label: 'Requirements',        rows: 3, placeholder: 'List of requirements...' },
                    { key: 'fees',                   label: 'Fees',                rows: 2, placeholder: 'e.g. ₱5.00 basic fee' },
                  ].map(({ key, label, rows, placeholder }) => (
                    <div key={key}>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
                      <textarea
                        value={formData[key as keyof ServiceFormData]}
                        onChange={e => setFormData(p => ({ ...p, [key]: e.target.value }))}
                        disabled={isLoading} rows={rows} placeholder={placeholder}
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 resize-none"
                      />
                    </div>
                  ))}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Processing Time</label>
                      <input value={formData.processing_time}
                        onChange={e => setFormData(p => ({ ...p, processing_time: e.target.value }))}
                        disabled={isLoading} placeholder="e.g. 1-3 working days"
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Application URL</label>
                      <input value={formData.online_application_url}
                        onChange={e => setFormData(p => ({ ...p, online_application_url: e.target.value }))}
                        disabled={isLoading} placeholder="https://..."
                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {(formError || createServiceApi.error || updateServiceApi.error) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                      {formError || createServiceApi.error || updateServiceApi.error}
                    </div>
                  )}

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
                        : <span>{modalMode === 'create' ? 'Create Serbisyo' : 'Update Serbisyo'}</span>
                      }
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
