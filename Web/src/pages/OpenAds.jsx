import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import {
  Search, Image as ImageIcon, MapPin,
  Plus, X, Loader2, Upload, AlertCircle, ChevronDown, Check,
  Calendar, Clock, Eye, Trash2, CheckCircle2, AlertTriangle, ArrowUpRight, Phone, User, Filter, Layers, DollarSign, Tag, Globe
} from 'lucide-react';
import {
  collection, query, onSnapshot, doc, deleteDoc, orderBy, addDoc, serverTimestamp, Timestamp
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, auth } from '../services/firebase';
import { toast } from 'react-hot-toast';
import { PINCODES } from '../data/pincodes';

const INDIAN_STATES = [
  'Telangana',
  'Andhra Pradesh',
  'Karnataka',
  'Tamil Nadu',
  'Maharashtra',
  'Kerala',
  'Gujarat',
  'Delhi',
  'Uttar Pradesh',
  'West Bengal',
  'Rajasthan',
  'Madhya Pradesh',
  'Bihar',
  'Punjab',
  'Haryana',
  'Odisha'
];

export const OpenAds = () => {
  const location = useLocation();
  const isServicesSection = location.pathname.includes('/services');

  const [ads, setAds] = useState([]);
  const [usersMap, setUsersMap] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  
  // Tab/Filter State (default based on section, but can toggle)
  const [activeTab, setActiveTab] = useState(isServicesSection ? 'Services' : 'Jobs');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'active' | 'expired'
  const [selectedAdForView, setSelectedAdForView] = useState(null);

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  // Select User Dropdown State
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [userSearchText, setUserSearchText] = useState('');

  // Pincode Targeting State (same as in mobile app)
  const [selectedPincodes, setSelectedPincodes] = useState([]);
  const [pincodeQuery, setPincodeQuery] = useState('');
  const [pincodeSuggestions, setPincodeSuggestions] = useState([]);
  const [showPincodeSuggestions, setShowPincodeSuggestions] = useState(false);
  const [pincodeStateFilter, setPincodeStateFilter] = useState('ALL');
  const suggestionsBoxRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (suggestionsBoxRef.current && !suggestionsBoxRef.current.contains(event.target)) {
        setShowPincodeSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [form, setForm] = useState({
    title: '',
    description: '',
    phoneNumber: '',
    sourceApp: isServicesSection ? 'Services' : 'Jobs',
    targetType: 'pincode', // pincode, district, state
    targetState: '',
    targetDistrict: '',
    pincodeInput: '',
    amountPaid: '',
    endDate: '',
    userId: 'system', // Default is System/Admin
    status: 'active'
  });

  // Derive unique districts from PINCODES based on targetState (or all)
  const availableDistricts = useMemo(() => {
    const dSet = new Set();
    const stateFilter = (form.targetState || '').trim().toLowerCase();
    for (let i = 0; i < PINCODES.length; i++) {
      const item = PINCODES[i];
      if (!stateFilter || (item.state && item.state.trim().toLowerCase() === stateFilter)) {
        if (item.city) {
          dSet.add(item.city.trim().toUpperCase());
        }
      }
    }
    return Array.from(dSet).sort((a, b) => a.localeCompare(b));
  }, [form.targetState]);

  // Autocomplete pincode suggestions (optimized for fast response)
  useEffect(() => {
    if (!pincodeQuery.trim()) {
      setPincodeSuggestions([]);
      return;
    }
    const q = pincodeQuery.toLowerCase().trim();
    const stFilter = (pincodeStateFilter || '').toLowerCase().trim();

    const matches = [];
    for (let i = 0; i < PINCODES.length; i++) {
      const item = PINCODES[i];
      if (stFilter && stFilter !== 'all') {
        const itemSt = (item.state || '').toLowerCase().trim();
        if (itemSt !== stFilter) continue;
      }

      const match =
        item.pincode.startsWith(q) ||
        (item.city && item.city.toLowerCase().includes(q)) ||
        (item.area && item.area.toLowerCase().includes(q));

      if (match) {
        matches.push(item);
        if (matches.length >= 12) break;
      }
    }
    setPincodeSuggestions(matches);
  }, [pincodeQuery, pincodeStateFilter]);

  const handleAddPincode = (pincode) => {
    const clean = String(pincode).trim();
    if (clean && !selectedPincodes.includes(clean)) {
      setSelectedPincodes(prev => [...prev, clean]);
    }
    setPincodeQuery('');
    setShowPincodeSuggestions(false);
  };

  const handleRemovePincode = (pincodeToRemove) => {
    setSelectedPincodes(prev => prev.filter(p => p !== pincodeToRemove));
  };

  const handleAddCustomPincode = () => {
    if (pincodeQuery.trim()) {
      const parts = pincodeQuery.split(',').map(s => s.trim()).filter(Boolean);
      parts.forEach(p => {
        if (p && !selectedPincodes.includes(p)) {
          setSelectedPincodes(prev => [...prev, p]);
        }
      });
      setPincodeQuery('');
      setShowPincodeSuggestions(false);
    }
  };

  const handlePincodeKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddCustomPincode();
    }
  };

  useEffect(() => {
    // Sync activeTab and form sourceApp if the URL changes
    const defaultApp = isServicesSection ? 'Services' : 'Jobs';
    setActiveTab(defaultApp);
    setForm(prev => ({ ...prev, sourceApp: defaultApp }));
  }, [location.pathname]);

  useEffect(() => {
    // Fetch Users Map
    const qUsers = query(collection(db, 'users'));
    const unsubUsers = onSnapshot(qUsers, (querySnapshot) => {
      const uMap = {};
      querySnapshot.forEach((docSnap) => {
        uMap[docSnap.id] = { id: docSnap.id, ...docSnap.data() };
      });
      setUsersMap(uMap);
    }, (error) => {
      console.error("Error fetching users:", error);
    });

    // Fetch Ads from 'pincode_ads' collection
    const qAds = query(collection(db, 'pincode_ads'), orderBy('createdAt', 'desc'));
    const unsubAds = onSnapshot(qAds, (querySnapshot) => {
      const adsData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setAds(adsData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching ads:", error);
      toast.error("Failed to load ads");
      setLoading(false);
    });

    return () => {
      unsubUsers();
      unsubAds();
    };
  }, []);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleAddAd = async (e) => {
    e.preventDefault();
    if (!imageFile) {
      toast.error('Please select an ad banner image');
      return;
    }
    if (!form.endDate) {
      toast.error('Please select an end date');
      return;
    }

    setUploading(true);
    try {
      // 1. Upload to Storage
      let finalImageUrl = '';
      const storageRef = ref(storage, `pincode_ads/${Date.now()}_${imageFile.name}`);
      const snap = await uploadBytes(storageRef, imageFile);
      finalImageUrl = await getDownloadURL(snap.ref);

      // 2. Format Location Target Parameters
      let pincodes = [];
      let pincode = '';
      if (form.targetType === 'pincode') {
        pincodes = selectedPincodes;
        if (pincodes.length === 0 && form.pincodeInput.trim()) {
          pincodes = form.pincodeInput.split(',').map(p => p.trim()).filter(Boolean);
        }
        if (pincodes.length === 0) {
          toast.error('Please select or add at least one target pincode');
          setUploading(false);
          return;
        }
        pincode = pincodes[0] || '';
      } else if (form.targetType === 'district') {
        if (!form.targetDistrict) {
          toast.error('Please select a target district/city');
          setUploading(false);
          return;
        }
      } else if (form.targetType === 'state') {
        if (!form.targetState) {
          toast.error('Please select a target state');
          setUploading(false);
          return;
        }
      }

      const currentUid = auth.currentUser?.uid;
      if (!currentUid) {
        toast.error('Admin session expired. Please sign in again.');
        setUploading(false);
        return;
      }

      const adData = {
        title: '',
        description: '',
        phoneNumber: (form.phoneNumber || '').trim(),
        sourceApp: form.sourceApp,
        targetType: form.targetType,
        targetState: form.targetType === 'state' ? form.targetState : '',
        targetDistrict: form.targetType === 'district' ? form.targetDistrict : '',
        pincodes: pincodes,
        pincode: pincode,
        pincodeCount: form.targetType === 'pincode' ? pincodes.length : 1,
        amountPaid: Number(form.amountPaid) || 0,
        userId: currentUid,
        assignedUserId: form.userId || 'system',
        status: form.status,
        imageUrl: finalImageUrl,
        img: finalImageUrl, // For dual compatibility in app
        createdAt: serverTimestamp(),
        startDate: serverTimestamp(),
        endDate: Timestamp.fromDate(new Date(form.endDate))
      };

      await addDoc(collection(db, 'pincode_ads'), adData);
      toast.success('Open Ad created successfully!');
      setShowAddModal(false);
      resetForm();
    } catch (error) {
      console.error("Error creating ad:", error);
      toast.error('Failed to create Open Ad');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAd = async (id) => {
    if (window.confirm('Delete this ad permanently?')) {
      try {
        await deleteDoc(doc(db, 'pincode_ads', id));
        toast.success('Ad Deleted Successfully');
      } catch (error) {
        toast.error('Failed to delete ad');
      }
    }
  };

  const resetForm = () => {
    setForm({
      title: '',
      description: '',
      phoneNumber: '',
      sourceApp: isServicesSection ? 'Services' : 'Jobs',
      targetType: 'pincode',
      targetState: '',
      targetDistrict: '',
      pincodeInput: '',
      amountPaid: '',
      endDate: '',
      userId: 'system',
      status: 'active'
    });
    setImageFile(null);
    setImagePreview(null);
    setUserSearchText('');
    setShowUserDropdown(false);
    setSelectedPincodes([]);
    setPincodeQuery('');
    setPincodeSuggestions([]);
    setPincodeStateFilter('ALL');
    setShowPincodeSuggestions(false);
  };

  const getAdStatus = (ad) => {
    const endDateObj = ad.endDate ? (ad.endDate.seconds ? new Date(ad.endDate.seconds * 1000) : new Date(ad.endDate)) : null;
    const now = new Date();
    if (!endDateObj) {
      return { isExpired: false, label: ad.status === 'active' ? 'Active' : 'Inactive', daysRemaining: null };
    }
    const isExpired = endDateObj.getTime() < now.getTime();
    if (isExpired) {
      return { isExpired: true, label: 'Expired', daysRemaining: 0 };
    }
    const diffTime = endDateObj.getTime() - now.getTime();
    const daysRemaining = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    return { isExpired: false, label: 'Active', daysRemaining };
  };

  // Compute metrics across ads for the current tab
  const stats = useMemo(() => {
    const relevantAds = ads.filter(ad => activeTab === 'All' || ad.sourceApp === activeTab);
    let total = relevantAds.length;
    let active = 0;
    let expired = 0;
    let totalRevenue = 0;

    relevantAds.forEach(ad => {
      const { isExpired } = getAdStatus(ad);
      if (isExpired) {
        expired++;
      } else {
        active++;
      }
      totalRevenue += Number(ad.amountPaid) || Number(ad.paymentAmount) || 0;
    });

    return { total, active, expired, totalRevenue };
  }, [ads, activeTab]);

  // Filter ads based on activeTab, statusFilter, and searchQuery
  const filteredAds = useMemo(() => {
    return ads.filter(ad => {
      // 1. Filter by Tab (Jobs or Services)
      const matchesTab = activeTab === 'All' || ad.sourceApp === activeTab;
      if (!matchesTab) return false;

      // 2. Filter by Status (Active or Expired)
      const { isExpired } = getAdStatus(ad);
      if (statusFilter === 'active' && isExpired) return false;
      if (statusFilter === 'expired' && !isExpired) return false;

      // 3. Search query
      const userName = ad.userId === 'system' ? 'System Admin' : (usersMap[ad.userId]?.name || usersMap[ad.userId]?.displayName || '');
      const phone = usersMap[ad.userId]?.phoneNumber || '';
      const term = searchQuery.toLowerCase();
      
      return userName.toLowerCase().includes(term) || 
             phone.toLowerCase().includes(term) || 
             (ad.title && ad.title.toLowerCase().includes(term)) ||
             (ad.pincode && ad.pincode.toString().includes(term)) || 
             (ad.pincodes && Array.isArray(ad.pincodes) && ad.pincodes.some(p => p.toString().includes(term))) ||
             (ad.targetDistrict && ad.targetDistrict.toLowerCase().includes(term)) ||
             (ad.targetState && ad.targetState.toLowerCase().includes(term));
    });
  }, [ads, activeTab, statusFilter, searchQuery, usersMap]);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = timestamp.seconds ? new Date(timestamp.seconds * 1000) : new Date(timestamp);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  // Get active users for dropdown
  const filteredUsers = Object.values(usersMap).filter(u => {
    const name = u.name || u.displayName || '';
    const phone = u.phoneNumber || '';
    const email = u.email || '';
    const term = userSearchText.toLowerCase();
    return name.toLowerCase().includes(term) || phone.toLowerCase().includes(term) || email.toLowerCase().includes(term);
  });

  return (
    <Layout>
      <div className="flex-1 bg-[#F8FAFC] min-h-screen">
        {/* Compact Header */}
        <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl px-12 py-5 flex items-center justify-between border-b border-slate-100">
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tighter">
              {activeTab === 'Services' ? 'Services' : activeTab === 'Jobs' ? 'Jobs' : 'Open'} Ads Management
            </h2>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5 uppercase tracking-widest">
              Managing Promoted Advertisements in the Meesent App
            </p>
          </div>
          
          <div className="flex items-center space-x-4">
            {/* Search Input */}
            <div className="hidden lg:flex items-center w-80 bg-slate-100/50 border border-slate-200/60 rounded-xl px-4 py-2.5 focus-within:bg-white transition-all">
              <Search className="w-4 h-4 text-slate-400 mr-2" />
              <input 
                type="text" 
                placeholder="Search by Title, User, Phone..." 
                className="bg-transparent border-none focus:ring-0 text-xs font-bold w-full text-slate-600 outline-none"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Add Open Ad Button */}
            <button
              onClick={() => { resetForm(); setShowAddModal(true); }}
              className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center space-x-2 shadow-lg shadow-blue-600/20 hover:scale-105 active:scale-95 transition-all text-xs uppercase tracking-wider"
            >
              <Plus size={16} className="stroke-[3]" />
              <span>Add New Open Ad</span>
            </button>
          </div>
        </header>

        <div className="p-8 lg:p-10 max-w-[1600px] mx-auto">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Campaigns</p>
                <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.total}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-slate-50 flex items-center justify-center text-slate-600 border border-slate-100">
                <Layers className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-emerald-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Active / Live Ads
                </p>
                <h3 className="text-2xl font-black text-emerald-700 mt-1">{stats.active}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-rose-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-rose-500 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                  Expired Ads
                </p>
                <h3 className="text-2xl font-black text-rose-700 mt-1">{stats.expired}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 border border-rose-100">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Ad Revenue</p>
                <h3 className="text-2xl font-black text-slate-900 mt-1">₹{stats.totalRevenue.toLocaleString('en-IN')}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 border border-amber-100">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Section Tabs & Status Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            {/* App Selection Tabs */}
            {!isServicesSection ? (
              <div className="flex bg-slate-100/90 p-1 rounded-xl w-fit border border-slate-200/50">
                {['All', 'Jobs', 'Services'].map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all duration-200 ${
                      activeTab === tab 
                        ? 'bg-white text-blue-600 shadow-sm font-extrabold' 
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab === 'All' ? 'All Ads' : `${tab} Ads`}
                  </button>
                ))}
              </div>
            ) : <div />}

            {/* Status Filter Buttons (All, Active, Expired) */}
            <div className="flex items-center gap-2 bg-slate-100/90 p-1 rounded-xl w-fit border border-slate-200/50">
              <button
                onClick={() => setStatusFilter('All')}
                className={`px-3.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${
                  statusFilter === 'All'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                All ({stats.total})
              </button>
              <button
                onClick={() => setStatusFilter('active')}
                className={`px-3.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                  statusFilter === 'active'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
                Active ({stats.active})
              </button>
              <button
                onClick={() => setStatusFilter('expired')}
                className={`px-3.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                  statusFilter === 'expired'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-rose-600 hover:bg-rose-50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-rose-300"></span>
                Expired ({stats.expired})
              </button>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/40 overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left min-w-[1050px]">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100">
                    <th className="min-w-[120px] px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider">Ad Image</th>
                    <th className="min-w-[200px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider">Ad Details</th>
                    <th className="min-w-[190px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider">Owner / Advertiser</th>
                    <th className="min-w-[90px] px-3 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">App</th>
                    <th className="min-w-[100px] px-3 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Amount Paid</th>
                    <th className="min-w-[150px] px-3 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Target Scope</th>
                    <th className="min-w-[130px] px-3 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Status</th>
                    <th className="min-w-[160px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Duration</th>
                    <th className="min-w-[100px] px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan="9" className="text-center py-12">
                        <div className="animate-pulse flex flex-col items-center">
                            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                            <p className="mt-4 text-xs font-bold text-slate-400 uppercase tracking-widest">Loading Ads...</p>
                         </div>
                      </td>
                    </tr>
                  ) : filteredAds.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="text-center py-16">
                        <ImageIcon className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                        <p className="text-sm font-black text-slate-500">No open ads found.</p>
                        <p className="text-xs text-slate-400 mt-1">Try switching tabs or adjusting search query</p>
                      </td>
                    </tr>
                  ) : filteredAds.map((ad) => {
                    const isSystem = ad.userId === 'system';
                    const user = usersMap[ad.userId];
                    const userName = isSystem ? 'System Admin' : (user?.name || user?.displayName || 'Unknown User');
                    const userPhone = isSystem ? 'Platform Admin' : (user?.phoneNumber || ad.phoneNumber || 'No Contact');
                    const initials = userName.substring(0, 2).toUpperCase();
                    const rawUserImg = isSystem ? null : user?.profileImage;
                    const userImg = (rawUserImg && !String(rawUserImg).startsWith('file://')) ? rawUserImg : null;

                    let targetLabel = '';
                    if (ad.targetType === 'state') targetLabel = `${ad.targetState || 'State'} (State)`;
                    else if (ad.targetType === 'district') targetLabel = `${ad.targetDistrict || 'District'} (District)`;
                    else targetLabel = ad.pincodeCount > 1 ? `${ad.pincodeCount} Pincodes` : `Pincode: ${ad.pincode || ad.pincodeInput || 'All'}`;

                    const rawAdImg = ad.img || ad.imageUrl;
                    const isAdImgValid = rawAdImg && !String(rawAdImg).startsWith('file://');

                    const statusInfo = getAdStatus(ad);
                    const isActive = statusInfo.status === 'Active';
                    const isExpired = statusInfo.status === 'Expired';

                    return (
                      <tr key={ad.id} className="hover:bg-slate-50/60 transition-all group">
                        {/* Image Column */}
                        <td className="px-6 py-4">
                           <div 
                             onClick={() => setSelectedAdForView(ad)}
                             className="w-24 h-16 bg-slate-100 rounded-xl overflow-hidden border border-slate-200 shadow-sm relative group-hover:shadow-md cursor-pointer transition-all flex items-center justify-center group/img"
                             title="Click to preview image"
                           >
                              {isAdImgValid ? (
                                <>
                                  <img src={rawAdImg} alt="Ad Banner" className="w-full h-full object-cover group-hover/img:scale-105 transition-transform" />
                                  <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity">
                                    <Eye className="w-5 h-5 text-white drop-shadow" />
                                  </div>
                                </>
                              ) : (
                                <div className="w-full h-full flex items-center justify-center bg-slate-50">
                                   <ImageIcon className="w-5 h-5 text-slate-300" />
                                </div>
                              )}
                           </div>
                        </td>

                        {/* Ad Details */}
                        <td className="px-3 py-4">
                          <div className="max-w-[190px]">
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
                                #{ad.id ? ad.id.slice(0, 6) : 'AD'}
                              </span>
                            </div>
                            <h4 className="text-sm font-black text-slate-900 truncate" title={ad.title}>
                              {ad.title || 'Promoted Ad'}
                            </h4>
                            <p className="text-xs text-slate-400 mt-0.5 line-clamp-2" title={ad.description}>
                              {ad.description || 'No description provided'}
                            </p>
                          </div>
                        </td>

                        {/* User / Advertiser Details */}
                        <td className="px-3 py-4">
                           <div className="flex items-center">
                             <div className="w-9 h-9 bg-slate-100 rounded-full overflow-hidden flex-shrink-0 border border-slate-200 mr-2.5 shadow-sm">
                               {isSystem ? (
                                 <div className="w-full h-full flex items-center justify-center bg-blue-600 text-white font-black text-[10px]">SYS</div>
                               ) : userImg ? (
                                 <img src={userImg} className="w-full h-full object-cover" alt="" />
                               ) : (
                                 <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-500 to-purple-600 text-white font-black text-[11px]">{initials}</div>
                               )}
                             </div>
                             <div className="truncate max-w-[150px]">
                               <h5 className="text-[12px] font-black text-slate-900 truncate">{userName}</h5>
                               <div className="flex items-center mt-0.5 text-slate-400 hover:text-slate-700">
                                  <Phone className="w-2.5 h-2.5 mr-1 flex-shrink-0" />
                                  <a href={userPhone.startsWith('+') ? `tel:${userPhone}` : undefined} className="text-[10px] font-semibold truncate hover:underline">
                                    {userPhone}
                                  </a>
                               </div>
                             </div>
                           </div>
                        </td>

                        {/* App */}
                        <td className="px-3 py-4 text-center">
                           <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border shadow-sm ${
                             ad.sourceApp === 'Jobs' 
                               ? 'bg-purple-50 text-purple-700 border-purple-200' 
                               : 'bg-blue-50 text-blue-700 border-blue-200'
                           }`}>
                             {ad.sourceApp || 'Services'}
                           </span>
                        </td>

                        {/* Amount */}
                        <td className="px-3 py-4 text-center">
                          <span className="inline-flex items-center px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-black border border-emerald-200 shadow-sm">
                            ₹{ad.amountPaid || ad.paymentAmount || '0'}
                          </span>
                        </td>

                        {/* Target Scope */}
                        <td className="px-3 py-4 text-center">
                          <span className="inline-flex items-center px-3 py-1 bg-slate-50 text-slate-700 rounded-lg text-[10px] font-bold border border-slate-200 truncate max-w-full shadow-sm" title={targetLabel}>
                            <MapPin className="w-3 h-3 mr-1 text-slate-400 flex-shrink-0" />
                            <span className="truncate">{targetLabel}</span>
                          </span>
                        </td>

                        {/* Status with Days remaining / Expired */}
                        <td className="px-3 py-4 text-center">
                           <div className="flex flex-col items-center gap-1">
                             <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border shadow-sm ${
                               isActive
                                 ? 'bg-emerald-500 text-white border-emerald-600'
                                 : isExpired
                                   ? 'bg-rose-50 text-rose-700 border-rose-200'
                                   : 'bg-slate-100 text-slate-600 border-slate-300'
                             }`}>
                               <span className={`w-1.5 h-1.5 rounded-full ${
                                 isActive
                                   ? 'bg-white animate-pulse'
                                   : isExpired
                                     ? 'bg-rose-500'
                                     : 'bg-slate-400'
                               }`} />
                               {statusInfo.status}
                             </span>
                             {statusInfo.daysLeft !== null && (
                               <span className={`text-[10px] font-bold ${
                                 statusInfo.daysLeft > 0 
                                   ? (statusInfo.daysLeft <= 2 ? 'text-amber-600 font-black' : 'text-emerald-600') 
                                   : 'text-rose-500'
                               }`}>
                                 {statusInfo.daysLeft > 0 
                                   ? `${statusInfo.daysLeft} ${statusInfo.daysLeft === 1 ? 'day' : 'days'} left` 
                                   : `${Math.abs(statusInfo.daysLeft)} days ago`}
                               </span>
                             )}
                           </div>
                         </td>

                        {/* Dates */}
                        <td className="px-4 py-4 text-center">
                          <div className="flex flex-col items-center justify-center space-y-1">
                             <div className="flex items-center text-[10px] text-slate-500">
                                <span className="font-medium text-slate-400 mr-1 text-[9px] uppercase">From:</span>
                                <span className="bg-slate-100 px-2 py-0.5 rounded font-semibold text-slate-700">{formatDate(ad.createdAt || ad.startDate)}</span>
                             </div>
                             <div className="flex items-center text-[10px]">
                                <span className="font-medium text-slate-400 mr-1 text-[9px] uppercase">To:</span>
                                <span className={`px-2 py-0.5 rounded font-black ${
                                  isExpired 
                                    ? 'bg-rose-50 text-rose-600 border border-rose-100' 
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                }`}>
                                  {formatDate(ad.endDate)}
                                </span>
                             </div>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button 
                              onClick={() => setSelectedAdForView(ad)}
                              className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm"
                              title="View Ad Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDeleteAd(ad.id)} 
                              className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-all shadow-sm"
                              title="Delete Ad"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* View / Details Modal */}
        {selectedAdForView && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 my-8">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 font-black">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <span>Ad Details</span>
                      <span className="text-xs font-mono font-bold bg-slate-200/70 text-slate-600 px-2 py-0.5 rounded-full">
                        #{selectedAdForView.id ? selectedAdForView.id.slice(0, 8) : ''}
                      </span>
                    </h2>
                    <p className="text-xs font-medium text-slate-400">Complete campaign specifications and live preview</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedAdForView(null)} 
                  className="p-2 hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 rounded-full transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
                {/* Banner Preview */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Banner Preview</span>
                    {selectedAdForView.redirectUrl && (
                      <a 
                        href={selectedAdForView.redirectUrl.startsWith('http') ? selectedAdForView.redirectUrl : `https://${selectedAdForView.redirectUrl}`} 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                      >
                        <Globe className="w-3.5 h-3.5" /> Visit Target URL <ArrowUpRight className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="w-full aspect-[2.4/1] bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 relative shadow-inner flex items-center justify-center">
                    {(selectedAdForView.img || selectedAdForView.imageUrl) ? (
                      <img 
                        src={selectedAdForView.img || selectedAdForView.imageUrl} 
                        alt="Ad preview" 
                        className="w-full h-full object-cover" 
                      />
                    ) : (
                      <div className="text-center text-slate-400">
                        <ImageIcon className="w-10 h-10 mx-auto mb-1 text-slate-300" />
                        <span className="text-xs font-bold">No Image Banner Uploaded</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Status & Key Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Status</span>
                    {(() => {
                      const st = getAdStatus(selectedAdForView);
                      return (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black ${
                          st.status === 'Active' ? 'bg-emerald-500 text-white' : 'bg-rose-100 text-rose-700'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.status === 'Active' ? 'bg-white animate-pulse' : 'bg-rose-500'}`} />
                          {st.status}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Source App</span>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-100">
                      {selectedAdForView.sourceApp || 'Services'}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Amount Paid</span>
                    <span className="text-sm font-black text-emerald-600">
                      ₹{selectedAdForView.amountPaid || selectedAdForView.paymentAmount || '0'}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Time Remaining</span>
                    {(() => {
                      const st = getAdStatus(selectedAdForView);
                      if (st.daysLeft === null) return <span className="text-xs text-slate-500 font-bold">N/A</span>;
                      return (
                        <span className={`text-xs font-black ${st.daysLeft > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {st.daysLeft > 0 ? `${st.daysLeft} days` : `Expired`}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* Ad Content */}
                <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-2xl space-y-2">
                  <h4 className="text-sm font-black text-slate-900">{selectedAdForView.title || 'Untitled Campaign'}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {selectedAdForView.description || 'No detailed description provided for this advertisement.'}
                  </p>
                </div>

                {/* Target Scope and Date Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-2 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> Target Scope
                    </span>
                    <p className="text-sm font-black text-slate-800">
                      {selectedAdForView.targetType === 'state' 
                        ? `${selectedAdForView.targetState || 'All'} (State Wide)`
                        : selectedAdForView.targetType === 'district'
                          ? `${selectedAdForView.targetDistrict || 'All'} (District Wide)`
                          : selectedAdForView.pincodeCount > 1 
                            ? `${selectedAdForView.pincodeCount} Targeted Pincodes`
                            : `Pincode: ${selectedAdForView.pincode || selectedAdForView.pincodeInput || 'All'}`}
                    </p>
                    {selectedAdForView.pincodes && Array.isArray(selectedAdForView.pincodes) && selectedAdForView.pincodes.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                        {selectedAdForView.pincodes.map((pin, i) => (
                          <span key={i} className="text-[10px] font-mono bg-white border border-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                            {pin}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-2 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Campaign Schedule
                    </span>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400 font-bold">Start Date:</span>
                        <span className="font-black text-slate-700">{formatDate(selectedAdForView.createdAt || selectedAdForView.startDate)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400 font-bold">Expiry Date:</span>
                        <span className="font-black text-rose-600">{formatDate(selectedAdForView.endDate)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Advertiser details */}
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center font-black text-slate-700 text-sm">
                      {usersMap[selectedAdForView.userId]?.name?.slice(0, 2)?.toUpperCase() || 'AD'}
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase text-slate-400 block">Advertiser</span>
                      <h5 className="text-sm font-black text-slate-800">
                        {selectedAdForView.userId === 'system' ? 'System Admin' : (usersMap[selectedAdForView.userId]?.name || 'Unknown User')}
                      </h5>
                      <p className="text-xs font-semibold text-slate-500">
                        {usersMap[selectedAdForView.userId]?.phoneNumber || selectedAdForView.phoneNumber || 'No phone provided'}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      const adId = selectedAdForView.id;
                      setSelectedAdForView(null);
                      handleDeleteAd(adId);
                    }}
                    className="px-3 py-2 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-rose-200 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Ad
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Add Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300 my-8">
              <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h2 className="text-2xl font-black text-slate-900 tracking-tighter">Add New Open Ad</h2>
                  <p className="text-xs font-bold text-slate-400 mt-0.5 uppercase tracking-widest">Connect advertisements to the mobile app</p>
                </div>
                <button onClick={() => setShowAddModal(false)} className="p-2 hover:bg-slate-200 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAddAd} className="p-8 space-y-5 max-h-[70vh] overflow-y-auto">
                {/* Image Upload */}
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Upload Ad Banner (1200x500)</label>
                  <div className="relative group">
                    <input
                      type="file"
                      onChange={handleImageChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      accept="image/*"
                    />
                    <div className={`w-full h-36 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center transition-all ${imagePreview ? 'border-transparent' : 'border-slate-200 group-hover:border-blue-500 bg-slate-50'}`}>
                      {imagePreview ? (
                        <img src={imagePreview} className="w-full h-full object-cover rounded-2xl" alt="Preview" />
                      ) : (
                        <>
                          <Upload className="text-slate-300 group-hover:text-blue-500 mb-1.5" size={24} />
                          <span className="text-xs font-bold text-slate-400">Click to upload ad banner image</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Mobile Number (Optional) */}
                  <div className="col-span-2">
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">
                      Mobile Number (Optional - shows Call button on ad)
                    </label>
                    <input
                      type="tel"
                      value={form.phoneNumber}
                      onChange={(e) => setForm(prev => ({ ...prev, phoneNumber: e.target.value.replace(/[^0-9+]/g, '') }))}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm"
                      placeholder="e.g. 9876543210"
                      maxLength={15}
                    />
                  </div>

                  {/* App Target */}
                  {!isServicesSection && (
                    <div>
                      <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Target Application</label>
                      <select
                        value={form.sourceApp}
                        onChange={(e) => setForm(prev => ({ ...prev, sourceApp: e.target.value }))}
                        className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm"
                      >
                        <option value="Services">Services App</option>
                        <option value="Jobs">Jobs App</option>
                      </select>
                    </div>
                  )}

                  {/* Status */}
                  <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Initial Status</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm(prev => ({ ...prev, status: e.target.value }))}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>

                  {/* Target Type */}
                  <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Location Scope</label>
                    <select
                      value={form.targetType}
                      onChange={(e) => setForm(prev => ({ ...prev, targetType: e.target.value }))}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm"
                    >
                      <option value="pincode">Target Pincodes</option>
                      <option value="district">Target District/City</option>
                      <option value="state">Target State</option>
                    </select>
                  </div>

                  {/* Dynamic Target Inputs */}
                  {form.targetType === 'state' && (
                    <div className="col-span-2">
                      <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Target State *</label>
                      <select
                        value={form.targetState}
                        onChange={(e) => setForm(prev => ({ ...prev, targetState: e.target.value }))}
                        className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm cursor-pointer"
                        required
                      >
                        <option value="">Select State</option>
                        <option value="Telangana">Telangana</option>
                        <option value="Andhra Pradesh">Andhra Pradesh</option>
                        {INDIAN_STATES.filter(s => s !== 'Telangana' && s !== 'Andhra Pradesh').map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {form.targetType === 'district' && (
                    <div className="col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Filter By State</label>
                        <select
                          value={form.targetState}
                          onChange={(e) => setForm(prev => ({ ...prev, targetState: e.target.value, targetDistrict: '' }))}
                          className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 font-bold text-slate-900 text-sm cursor-pointer"
                        >
                          <option value="">All States</option>
                          <option value="Telangana">Telangana</option>
                          <option value="Andhra Pradesh">Andhra Pradesh</option>
                          {INDIAN_STATES.filter(s => s !== 'Telangana' && s !== 'Andhra Pradesh').map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Target District / City *</label>
                        <select
                          value={form.targetDistrict}
                          onChange={(e) => setForm(prev => ({ ...prev, targetDistrict: e.target.value }))}
                          className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 font-bold text-slate-900 text-sm cursor-pointer"
                          required
                        >
                          <option value="">Select District</option>
                          {availableDistricts.map(dist => (
                            <option key={dist} value={dist}>{dist}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {form.targetType === 'pincode' && (
                    <div className="col-span-2 space-y-3.5 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* State Dropdown Filter */}
                        <div>
                          <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
                            Target State
                          </label>
                          <select
                            value={pincodeStateFilter}
                            onChange={(e) => setPincodeStateFilter(e.target.value)}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 font-semibold text-slate-900 text-xs cursor-pointer shadow-2xs"
                          >
                            <option value="ALL">All States</option>
                            <option value="TELANGANA">Telangana</option>
                            <option value="ANDHRA PRADESH">Andhra Pradesh</option>
                            {INDIAN_STATES.filter(s => s !== 'Telangana' && s !== 'Andhra Pradesh').map(s => (
                              <option key={s} value={s.toUpperCase()}>{s}</option>
                            ))}
                          </select>
                        </div>

                        {/* Pincode Search & Auto-Suggest */}
                        <div className="sm:col-span-2 relative">
                          <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
                            Search Pincode / Area / City *
                          </label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                value={pincodeQuery}
                                onChange={(e) => {
                                  setPincodeQuery(e.target.value);
                                  setShowPincodeSuggestions(true);
                                }}
                                onFocus={() => setShowPincodeSuggestions(true)}
                                onKeyDown={handlePincodeKeyDown}
                                placeholder="Search pincode or area (e.g. 500001, Abids)..."
                                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:border-blue-500 font-semibold text-slate-900 text-xs shadow-2xs"
                              />
                              {pincodeQuery && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPincodeQuery('');
                                    setShowPincodeSuggestions(false);
                                  }}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={handleAddCustomPincode}
                              className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shrink-0 shadow-2xs cursor-pointer"
                            >
                              + Add
                            </button>
                          </div>

                          {/* Autocomplete Suggestions Dropdown (Same as Mobile App) */}
                          {showPincodeSuggestions && pincodeSuggestions.length > 0 && (
                            <div 
                              ref={suggestionsBoxRef}
                              className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto z-50 divide-y divide-slate-100"
                            >
                              {pincodeSuggestions.map((item, idx) => (
                                <button
                                  key={`${item.pincode}-${idx}`}
                                  type="button"
                                  onClick={() => handleAddPincode(item.pincode)}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between text-xs transition-colors cursor-pointer group"
                                >
                                  <div className="flex items-center gap-2 truncate pr-2">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                                    <span className="font-bold text-slate-900">{item.pincode}</span>
                                    <span className="text-slate-500 truncate">- {item.area}, {item.city}</span>
                                  </div>
                                  <span className="text-[10px] font-semibold text-slate-400 uppercase shrink-0">{item.state}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Targeted Pincodes Chips Container */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-blue-600" />
                            <span>Targeted Pincodes ({selectedPincodes.length})</span>
                          </span>
                          {selectedPincodes.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedPincodes([])}
                              className="text-[11px] text-rose-600 hover:text-rose-700 font-bold cursor-pointer"
                            >
                              Clear All
                            </button>
                          )}
                        </div>

                        {selectedPincodes.length === 0 ? (
                          <div className="p-3 bg-white border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
                            No pincodes added yet. Search or enter 6-digit pincode above.
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 bg-white rounded-xl border border-slate-200">
                            {selectedPincodes.map((pin) => {
                              const detail = PINCODES.find(p => p.pincode === pin);
                              return (
                                <span
                                  key={pin}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-900 border border-blue-200 rounded-lg text-xs font-bold shadow-2xs"
                                >
                                  <span className="text-blue-700 font-mono">{pin}</span>
                                  {detail && (
                                    <span className="text-[10px] text-slate-500 font-normal">
                                      ({detail.city})
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePincode(pin)}
                                    className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer"
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Owner/Advertiser Dropdown */}
                  <div className="col-span-2 relative">
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Advertiser (Owner) *</label>
                    <button
                      type="button"
                      onClick={() => setShowUserDropdown(!showUserDropdown)}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 flex items-center justify-between font-bold text-slate-900 text-sm text-left"
                    >
                      <span>
                        {form.userId === 'system' 
                          ? 'System / Platform Admin' 
                          : `${usersMap[form.userId]?.name || usersMap[form.userId]?.displayName || 'Unknown User'} (${usersMap[form.userId]?.phoneNumber || 'No Contact'})`
                        }
                      </span>
                      <ChevronDown size={16} className="text-slate-400" />
                    </button>

                    {showUserDropdown && (
                      <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 space-y-3 max-h-60 overflow-y-auto">
                        <div className="flex items-center bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                          <Search className="w-3.5 h-3.5 text-slate-400 mr-2" />
                          <input
                            type="text"
                            placeholder="Search users..."
                            value={userSearchText}
                            onChange={(e) => setUserSearchText(e.target.value)}
                            className="bg-transparent border-none focus:ring-0 text-xs font-bold w-full text-slate-600 outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => { setForm(prev => ({ ...prev, userId: 'system' })); setShowUserDropdown(false); }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between ${form.userId === 'system' ? 'bg-blue-50 text-blue-600' : 'text-slate-600 hover:bg-slate-50'}`}
                          >
                            <span>System / Platform Admin</span>
                            {form.userId === 'system' && <Check size={14} />}
                          </button>
                          {filteredUsers.map(user => (
                            <button
                              key={user.id}
                              type="button"
                              onClick={() => { setForm(prev => ({ ...prev, userId: user.id })); setShowUserDropdown(false); }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between ${form.userId === user.id ? 'bg-blue-50 text-blue-600' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                              <div className="truncate">
                                <p className="truncate">{user.name || user.displayName || 'Unnamed User'}</p>
                                <p className="text-[10px] text-slate-400 truncate">{user.phoneNumber || user.email || 'No contact details'}</p>
                              </div>
                              {form.userId === user.id && <Check size={14} className="shrink-0 ml-2" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Amount Paid */}
                  <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">Amount Paid (₹)</label>
                    <input
                      type="number"
                      value={form.amountPaid}
                      onChange={(e) => setForm(prev => ({ ...prev, amountPaid: e.target.value }))}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm"
                      placeholder="e.g. 500"
                    />
                  </div>

                  {/* End Date */}
                  <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">End Date *</label>
                    <input
                      type="date"
                      value={form.endDate}
                      onChange={(e) => setForm(prev => ({ ...prev, endDate: e.target.value }))}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:ring-0 transition-all font-bold text-slate-900 text-sm"
                      required
                    />
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl flex items-start space-x-3 mt-2">
                  <AlertCircle className="text-amber-500 shrink-0" size={18} />
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    <b>Live connection:</b> Creating this ad will store it directly in Firestore's <code>pincode_ads</code> collection. If it matches the targeting details and the end date is in the future, it will instantly display inside the mobile app!
                  </p>
                </div>

                <div className="flex space-x-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 py-4 bg-slate-50 text-slate-400 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-100 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className="flex-[2] py-4 bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl shadow-blue-600/20 flex items-center justify-center space-x-2 hover:scale-[1.01] active:scale-95 transition-all disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating Ad...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>Create Open Ad</span>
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
