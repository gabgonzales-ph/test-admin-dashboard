"use client";

import React, { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ReactFlow, {
  Node,
  Edge,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  Handle,
  Position,
  NodeProps,
} from "reactflow";
import "reactflow/dist/style.css";
import {
  FolderTree,
  Plus,
  Edit2,
  Trash2,
  X,
  Save,
  AlertCircle,
  Search,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  useCreateCategory,
  useDeleteCategory,
  useGetCategoryTree,
  useUpdateCategory,
} from "@/hooks/useApi";

// --- TYPES ---
interface Category {
  category_id: number;
  name: string;
  slug: string;
  description?: string;
  parent_category_id?: number | null;
  created_at: string;
  updated_at: string;
  children?: Category[]; // UPDATED: Changed from 'subcategories'
}

interface CategoryFormData {
  name: string;
  slug: string;
  description: string;
  parent_category_id: number | null;
}

interface CustomNodeData {
  category: Category;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
  onAddChild: (category: Category) => void;
  isHighlighted?: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canCreate: boolean;
}

// Helper function to generate a URL-friendly slug
const generateSlug = (name: string) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

// Convert category tree to ReactFlow nodes and edges
const convertToNodesAndEdges = (
  categories: Category[],
  parentId: string | null = null,
  level = 0,
  xOffset = 0
): { nodes: Node<CustomNodeData>[]; edges: Edge[] } => {
  let nodes: Node<CustomNodeData>[] = [];
  let edges: Edge[] = [];
  let currentX = xOffset;

  categories.forEach((category, index) => {
    const nodeId = `category-${category.category_id}`;
    const node: Node<CustomNodeData> = {
      id: nodeId,
      type: "categoryNode",
      position: { x: currentX, y: level * 150 },
      data: {
        category,
        onEdit: () => {},
        onDelete: () => {},
        onAddChild: () => {},
        isHighlighted: false,
        canEdit: false,
        canDelete: false,
        canCreate: false,
      },
    };

    nodes.push(node);

    if (parentId) {
      edges.push({
        id: `edge-${parentId}-${nodeId}`,
        source: parentId,
        target: nodeId,
        type: "smoothstep",
        animated: true,
        style: { stroke: "#8b5cf6", strokeWidth: 2 },
      });
    }

    if (category.children && category.children.length > 0) {
      const childResult = convertToNodesAndEdges(
        category.children,
        nodeId,
        level + 1,
        currentX
      );
      nodes = nodes.concat(childResult.nodes);
      edges = edges.concat(childResult.edges);
      currentX += childResult.nodes.length * 250;
    } else {
      currentX += 250;
    }
  });

  return { nodes, edges };
};
// Custom Node Component
function CategoryNode({ data }: NodeProps<CustomNodeData>) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      whileHover={{ scale: 1.05 }}
      className={`relative bg-white rounded-lg border-2 p-4 min-w-[200px] shadow-lg transition-all ${
        data.isHighlighted
          ? "border-yellow-400 bg-yellow-50"
          : "border-green-300 hover:border-green-500"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="w-3 h-3 bg-green-500! border-2 border-white"
      />

      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h4 className="font-semibold text-gray-900 truncate">
              {data.category.name}
            </h4>
            <p className="text-xs text-gray-500 truncate">
              {data.category.slug}
            </p>
          </div>
        </div>

        {data.category.description && (
          <p className="text-xs text-gray-600 line-clamp-2">
            {data.category.description}
          </p>
        )}

        {/* Action Buttons */}
        <AnimatePresence>
          {isHovered && (data.canCreate || data.canEdit || data.canDelete) && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex gap-1 pt-2 border-t border-gray-200"
            >
              {data.canCreate && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    data.onAddChild(data.category);
                  }}
                  className="flex-1 p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                  title="Add subcategory"
                >
                  <Plus className="w-3 h-3 mx-auto" />
                </button>
              )}
              {data.canEdit && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    data.onEdit(data.category);
                  }}
                  className="flex-1 p-1.5 text-amber-600 hover:bg-amber-50 rounded transition-colors"
                  title="Edit"
                >
                  <Edit2 className="w-3 h-3 mx-auto" />
                </button>
              )}
              {data.canDelete && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    data.onDelete(data.category);
                  }}
                  className="flex-1 p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-3 h-3 mx-auto" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 bg-emerald-500! border-2 border-white"
      />
    </motion.div>
  );
}

const nodeTypes = {
  categoryNode: CategoryNode,
};

export default function CategoryTreeVisualization() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<Set<string>>(new Set());

  const [formData, setFormData] = useState<CategoryFormData>({
    name: "",
    slug: "",
    description: "",
    parent_category_id: null,
  });

  // API hooks
  const getCategoriesTreeApi = useGetCategoryTree();
  const createCategoryApi = useCreateCategory();
  const updateCategoryApi = useUpdateCategory();
  const deleteCategoryApi = useDeleteCategory();

  // Check permissions
  const canCreate = user?.role === 'admin' || user?.role === 'publisher';
  const canEdit = user?.role === 'admin' || user?.role === 'publisher';
  const canDelete = user?.role === 'admin' || user?.role === 'publisher';

  // Fetch categories tree
  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    const response = await getCategoriesTreeApi.execute();
    if (response?.data && Array.isArray(response.data)) {
      setCategories(response.data);
    } else {
      setCategories([]);
    }
  };

  // Convert category tree to nodes and edges
  useEffect(() => {
    if (categories.length > 0) {
      const { nodes: newNodes, edges: newEdges } = convertToNodesAndEdges(categories);
      
      // Update nodes with callback functions and permissions
      const nodesWithCallbacks = newNodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          onEdit: handleEdit,
          onDelete: handleDeleteClick,
          onAddChild: handleAddChild,
          canEdit,
          canDelete,
          canCreate,
        },
      }));

      setNodes(nodesWithCallbacks);
      setEdges(newEdges);
    } else {
      setNodes([]);
      setEdges([]);
    }
  }, [categories, canEdit, canDelete, canCreate]);

  // Search functionality
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchingIds = new Set<string>();

      nodes.forEach((node) => {
        const category = (node.data as CustomNodeData).category;
        if (
          category.name.toLowerCase().includes(query) ||
          category.slug.toLowerCase().includes(query) ||
          category.description?.toLowerCase().includes(query)
        ) {
          matchingIds.add(node.id);
        }
      });

      setHighlightedNodeIds(matchingIds);

      // Update node data to reflect highlighting
      setNodes((nds) =>
        nds.map((node) => ({
          ...node,
          data: {
            ...node.data,
            isHighlighted: matchingIds.has(node.id),
          },
        }))
      );
    } else {
      setHighlightedNodeIds(new Set());
      setNodes((nds) =>
        nds.map((node) => ({
          ...node,
          data: {
            ...node.data,
            isHighlighted: false,
          },
        }))
      );
    }
  }, [searchQuery, nodes.length]);

  const handleEdit = useCallback((category: Category) => {
    setModalMode("edit");
    setSelectedCategory(category);
    setFormData({
      name: category.name,
      slug: category.slug,
      description: category.description || "",
      parent_category_id: category.parent_category_id || null,
    });
    setShowModal(true);
  }, []);

  const handleDeleteClick = useCallback((category: Category) => {
    setCategoryToDelete(category);
    setShowDeleteConfirm(true);
  }, []);

  const handleAddChild = useCallback((parentCategory: Category) => {
    setModalMode("create");
    setSelectedCategory(null);
    setFormData({
      name: "",
      slug: "",
      description: "",
      parent_category_id: parentCategory.category_id,
    });
    setShowModal(true);
  }, []);

  const openCreateModal = () => {
    setModalMode("create");
    setSelectedCategory(null);
    setFormData({
      name: "",
      slug: "",
      description: "",
      parent_category_id: null,
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (modalMode === "create") {
      const response = await createCategoryApi.execute(formData);
      if (response?.success) {
        await fetchCategories();
        setShowModal(false);
      }
    } else if (modalMode === "edit" && selectedCategory) {
      const response = await updateCategoryApi.execute(
        selectedCategory.category_id,
        formData
      );
      if (response?.success) {
        await fetchCategories();
        setShowModal(false);
      }
    }
  };

  const handleDelete = async () => {
    if (!categoryToDelete) return;

    const response = await deleteCategoryApi.execute(categoryToDelete.category_id);
    if (response?.success) {
      await fetchCategories();
      setShowDeleteConfirm(false);
      setCategoryToDelete(null);
    }
  };

  const handleNameChange = (name: string) => {
    setFormData((prev) => ({
      ...prev,
      name,
      slug: generateSlug(name),
    }));
  };

  // Flatten categories for parent selection dropdown
  const flattenCategories = (
    cats: Category[],
    level = 0,
    exclude?: number
  ): Array<{ category: Category; level: number }> => {
    let result: Array<{ category: Category; level: number }> = [];
    for (const cat of cats) {
      if (cat.category_id !== exclude) {
        result.push({ category: cat, level });
        if (cat.children?.length) {
          result = result.concat(
            flattenCategories(cat.children, level + 1, exclude)
          );
        }
      }
    }
    return result;
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 gap-4">
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {/* Search */}
          <div className="relative flex-1 lg:flex-none lg:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search categories..."
              className="w-full pl-10 pr-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>
        </div>
      </div>

      {/* Loading state */}
      {getCategoriesTreeApi.loading && (
        <div className="flex items-center justify-center py-12 bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
        </div>
      )}

      {/* Error state */}
      {getCategoriesTreeApi.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <div className="flex items-center gap-2 text-red-800">
            <AlertCircle className="w-5 h-5" />
            <span>Error loading categories: {getCategoriesTreeApi.error}</span>
          </div>
        </div>
      )}

      {/* React Flow Canvas */}
      {!getCategoriesTreeApi.loading && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {categories.length === 0 ? (
            <div className="text-center py-12">
              <FolderTree className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-600">
                No categories yet. Create your first category!
              </p>
            </div>
          ) : (
            <div style={{ height: "600px" }}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                nodeTypes={nodeTypes}
                fitView
                minZoom={0.1}
                maxZoom={1.5}
              >
                <Background />
                <Controls />
              </ReactFlow>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <h3 className="text-xl font-bold text-gray-900">
                  {modalMode === "create"
                    ? "Create New Category"
                    : "Edit Category"}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Slug (URL-friendly) *
                  </label>
                  <input
                    type="text"
                    value={formData.slug}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, slug: e.target.value }))
                    }
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Auto-generated from name, but you can edit it
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    rows={3}
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Parent Category
                  </label>
                  <select
                    value={formData.parent_category_id || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        parent_category_id: e.target.value
                          ? parseInt(e.target.value)
                          : null,
                      }))
                    }
                    className="w-full px-4 py-2 border text-gray-700 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  >
                    <option value="">None (Root Category)</option>
                    {flattenCategories(
                      categories,
                      0,
                      selectedCategory?.category_id
                    ).map(({ category, level }) => (
                      <option key={category.category_id} value={category.category_id}>
                        {"—".repeat(level)} {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(createCategoryApi.error || updateCategoryApi.error) && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <p className="text-sm text-red-800">
                      {createCategoryApi.error || updateCategoryApi.error}
                    </p>
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createCategoryApi.loading || updateCategoryApi.loading}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {modalMode === "create" ? "Create Category" : "Save Changes"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && categoryToDelete && (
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
                <h3 className="text-xl font-bold text-gray-900">Confirm Delete</h3>
              </div>

              <p className="text-gray-600 mb-6">
                Are you sure you want to delete &quot;{categoryToDelete.name}&quot;?
                {categoryToDelete.children &&
                  categoryToDelete.children.length > 0 && (
                    <span className="block mt-2 text-red-600 font-medium">
                      Warning: This category has{" "}
                      {categoryToDelete.children.length} subcategories that
                      will also be affected.
                    </span>
                  )}
              </p>

              {deleteCategoryApi.error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                  <p className="text-sm text-red-800">
                    {deleteCategoryApi.error}
                  </p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setCategoryToDelete(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleteCategoryApi.loading}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {deleteCategoryApi.loading ? "Deleting..." : "Delete"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}