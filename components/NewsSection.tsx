"use client"

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  Calendar,
  User,
  Tag,
  X,
  CheckCircle,
  Newspaper as NewspaperIcon,
  Image as ImageIcon,
  Upload,
  Loader2,
  ToggleLeft,
  ToggleRight
} from "lucide-react";
import { UserRole } from "@/context/AuthContext";
import { RoleGate, getUserCapabilities } from "@/components/RoleBasedAccess";
import Image from "next/image";
import {
  useGetArticlesManage,
  useDeleteArticle,
  useCreateArticle,
  useUpdateArticle,
  useUpdateArticleStatus,
  useGetCategories,
  useCreateMedia
} from "@/hooks/useApi";
import { uploadArticleImage, uploadArticleImage as uploadImageToSupabase } from "@/lib/supabase-upload";
import MarkdownEditor from "@/components/MarkdownEditor";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type ViewMode = "grid" | "list";
type ArticleStatus = "draft" | "review" | "published" | "archived";

interface Article {
  article_id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  featured_media_id: number | null;
  author_id: number | null;
  category_id: number | null;
  published_at: string | null;
  status: ArticleStatus;
  created_at: string;
  updated_at: string;
  featured_media: {
    media_id: number;
    file_path: string;
    caption: string | null;
  } | null;
}

interface Category {
  category_id: number;
  name: string;
  slug: string;
}

interface ArticleFormData {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  category_id: number | null;
  featured_media_id: number | null;
  image_path: string | null; // Stores the path/URL for logic
}

interface NewsSectionProps {
  userRole?: UserRole;
}

export default function NewsSection({ userRole }: NewsSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  
  const [formData, setFormData] = useState<ArticleFormData>({
    title: "",
    slug: "",
    excerpt: "",
    body: "",
    category_id: null,
    featured_media_id: null,
    image_path: null,
  });

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const capabilities = getUserCapabilities(userRole);

  const getArticlesApi = useGetArticlesManage();
  const deleteArticleApi = useDeleteArticle();
  const createArticleApi = useCreateArticle();
  const updateArticleApi = useUpdateArticle();
  const updateStatusApi = useUpdateArticleStatus();
  const getCategoriesApi = useGetCategories();
  const createMediaApi = useCreateMedia();

  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  useEffect(() => {
    loadArticles();
    loadCategories();
  }, []);

  const loadArticles = async () => {
    try {
      await getArticlesApi.execute({ limit: 100 });
    } catch (error) {
      console.error('Error loading articles:', error);
    }
  };

  const loadCategories = async () => {
    try {
      await getCategoriesApi.execute({ limit: 100 });
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  const handleDelete = async (articleId: number) => {
    if (confirm('Are you sure you want to delete this article?')) {
      const success = await deleteArticleApi.execute(articleId);
      if (success) {
        loadArticles();
      }
    }
  };

  /**
   * Toggles an article's status between 'published' and 'draft'.
   */
  const handleTogglePublished = async (article: Article) => {
    const newStatus: ArticleStatus = article.status === 'published' ? 'draft' : 'published';
    
    const success = await updateStatusApi.execute(article.article_id, newStatus);
    if (success) {
      loadArticles();
    }
  };

  const generateSlug = (title: string) => {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  };

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({
      title: "",
      slug: "",
      excerpt: "",
      body: "",
      category_id: null,
      featured_media_id: null,
      image_path: null,
    });
    setImagePreview(null);
    setSelectedArticle(null);
    setIsModalOpen(true);
  };

  const openEditModal = (article: Article) => {
    setModalMode('edit');
    setFormData({
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt || "",
      body: article.body || "",
      category_id: article.category_id,
      featured_media_id: article.featured_media_id,
      image_path: article.featured_media?.file_path || null,
    });
    setImagePreview(article.featured_media?.file_path || null);
    setSelectedArticle(article);
    setIsModalOpen(true);
  };

  const openViewModal = (article: Article) => {
    setModalMode('view');
    setSelectedArticle(article);
    setIsModalOpen(true);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadProgress('Uploading...');
    try {
      const result = await uploadArticleImage(file);
      
      if (result.success && result.url) {
        setFormData({ ...formData, image_path: result.url });
        setImagePreview(result.url); 
      } else {
        throw new Error(result.error || 'Failed to upload image');
      }
    } catch (error) {
      console.error('Image upload failed:', error);
      alert(error instanceof Error ? error.message : 'An unknown error occurred during upload.');
    } finally {
      setUploadProgress('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveImage = () => {
    setFormData({ ...formData, featured_media_id: null, image_path: null });
    setImagePreview(null);
  };

  const handleMarkdownImageUpload = async (file: File): Promise<string> => {
    try {
      const result = await uploadArticleImage(file);
      if (result.success && result.url) {
        return result.url;
      } else {
        throw new Error(result.error || 'Failed to upload image');
      }
    } catch (error) {
      console.error('Markdown image upload failed:', error);
      throw error;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadProgress('Saving article...');

    try {
      let mediaId: number | null = null;
      const newImagePath = formData.image_path;

      if (!newImagePath) {
        mediaId = null;
      } else if (modalMode === 'edit' && selectedArticle && newImagePath === selectedArticle.featured_media?.file_path) {
        mediaId = selectedArticle.featured_media_id;
      } else {
        setUploadProgress('Creating media record...');
        const mediaResponse = await createMediaApi.execute({
            file_path: newImagePath,
            media_type: 'image',
            caption: formData.title || 'Article image',
        });

        if (mediaResponse?.data && typeof mediaResponse.data === 'object' && 'media_id' in mediaResponse.data) {
            mediaId = (mediaResponse.data as { media_id: number }).media_id;
        }
      }

      if (newImagePath && !mediaId) {
        throw new Error('Failed to create or find media entry for the new image');
      }

      const apiData = {
        title: formData.title,
        slug: formData.slug,
        excerpt: formData.excerpt || null,
        body: formData.body || null,
        category_id: formData.category_id,
        featured_media_id: mediaId,
      };
      
      let success = false;
      if (modalMode === 'create') {
        const res = await createArticleApi.execute(apiData);
        success = !!res;
      } else if (modalMode === 'edit' && selectedArticle) {
        const res = await updateArticleApi.execute(selectedArticle.article_id, apiData);
        success = !!res;
      }

      if (success) {
        setIsModalOpen(false);
        loadArticles();
      }
    } catch (error) {
      console.error('Error saving article:', error);
      alert(`Failed to save article: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setUploadProgress('');
    }
  };
  
  const articles: Article[] = (() => {
    const data = getArticlesApi.data;
    if (!data) return [];
    
    if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
      return data.data as Article[];
    }
    
    if (Array.isArray(data)) {
      return data as Article[];
    }
    
    return [];
  })();

  const categories: Category[] = (() => {
    const data = getCategoriesApi.data;
    if (!data) return [];
    
    if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
      return data.data as Category[];
    }
    
    if (Array.isArray(data)) {
      return data as Category[];
    }
    
    return [];
  })();

  const getCategoryName = (categoryId: number | null) => {
    if (!categoryId) return 'Uncategorized';
    const category = categories.find(c => c.category_id === categoryId);
    return category ? category.name : `Category ${categoryId}`;
  };

  return (
    <div className="space-y-6">

      {/* Header Section */}
      <motion.div
        variants={fadeInUp}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">
              News Management
            </h2>
            <p className="text-gray-600">
              Create, edit, and publish city news articles
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <div className="flex bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-lg p-1">
              <button
                onClick={() => setViewMode("grid")}
                className={`px-3 py-1 rounded text-sm font-medium transition-all duration-200 ${
                  viewMode === "grid"
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-gray-600 hover:text-emerald-600"
                }`}
              >
                Grid
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`px-3 py-1 rounded text-sm font-medium transition-all duration-200 ${
                  viewMode === "list"
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-gray-600 hover:text-emerald-600"
                }`}
              >
                List
              </button>
            </div>
            {capabilities.canCreate && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={openCreateModal}
                className="flex items-center space-x-2 px-6 py-2 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200"
              >
                <Plus size={16} />
                <span>Add Article</span>
              </motion.button>
            )}
          </div>
        </div>
      </motion.div>

      {/* News Grid/List */}
      <motion.div
        variants={fadeInUp}
        transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        {getArticlesApi.loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4"></div>
            <p className="text-gray-500">Loading articles...</p>
          </div>
        ) : getArticlesApi.error ? (
          <div className="text-center py-12">
            <p className="text-red-600">{getArticlesApi.error}</p>
            <button
              onClick={loadArticles}
              className="mt-4 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
            >
              Retry
            </button>
          </div>
        ) : articles.length === 0 ? (
           <div className="text-center py-12">
             <NewspaperIcon className="mx-auto text-gray-300 mb-4" size={64} />
            <p className="text-gray-500 text-lg mb-4">No articles found.</p>
            {capabilities.canCreate && (
              <button
                onClick={openCreateModal}
                className="px-6 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
              >
                Create Your First Article
              </button>
            )}
          </div>
        ) : (
        <div
          className={
            viewMode === "grid"
              ? "grid grid-cols-1 lg:grid-cols-2 gap-6"
              : "space-y-4"
          }
        >
          {articles.map((article: Article, index: number) => (
            <motion.div
              key={article.article_id}
              variants={fadeInUp}
              transition={{ delay: index * 0.05 }}
              className={`bg-white/60 backdrop-blur-sm border border-emerald-200/30 rounded-xl p-6 hover:shadow-lg hover:bg-white/80 transition-all duration-300 ${
                viewMode === "list" ? "flex items-center space-x-6" : "flex flex-col justify-between"
              }`}
            >
              {viewMode === "grid" ? (
                <>
                  <div>
                    <div className="aspect-video bg-linear-to-br from-gray-100 to-gray-200 rounded-lg mb-4 flex items-center justify-center relative overflow-hidden">
                      {article.featured_media?.file_path ? (
                        <Image
                          src={article.featured_media.file_path}
                          alt={article.title}
                          fill
                          sizes="(max-width: 1200px) 50vw, 33vw"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <NewspaperIcon className="text-gray-300" size={48} />
                      )}
                    </div>
                    
                    <h3 className="text-xl font-semibold text-gray-800 mb-3 line-clamp-2 min-h-[3.5rem]">
                      {article.title}
                    </h3>
                    <p className="text-gray-600 mb-4 line-clamp-3 min-h-[4.5rem]">{article.excerpt || 'No excerpt available'}</p>
                    <div className="space-y-2 mb-4">
                      <div className="flex items-center space-x-4 text-sm text-gray-500">
                        <div className="flex items-center space-x-1">
                          <Calendar size={14} />
                          <span>{new Date(article.created_at).toLocaleDateString()}</span>
                        </div>
                        {article.author_id && (
                          <div className="flex items-center space-x-1">
                            <User size={14} />
                            <span>Author {article.author_id}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center space-x-1">
                        <Tag size={14} className="text-emerald-500" />
                        <span className="text-sm text-emerald-600 font-medium">
                          {getCategoryName(article.category_id)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons Footer */}
                  <div className="flex items-center justify-between pt-4 border-t border-gray-200/50">
                    <div className="flex items-center space-x-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          article.status === "published"
                            ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                            : article.status === "draft"
                            ? "bg-gray-100 text-gray-700 border border-gray-200"
                            : article.status === "review"
                            ? "bg-blue-100 text-blue-700 border border-blue-200"
                            : "bg-yellow-100 text-yellow-700 border border-yellow-200"
                        }`}
                      >
                        {article.status}
                      </span>
                      <button 
                        onClick={() => openViewModal(article)}
                        className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                        title="View"
                      >
                        <Eye size={16} />
                      </button>
                      {(capabilities.canEdit || capabilities.canEditOwn) && (
                        <button 
                          onClick={() => openEditModal(article)}
                          className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit size={16} />
                        </button>
                      )}
                      <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                        <button 
                          onClick={() => handleDelete(article.article_id)} 
                          className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </RoleGate>
                    </div>
                    
                    {/* NEW TOGGLE BUTTON */}
                    {capabilities.canPublish && (
                      <button
                        onClick={() => handleTogglePublished(article)}
                        className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                        title={article.status === 'published' ? 'Unpublish (set to draft)' : 'Publish'}
                      >
                        {article.status === 'published' ? (
                          <ToggleRight size={20} className="text-emerald-600" />
                        ) : (
                          <ToggleLeft size={20} />
                        )}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="w-32 h-20 bg-linear-to-br from-gray-100 to-gray-200 rounded-lg flex items-center justify-center shrink-0 relative overflow-hidden">
                    {article.featured_media?.file_path ? (
                      <Image
                        src={article.featured_media.file_path}
                        alt={article.title}
                        fill
                        sizes="128px"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <NewspaperIcon className="text-gray-300" size={24} />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          article.status === "published"
                            ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                            : article.status === "draft"
                            ? "bg-gray-100 text-gray-700 border border-gray-200"
                            : article.status === "review"
                            ? "bg-blue-100 text-blue-700 border border-blue-200"
                            : "bg-yellow-100 text-yellow-700 border border-yellow-200"
                        }`}
                      >
                        {article.status}
                      </span>
                      <span className="text-sm text-emerald-600 font-medium">
                        {getCategoryName(article.category_id)}
                      </span>
                    </div>
                    <h3 className="text-xl font-semibold text-gray-800 mb-2">
                      {article.title}
                    </h3>
                    <p className="text-gray-600 mb-2 line-clamp-2">{article.excerpt || 'No excerpt available'}</p>
                    <div className="flex items-center space-x-4 text-sm text-gray-500">
                      <span>{new Date(article.created_at).toLocaleString()}</span>
                      {article.author_id && (
                        <>
                          <span>•</span>
                          <span>Author {article.author_id}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button 
                      onClick={() => openViewModal(article)}
                      className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      title="View"
                    >
                      <Eye size={16} />
                    </button>
                    {(capabilities.canEdit || capabilities.canEditOwn) && (
                      <button 
                        onClick={() => openEditModal(article)}
                        className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Edit"
                      >
                        <Edit size={16} />
                      </button>
                    )}
                    <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                      <button 
                        onClick={() => handleDelete(article.article_id)} 
                        className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </RoleGate>
                    
                    {/* NEW TOGGLE BUTTON */}
                    {capabilities.canPublish && (
                      <button
                        onClick={() => handleTogglePublished(article)}
                        className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                        title={article.status === 'published' ? 'Unpublish (set to draft)' : 'Publish'}
                      >
                        {article.status === 'published' ? (
                          <ToggleRight size={20} className="text-emerald-600" />
                        ) : (
                          <ToggleLeft size={20} />
                        )}
                      </button>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          ))}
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
            onClick={() => setIsModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-4xl shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-800">
                  {modalMode === 'create'
                    ? 'Create New Article'
                    : modalMode === 'edit'
                    ? 'Edit Article'
                    : 'View Article'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {modalMode === 'view' && selectedArticle ? (
                <div className="space-y-4">
                  {selectedArticle.featured_media?.file_path && (
                    <div className="aspect-video bg-gray-100 rounded-lg overflow-hidden relative mb-4">
                      <Image
                        src={selectedArticle.featured_media.file_path}
                        alt={selectedArticle.title}
                        fill
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Title</h4>
                    <p className="text-gray-800 text-xl">{selectedArticle.title}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Slug</h4>
                    <p className="text-gray-600 font-mono text-sm">{selectedArticle.slug}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Excerpt</h4>
                    <p className="text-gray-600">{selectedArticle.excerpt || 'No excerpt'}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Body</h4>
                    <div className="prose prose-emerald max-w-none text-gray-600 bg-gray-50 p-4 rounded-lg max-h-96 overflow-y-auto">
                      {selectedArticle.body ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {selectedArticle.body}
                        </ReactMarkdown>
                      ) : (
                        <p className="text-gray-400">No content</p>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Status</h4>
                      <span
                        className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${
                          selectedArticle.status === "published"
                            ? "bg-emerald-100 text-emerald-700"
                            : selectedArticle.status === "draft"
                            ? "bg-gray-100 text-gray-700"
                            : selectedArticle.status === "review"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        {selectedArticle.status}
                      </span>
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Category</h4>
                      <p className="text-gray-600">
                        {getCategoryName(selectedArticle.category_id)}
                      </p>
                    </div>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Created</h4>
                    <p className="text-gray-600">
                      {new Date(selectedArticle.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Featured Image Section */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Featured Image
                    </label>
                    <div className="aspect-video w-full max-w-sm bg-gray-100 rounded-lg flex items-center justify-center relative overflow-hidden">
                      {imagePreview ? (
                        <Image src={imagePreview} alt="Article preview" fill className="object-cover" />
                      ) : (
                        <ImageIcon className="text-gray-300" size={48} />
                      )}
                    </div>
                    <div className="flex items-center space-x-2 mt-2">
                       <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={!!uploadProgress}
                        className="flex items-center space-x-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
                      >
                        {uploadProgress && uploadProgress.startsWith('Uploading') ? (
                          <Loader2 className="animate-spin" size={16} />
                        ) : (
                          <Upload size={16} />
                        )}
                        <span>{uploadProgress || 'Upload Image'}</span>
                      </button>
                      {imagePreview && (
                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          disabled={!!uploadProgress}
                          className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                          title="Remove Image"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                     <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </div>

                  {/* Title */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Title *
                    </label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) => {
                        const newTitle = e.target.value;
                        setFormData({ 
                          ...formData, 
                          title: newTitle,
                          slug: modalMode === 'create' ? generateSlug(newTitle) : formData.slug
                        });
                      }}
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="Enter article title"
                      required
                      disabled={!!uploadProgress}
                    />
                  </div>

                  {/* Slug */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Slug *
                    </label>
                    <input
                      type="text"
                      value={formData.slug}
                      onChange={(e) =>
                        setFormData({ ...formData, slug: e.target.value })
                      }
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="article-url-slug"
                      required
                      disabled={!!uploadProgress}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      URL-friendly version of the title (auto-generated)
                    </p>
                  </div>

                  {/* Category */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Category
                    </label>
                    <select
                      value={formData.category_id || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          category_id: e.target.value ? parseInt(e.target.value) : null,
                        })
                      }
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      disabled={!!uploadProgress}
                    >
                      <option value="">Select a category</option>
                      {categories.map((category) => (
                        <option key={category.category_id} value={category.category_id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Excerpt */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Excerpt
                    </label>
                    <textarea
                      value={formData.excerpt}
                      onChange={(e) =>
                        setFormData({ ...formData, excerpt: e.target.value })
                      }
                      rows={3}
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                      placeholder="Brief summary of the article"
                      disabled={!!uploadProgress}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Short description shown in article listings
                    </p>
                  </div>

                  {/* Body */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Content
                    </label>
                    <div className={uploadProgress ? 'opacity-50 pointer-events-none' : ''}>
                      <MarkdownEditor
                        value={formData.body}
                        onChange={(value) => setFormData({ ...formData, body: value })}
                        onImageUpload={handleMarkdownImageUpload}
                        placeholder="Write your article content here using Markdown..."
                        height={500}
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Full article content with Markdown support. Use the toolbar to format text and upload images.
                    </p>
                  </div>

                  {/* Error Messages */}
                  {(createArticleApi.error || updateArticleApi.error || createMediaApi.error) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-600">
                        {createArticleApi.error || updateArticleApi.error || createMediaApi.error}
                      </p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      disabled={!!uploadProgress}
                      className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        !!uploadProgress ||
                        createArticleApi.loading ||
                        updateArticleApi.loading ||
                        createMediaApi.loading ||
                        !formData.title ||
                        !formData.slug
                      }
                      className="flex-1 px-4 py-3 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                    >
                      {uploadProgress || createArticleApi.loading || updateArticleApi.loading || createMediaApi.loading ? (
                         <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>{uploadProgress || 'Saving...'}</span>
                        </>
                      ) : (
                        <span>{modalMode === 'create' ? 'Create Article' : 'Update Article'}</span>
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