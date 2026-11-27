import React, { useState, useEffect, useMemo } from 'react';
import { Layout } from '../components/layout/Layout';
import { collection, query, onSnapshot, updateDoc, doc, addDoc, setDoc, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../services/firebase';
import { 
  CheckCircle2, 
  XCircle, 
  Search, 
  ExternalLink, 
  ShieldCheck, 
  Clock, 
  Plus, 
  X, 
  Image as ImageIcon, 
  Trash2, 
  BarChart2,
  Store,
  PhoneCall,
  Crown,
  Calendar,
  Check
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';

const VENDOR_PLANS = [
  {
    id: 'big',
    name: 'Premium Plan (Big)',
    badge: 'Popular',
    priceText: '₹799 / mo',
    rates: { 1: 799, 3: 2399, 6: 4599, 12: 9199 },
    features: ['Top Search Placement', 'Trusted & Star Badges', 'Guaranteed Leads', 'Priority Customer Support', 'Free Job Posting']
  },
  {
    id: 'small',
    name: 'Smart Plan (Small)',
    badge: 'Standard',
    priceText: '₹499 / mo',
    rates: { 1: 499, 3: 1499, 6: 2899, 12: 5699 },
    features: ['Standard Search Placement', 'Recommended Star Badge', 'Guaranteed Leads', 'Priority Customer Support', 'Free Job Posting']
  },
  {
    id: 'maintenance',
    name: 'Pro Plan (Maintenance)',
    badge: 'Basic',
    priceText: '₹199 / mo',
    rates: { 1: 199, 3: 599, 6: 1199, 12: 2399 },
    features: ['Profile Maintenance Boost', 'Search Visibility', 'Standard Support']
  },
  {
    id: 'free',
    name: 'Free Tier',
    badge: 'Free',
    priceText: '₹0 / mo',
    rates: { 1: 0, 3: 0, 6: 0, 12: 0 },
    features: ['Standard Directory Listing', 'No Search Boost', 'Standard Support']
  }
];

const getVendorPlanInfo = (vendor) => {
  if (!vendor) return { label: 'Free Tier', badgeBg: 'bg-slate-100 text-slate-600 border-slate-200', type: 'free', planId: 'free', planName: 'Free Tier' };

  const rawP = String(vendor.planId || vendor.plan || '').toLowerCase();
  const isSmall = rawP.includes('small') || rawP.includes('starter');
  const isMaint = rawP.includes('maintenance') || rawP.includes('pro');
  const isBig = rawP.includes('big') || rawP.includes('popular') || rawP.includes('growth') || (!isSmall && !isMaint && rawP !== 'none' && rawP !== 'free' && rawP !== '');

  const standardPlanId = isSmall ? 'small' : isMaint ? 'maintenance' : (rawP === 'free' || rawP === 'none' || !rawP) ? 'free' : 'big';
  const planName = vendor.planName || (isSmall ? 'Smart Plan (Small)' : isMaint ? 'Pro Plan (Maintenance)' : standardPlanId === 'free' ? 'Free Tier' : 'Premium Plan (Big)');

  // 1. Check if vendor opted upon registration in mobile app but hasn't had payment activated yet
  if (vendor.subscriptionStatus === 'pending_payment' || (standardPlanId !== 'free' && !vendor.planExpiry && (vendor.totalPayable || vendor.paymentOption))) {
    return {
      type: 'pending_payment',
      label: `⏳ Opted: ${planName} (Pending Payment)`,
      badgeBg: 'bg-amber-50 text-amber-800 border-amber-300 font-bold',
      planId: standardPlanId,
      planName,
      isPending: true,
      payable: vendor.totalPayable || (isSmall ? 499 : isMaint ? 199 : 799)
    };
  }

  // 2. Check Expiry
  if (vendor.planExpiry && standardPlanId !== 'free') {
    const expDate = vendor.planExpiry?.toDate ? vendor.planExpiry.toDate() : new Date(vendor.planExpiry);
    const isExpired = !isNaN(expDate.getTime()) && expDate < new Date();
    if (isExpired) {
      return {
        type: 'expired',
        label: `⚠️ ${planName} (Expired)`,
        badgeBg: 'bg-rose-50 text-rose-700 border-rose-200/80',
        planId: standardPlanId,
        planName,
        isExpired: true,
        expDate
      };
    } else {
      return {
        type: 'active',
        label: `✓ ${planName}`,
        badgeBg: isBig ? 'bg-blue-50 text-blue-700 border-blue-200/80' : isSmall ? 'bg-orange-50 text-orange-700 border-orange-200/80' : 'bg-teal-50 text-teal-700 border-teal-200/80',
        planId: standardPlanId,
        planName,
        isActive: true,
        expDate
      };
    }
  }

  if (standardPlanId !== 'free') {
    return {
      type: 'active',
      label: `✓ ${planName}`,
      badgeBg: 'bg-blue-50 text-blue-700 border-blue-200/80',
      planId: standardPlanId,
      planName,
      isActive: true
    };
  }

  return {
    type: 'free',
    label: 'Free Tier',
    badgeBg: 'bg-slate-100 text-slate-600 border-slate-200',
    planId: 'free',
    planName: 'Free Tier'
  };
};

export const Vendors = () => {
  const [vendors, setVendors] = useState([]);
  const [usersMap, setUsersMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'pending_approval', 'approved', 'rejected', 'paid'
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);

  // Plan Assignment Modal state
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planVendor, setPlanVendor] = useState(null);
  const [assigningPlan, setAssigningPlan] = useState(false);
  const [planForm, setPlanForm] = useState({
    planId: 'big',
    durationMonths: 1, // 1, 3, 6, 12, or 'custom'
    customDays: 30,
    customExpiryDate: '',
    amount: 799,
    paymentMethod: 'Admin Manual Assignment',
    notes: ''
  });

  const [newVendor, setNewVendor] = useState({
    businessName: '',
    ownerName: '',
    phoneNumber: '',
    category: '',
    address: ''
  });

  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      const map = {};
      snap.docs.forEach(d => {
        map[d.id] = d.data();
      });
      setUsersMap(map);
    }, () => {});

    return () => unsubUsers();
  }, []);

  useEffect(() => {
    // 0. Enforce Auth Role checks
    const checkRole = onAuthStateChanged(auth, async (user) => {
      const localAuth = localStorage.getItem('messent_admin_auth');
      if (!user) {
        if (!localAuth) {
          toast.error("Access Denied: Please log in.");
          window.location.href = '/login';
        }
        return;
      }
      try {
        const idTokenResult = await user.getIdTokenResult();
        const isAdmin = idTokenResult.claims.role === 'admin' || localAuth === 'admin';
        if (!isAdmin) {
          toast.error("Access Denied: Admin privileges required.");
          window.location.href = '/login';
        }
      } catch (err) {
        console.error("Error checking claims:", err);
        if (!localAuth) {
          window.location.href = '/login';
        }
      }
    });

    // 1. Fetch Vendors in real-time
    const q = query(collection(db, 'vendors'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const vendorsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setVendors(vendorsData);
      setLoading(false);
    });

    return () => {
      checkRole();
      unsubscribe();
    };
  }, []);

  const handleAddVendor = async (e) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'vendors'), {
        ...newVendor,
        category: [newVendor.category],
        verificationStatus: 'verified',
        isVerified: true,
        verifyMark: true,
        status: 'approved',
        publiclyVisible: true,
        createdAt: new Date(),
        revenue: 0,
        leads: 0,
        views: 0,
        plan: 'none'
      });
      toast.success('Vendor added successfully');
      setShowAddModal(false);
      setNewVendor({ businessName: '', ownerName: '', phoneNumber: '', category: '', address: '' });
    } catch (error) {
      toast.error('Failed to add vendor');
    }
  };

  const updateVerification = async (vendorId, status) => {
    try {
      const vendorDoc = vendors.find(v => v.id === vendorId);
      const ownerId = vendorDoc?.userId || vendorDoc?.ownerId;

      const isApproved = status === 'verified' || status === 'approved';
      await updateDoc(doc(db, 'vendors', vendorId), {
        status: isApproved ? 'approved' : 'rejected',
        publiclyVisible: isApproved
      });

      if (ownerId) {
        await updateDoc(doc(db, 'users', ownerId), {
          vendorStatus: isApproved ? 'approved' : 'rejected'
        });
      }

      toast.success(`Vendor marked as ${status}`);
    } catch (error) {
      console.error("Error updating verification status:", error);
      toast.error('Failed to update verification status');
    }
  };

  const toggleServicesVerification = async (vendor) => {
    try {
      const isCurrentlyVerified = Boolean(
        vendor.isVerified ||
        vendor.tookVerification ||
        vendor.verifyMark ||
        vendor.verificationStatus === 'verified'
      );
      const nextState = !isCurrentlyVerified;

      await updateDoc(doc(db, 'vendors', vendor.id), {
        isVerified: nextState,
        tookVerification: nextState,
        verifyMark: nextState,
        verificationStatus: nextState ? 'verified' : 'unverified',
        verificationBadgePurchasedAt: nextState ? new Date().toISOString() : null,
        updatedAt: serverTimestamp()
      });

      const ownerId = vendor.userId || vendor.ownerId;
      if (ownerId && nextState) {
        try {
          await updateDoc(doc(db, 'users', ownerId), {
            hasVerificationBadge: true,
            isVerified: true
          });
        } catch (_) {}
      }

      toast.success(nextState ? `Services Verification granted to "${vendor.businessName}"` : `Services Verification revoked for "${vendor.businessName}"`);
    } catch (error) {
      console.error("Error toggling verification:", error);
      toast.error('Failed to toggle verification');
    }
  };

  const handleDeleteVendor = async (vendorId, businessName) => {
    if (window.confirm(`Are you sure you want to permanently delete "${businessName || 'this vendor'}"?`)) {
      try {
        await deleteDoc(doc(db, 'vendors', vendorId));
        toast.success('Vendor deleted successfully');
      } catch (error) {
        console.error("Error deleting vendor:", error);
        toast.error(`Failed to delete vendor: ${error?.message || 'Permission denied'}`);
      }
    }
  };

  const handleOpenPlanModal = (vendor) => {
    setPlanVendor(vendor);
    const planInfo = getVendorPlanInfo(vendor);
    const planObj = VENDOR_PLANS.find(p => p.id === planInfo.planId) || VENDOR_PLANS[0];
    
    // Check if vendor opted for specific duration during registration
    let initialMonths = 1;
    if (vendor.planDurationId) {
      if (vendor.planDurationId.includes('12')) initialMonths = 12;
      else if (vendor.planDurationId.includes('6')) initialMonths = 6;
      else if (vendor.planDurationId.includes('3')) initialMonths = 3;
    }
    const initialAmount = vendor.totalPayable ? Number(vendor.totalPayable) : (planObj.rates[initialMonths] ?? planObj.rates[1] ?? 799);

    setPlanForm({
      planId: planInfo.planId,
      durationMonths: initialMonths,
      customDays: 30,
      customExpiryDate: '',
      amount: initialAmount,
      paymentMethod: 'Admin Manual Assignment',
      notes: planInfo.type === 'pending_payment' ? `Activating ${planInfo.planName} opted by vendor in app` : ''
    });
    setShowPlanModal(true);
  };

  const handlePlanSelect = (newPlanId) => {
    const planObj = VENDOR_PLANS.find(p => p.id === newPlanId);
    const m = planForm.durationMonths;
    let newAmount = 0;
    if (newPlanId === 'free') {
      newAmount = 0;
    } else if (planObj && m !== 'custom' && planObj.rates[m] !== undefined) {
      newAmount = planObj.rates[m];
    } else if (planObj) {
      newAmount = planObj.rates[1] || 799;
    }

    setPlanForm(prev => ({
      ...prev,
      planId: newPlanId,
      amount: newAmount
    }));
  };

  const handleDurationSelect = (months) => {
    const planObj = VENDOR_PLANS.find(p => p.id === planForm.planId);
    let newAmount = planForm.amount;
    if (planForm.planId === 'free') {
      newAmount = 0;
    } else if (months !== 'custom' && planObj && planObj.rates[months] !== undefined) {
      newAmount = planObj.rates[months];
    }

    setPlanForm(prev => ({
      ...prev,
      durationMonths: months,
      amount: newAmount
    }));
  };

  const calculateTargetExpiry = () => {
    if (planForm.durationMonths === 'custom') {
      if (planForm.customExpiryDate) {
        return new Date(planForm.customExpiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      }
      const days = Number(planForm.customDays) || 30;
      const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    const months = Number(planForm.durationMonths) || 1;
    const d = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const handleAssignPlan = async (e) => {
    e.preventDefault();
    if (!planVendor) return;
    setAssigningPlan(true);

    try {
      const months = planForm.durationMonths === 'custom' ? 1 : Number(planForm.durationMonths);
      let expiryDate;
      if (planForm.durationMonths === 'custom' && planForm.customExpiryDate) {
        expiryDate = new Date(planForm.customExpiryDate);
        expiryDate.setHours(23, 59, 59, 999);
      } else {
        const days = planForm.durationMonths === 'custom'
          ? (Number(planForm.customDays) || 30)
          : (months * 30);
        expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      }

      const selectedPlanObj = VENDOR_PLANS.find(p => p.id === planForm.planId) || VENDOR_PLANS[0];
      const planName = selectedPlanObj.name;
      const planBundle = `${planForm.planId.toUpperCase()} (${months}M)`;
      const txnAmount = Number(planForm.amount) || 0;

      // 1. Update vendors/{vendorId}
      await updateDoc(doc(db, 'vendors', planVendor.id), {
        planId: planForm.planId,
        plan: planForm.planId,
        planName: planName,
        planDurationId: `${planForm.planId}_${months}`,
        planExpiry: expiryDate.toISOString(),
        planStartDate: new Date().toISOString(),
        planUpdatedAt: new Date().toISOString(),
        planBundle: planBundle,
        status: 'approved',
        updatedAt: serverTimestamp()
      });

      // 2. Set vendorSubscriptions/{vendorId}
      await setDoc(doc(db, 'vendorSubscriptions', planVendor.id), {
        vendorId: planVendor.id,
        planId: planForm.planId,
        billingCycleMonths: months,
        status: 'active',
        currentPeriodStart: new Date(),
        currentPeriodEnd: expiryDate,
        extensionCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      // 3. Update User document if linked
      const targetUserId = planVendor.userId || planVendor.ownerId;
      if (targetUserId) {
        try {
          await updateDoc(doc(db, 'users', targetUserId), {
            'subscriptionPlan.planId': planForm.planId,
            'subscriptionPlan.status': 'active',
            'subscriptionPlan.startDate': new Date().toISOString(),
            'subscriptionPlan.expiryDate': expiryDate.toISOString(),
            updatedAt: serverTimestamp()
          });
        } catch (err) {
          console.warn("Could not update user doc for subscription:", err);
        }
      }

      // 4. Log in transactions
      await addDoc(collection(db, 'transactions'), {
        vendorId: planVendor.id,
        subscriptionId: planVendor.id,
        planId: planForm.planId,
        amount: txnAmount,
        type: 'admin_manual_assignment',
        status: 'success',
        paymentMethod: planForm.paymentMethod,
        gatewayTransactionId: `admin_plan_${Date.now()}`,
        date: new Date(),
        periodStart: new Date(),
        periodEnd: expiryDate,
        notes: planForm.notes || 'Admin manual assignment from web',
        createdAt: serverTimestamp()
      });

      // 5. Log in payments
      await addDoc(collection(db, 'payments'), {
        vendorId: planVendor.id,
        userId: targetUserId || '',
        userName: planVendor.businessName || planVendor.ownerName || 'Vendor',
        userPhone: planVendor.phone || planVendor.phoneNumber || 'N/A',
        amount: txnAmount,
        planId: planForm.planId,
        planName: planName,
        duration: `${months} Month(s)`,
        status: 'success',
        transactionId: `admin_plan_${Date.now()}`,
        paymentMethod: planForm.paymentMethod,
        isManual: true,
        notes: planForm.notes || 'Admin manual assignment from web',
        createdAt: new Date().toISOString()
      });

      // 6. Push notification document
      if (targetUserId) {
        try {
          await addDoc(collection(db, 'notifications'), {
            userId: targetUserId,
            title: 'Subscription Plan Activated! 🎉',
            body: `Your business "${planVendor.businessName || 'Business'}" is now on ${planName} valid until ${expiryDate.toLocaleDateString('en-IN')}.`,
            createdAt: new Date().toISOString(),
            isRead: false
          });
        } catch (_) {}
      }

      toast.success(`Assigned ${planName} to "${planVendor.businessName}"!`);
      setShowPlanModal(false);
    } catch (err) {
      console.error("Error assigning plan:", err);
      toast.error("Failed to assign plan: " + (err.message || 'Unknown error'));
    } finally {
      setAssigningPlan(false);
    }
  };

  const filteredVendors = useMemo(() => {
    return vendors.filter(vendor => {
      const term = searchTerm.toLowerCase();
      const matchesSearch = 
        !searchTerm.trim() ||
        vendor.businessName?.toLowerCase().includes(term) ||
        vendor.ownerName?.toLowerCase().includes(term) ||
        vendor.phone?.includes(term) ||
        vendor.phoneNumber?.includes(term) ||
        (Array.isArray(vendor.category) 
          ? vendor.category.some(c => c.toLowerCase().includes(term)) 
          : vendor.category?.toLowerCase().includes(term));
        
      if (!matchesSearch) return false;

      if (statusFilter === 'pending_approval') {
        return vendor.status === 'pending' || vendor.status === 'pending_approval' || vendor.status === 'pending_verification';
      }
      if (statusFilter === 'approved') {
        return vendor.status === 'approved' || vendor.status === 'active';
      }
      if (statusFilter === 'paid') {
        return (vendor.status === 'approved' || vendor.status === 'active') && vendor.plan && vendor.plan !== 'none';
      }
      if (statusFilter === 'rejected') {
        return vendor.status === 'rejected';
      }
      return true;
    });
  }, [vendors, searchTerm, statusFilter]);

  const formatDate = (val) => {
    if (!val) return 'N/A';
    try {
      const d = val.toDate ? val.toDate() : new Date(val);
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) {
      return 'N/A';
    }
  };

  const pendingCount = useMemo(() => {
    return vendors.filter(v => v.status === 'pending' || v.status === 'pending_approval' || v.status === 'pending_verification').length;
  }, [vendors]);

  const approvedCount = useMemo(() => {
    return vendors.filter(v => v.status === 'approved' || v.status === 'active').length;
  }, [vendors]);

  const paidCount = useMemo(() => {
    return vendors.filter(v => (v.status === 'approved' || v.status === 'active') && v.plan && v.plan !== 'none').length;
  }, [vendors]);

  return (
    <Layout title="Vendor Management">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Vendor & Business Management
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Directory Active
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Review registered local service providers, approve pending business listings, and manage subscription tiers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/vendors/analytics"
                className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <BarChart2 className="w-4 h-4 text-slate-500" />
                <span>Analytics & Calls</span>
              </Link>
              <Link
                to="/banners"
                className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-slate-500" />
                <span>Ad Banners</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Vendor</span>
              </button>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Businesses</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{vendors.length} Registered</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Pending Approvals</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{pendingCount} Waiting</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Approved & Active</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{approvedCount}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Paid Subscription</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{paidCount}</p>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Segmented Status Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit max-w-full">
            {[
              { id: 'all', label: `All Businesses (${vendors.length})` },
              { id: 'pending_approval', label: `Pending Approval (${pendingCount})` },
              { id: 'approved', label: `Approved (${approvedCount})` },
              { id: 'paid', label: `Paid Plans (${paidCount})` },
              { id: 'rejected', label: `Rejected (${vendors.filter(v => v.status === 'rejected').length})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search business, owner, category..."
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Vendors Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200/70">
                  <th className="px-6 py-3.5">Business & Owner</th>
                  <th className="px-6 py-3.5">Contact & Category</th>
                  <th className="px-6 py-3.5 text-center">Verification</th>
                  <th className="px-6 py-3.5 text-center">Active Plan</th>
                  <th className="px-6 py-3.5 text-center">Views & Leads</th>
                  <th className="px-6 py-3.5 text-center">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-slate-400 font-medium">
                      Loading vendors directory...
                    </td>
                  </tr>
                ) : filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <Store className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">No vendors found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Try clearing your search query or check another filter tab.</p>
                    </td>
                  </tr>
                ) : (
                  filteredVendors.map((vendor) => {
                    const phone = vendor.phone || vendor.phoneNumber || vendor.ownerPhone || vendor.contactPhone || vendor.mobile || usersMap[vendor.userId]?.phone || usersMap[vendor.userId]?.phoneNumber || 'N/A';

                    const isServicesVerified = Boolean(
                      vendor.isVerified || 
                      vendor.verified || 
                      vendor.verifyMark || 
                      vendor.verificationStatus === 'verified' || 
                      vendor.verificationStatus === 'approved' || 
                      vendor.status === 'verified' || 
                      vendor.status === 'approved' || 
                      vendor.verificationBadgePurchasedAt
                    );

                    const planInfo = getVendorPlanInfo(vendor);

                    return (
                      <tr key={vendor.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Business & Owner */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {(() => {
                              const vendorImg = vendor.businessImage || vendor.image || (Array.isArray(vendor.images) && vendor.images[0]) || vendor.businessLogo || vendor.logo;
                              return (
                                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200 shrink-0">
                                  {vendorImg ? (
                                    <img src={vendorImg} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <Store className="w-5 h-5 text-slate-400" />
                                  )}
                                </div>
                              );
                            })()}
                            <div className="truncate max-w-[200px]">
                              <p className="font-semibold text-slate-900 text-sm leading-tight truncate">
                                {vendor.businessName}
                              </p>
                              <p className="text-xs text-slate-400 truncate mt-0.5">
                                {vendor.ownerName || 'No Owner Listed'}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Contact & Category */}
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <a href={`tel:${phone}`} className="flex items-center text-slate-800 font-medium gap-1 hover:text-blue-600 transition-colors">
                              <PhoneCall className="w-3.5 h-3.5 text-slate-400" />
                              <span>{phone}</span>
                            </a>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {Array.isArray(vendor.category) ? vendor.category.slice(0, 2).map(cat => (
                                <span key={cat} className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-medium border border-slate-200/60">{cat}</span>
                              )) : (
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-medium border border-slate-200/60">{vendor.category || 'General'}</span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Verification */}
                        <td className="px-6 py-4 text-center">
                          {isServicesVerified ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-500 border border-slate-200">
                              Unverified
                            </span>
                          )}
                        </td>

                        {/* Active Plan */}
                        <td className="px-6 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenPlanModal(vendor)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider border hover:opacity-80 transition-all cursor-pointer ${planInfo.badgeBg}`}
                            title="Click to Assign / Upgrade Plan"
                          >
                            <Crown className="w-3 h-3" />
                            <span>{planInfo.label}</span>
                          </button>
                        </td>

                        {/* Views & Leads */}
                        <td className="px-6 py-4 text-center">
                          <div className="flex flex-col items-center gap-0.5 text-xs">
                            <span className="font-semibold text-slate-700">{vendor.views || 0} views</span>
                            <span className="text-[11px] text-slate-400">{vendor.leads || 0} leads</span>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                            vendor.status === 'active' || vendor.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                              : vendor.status === 'pending' || vendor.status === 'pending_approval'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                                : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                          }`}>
                            {vendor.status === 'active' || vendor.status === 'approved' ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            ) : vendor.status === 'pending' || vendor.status === 'pending_approval' ? (
                              <Clock className="w-3 h-3 text-amber-600" />
                            ) : (
                              <XCircle className="w-3 h-3 text-rose-600" />
                            )}
                            {vendor.status?.replace('_', ' ')?.toUpperCase() || 'INACTIVE'}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenPlanModal(vendor)}
                              className="p-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 transition-colors cursor-pointer"
                              title="Assign / Upgrade Subscription Plan"
                            >
                              <Crown className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleServicesVerification(vendor)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isServicesVerified
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                                  : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100'
                              }`}
                              title={isServicesVerified ? "Revoke Verification" : "Grant Verification"}
                            >
                              <ShieldCheck className="w-4 h-4" />
                            </button>

                            {vendor.status !== 'approved' && vendor.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => updateVerification(vendor.id, 'verified')}
                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                title="Approve Business"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}

                            {vendor.status !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => updateVerification(vendor.id, 'rejected')}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Reject Business"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVendor(vendor);
                                setShowViewModal(true);
                              }}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              title="View Details"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteVendor(vendor.id, vendor.businessName)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Vendor"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Vendor Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl w-full max-w-md shadow-xl border border-slate-200/90 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Add New Vendor</h3>
                  <p className="text-xs text-slate-500">Register a local provider manually</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddVendor} className="p-6 space-y-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">Business Name <span className="text-red-500">*</span></label>
                  <input
                    required
                    type="text"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    value={newVendor.businessName}
                    onChange={(e) => setNewVendor({ ...newVendor, businessName: e.target.value })}
                    placeholder="e.g. Apex Electricals"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-700">Owner Name <span className="text-red-500">*</span></label>
                    <input
                      required
                      type="text"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                      value={newVendor.ownerName}
                      onChange={(e) => setNewVendor({ ...newVendor, ownerName: e.target.value })}
                      placeholder="e.g. Ramesh K"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-700">Phone Number <span className="text-red-500">*</span></label>
                    <input
                      required
                      type="tel"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                      value={newVendor.phoneNumber}
                      onChange={(e) => setNewVendor({ ...newVendor, phoneNumber: e.target.value })}
                      placeholder="+91 9876543210"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">Category <span className="text-red-500">*</span></label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Plumbing, Electrician"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    value={newVendor.category}
                    onChange={(e) => setNewVendor({ ...newVendor, category: e.target.value })}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">Business Address</label>
                  <textarea
                    rows={3}
                    className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    value={newVendor.address}
                    onChange={(e) => setNewVendor({ ...newVendor, address: e.target.value })}
                    placeholder="Street, City, Pincode"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm cursor-pointer"
                  >
                    Create Vendor Profile
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* View Vendor Modal */}
        {showViewModal && selectedVendor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl w-full max-w-4xl shadow-xl border border-slate-200/90 overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">{selectedVendor.businessName}</h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {selectedVendor.businessImage && (
                  <div className="rounded-xl overflow-hidden h-44 w-full border border-slate-200/80 bg-slate-100">
                    <img src={selectedVendor.businessImage} alt="Business" className="w-full h-full object-cover" />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Basic Info */}
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60 space-y-3">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider border-b border-slate-200/60 pb-2">Business Details</h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Owner Name:</span>
                        <span className="font-semibold text-slate-800">{selectedVendor.ownerName || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Phone:</span>
                        <span className="font-semibold text-slate-800">{selectedVendor.phone || selectedVendor.phoneNumber || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Category:</span>
                        <span className="font-semibold text-slate-800">{Array.isArray(selectedVendor.category) ? selectedVendor.category.join(', ') : (selectedVendor.category || 'N/A')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">GST / PAN:</span>
                        <span className="font-semibold text-slate-800">{selectedVendor.gstNumber || selectedVendor.panNumber || 'None'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Status:</span>
                        <span className="font-semibold text-slate-800">{selectedVendor.status?.toUpperCase() || 'INACTIVE'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Location & Plan */}
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60 space-y-3">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider border-b border-slate-200/60 pb-2">Address & Subscription</h4>
                    <div className="space-y-2 text-xs">
                      <div className="text-slate-700">
                        <span className="text-slate-400 block mb-0.5">Address:</span>
                        <p className="font-medium whitespace-pre-wrap">{selectedVendor.address || selectedVendor.location || 'No address provided'}</p>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200/60">
                        <span className="text-slate-400">City & Pincode:</span>
                        <span className="font-semibold text-slate-800">{selectedVendor.city || 'N/A'} • {selectedVendor.pincode || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between items-center pt-1 border-t border-slate-200/60">
                        <span className="text-slate-400">Active Plan:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-blue-700">{selectedVendor.planName || selectedVendor.plan || 'No Plan'}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setShowViewModal(false);
                              handleOpenPlanModal(selectedVendor);
                            }}
                            className="px-2 py-0.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer"
                          >
                            Change Plan
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Plan Expiry:</span>
                        <span className="font-semibold text-slate-800">{formatDate(selectedVendor.planExpiry)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Verification Documents */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60 space-y-3">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider border-b border-slate-200/60 pb-2">Verification Documents</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      { label: 'Aadhar Card', url: selectedVendor.aadharCard || selectedVendor.aadhar },
                      { label: 'PAN Card', url: selectedVendor.panCard || selectedVendor.panNumber },
                      { label: 'Business License', url: selectedVendor.businessLicense }
                    ].map((docItem) => (
                      <div key={docItem.label} className="p-3 bg-white rounded-lg border border-slate-200/70 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-slate-800">{docItem.label}</p>
                          <p className="text-[11px] text-slate-400">
                            {docItem.url 
                              ? (String(docItem.url).startsWith('http') ? 'Document Uploaded' : docItem.url) 
                              : 'Not provided'}
                          </p>
                        </div>
                        {docItem.url && String(docItem.url).startsWith('http') && (
                          <a
                            href={docItem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            title="Open Document"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex justify-end items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowViewModal(false)}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleServicesVerification(selectedVendor);
                    const isCurrent = Boolean(
                      selectedVendor.isVerified ||
                      selectedVendor.tookVerification ||
                      selectedVendor.verifyMark ||
                      selectedVendor.verificationStatus === 'verified'
                    );
                    setSelectedVendor(prev => ({
                      ...prev,
                      isVerified: !isCurrent,
                      tookVerification: !isCurrent,
                      verifyMark: !isCurrent,
                      verificationStatus: !isCurrent ? 'verified' : 'unverified'
                    }));
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm ${
                    selectedVendor.isVerified || selectedVendor.tookVerification || selectedVendor.verifyMark || selectedVendor.verificationStatus === 'verified'
                      ? 'bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  {selectedVendor.isVerified || selectedVendor.tookVerification || selectedVendor.verifyMark || selectedVendor.verificationStatus === 'verified'
                    ? 'Revoke Verification'
                    : 'Grant Verification'}
                </button>
                {selectedVendor.status === 'pending_approval' && (
                  <button
                    type="button"
                    onClick={() => {
                      updateVerification(selectedVendor.id, 'verified');
                      setShowViewModal(false);
                    }}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-sm cursor-pointer"
                  >
                    Approve Business
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Plan Assignment Modal */}
        {showPlanModal && planVendor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl border border-slate-200/90 overflow-hidden flex flex-col max-h-[92vh]">
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">Assign Subscription Plan</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Business: <span className="font-semibold text-slate-800">{planVendor.businessName}</span>
                      {planVendor.ownerName ? ` • Owner: ${planVendor.ownerName}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Content */}
              <form onSubmit={handleAssignPlan} className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Current Status Banner */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Current Plan</span>
                    <span className="font-semibold text-slate-800">
                      {planVendor.planName || planVendor.plan || 'No Active Plan (Free/None)'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[11px]">Current Expiry</span>
                    <span className="font-semibold text-slate-800">
                      {planVendor.planExpiry ? formatDate(planVendor.planExpiry) : 'None'}
                    </span>
                  </div>
                </div>

                {/* Opted in Mobile App Callout */}
                {(planVendor.subscriptionStatus === 'pending_payment' || planVendor.totalPayable) && (
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-start gap-3">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-bold text-amber-950">
                        Vendor Opted in App: {planVendor.planName || (String(planVendor.planId || planVendor.plan).includes('small') ? 'Smart Plan (₹499)' : 'Premium Plan (₹799)')}
                      </p>
                      <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                        This business selected this plan during mobile registration (Payable: ₹{planVendor.totalPayable || planForm.amount}). 
                        The opted plan and rate are pre-selected below. Confirm the offline payment and click <strong>Confirm & Activate Plan</strong>.
                      </p>
                    </div>
                  </div>
                )}

                {/* Plan Selection Cards */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-2.5">
                    Select Target Plan <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {VENDOR_PLANS.map((plan) => {
                      const isSelected = planForm.planId === plan.id;
                      return (
                        <div
                          key={plan.id}
                          onClick={() => handlePlanSelect(plan.id)}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between ${
                            isSelected
                              ? 'bg-blue-50/50 border-blue-600 shadow-sm ring-1 ring-blue-600'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="font-bold text-xs text-slate-900">{plan.name}</span>
                              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                plan.id === 'big'
                                  ? 'bg-blue-100 text-blue-700'
                                  : plan.id === 'small'
                                    ? 'bg-amber-100 text-amber-700'
                                    : plan.id === 'maintenance'
                                      ? 'bg-teal-100 text-teal-700'
                                      : 'bg-slate-100 text-slate-600'
                              }`}>
                                {plan.badge}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 mb-2">
                              {plan.priceText}
                            </div>
                            <ul className="space-y-1">
                              {plan.features.map((feat, i) => (
                                <li key={i} className="text-[11px] text-slate-600 flex items-center gap-1.5">
                                  <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                            <span className="text-slate-400 font-medium">Standard rate</span>
                            <span className="font-semibold text-slate-700">₹{plan.rates[1]} / mo</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Duration Selection */}
                {planForm.planId !== 'free' && (
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-2">
                      Subscription Duration <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        { label: '1 Month', value: 1 },
                        { label: '3 Months', value: 3 },
                        { label: '6 Months', value: 6 },
                        { label: '1 Year', value: 12 },
                        { label: 'Custom', value: 'custom' },
                      ].map((dur) => (
                        <button
                          key={dur.value}
                          type="button"
                          onClick={() => handleDurationSelect(dur.value)}
                          className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer text-center ${
                            planForm.durationMonths === dur.value
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {dur.label}
                        </button>
                      ))}
                    </div>

                    {planForm.durationMonths === 'custom' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-2 border-t border-slate-100">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[11px] font-semibold text-slate-600">Custom Duration (Days)</label>
                          <input
                            type="number"
                            min="1"
                            max="3650"
                            value={planForm.customDays}
                            onChange={(e) => setPlanForm({ ...planForm, customDays: e.target.value })}
                            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none"
                            placeholder="e.g. 45"
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[11px] font-semibold text-slate-600">Or Pick Exact Expiry Date</label>
                          <input
                            type="date"
                            value={planForm.customExpiryDate}
                            onChange={(e) => setPlanForm({ ...planForm, customExpiryDate: e.target.value })}
                            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between text-xs bg-blue-50/70 border border-blue-100 px-3.5 py-2 rounded-xl text-blue-900">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" />
                        <span>Calculated Expiry Date:</span>
                      </span>
                      <span className="font-bold">{calculateTargetExpiry()}</span>
                    </div>
                  </div>
                )}

                {/* Payment & Recording */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Amount Collected (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={planForm.amount}
                      onChange={(e) => setPlanForm({ ...planForm, amount: e.target.value })}
                      className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none"
                      placeholder="0 for waiver"
                    />
                    <span className="text-[10px] text-slate-400">Set to 0 if complimentary / admin waiver</span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-700">Payment Mode</label>
                    <select
                      value={planForm.paymentMethod}
                      onChange={(e) => setPlanForm({ ...planForm, paymentMethod: e.target.value })}
                      className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none cursor-pointer"
                    >
                      <option value="Admin Manual Assignment">Admin Manual Assignment</option>
                      <option value="Cash Received">Cash Received</option>
                      <option value="UPI (GPay / PhonePe / Paytm)">UPI (GPay / PhonePe / Paytm)</option>
                      <option value="Bank Transfer (NEFT / IMPS)">Bank Transfer (NEFT / IMPS)</option>
                      <option value="Complimentary / Promo Waiver">Complimentary / Promo Waiver</option>
                    </select>
                  </div>
                </div>

                {/* Notes */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">Internal Reference Notes (Optional)</label>
                  <input
                    type="text"
                    value={planForm.notes}
                    onChange={(e) => setPlanForm({ ...planForm, notes: e.target.value })}
                    placeholder="e.g. Paid cash at local office or Promotional upgrade"
                    className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>

                {/* Bottom Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowPlanModal(false)}
                    className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assigningPlan}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    {assigningPlan ? (
                      <>
                        <Clock className="w-3.5 h-3.5 animate-spin" />
                        <span>Activating Plan...</span>
                      </>
                    ) : (
                      <>
                        <Crown className="w-3.5 h-3.5" />
                        <span>Confirm & Activate Plan</span>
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
