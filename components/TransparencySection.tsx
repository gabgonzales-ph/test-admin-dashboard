"use client"

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus, Edit, Trash2, Eye, X, Save, AlertCircle,
  FileText, Upload, Loader2, ToggleLeft, ToggleRight,
  ExternalLink, Filter, Scale, ScrollText, Briefcase,
  Gavel, HandCoins, BookOpen, Archive, ArchiveRestore,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import {
  useGetTransparencyDocuments,
  useGetArchivedTransparencyDocuments,
  useCreateTransparencyDocument,
  useUpdateTransparencyDocument,
  useDeleteTransparencyDocument,
  useRestoreTransparencyDocument,
  TransparencyDocument,
  TransparencyCategory,
  TransparencyStatus,
} from '@/hooks/useTransparencyApi'
import { apiUpload } from '@/hooks/apiRequest'

// ─── Constants ────────────────────────────────────────────────────────────────

const CATEGORIES: { id: TransparencyCategory; label: string; icon: React.ElementType }[] = [
  { id: 'city-ordinance-&-resolution',  label: 'City Ordinances & Resolutions',  icon: Scale      },
  { id: 'executive-order', label: 'Executive Orders',  icon: Briefcase  },
  { id: 'bids-awards',     label: 'Bids & Awards',     icon: Gavel      },
  { id: 'full-disclosure', label: 'Full Disclosure',   icon: BookOpen   },
  // { id: 'financial-aid',   label: 'Financial Aid',     icon: HandCoins  }, *temporarily closed 
]

const MONTH_OPTIONS = [
  { value: '1',  label: 'January'   }, { value: '2',  label: 'February' },
  { value: '3',  label: 'March'     }, { value: '4',  label: 'April'    },
  { value: '5',  label: 'May'       }, { value: '6',  label: 'June'     },
  { value: '7',  label: 'July'      }, { value: '8',  label: 'August'   },
  { value: '9',  label: 'September' }, { value: '10', label: 'October'  },
  { value: '11', label: 'November'  }, { value: '12', label: 'December' },
]

const currentYear = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => String(currentYear - i))

// ─── Animation variants ───────────────────────────────────────────────────────

const fadeInUp = {
  hidden:  { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0  },
}

const listContainer = {
  hidden:  {},
  visible: { transition: { staggerChildren: 0.05 } },
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface FormData {
  category:      TransparencyCategory
  title:         string
  date_passed:   string
  document_path: string
  status:        TransparencyStatus
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TransparencySection() {
  const { user, hasPermission, isAdmin } = useAuth()

  // ── View mode
  const [viewMode, setViewMode] = useState<'active' | 'archives'>('active')

  // ── Filters
  const [activeCategory, setActiveCategory] = useState<TransparencyCategory>('city-ordinance-&-resolution')
  const [filterStatus,   setFilterStatus]   = useState<'all' | TransparencyStatus>('all')
  const [filterYear,     setFilterYear]     = useState('')
  const [filterMonth,    setFilterMonth]    = useState('')
  const [search,         setSearch]         = useState('')

  // ── Modal
  const [showModal,      setShowModal]     = useState(false)
  const [modalMode,      setModalMode]     = useState<'create' | 'edit' | 'view'>('create')
  const [selected,       setSelected]      = useState<TransparencyDocument | null>(null)
  const [formData,       setFormData]      = useState<FormData>({
    category:      'city-ordinance-&-resolution',
    title:         '',
    date_passed:   '',
    document_path: '',
    status:        'active',
  })

  // ── Archive confirm
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)
  const [toArchive,           setToArchive]           = useState<TransparencyDocument | null>(null)

  // ── Upload
  const [uploadProgress,  setUploadProgress]  = useState('')
  const [documentFileName, setDocumentFileName] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // ── API hooks
  const getDocsApi     = useGetTransparencyDocuments()
  const getArchivesApi = useGetArchivedTransparencyDocuments()
  const createDocApi   = useCreateTransparencyDocument()
  const updateDocApi   = useUpdateTransparencyDocument()
  const deleteDocApi   = useDeleteTransparencyDocument()
  const restoreDocApi  = useRestoreTransparencyDocument()

  const activeApi = viewMode === 'active' ? getDocsApi : getArchivesApi

  // ─── Data ──────────────────────────────────────────────────────────────────

  const documents: TransparencyDocument[] = (() => {
    const raw = activeApi.data as { data?: TransparencyDocument[] } | TransparencyDocument[] | null
    if (!raw) return []
    if (Array.isArray(raw)) return raw
    return raw.data ?? []
  })()

  const { execute: executeGetDocs }     = getDocsApi
  const { execute: executeGetArchives } = getArchivesApi

  const loadDocuments = useCallback(async () => {
    if (viewMode === 'active') {
      await executeGetDocs({
        category: activeCategory,
        ...(filterStatus !== 'all' && { status: filterStatus }),
        ...(filterYear && { year: filterYear }),
        ...(filterMonth && { month: filterMonth }),
        ...(search     && { search }),
        limit: 100,
      })
    } else {
      await executeGetArchives({
        category: activeCategory,
        ...(filterYear && { year: filterYear }),
        ...(filterMonth && { month: filterMonth }),
        ...(search     && { search }),
        limit: 100,
      })
    }
  }, [executeGetDocs, executeGetArchives, viewMode, activeCategory, filterStatus, filterYear, filterMonth, search])

  useEffect(() => { loadDocuments() }, [loadDocuments])

  // ─── Modal helpers ─────────────────────────────────────────────────────────

  const openCreateModal = () => {
    setModalMode('create')
    setSelected(null)
    setFormData({
      category:      activeCategory,
      title:         '',
      date_passed:   new Date().toISOString().split('T')[0],
      document_path: '',
      status:        'active',
    })
    setDocumentFileName('')
    setUploadProgress('')
    setShowModal(true)
  }

  const openEditModal = (doc: TransparencyDocument) => {
    setModalMode('edit')
    setSelected(doc)
    setFormData({
      category:      doc.category,
      title:         doc.title,
      date_passed:   doc.date_passed
        ? new Date(doc.date_passed).toISOString().split('T')[0]
        : '',
      document_path: doc.document_path ?? '',
      status:        doc.status,
    })
    setDocumentFileName(doc.document_path ? 'Attached File' : '')
    setShowModal(true)
  }

  const openViewModal = (doc: TransparencyDocument) => {
    setModalMode('view')
    setSelected(doc)
    setShowModal(true)
  }

  // ─── Upload ────────────────────────────────────────────────────────────────

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    
    setUploadProgress('Uploading...')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('category', formData.category)

      const response = await apiUpload<{ path: string; fileName: string }>(
        '/upload/transparency',
        fd
      )

      if (response.data?.path) {
        setFormData(prev => ({ ...prev, document_path: response.data.path }))
        setDocumentFileName(file.name)
      } else {
        throw new Error('Upload failed')
      }
    } catch (err: any) {
      alert(err?.error?.message || err?.message || 'Upload error')
    } finally {
      setUploadProgress('')
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleRemoveDocument = () => {
    setFormData(prev => ({ ...prev, document_path: '' }))
    setDocumentFileName('')
  }

  // ─── Submit ────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const payload = {
      category:      formData.category,
      title:         formData.title,
      date_passed:   formData.date_passed || null,
      document_path: formData.document_path || null,
    }

    if (modalMode === 'create') {
      const res = await createDocApi.execute(payload)
      if (res?.success) { await loadDocuments(); setShowModal(false) }
    } else if (modalMode === 'edit' && selected) {
      const res = await updateDocApi.execute(selected.document_id, {
        ...payload,
        status: formData.status,
      })
      if (res?.success) { await loadDocuments(); setShowModal(false) }
    }
  }

  // ─── Status toggle ─────────────────────────────────────────────────────────

  const handleToggleStatus = async (doc: TransparencyDocument) => {
    const newStatus: TransparencyStatus = doc.status === 'active' ? 'repealed' : 'active'
    const res = await updateDocApi.execute(doc.document_id, { status: newStatus })
    if (res?.success) loadDocuments()
  }

  // ─── Archive ───────────────────────────────────────────────────────────────

  const confirmArchive = (doc: TransparencyDocument) => {
    setToArchive(doc)
    setShowArchiveConfirm(true)
  }

  const handleArchive = async () => {
    if (!toArchive) return
    const res = await deleteDocApi.execute(toArchive.document_id)
    if (res?.success) {
      await loadDocuments()
      setShowArchiveConfirm(false)
      setToArchive(null)
    }
  }

  // ─── Restore ───────────────────────────────────────────────────────────────

  const handleRestore = async (doc: TransparencyDocument) => {
    const res = await restoreDocApi.execute(doc.document_id)
    if (res?.success) loadDocuments()
  }

  // ─── Permissions ───────────────────────────────────────────────────────────

  const canEdit = (doc: TransparencyDocument) =>
    hasPermission('transparency')

  const activeCategoryLabel = CATEGORIES.find(c => c.id === activeCategory)?.label ?? ''

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* Header */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible"
        className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">Transparency</h2>
            <p className="text-gray-600">
              {viewMode === 'archives'
                ? 'Archived documents — restore to bring them back to the active list'
                : isAdmin()
                  ? 'Manage all transparency documents across categories'
                  : 'View and manage your uploaded documents'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode(v => v === 'active' ? 'archives' : 'active')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium border transition-colors ${
                viewMode === 'archives'
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              <Archive size={17} />
              <span>{viewMode === 'archives' ? 'Back to Active' : 'Archives'}</span>
            </button>
            {viewMode === 'active' && hasPermission('transparency') && (
              <button
                onClick={openCreateModal}
                className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-lg font-semibold shadow-sm hover:shadow-md transition-all duration-200"
              >
                <Plus size={20} /><span>Add Document</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Category tabs */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.05 }}
        className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200"
      >
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { setActiveCategory(id); setFilterYear(''); setFilterMonth(''); setSearch('') }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                activeCategory === id
                  ? 'bg-gradient-to-r from-green-500 to-emerald-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <Icon size={15} />{label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="text-gray-500" size={18} />

          {/* Status (active view only — archived docs keep whatever status they had) */}
          {viewMode === 'active' && (
            <div className="flex gap-2">
              {(['all', 'active', 'repealed'] as const).map(s => (
                <button key={s} onClick={() => setFilterStatus(s)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    filterStatus === s
                      ? 'bg-gradient-to-r from-green-500 to-emerald-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          )}

          {/* Month */}
          <select
            value={filterMonth}
            onChange={e => setFilterMonth(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <option value="">All months</option>
            {MONTH_OPTIONS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>

          {/* Year */}
          <select
            value={filterYear}
            onChange={e => setFilterYear(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <option value="">All years</option>
            {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>

          {/* Search */}
          <input
            type="text"
            placeholder="Search titles..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 w-52"
          />

          {activeApi.pagination && (
            <span className="ml-auto text-sm text-gray-500">
              {activeApi.pagination.total} document(s)
            </span>
          )}
        </div>
      </motion.div>

      {/* Loading */}
      {activeApi.loading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600" />
        </div>
      )}

      {/* Error */}
      {activeApi.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-800">
            <AlertCircle className="w-5 h-5" />
            <span>{activeApi.error}</span>
          </div>
        </div>
      )}

      {/* Document list */}
      {!activeApi.loading && (
        <motion.div variants={fadeInUp} initial="hidden" animate="visible" transition={{ delay: 0.15 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200"
        >
          <h3 className="text-lg font-semibold text-gray-700 mb-4">
            {activeCategoryLabel}{viewMode === 'archives' ? ' · Archived' : ''}
          </h3>

          {documents.length === 0 ? (
            <div className="text-center py-12">
              {viewMode === 'archives'
                ? <Archive className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                : <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />}
              <p className="text-gray-500">
                {viewMode === 'archives' ? 'No archived documents.' : 'No documents found.'}
              </p>
            </div>
          ) : (
            <motion.div className="space-y-3" initial="hidden" animate="visible" variants={listContainer}>
              {documents.map(doc => (
                <motion.div key={doc.document_id} variants={fadeInUp}
                  className="bg-gray-50 border border-gray-200 rounded-xl p-5 hover:shadow-md hover:border-gray-300 transition-all duration-300"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-3 mb-2">
                        <FileText className="mt-0.5 w-5 h-5 text-emerald-500 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-gray-900 font-medium leading-snug">{doc.title}</p>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-gray-500">
                            {doc.date_passed && (
                              <span>{new Date(doc.date_passed).toLocaleDateString()}</span>
                            )}
                            {doc.year && <span>· {doc.year}</span>}
                            {doc.uploader && <span>· {doc.uploader.username}</span>}
                          </div>
                        </div>
                        <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium border ${
                          doc.status === 'active'
                            ? 'bg-green-100 text-green-700 border-green-200'
                            : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}>
                          {doc.status === 'active' ? 'Active' : 'Repealed'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button onClick={() => openViewModal(doc)}
                        className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                        title="View"
                      >
                        <Eye size={17} />
                      </button>

                      {viewMode === 'archives' ? (
                        canEdit(doc) && (
                          <button onClick={() => handleRestore(doc)}
                            disabled={restoreDocApi.loading}
                            className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors disabled:opacity-50"
                            title="Restore"
                          >
                            <ArchiveRestore size={17} />
                          </button>
                        )
                      ) : (
                        canEdit(doc) && (
                          <>
                            <button onClick={() => openEditModal(doc)}
                              className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit"
                            >
                              <Edit size={17} />
                            </button>
                            <button onClick={() => handleToggleStatus(doc)}
                              className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                              title={doc.status === 'active' ? 'Set Repealed' : 'Set Active'}
                            >
                              {doc.status === 'active'
                                ? <ToggleRight size={20} className="text-emerald-600" />
                                : <ToggleLeft  size={20} />}
                            </button>
                            <button onClick={() => confirmArchive(doc)}
                              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Archive"
                            >
                              <Trash2 size={17} />
                            </button>
                          </>
                        )
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}
        </motion.div>
      )}

      {/* Create / Edit Modal */}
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
                  {modalMode === 'create' ? 'Add Document' : 'Edit Document'}
                </h3>
                <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">

                {/* Category */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Category *</label>
                  <select
                    required
                    value={formData.category}
                    onChange={e => setFormData(prev => ({ ...prev, category: e.target.value as TransparencyCategory }))}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  >
                    {CATEGORIES.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Title *</label>
                  <input
                    type="text" required value={formData.title}
                    onChange={e => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Full title of the document"
                  />
                </div>

                {/* Date Passed */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Date Passed</label>
                  <input
                    type="date" value={formData.date_passed}
                    onChange={e => setFormData(prev => ({ ...prev, date_passed: e.target.value }))}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-400 mt-1">Year and month are derived from this date for grouping and filtering on the portal.</p>
                </div>

                {/* Status (edit only) */}
                {modalMode === 'edit' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                    <select
                      value={formData.status}
                      onChange={e => setFormData(prev => ({ ...prev, status: e.target.value as TransparencyStatus }))}
                      className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    >
                      <option value="active">Active</option>
                      <option value="repealed">Repealed</option>
                    </select>
                  </div>
                )}

                {/* PDF Upload */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">PDF Document</label>
                  {documentFileName && (
                    <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg mb-2">
                      <div className="flex items-center gap-2">
                        <FileText className="text-green-600" size={18} />
                        <span className="text-sm text-green-800 font-medium truncate">{documentFileName}</span>
                      </div>
                      <button type="button" onClick={handleRemoveDocument}
                        className="p-1 text-red-500 hover:bg-red-100 rounded transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={!!uploadProgress}
                      className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                    >
                      {uploadProgress
                        ? <Loader2 className="animate-spin" size={15} />
                        : <Upload size={15} />}
                      <span>{uploadProgress || (documentFileName ? 'Replace PDF' : 'Upload PDF')}</span>
                    </button>
                    <input ref={fileInputRef} type="file" accept=".pdf" onChange={handleDocumentUpload} className="hidden" />
                    <span className="text-xs text-gray-400">PDF only · max 10MB</span>
                  </div>
                </div>

                {/* Errors */}
                {(createDocApi.error || updateDocApi.error) && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <p className="text-sm text-red-800">{createDocApi.error || updateDocApi.error}</p>
                  </div>
                )}

                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <button type="button" onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createDocApi.loading || updateDocApi.loading || !!uploadProgress}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                  >
                    {createDocApi.loading || updateDocApi.loading
                      ? <><Loader2 size={15} className="animate-spin" /><span>Saving...</span></>
                      : <><Save className="w-4 h-4" /><span>{modalMode === 'create' ? 'Create' : 'Update'}</span></>}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View Modal */}
      <AnimatePresence>
        {showModal && modalMode === 'view' && selected && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
                <h3 className="text-xl font-bold text-gray-900">Document Details</h3>
                <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Category</label>
                  <p className="text-gray-800">{CATEGORIES.find(c => c.id === selected.category)?.label}</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Title</label>
                  <p className="text-gray-900 font-medium">{selected.title}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {selected.date_passed && (
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Date Passed</label>
                      <p className="text-gray-800">{new Date(selected.date_passed).toLocaleDateString()}</p>
                    </div>
                  )}
                  {selected.year && (
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Year</label>
                      <p className="text-gray-800">{selected.year}</p>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Status</label>
                  <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                    selected.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {selected.status === 'active' ? 'Active' : 'Repealed'}
                  </span>
                  {selected.is_archived && (
                    <span className="inline-block ml-2 px-3 py-1 rounded-full text-sm font-medium bg-amber-100 text-amber-700">
                      Archived
                    </span>
                  )}
                </div>
                {selected.uploader && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Uploaded By</label>
                    <p className="text-gray-800">{selected.uploader.username}</p>
                  </div>
                )}
                {selected.pdf_url && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Document</label>
                    <a href={selected.pdf_url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium"
                    >
                      <ExternalLink size={15} />Open PDF
                    </a>
                  </div>
                )}
                <div className="pt-4 border-t border-gray-200">
                  <button onClick={() => setShowModal(false)}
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

      {/* Archive Confirm */}
      <AnimatePresence>
        {showArchiveConfirm && toArchive && (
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
                <h3 className="text-xl font-bold text-gray-900">Archive Document</h3>
              </div>
              <p className="text-gray-600 mb-6">
                Move <strong>{toArchive.title}</strong> to Archives? It will be marked as <strong>Repealed</strong> and removed from the active list. You can restore it anytime from the Archives view — it will stay Repealed until you toggle it back to Active.
              </p>
              {deleteDocApi.error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                  <p className="text-sm text-red-800">{deleteDocApi.error}</p>
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => { setShowArchiveConfirm(false); setToArchive(null) }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleArchive}
                  disabled={deleteDocApi.loading}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {deleteDocApi.loading ? 'Archiving...' : 'Archive'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}