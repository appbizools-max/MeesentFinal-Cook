import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Image as ImageIcon,
  Loader2,
  X,
  Upload,
  AlertCircle,
  ExternalLink,
  Search
} from 'lucide-react';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, auth } from '../services/firebase';
import { toast } from 'react-hot-toast';
import { Layout } from '../components/layout/Layout';

const BANNER_TYPES = [
  { id: 'all', label: 'All Banners' },
  { id: 'Job', label: 'Jobs Top Carousel' },
  { id: 'Service', label: 'Services Top Carousel' },
  { id: 'JobPromo', label: 'Jobs Mid Promo' },
  { id: 'ServicePromo', label: 'Services Mid Promo' },
  { id: 'Vendor', label: 'Vendor Spotlight' },
  { id: 'ProductMart', label: 'Product Mart' },
];

const TYPE_CONFIG = {
  Job: { label: 'Jobs Carousel', bg: 'bg-blue-50 text-blue-700 border-blue-200/70' },
  Service: { label: 'Services Carousel', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
  JobPromo: { label: 'Jobs Mid Promo', bg: 'bg-sky-50 text-sky-700 border-sky-200/70' },
  ServicePromo: { label: 'Services Mid Promo', bg: 'bg-teal-50 text-teal-700 border-teal-200/70' },
  Vendor: { label: 'Vendor Section', bg: 'bg-amber-50 text-amber-700 border-amber-200/70' },
  ProductMart: { label: 'Product Mart', bg: 'bg-purple-50 text-purple-700 border-purple-200/70' },
};

export const Banners = () => {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Form State
  const [phoneNumber, setPhoneNumber] = useState('');
  const [type, setType] = useState('Job'); // Job, Service, JobPromo, ServicePromo, Vendor, ProductMart
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'banners'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const bannerList = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data()
        }));
        setBanners(bannerList);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching banners:', error);
        toast.error('Failed to stream banners');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image size must be less than 5MB');
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddBanner = async (e) => {
    e.preventDefault();
    if (!imageFile) {
      toast.error('Please select an image file');
      return;
    }

    if (!auth.currentUser) {
      toast.error('Admin session expired. Please sign in again.');
      return;
    }

    setUploading(true);
    try {
      // 1. Upload to Storage
      const storageRef = ref(storage, `banners/${Date.now()}_${imageFile.name.replace(/[^a-zA-Z0-9.]/g, '_')}`);
      await uploadBytes(storageRef, imageFile);
      const downloadURL = await getDownloadURL(storageRef);

      // 2. Save to Firestore
      await addDoc(collection(db, 'banners'), {
        title: '',
        phoneNumber: phoneNumber.trim(),
        type,
        imageUrl: downloadURL,
        userId: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        isActive: true
      });

      toast.success('Banner uploaded & published live');
      setShowAddModal(false);
      resetForm();
    } catch (error) {
      console.error('Upload error:', error);
      toast.error(error?.message ? `Failed to upload banner: ${error.message}` : 'Failed to upload banner');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteBanner = async (id, bannerTitle) => {
    if (window.confirm(`Are you sure you want to delete "${bannerTitle || 'this banner'}"?`)) {
      try {
        await deleteDoc(doc(db, 'banners', id));
        toast.success('Banner deleted');
      } catch (error) {
        console.error('Delete error:', error);
        toast.error('Failed to delete banner');
      }
    }
  };

  const resetForm = () => {
    setPhoneNumber('');
    setType('Job');
    setImageFile(null);
    setImagePreview(null);
  };

  const filteredBanners = useMemo(() => {
    return banners.filter((banner) => {
      const matchesType = selectedTypeFilter === 'all' || banner.type === selectedTypeFilter;
      const matchesSearch =
        !searchQuery.trim() ||
        (banner.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (banner.type || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesType && matchesSearch;
    });
  }, [banners, selectedTypeFilter, searchQuery]);

  return (
    <Layout title="Banners Management">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Mobile App Banners & Carousels
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Live Carousel
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Manage promotional banners, home carousels, and section highlights displayed in the Meesent mobile app.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowAddModal(true);
                }}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Banner</span>
              </button>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Banners</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{banners.length} Live</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Jobs Carousels</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">
                {banners.filter((b) => b.type === 'Job' || b.type === 'JobPromo').length}
              </p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Services Carousels</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">
                {banners.filter((b) => b.type === 'Service' || b.type === 'ServicePromo').length}
              </p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Filtered View</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{filteredBanners.length} Shown</p>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Segmented Type Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit max-w-full">
            {BANNER_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTypeFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs whitespace-nowrap transition-all cursor-pointer ${
                  selectedTypeFilter === t.id
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search banner title..."
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Banners Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <p className="text-sm font-medium text-slate-500">Loading active banners...</p>
          </div>
        ) : filteredBanners.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center shadow-sm">
            <ImageIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No banners found</p>
            <p className="text-xs text-slate-400 mt-1">
              {searchQuery || selectedTypeFilter !== 'all'
                ? 'Try adjusting your search or category filter.'
                : 'Click "Add New Banner" above to upload your first promotional banner.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredBanners.map((banner) => {
              const typeBadge = TYPE_CONFIG[banner.type] || {
                label: banner.type,
                bg: 'bg-slate-100 text-slate-700 border-slate-200'
              };

              const formattedDate = banner.createdAt?.toDate
                ? banner.createdAt.toDate().toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  })
                : 'Recently';

              return (
                <div
                  key={banner.id}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col justify-between hover:border-slate-300 hover:shadow-md transition-all group"
                >
                  <div className="relative aspect-[2.4/1] bg-slate-100 overflow-hidden">
                    <img
                      src={banner.imageUrl}
                      alt={banner.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Type Badge */}
                    <div className="absolute top-3 left-3">
                      <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border backdrop-blur-md shadow-sm ${typeBadge.bg}`}>
                        {typeBadge.label}
                      </span>
                    </div>

                    {/* Hover Actions */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                      <a
                        href={banner.imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 bg-white/95 text-slate-700 hover:text-blue-600 rounded-lg shadow-sm border border-slate-200 transition-colors"
                        title="View full resolution"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteBanner(banner.id, banner.title)}
                        className="p-1.5 bg-white/95 text-slate-700 hover:text-red-600 rounded-lg shadow-sm border border-slate-200 transition-colors cursor-pointer"
                        title="Delete banner"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="p-5 flex flex-col gap-3">
                    <h3 className="font-bold text-slate-900 text-sm truncate" title={banner.title}>
                      {banner.title || 'Untitled Banner'}
                    </h3>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 text-slate-400">
                      <span>{formattedDate}</span>
                      <div className="flex items-center gap-1 text-emerald-600 font-medium text-[11px]">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        <span>Active in App</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Banner Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Add New Banner</h2>
                  <p className="text-xs text-slate-500">Recommended resolution: 1200 x 500 px (2.4:1 ratio)</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddBanner} className="p-6 space-y-5">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Mobile Number <span className="text-slate-400 font-normal">(Optional - shows Call button on banner)</span>
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value.replace(/[^0-9+]/g, ''))}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="e.g. 9876543210"
                    maxLength={15}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Placement / Target Section <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                  >
                    <option value="Job">Top Carousel (Jobs Screen)</option>
                    <option value="Service">Top Carousel (Services Screen)</option>
                    <option value="JobPromo">Mid Banner (Jobs - Post Job Promo)</option>
                    <option value="ServicePromo">Mid Banner (Services - Bulk Sourcing)</option>
                    <option value="Vendor">Top Rated Vendors Section</option>
                    <option value="ProductMart">Product Mart Banner (Global Sourcing)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Banner Graphic Image <span className="text-red-500">*</span>
                  </label>
                  <div className="relative group">
                    <input
                      type="file"
                      onChange={handleImageChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      accept="image/*"
                    />
                    <div
                      className={`w-full h-40 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-all ${
                        imagePreview
                          ? 'border-slate-200 bg-slate-50'
                          : 'border-slate-200 group-hover:border-blue-500 bg-slate-50'
                      }`}
                    >
                      {imagePreview ? (
                        <div className="relative w-full h-full p-2">
                          <img
                            src={imagePreview}
                            className="w-full h-full object-cover rounded-lg"
                            alt="Preview"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-center p-4">
                          <Upload className="w-8 h-8 text-slate-400 group-hover:text-blue-600 transition-colors" />
                          <p className="text-xs font-semibold text-slate-700">Click or drag image file here</p>
                          <p className="text-[11px] text-slate-400">PNG, JPG, WebP up to 5MB</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <b>Tip:</b> High contrast banners with <b>1200 x 500 px</b> look crisp on both Android and iOS devices.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading banner...</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-4 h-4" />
                        <span>Publish Banner</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
};
