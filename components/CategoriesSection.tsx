//admin-spc-website-main\components\CategoriesSection.tsx

"use client"

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FolderTree,
  Plus,
  Edit,
  Trash2,
  ChevronRight,
  ChevronDown,
  X,
  Folder,
  FolderOpen,
  AlertCircle,
  LayoutList,
  Network,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  useCreateCategory,
  useDeleteCategory,
  useGetCategoryTree,
  useUpdateCategory,
} from "@/hooks";
import dynamic from "next/dynamic";

const CategoryTreeVisualization = dynamic(
  () => import("@/components/CategoryTreeVisualization"),
  { ssr: false }
);

// --- TYPES ---
interface Category {
  category_id: number;
  name: string;
  slug: string;
  description?: string;
  parent_category_id?: number | null;
  created_at: string;
  updated_at: string;
  children?: Category[];
}

interface CategoryFormData {
  name: string;
  slug: string;
  description: string;
  parent_category_id: number | null;
}

// --- HELPERS ---
const generateSlug = (name: string) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const listContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.05,
    },
  },
};

// --- COMPONENT ---
export default function CategoriesSection() {
  const { hasPermission } = useAuth();
  const canManageCategories = hasPermission('categories');

  const [viewMode, setViewMode] = useState<'list' | 'tree'>('list');
  const [categories, setCategories] = useState<Category[]>([]);
  const [expandedCategories, setExpandedCategories] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);

  const [formData, setFormData] = useState<CategoryFormData>({
    name: "",
    slug: "",
    description: "",
    parent_category_id: null,
  });

  const getCategoriesTreeApi = useGetCategoryTree();
  const createCategoryApi = useCreateCategory();
  const updateCategoryApi = useUpdateCategory();
  const deleteCategoryApi = useDeleteCategory();

  // Optimized fetch function
  const fetchCategories = useCallback(async () => {
    const response = await getCategoriesTreeApi.execute();
    if (response?.data && Array.isArray(response.data)) {
      setCategories(response.data as Category[]);
    } else {
      setCategories([]);
    }
  }, [getCategoriesTreeApi.execute]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const toggleExpand = (categoryId: number) => {
    setExpandedCategories((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(categoryId)) newSet.delete(categoryId);
      else newSet.add(categoryId);
      return newSet;
    });
  };

  const openCreateModal = (parentCategory?: Category) => {
    setModalMode('create');
    setSelectedCategory(null);
    setFormData({
      name: "",
      slug: "",
      description: "",
      parent_category_id: parentCategory ? parentCategory.category_id : null,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (category: Category) => {
    setModalMode('edit');
    setSelectedCategory(category);
    setFormData({
      name: category.name,
      slug: category.slug,
      description: category.description || "",
      parent_category_id: category.parent_category_id || null,
    });
    setIsModalOpen(true);
  };

  const openDeleteModal = (category: Category) => {
    setCategoryToDelete(category);
    setIsDeleteModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let success = false;
    if (modalMode === 'create') {
      const res = await createCategoryApi.execute(formData);
      success = !!res;
    } else if (modalMode === 'edit' && selectedCategory) {
      const res = await updateCategoryApi.execute(selectedCategory.category_id, formData);
      success = !!res;
    }
    if (success) {
      fetchCategories();
      setIsModalOpen(false);
    }
  };

  const handleDelete = async () => {
    if (!categoryToDelete) return;
    const success = await deleteCategoryApi.execute(categoryToDelete.category_id);
    if (success) {
      fetchCategories();
      setIsDeleteModalOpen(false);
      setCategoryToDelete(null);
    }
  };

  const handleNameChange = (name: string) => {
    setFormData(prev => ({ ...prev, name, slug: generateSlug(name) }));
  };

  const flattenCategories = (cats: Category[], level = 0, exclude?: number): Array<{ category: Category; level: number }> => {
    return cats.reduce((acc, cat) => {
      if (cat.category_id === exclude) return acc;
      acc.push({ category: cat, level });
      if (cat.children?.length) {
        acc.push(...flattenCategories(cat.children, level + 1, exclude));
      }
      return acc;
    }, [] as Array<{ category: Category; level: number }>);
  };

  const renderCategoryTree = (cats: Category[], level = 0): React.ReactNode => {
    return cats.map((category) => (
      <div key={category.category_id} className="w-full">
        <motion.div
          variants={fadeInUp}
          style={{ marginLeft: level > 0 ? `${level * 1.5}rem` : '0rem' }}
          className="bg-white border border-emerald-200/50 rounded-xl hover:shadow-md hover:border-emerald-300 transition-all duration-200 flex flex-row items-center space-x-4 p-4 mb-3"
        >
          {/* Icon & Expander */}
          <div className="flex items-center space-x-2 w-12 shrink-0">
            {category.children?.length ? (
              <button
                onClick={() => toggleExpand(category.category_id)}
                className="p-1 text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                aria-label={expandedCategories.has(category.category_id) ? "Collapse" : "Expand"}
              >
                {expandedCategories.has(category.category_id) ? (
                  <ChevronDown size={18} />
                ) : (
                  <ChevronRight size={18} />
                )}
              </button>
            ) : (
              <span className="w-7" />
            )}
            {expandedCategories.has(category.category_id) && category.children?.length ? (
              <FolderOpen size={20} className="text-emerald-600" />
            ) : (
              <Folder size={20} className="text-gray-500" />
            )}
          </div>

          {/* Category Info */}
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 text-base">{category.name}</h3>
            <p className="text-sm text-gray-600 mt-0.5">{category.description || 'No description'}</p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-1 shrink-0">
            {canManageCategories && (
              <button
                onClick={() => openCreateModal(category)}
                className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                title="Add subcategory"
              >
                <Plus size={16} />
              </button>
            )}
            {canManageCategories && (
              <button
                onClick={() => openEditModal(category)}
                className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                title="Edit"
              >
                <Edit size={16} />
              </button>
            )}
            {canManageCategories && (
              <button
                onClick={() => openDeleteModal(category)}
                className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </motion.div>

        {/* Children */}
        {expandedCategories.has(category.category_id) && category.children && category.children.length > 0 && (
          <motion.div
            className="w-full"
            initial="hidden"
            animate="visible"
            variants={listContainer}
          >
            {renderCategoryTree(category.children, level + 1)}
          </motion.div>
        )}
      </div>
    ));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">Categories Management</h2>
            <p className="text-gray-600">Organize your content into a hierarchical structure.</p>
          </div>
          {canManageCategories && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => openCreateModal()}
              className="flex items-center space-x-2 px-6 py-2 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200"
            >
              <Plus size={16} />
              <span>Add Category</span>
            </motion.button>
          )}
        </div>
      </motion.div>

      {/* Controls */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-4 shadow-lg"
      >
        <div className="flex items-center space-x-4">
          <div className="flex bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-lg p-1">
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-2 px-3 py-1 rounded text-sm font-medium transition-all duration-200 ${
                viewMode === 'list' ? 'bg-emerald-500 text-white shadow-sm' : 'text-gray-600 hover:text-emerald-600'
              }`}
            >
              <LayoutList size={14}/> List View
            </button>
            <button
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-2 px-3 py-1 rounded text-sm font-medium transition-all duration-200 ${
                viewMode === 'tree' ? 'bg-emerald-500 text-white shadow-sm' : 'text-gray-600 hover:text-emerald-600'
              }`}
            >
              <Network size={14}/> Tree View
            </button>
          </div>
        </div>
      </motion.div>

      {/* Content */}
      <motion.div
        variants={fadeInUp}
        initial="hidden"
        animate="visible"
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        {getCategoriesTreeApi.loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4"></div>
            <p className="text-gray-500">Loading categories...</p>
          </div>
        ) : getCategoriesTreeApi.error ? (
          <div className="text-center py-12">
            <p className="text-red-600 mb-4">{getCategoriesTreeApi.error}</p>
            <button
              onClick={fetchCategories}
              className="px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
            >
              Retry
            </button>
          </div>
        ) : categories.length === 0 ? (
          <div className="text-center py-12">
            <FolderTree className="mx-auto text-gray-300 mb-4" size={64} />
            <p className="text-gray-500 text-lg mb-4">No categories found.</p>
            {canManageCategories && (
              <button
                onClick={() => openCreateModal()}
                className="px-6 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
              >
                Create Your First Category
              </button>
            )}
          </div>
        ) : viewMode === 'tree' ? (
          <CategoryTreeVisualization />
        ) : (
          <motion.div
            className="w-full"
            initial="hidden"
            animate="visible"
            variants={listContainer}
          >
            {renderCategoryTree(categories)}
          </motion.div>
        )}
      </motion.div>

      {/* Create/Edit Modal */}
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
              className="bg-white rounded-2xl p-6 w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-800">
                  {modalMode === 'create' ? 'Create New Category' : 'Edit Category'}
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Category Name *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Slug (URL-friendly) *</label>
                  <input
                    type="text"
                    value={formData.slug}
                    onChange={(e) => setFormData(prev => ({ ...prev, slug: e.target.value }))}
                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Parent Category</label>
                  <select
                    value={formData.parent_category_id || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, parent_category_id: e.target.value ? parseInt(e.target.value) : null }))}
                    className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">None (Root Category)</option>
                    {flattenCategories(categories, 0, selectedCategory?.category_id).map(({ category, level }) => (
                      <option key={category.category_id} value={category.category_id}>
                        {'— '.repeat(level)}{category.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(createCategoryApi.error || updateCategoryApi.error) && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                    <p className="text-sm text-red-600">{createCategoryApi.error || updateCategoryApi.error}</p>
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
                    disabled={createCategoryApi.loading || updateCategoryApi.loading}
                    className="flex-1 px-4 py-3 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                  >
                    {createCategoryApi.loading || updateCategoryApi.loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>{modalMode === 'create' ? 'Create Category' : 'Update Category'}</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {isDeleteModalOpen && categoryToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl"
            >
              <div className="flex flex-col items-center text-center">
                <div className="p-3 bg-red-100 rounded-full mb-4">
                  <AlertCircle className="w-8 h-8 text-red-600" />
                </div>
                <h3 className="text-xl font-bold text-gray-800">Confirm Deletion</h3>
                <p className="text-gray-600 mt-2 mb-4">
                  Are you sure you want to delete the category &quot;{categoryToDelete.name}&quot;?
                  {categoryToDelete.children && categoryToDelete.children.length > 0 ? (
                    <span className="block font-semibold text-red-500 mt-2">This will also affect its {categoryToDelete.children.length} children.</span>
                  ) : ' This action cannot be undone.'}
                </p>

                {deleteCategoryApi.error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-left w-full mb-4">
                    <p className="text-sm text-red-600">{deleteCategoryApi.error}</p>
                  </div>
                )}

                <div className="flex space-x-3 w-full">
                  <button
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDelete}
                    disabled={deleteCategoryApi.loading}
                    className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                  >
                    {deleteCategoryApi.loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Deleting...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 size={16} />
                        <span>Delete</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}