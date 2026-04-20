"use client"

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  Image as ImageIcon,
  ToggleLeft,
  ToggleRight,
  X,
  Save,
  GripVertical,
  Link as LinkIcon,
  Upload as UploadIcon,
  Loader2
} from 'lucide-react';
import { UserRole } from '@/context/AuthContext';
import { RoleGate, getUserCapabilities } from '@/components/RoleBasedAccess';
import {
  useGetBannersManage,
  useCreateBanner,
  useUpdateBanner,
  useDeleteBanner,
  useCreateMedia
} from '@/hooks/useApi';
import { uploadImageToSupabase } from '@/lib/supabase-upload';
import Image from 'next/image';

interface Banner {
  banner_id: number;
  title: string | null;
  description: string | null;
  image_media_id: number;
  link_url: string | null;
  order_index: number;
  active: boolean;
  created_at: string;
  updated_at: string;
  media?: {
    media_id: number;
    file_path: string; // This will now be the full signed URL
    caption: string | null;
  };
}

interface BannerFormData {
  title: string;
  description: string;
  image_path: string; // Storing the path for the database
  link_url: string;
  active: boolean;
}

type ViewMode = 'grid' | 'list';

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

interface BannerSectionProps {
  userRole?: UserRole;
}

export default function BannerSection({ userRole }: BannerSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedBanner, setSelectedBanner] = useState<Banner | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [formData, setFormData] = useState<BannerFormData>({
    title: '',
    description: '',
    image_path: '',
    link_url: '',
    active: true,
  });

  const [banners, setBanners] = useState<Banner[]>([]);

  const capabilities = getUserCapabilities(userRole);

  const getBannersApi = useGetBannersManage();
  const createBannerApi = useCreateBanner();
  const updateBannerApi = useUpdateBanner();
  const deleteBannerApi = useDeleteBanner();
  const createMediaApi = useCreateMedia();

  useEffect(() => {
    loadBanners();
  }, []);

  useEffect(() => {
    const data = getBannersApi.data;
    if (!data) {
      setBanners([]);
      return;
    }

    let bannersArray: Banner[] = [];
    if (typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
      bannersArray = data.data as Banner[];
    } else if (Array.isArray(data)) {
      bannersArray = data as Banner[];
    }

    const sortedBanners = [...bannersArray].sort(
      (a, b) => a.order_index - b.order_index
    );
    setBanners(sortedBanners);
  }, [getBannersApi.data]);

  const loadBanners = async () => {
    try {
      await getBannersApi.execute({ limit: 100 });
    } catch (error) {
      console.error('Error loading banners:', error);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setUploadProgress('Uploading image...');

    try {
      const result = await uploadImageToSupabase(file, 'media', 'banners');

      if (result.success && result.url) {
        setFormData({ ...formData, image_path: result.url });
      } else {
        alert(result.error || 'Failed to upload image');
      }
    } catch (error) {
      console.error('Upload error:', error);
      alert('Failed to upload image. Please try again.');
    } finally {
      setUploadingImage(false);
      setUploadProgress('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({
      title: '',
      description: '',
      image_path: '',
      link_url: '',
      active: true,
    });
    setSelectedBanner(null);
    setIsModalOpen(true);
  };

  const openEditModal = (banner: Banner) => {
    setModalMode('edit');
    setFormData({
      title: banner.title || '',
      description: banner.description || '',
      image_path: banner.media?.file_path || '',
      link_url: banner.link_url || '',
      active: banner.active,
    });
    setSelectedBanner(banner);
    setIsModalOpen(true);
  };

  const openViewModal = (banner: Banner) => {
    setModalMode('view');
    setSelectedBanner(banner);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.image_path) {
      alert('Please upload an image');
      return;
    }

    try {
      setUploadProgress('Saving banner...');

      let mediaId: number | null = null;
      let newMediaPath = formData.image_path;

      if (modalMode === 'edit' && selectedBanner && newMediaPath === selectedBanner.media?.file_path) {
          mediaId = selectedBanner.image_media_id;
      } else {
          const mediaResponse = await createMediaApi.execute({
              file_path: newMediaPath,
              media_type: 'image',
              caption: formData.title || null,
          });

          if (mediaResponse?.data && typeof mediaResponse.data === 'object' && 'media_id' in mediaResponse.data) {
              mediaId = (mediaResponse.data as { media_id: number }).media_id;
          }
      }

      if (!mediaId) {
        throw new Error('Failed to create or find media entry');
      }

      if (modalMode === 'create') {
        await createBannerApi.execute({
          title: formData.title || null,
          description: formData.description || null,
          image_media_id: mediaId,
          link_url: formData.link_url || null,
          order_index: banners.length,
          active: formData.active,
        });
      } else if (modalMode === 'edit' && selectedBanner) {
        await updateBannerApi.execute(selectedBanner.banner_id, {
          title: formData.title || null,
          description: formData.description || null,
          image_media_id: mediaId,
          link_url: formData.link_url || null,
          active: formData.active,
        });
      }
      
      setIsModalOpen(false);
      loadBanners();

    } catch (error) {
      console.error('Error saving banner:', error);
      alert('Failed to save banner. Please try again.');
    } finally {
      setUploadProgress('');
    }
  };

  const handleDelete = async (bannerId: number) => {
    if (confirm('Are you sure you want to delete this banner?')) {
      const success = await deleteBannerApi.execute(bannerId);
      if (success) {
        loadBanners();
      }
    }
  };

  const handleToggleActive = async (banner: Banner) => {
    const success = await updateBannerApi.execute(banner.banner_id, {
      active: !banner.active,
    });

    if (success) {
      loadBanners();
    }
  };

  const handleReorder = (newOrder: Banner[]) => {
    setBanners(newOrder);
  };

  const saveOrder = async () => {
    try {
      setUploadProgress('Saving order...');
      
      const updatePromises = banners.map((banner, index) =>
        updateBannerApi.execute(banner.banner_id, {
          order_index: index,
        })
      );

      await Promise.all(updatePromises);
      setIsReordering(false);
      loadBanners();
    } catch (error) {
      console.error('Error saving order:', error);
      alert('Failed to save banner order. Please try again.');
    } finally {
      setUploadProgress('');
    }
  };

  const filteredBanners =
    filterStatus === 'all'
      ? banners
      : banners.filter((banner) =>
          filterStatus === 'active' ? banner.active : !banner.active
        );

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
              Banner Management
            </h2>
            <p className="text-gray-600">
              Upload, manage, and arrange carousel banners
            </p>
          </div>
          <div className="flex items-center space-x-3">
            {isReordering ? (
              <>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    setIsReordering(false);
                    loadBanners();
                  }}
                  disabled={!!uploadProgress}
                  className="flex items-center space-x-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-semibold transition-all duration-200 disabled:opacity-50"
                >
                  <X size={16} />
                  <span>Cancel</span>
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={saveOrder}
                  disabled={!!uploadProgress}
                  className="flex items-center space-x-2 px-6 py-2 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200 disabled:opacity-50"
                >
                  {uploadProgress ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>{uploadProgress}</span>
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      <span>Save Order</span>
                    </>
                  )}
                </motion.button>
              </>
            ) : (
              <>
                <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setIsReordering(true)}
                    className="flex items-center space-x-2 px-4 py-2 bg-white/60 backdrop-blur-sm border border-emerald-200/50 hover:bg-emerald-50/50 text-emerald-700 rounded-lg font-semibold transition-all duration-200"
                  >
                    <GripVertical size={16} />
                    <span>Reorder</span>
                  </motion.button>
                </RoleGate>
                {capabilities.canCreate && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={openCreateModal}
                    className="flex items-center space-x-2 px-6 py-2 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-lg font-semibold shadow-lg transition-all duration-200"
                  >
                    <Plus size={16} />
                    <span>Add Banner</span>
                  </motion.button>
                )}
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* Controls */}
      <motion.div
        variants={fadeInUp}
        transition={{ delay: 0.1 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-4 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="flex bg-white/60 backdrop-blur-sm border border-emerald-200/50 rounded-lg p-1">
              <button
                onClick={() => setViewMode('grid')}
                disabled={isReordering}
                className={`px-3 py-1 rounded text-sm font-medium transition-all duration-200 ${
                  viewMode === 'grid'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-gray-600 hover:text-emerald-600'
                } ${isReordering ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                Grid
              </button>
              <button
                onClick={() => setViewMode('list')}
                disabled={isReordering}
                className={`px-3 py-1 rounded text-sm font-medium transition-all duration-200 ${
                  viewMode === 'list'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-gray-600 hover:text-emerald-600'
                } ${isReordering ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                List
              </button>
            </div>
          </div>
          <div className="flex space-x-2">
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                disabled={isReordering}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  filterStatus === status
                    ? 'bg-linear-to-r from-emerald-500 to-green-600 text-white shadow-lg'
                    : 'bg-white/60 text-gray-600 hover:bg-emerald-50/50 hover:text-emerald-700'
                } ${isReordering ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Banners Display */}
      <motion.div
        variants={fadeInUp}
        transition={{ delay: 0.2 }}
        className="bg-white/80 backdrop-blur-lg border border-emerald-200/30 rounded-2xl p-6 shadow-lg"
      >
        {getBannersApi.loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-emerald-500 mx-auto mb-4"></div>
            <p className="text-gray-500">Loading banners...</p>
          </div>
        ) : getBannersApi.error ? (
          <div className="text-center py-12">
            <p className="text-red-600 mb-4">{getBannersApi.error}</p>
            <button
              onClick={loadBanners}
              className="px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
            >
              Retry
            </button>
          </div>
        ) : filteredBanners.length === 0 ? (
          <div className="text-center py-12">
            <ImageIcon className="mx-auto text-gray-300 mb-4" size={64} />
            <p className="text-gray-500 text-lg mb-4">No banners found.</p>
            {capabilities.canCreate && (
              <button
                onClick={openCreateModal}
                className="px-6 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600"
              >
                Create Your First Banner
              </button>
            )}
          </div>
        ) : isReordering ? (
          <Reorder.Group
            axis="y"
            values={filteredBanners}
            onReorder={handleReorder}
            className="space-y-4"
          >
            {filteredBanners.map((banner) => (
              <Reorder.Item
                key={banner.banner_id}
                value={banner}
                className="bg-white/60 backdrop-blur-sm border border-emerald-200/30 rounded-xl p-4 hover:shadow-lg transition-shadow cursor-move"
              >
                <div className="flex items-center space-x-4">
                  <GripVertical className="text-gray-400" size={24} />
                  <div className="w-24 h-16 bg-linear-to-br from-emerald-100 to-green-100 rounded-lg overflow-hidden shrink-0">
                    {banner.media?.file_path ? (
                      <Image
                        src={banner.media.file_path}
                        alt={banner.title || 'Banner'}
                        width={96}
                        height={64}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ImageIcon className="text-emerald-400" size={24} />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-800">
                      {banner.title || 'Untitled Banner'}
                    </h3>
                    <p className="text-sm text-gray-500">
                      Order: {banner.order_index + 1} • {banner.active ? 'Active' : 'Inactive'}
                    </p>
                  </div>
                </div>
              </Reorder.Item>
            ))}
          </Reorder.Group>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6'
                : 'space-y-4'
            }
          >
            {filteredBanners.map((banner, index) => (
              <motion.div
                key={banner.banner_id}
                variants={fadeInUp}
                transition={{ delay: index * 0.05 }}
                className={`bg-white/60 backdrop-blur-sm border border-emerald-200/30 rounded-xl hover:shadow-lg hover:bg-white/80 transition-all duration-300 flex ${
                  viewMode === 'grid' ? 'p-6 flex-col justify-between' : 'p-4 flex-row items-center space-x-6'
                }`}
              >
                {viewMode === 'grid' ? (
                  <>
                    <div>
                      {/* Banner Preview */}
                      <div className="aspect-video bg-linear-to-br from-emerald-100 to-green-100 rounded-lg mb-4 flex items-center justify-center relative overflow-hidden">
                        {banner.media?.file_path ? (
                          <Image
                            src={banner.media.file_path}
                            alt={banner.title || 'Banner'}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="text-emerald-400" size={48} />
                        )}
                        <div className="absolute top-2 right-2 flex items-center space-x-2">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium border ${
                              banner.active
                                ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                                : 'bg-gray-100 text-gray-700 border-gray-200'
                            }`}
                          >
                            {banner.active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <div className="absolute bottom-2 left-2">
                          <span className="px-2 py-1 rounded-full text-xs font-medium bg-black/50 text-white">
                            Order: {banner.order_index + 1}
                          </span>
                        </div>
                      </div>

                      {/* Banner Info */}
                      <div className="space-y-3">
                        <h3 className="text-lg font-semibold text-gray-800 line-clamp-2 min-h-14">
                          {banner.title || 'Untitled Banner'}
                        </h3>
                        
                        {banner.description && <p className="text-sm text-gray-600 line-clamp-2">{banner.description}</p>}

                        {banner.link_url && (
                          <div className="flex items-center space-x-2 text-sm text-gray-500">
                            <LinkIcon size={14} />
                            <span className="truncate">{banner.link_url}</span>
                          </div>
                        )}

                        <div className="text-sm text-gray-500">
                          <p>
                            <strong>Created:</strong>{' '}
                            {new Date(banner.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-between pt-4 border-t border-gray-200/50">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => openViewModal(banner)}
                          className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="View"
                        >
                          <Eye size={16} />
                        </button>
                        {(capabilities.canEdit || capabilities.canEditOwn) && (
                          <button
                            onClick={() => openEditModal(banner)}
                            className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit size={16} />
                          </button>
                        )}
                        <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                          <button
                            onClick={() => handleDelete(banner.banner_id)}
                            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </RoleGate>
                      </div>
                      <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                        <button
                          onClick={() => handleToggleActive(banner)}
                          className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title={banner.active ? 'Deactivate' : 'Activate'}
                        >
                          {banner.active ? (
                            <ToggleRight size={20} className="text-emerald-600" />
                          ) : (
                            <ToggleLeft size={20} />
                          )}
                        </button>
                      </RoleGate>
                    </div>
                  </>
                ) : (
                  <>
                    {/* List View */}
                    <div className="w-32 h-20 bg-linear-to-br from-emerald-100 to-green-100 rounded-lg flex items-center justify-center shrink-0 relative overflow-hidden">
                      {banner.media?.file_path ? (
                        <Image
                          src={banner.media.file_path}
                          alt={banner.title || 'Banner'}
                          fill
                          sizes="128px"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="text-emerald-400" size={24} />
                      )}
                      <span
                        className={`absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full text-xs font-medium border ${
                          banner.active
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        {banner.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="flex-1">
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="text-lg font-semibold text-gray-800">
                          {banner.title || 'Untitled Banner'}
                        </h3>
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          Order: {banner.order_index + 1}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 text-sm text-gray-500 mb-2">
                        {banner.link_url && (
                          <p className="flex items-center space-x-1 col-span-2">
                            <LinkIcon size={14} />
                            <span className="truncate">{banner.link_url}</span>
                          </p>
                        )}
                        <p>
                          <strong>Created:</strong>{' '}
                          {new Date(banner.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => openViewModal(banner)}
                        className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                        title="View"
                      >
                        <Eye size={16} />
                      </button>
                      {(capabilities.canEdit || capabilities.canEditOwn) && (
                        <button
                          onClick={() => openEditModal(banner)}
                          className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit size={16} />
                        </button>
                      )}
                      <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                        <button
                          onClick={() => handleDelete(banner.banner_id)}
                          className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </RoleGate>
                      <RoleGate allowedRoles={['admin', 'publisher']} userRole={userRole}>
                        <button
                          onClick={() => handleToggleActive(banner)}
                          className="p-2 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title={banner.active ? 'Deactivate' : 'Activate'}
                        >
                          {banner.active ? (
                            <ToggleRight size={20} className="text-emerald-600" />
                          ) : (
                            <ToggleLeft size={20} />
                          )}
                        </button>
                      </RoleGate>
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
            onClick={() => !uploadingImage && setIsModalOpen(false)}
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
                  {modalMode === 'create'
                    ? 'Create New Banner'
                    : modalMode === 'edit'
                    ? 'Edit Banner'
                    : 'View Banner'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  disabled={uploadingImage}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                >
                  <X size={20} />
                </button>
              </div>

              {modalMode === 'view' && selectedBanner ? (
                <div className="space-y-4">
                  <div className="aspect-video bg-gray-100 rounded-lg overflow-hidden relative">
                    {selectedBanner.media?.file_path ? (
                      <Image
                        src={selectedBanner.media.file_path}
                        alt={selectedBanner.title || 'Banner'}
                        fill
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ImageIcon className="text-gray-300" size={64} />
                      </div>
                    )}
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Title</h4>
                    <p className="text-gray-600">{selectedBanner.title || 'No title'}</p>
                  </div>
                   <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Description</h4>
                    <p className="text-gray-600">{selectedBanner.description || 'No description'}</p>
                  </div>
                  {selectedBanner.link_url && (
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Link URL</h4>
                      <a
                        href={selectedBanner.link_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 hover:underline break-all"
                      >
                        {selectedBanner.link_url}
                      </a>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Status</h4>
                      <span
                        className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${
                          selectedBanner.active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {selectedBanner.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Order</h4>
                      <p className="text-gray-600">{selectedBanner.order_index + 1}</p>
                    </div>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Created</h4>
                    <p className="text-gray-600">
                      {new Date(selectedBanner.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Banner Image *
                    </label>
                    
                    {formData.image_path && (
                      <div className="aspect-video bg-gray-100 rounded-lg overflow-hidden mb-4 relative">
                        <Image
                          src={formData.image_path}
                          alt="Preview"                         
                          fill
                          className="w-full h-full object-cover"
                        />
                        {!uploadingImage && (
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, image_path: '' })}
                            className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-lg hover:bg-red-600"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex space-x-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="flex-1 px-4 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
                      >
                        {uploadingImage ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            <span>{uploadProgress}</span>
                          </>
                        ) : (
                          <>
                            <UploadIcon size={16} />
                            <span>Upload Image</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                      Upload an image (Max 5MB)
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Title
                    </label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) =>
                        setFormData({ ...formData, title: e.target.value })
                      }
                      disabled={uploadingImage}
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      placeholder="Enter banner title"
                    />
                  </div>

                   <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Description
                    </label>
                    <textarea
                      value={formData.description}
                      onChange={(e) =>
                        setFormData({ ...formData, description: e.target.value })
                      }
                      disabled={uploadingImage}
                      rows={3}
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none disabled:opacity-50"
                      placeholder="Brief description for the banner"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Link URL
                    </label>
                    <input
                      type="url"
                      value={formData.link_url}
                      onChange={(e) =>
                        setFormData({ ...formData, link_url: e.target.value })
                      }
                      disabled={uploadingImage}
                      className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      placeholder="/news/article-slug or https://example.com"
                    />
                  </div>

                  <div className="flex items-center space-x-3">
                    <input
                      type="checkbox"
                      id="active"
                      checked={formData.active}
                      onChange={(e) =>
                        setFormData({ ...formData, active: e.target.checked })
                      }
                      disabled={uploadingImage}
                      className="w-5 h-5 text-emerald-600 focus:ring-emerald-500 rounded disabled:opacity-50"
                    />
                    <label htmlFor="active" className="text-sm font-medium text-gray-700">
                      Active (Show on website)
                    </label>
                  </div>

                  {(createBannerApi.error || updateBannerApi.error || createMediaApi.error) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-600">
                        {createBannerApi.error || updateBannerApi.error || createMediaApi.error}
                      </p>
                    </div>
                  )}

                  <div className="flex space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      disabled={uploadingImage}
                      className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        uploadingImage ||
                        createBannerApi.loading ||
                        updateBannerApi.loading ||
                        createMediaApi.loading ||
                        !formData.image_path
                      }
                      className="flex-1 px-4 py-3 bg-linear-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                    >
                      {uploadingImage ||
                      createBannerApi.loading ||
                      updateBannerApi.loading ||
                      createMediaApi.loading ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <span>{modalMode === 'create' ? 'Create Banner' : 'Update Banner'}</span>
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
}2