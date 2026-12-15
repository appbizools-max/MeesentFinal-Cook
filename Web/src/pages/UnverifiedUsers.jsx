import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Layout } from '../components/layout/Layout';
import { collection, query, onSnapshot, updateDoc, doc, addDoc, setDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { 
  ShieldCheck, 
  Search, 
  Mail, 
  CheckCircle2, 
  Clock, 
  X, 
  PhoneCall, 
  Wrench, 
  Briefcase, 
  Layers, 
  Building2, 
  PlusCircle, 
  Check, 
  Loader2, 
  Users,
  Crown,
  Calendar
} from 'lucide-react';
import toast from 'react-hot-toast';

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

export const UnverifiedUsers = () => {
  const [allUsers, setAllUsers] = useState([]);
  const [vendorsByUserId, setVendorsByUserId] = useState({});
  const [vendorsByPhone, setVendorsByPhone] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMainTab, setActiveMainTab] = useState('unverified'); // 'unverified' | 'verified' | 'multi_business' | 'all'
  
  // Modal state for manual verification
  const [selectedUser, setSelectedUser] = useState(null);
  const [userBusinesses, setUserBusinesses] = useState([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('ALL');
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [verificationType, setVerificationType] = useState('services'); // 'services', 'jobs', 'both'
  const [amountCollected, setAmountCollected] = useState(199);
  const [paymentMethod, setPaymentMethod] = useState('Manual UPI (GPay/PhonePe)');
  const [notes, setNotes] = useState('Payment collected manually by Admin');
  const [granting, setGranting] = useState(false);

  // Plan Assignment Modal state
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planTargetUser, setPlanTargetUser] = useState(null);
  const [planUserBusinesses, setPlanUserBusinesses] = useState([]);
  const [planSelectedBusinessId, setPlanSelectedBusinessId] = useState('ALL');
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

  useEffect(() => {
    // 1. Fetch Users
    const qUsers = query(collection(db, 'users'));
    const unsubUsers = onSnapshot(qUsers, (snapshot) => {
      const usersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      usersData.sort((a, b) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return dateB - dateA;
      });

      setAllUsers(usersData);
      setLoading(false);
    }, (err) => {
      console.warn("Unverified users snapshot error:", err);
      setLoading(false);
    });

    // 2. Fetch Vendors grouped by User ID and Phone Number
    const unsubVendors = onSnapshot(collection(db, 'vendors'), (snapshot) => {
      const vMap = {};
      const pMap = {};
      snapshot.docs.forEach(d => {
        const v = { id: d.id, ...d.data() };
        const uId = v.userId || v.ownerId;
        if (uId) {
          if (!vMap[uId]) vMap[uId] = [];
          vMap[uId].push(v);
        }
        const rawPhone = v.phone || v.phoneNumber || v.ownerPhone || v.contactPhone;
        if (rawPhone) {
          const cleanP = String(rawPhone).replace(/\D/g, '').slice(-10);
          if (cleanP) {
            if (!pMap[cleanP]) pMap[cleanP] = [];
            pMap[cleanP].push(v);
          }
        }
      });
      setVendorsByUserId(vMap);
      setVendorsByPhone(pMap);
    }, (err) => console.warn("Vendors snapshot error:", err));

    return () => {
      unsubUsers();
      unsubVendors();
    };
  }, []);

  // Helper to get all businesses for a user (matched by ID or phone)
  const getUserBusinesses = useCallback((user) => {
    if (!user) return [];
    const byId = vendorsByUserId[user.id] || [];
    const rawPhone = user.phoneNumber || user.phone || user.contactPhone;
    const cleanP = rawPhone ? String(rawPhone).replace(/\D/g, '').slice(-10) : '';
    const byPhone = cleanP ? (vendorsByPhone[cleanP] || []) : [];
    
    const map = new Map();
    byId.forEach(v => map.set(v.id, v));
    byPhone.forEach(v => map.set(v.id, v));
    return Array.from(map.values());
  }, [vendorsByUserId, vendorsByPhone]);

  // Is account verified (either via Jobs Genuine pass OR via any verified Business listing)?
  const isAccountVerified = useCallback((user) => {
    if (!user) return false;
    const hasJobBadge = Boolean(
      user.isGenuineVerified || 
      user.tookVerification || 
      user.hasVerificationBadge || 
      user.verificationBadgePurchasedAt ||
      user.isVendorVerified
    );
    if (hasJobBadge) return true;

    const businesses = getUserBusinesses(user);
    return businesses.some(b => 
      Boolean(b.isVerified || b.isGenuineVerified || b.tookVerification || b.verifyMark || b.verificationStatus === 'verified' || b.status === 'approved')
    );
  }, [getUserBusinesses]);

  // Is user a multi-business owner (registered 2 or more businesses)?
  const isMultiBusinessUser = useCallback((user) => {
    return getUserBusinesses(user).length > 1;
  }, [getUserBusinesses]);

  const unverifiedUsersList = useMemo(() => {
    return allUsers.filter(u => !isAccountVerified(u));
  }, [allUsers, isAccountVerified]);

  const verifiedUsersList = useMemo(() => {
    return allUsers.filter(u => isAccountVerified(u));
  }, [allUsers, isAccountVerified]);

  const multiBusinessUsersList = useMemo(() => {
    return allUsers.filter(u => isMultiBusinessUser(u));
  }, [allUsers, isMultiBusinessUser]);

  const displayedUsersList = useMemo(() => {
    if (activeMainTab === 'unverified') return unverifiedUsersList;
    if (activeMainTab === 'verified') return verifiedUsersList;
    if (activeMainTab === 'multi_business') return multiBusinessUsersList;
    return allUsers;
  }, [activeMainTab, unverifiedUsersList, verifiedUsersList, multiBusinessUsersList, allUsers]);

  // Fetch businesses when opening modal
  const handleOpenModal = async (user) => {
    setSelectedUser(user);
    setShowModal(true);
    setLoadingBusinesses(true);
    
    const preMatched = getUserBusinesses(user);
    setUserBusinesses(preMatched);
    setSelectedBusinessId(preMatched.length > 0 ? 'ALL' : 'UNVERIFIED_ONLY');

    try {
      const uPhone = user.phoneNumber || user.phone || user.contactPhone;
      const cleanP = uPhone ? String(uPhone).replace(/\D/g, '').slice(-10) : '';
      
      const vQuery = query(collection(db, 'vendors'));
      const vSnap = await getDocs(vQuery);
      
      const matched = vSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(v => {
          const vP = String(v.phone || v.phoneNumber || v.ownerPhone || v.contactPhone || '').replace(/\D/g, '').slice(-10);
          return v.userId === user.id || v.ownerId === user.id || (cleanP && vP === cleanP);
        });

      setUserBusinesses(matched);
      if (matched.length > 0) {
        setVerificationType('services');
        const unverifiedB = matched.find(b => !(b.isVerified || b.isGenuineVerified || b.tookVerification));
        if (unverifiedB) {
          setSelectedBusinessId(unverifiedB.id);
        } else {
          setSelectedBusinessId('ALL');
        }
      } else {
        setVerificationType('jobs');
      }
    } catch (err) {
      console.warn("Error fetching user businesses:", err);
    } finally {
      setLoadingBusinesses(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return displayedUsersList.filter(u => {
      const name = u.name || u.displayName || u.fullName || '';
      const phone = u.phoneNumber || u.phone || u.contactPhone || '';
      const email = u.email || '';
      const term = searchQuery.toLowerCase();

      return name.toLowerCase().includes(term) || phone.includes(term) || email.toLowerCase().includes(term);
    });
  }, [displayedUsersList, searchQuery]);

  const handleGrantManualVerification = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;

    setGranting(true);
    try {
      const userId = selectedUser.id;

      // 1. If Jobs or Both -> Update User profile
      if (verificationType === 'jobs' || verificationType === 'both') {
        await updateDoc(doc(db, 'users', userId), {
          isGenuineVerified: true,
          hasVerificationBadge: true,
          tookVerification: true,
          verificationPaid: true,
          verificationMethod: 'Manual Admin Payment',
          verificationAmount: Number(amountCollected),
          verificationNotes: notes,
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        // Add payment record for Jobs
        await addDoc(collection(db, 'payments'), {
          userId: userId,
          userName: selectedUser.name || selectedUser.displayName || 'User',
          userPhone: selectedUser.phoneNumber || selectedUser.phone || 'N/A',
          amount: Number(amountCollected),
          paymentMethod: paymentMethod,
          description: 'Jobs Genuine Candidate Verification (Manual Admin Upgrade)',
          purpose: 'Genuine Employer & Candidate Verification',
          sourceApp: 'Jobs',
          status: 'SUCCESS',
          isManual: true,
          notes: notes,
          createdAt: new Date()
        });
      }

      // 2. If Services or Both -> Update Vendor business profiles
      if (verificationType === 'services' || verificationType === 'both') {
        const targetVendors = selectedBusinessId === 'ALL'
          ? userBusinesses
          : selectedBusinessId === 'UNVERIFIED_ONLY'
            ? userBusinesses.filter(b => !(b.isVerified || b.isGenuineVerified || b.tookVerification))
            : userBusinesses.filter(b => b.id === selectedBusinessId);

        if (targetVendors.length > 0) {
          for (const vDoc of targetVendors) {
            await updateDoc(doc(db, 'vendors', vDoc.id), {
              isGenuineVerified: true,
              tookVerification: true,
              verificationPaid: true,
              verificationStatus: 'verified',
              verifyMark: true,
              isVerified: true,
              status: 'approved',
              updatedAt: serverTimestamp()
            });

            // Add payment record for Services vendor
            await addDoc(collection(db, 'payments'), {
              userId: userId,
              vendorId: vDoc.id,
              userName: vDoc.businessName || selectedUser.name || 'Vendor',
              userPhone: vDoc.phone || vDoc.phoneNumber || selectedUser.phone || 'N/A',
              amount: Number(amountCollected),
              paymentMethod: paymentMethod,
              description: `Services Business Verification - ${vDoc.businessName || 'Business'} (Manual Admin Upgrade)`,
              purpose: 'Services Business Onboarding Verification',
              sourceApp: 'Services',
              status: 'SUCCESS',
              isManual: true,
              notes: notes,
              createdAt: new Date()
            });
          }
        } else {
          // If no specific vendor document found yet, update user's vendor flag
          await updateDoc(doc(db, 'users', userId), {
            isVendorVerified: true,
            isGenuineVerified: true,
            hasVerificationBadge: true
          });
        }
      }

      toast.success(`Verification granted to ${selectedUser.name || 'User'}`);
      setShowModal(false);
      setSelectedUser(null);
    } catch (err) {
      console.error("Error granting manual verification:", err);
      toast.error(`Failed to grant verification: ${err?.message || 'Error updating Firestore'}`);
    } finally {
      setGranting(false);
    }
  };

  const handleOpenPlanModal = (user) => {
    setPlanTargetUser(user);
    const businesses = getUserBusinesses(user);
    setPlanUserBusinesses(businesses);
    
    // Check if any business has an opted plan pending payment
    const optedBiz = businesses.find(b => b.subscriptionStatus === 'pending_payment' || (b.totalPayable && !b.planExpiry)) || businesses[0];
    const initialBizId = optedBiz ? optedBiz.id : (businesses.length > 0 ? businesses[0].id : 'ALL');
    setPlanSelectedBusinessId(initialBizId);

    const rawP = String(optedBiz?.planId || optedBiz?.plan || '').toLowerCase();
    const initialPlanId = rawP.includes('small') ? 'small' : (rawP.includes('maintenance') || rawP.includes('pro')) ? 'maintenance' : (rawP.includes('free') ? 'free' : 'big');
    const planObj = VENDOR_PLANS.find(p => p.id === initialPlanId) || VENDOR_PLANS[0];

    let initialMonths = 1;
    if (optedBiz?.planDurationId) {
      if (optedBiz.planDurationId.includes('12')) initialMonths = 12;
      else if (optedBiz.planDurationId.includes('6')) initialMonths = 6;
      else if (optedBiz.planDurationId.includes('3')) initialMonths = 3;
    }
    const initialAmount = optedBiz?.totalPayable ? Number(optedBiz.totalPayable) : (planObj.rates[initialMonths] ?? planObj.rates[1] ?? 799);

    setPlanForm({
      planId: initialPlanId,
      durationMonths: initialMonths,
      customDays: 30,
      customExpiryDate: '',
      amount: initialAmount,
      paymentMethod: 'Admin Manual Assignment',
      notes: optedBiz?.subscriptionStatus === 'pending_payment' ? `Activating ${planObj.name} opted by vendor in app` : ''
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

  const handleAssignPlanFromUser = async (e) => {
    e.preventDefault();
    if (!planTargetUser) return;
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

      // Determine which vendors to update
      let targetVendors = [];
      if (planSelectedBusinessId === 'ALL') {
        targetVendors = planUserBusinesses;
      } else {
        targetVendors = planUserBusinesses.filter(b => b.id === planSelectedBusinessId);
      }

      if (targetVendors.length === 0) {
        toast.error("No registered business found for this user. Please register a business listing for this user first.");
        setAssigningPlan(false);
        return;
      }

      for (const vDoc of targetVendors) {
        // 1. Update vendors/{vendorId}
        await updateDoc(doc(db, 'vendors', vDoc.id), {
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
        await setDoc(doc(db, 'vendorSubscriptions', vDoc.id), {
          vendorId: vDoc.id,
          planId: planForm.planId,
          billingCycleMonths: months,
          status: 'active',
          currentPeriodStart: new Date(),
          currentPeriodEnd: expiryDate,
          extensionCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });

        // 3. Transactions
        await addDoc(collection(db, 'transactions'), {
          vendorId: vDoc.id,
          subscriptionId: vDoc.id,
          planId: planForm.planId,
          amount: txnAmount,
          type: 'admin_manual_assignment',
          status: 'success',
          paymentMethod: planForm.paymentMethod,
          gatewayTransactionId: `admin_plan_${Date.now()}`,
          date: new Date(),
          periodStart: new Date(),
          periodEnd: expiryDate,
          notes: planForm.notes || 'Admin manual assignment from user directory',
          createdAt: serverTimestamp()
        });

        // 4. Payments
        await addDoc(collection(db, 'payments'), {
          vendorId: vDoc.id,
          userId: planTargetUser.id,
          userName: vDoc.businessName || planTargetUser.name || 'Vendor',
          userPhone: vDoc.phone || vDoc.phoneNumber || planTargetUser.phone || 'N/A',
          amount: txnAmount,
          planId: planForm.planId,
          planName: planName,
          duration: `${months} Month(s)`,
          status: 'success',
          transactionId: `admin_plan_${Date.now()}`,
          paymentMethod: planForm.paymentMethod,
          isManual: true,
          notes: planForm.notes || 'Admin manual assignment from user directory',
          createdAt: new Date().toISOString()
        });
      }

      // Update user doc subscriptionPlan
      try {
        await updateDoc(doc(db, 'users', planTargetUser.id), {
          'subscriptionPlan.planId': planForm.planId,
          'subscriptionPlan.status': 'active',
          'subscriptionPlan.startDate': new Date().toISOString(),
          'subscriptionPlan.expiryDate': expiryDate.toISOString(),
          updatedAt: serverTimestamp()
        });
      } catch (_) {}

      // Notification
      try {
        await addDoc(collection(db, 'notifications'), {
          userId: planTargetUser.id,
          title: 'Subscription Plan Activated! 🎉',
          body: `Your business has been upgraded to ${planName} valid until ${expiryDate.toLocaleDateString('en-IN')}.`,
          createdAt: new Date().toISOString(),
          isRead: false
        });
      } catch (_) {}

      toast.success(`Assigned ${planName} to "${planTargetUser.name || 'User'}" successfully!`);
      setShowPlanModal(false);
    } catch (err) {
      console.error("Error assigning plan from user:", err);
      toast.error("Failed to assign plan: " + (err.message || 'Unknown error'));
    } finally {
      setAssigningPlan(false);
    }
  };

  return (
    <Layout title="Manual Verification">
      <div className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Manual Verification & Multi-Business Upgrades
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Verification Engine
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Record offline UPI/cash fee payments, grant genuine candidate trust badges, and onboard multiple vendor listings.
              </p>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Unverified Accounts</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{unverifiedUsersList.length}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Verified Accounts</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{verifiedUsersList.length}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Multi-Business Owners</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{multiBusinessUsersList.length}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Directory</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{allUsers.length}</p>
            </div>
          </div>
        </div>

        {/* Segmented Switcher & Search Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit max-w-full">
            <button
              type="button"
              onClick={() => setActiveMainTab('unverified')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                activeMainTab === 'unverified'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Unverified ({unverifiedUsersList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab('verified')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                activeMainTab === 'verified'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Verified Accounts ({verifiedUsersList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab('multi_business')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                activeMainTab === 'multi_business'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Multi-Business ({multiBusinessUsersList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                activeMainTab === 'all'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>All Directory ({allUsers.length})</span>
            </button>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input 
              type="text" 
              placeholder="Search by name, phone, or email..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Directory Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1200px]">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200/70">
                  <th className="px-6 py-4 w-[22%] min-w-[240px]">User Member</th>
                  <th className="px-6 py-4 w-[18%] min-w-[200px]">Phone & Contact</th>
                  <th className="px-6 py-4 w-[28%] min-w-[280px]">Business Listings</th>
                  <th className="px-6 py-4 text-center w-[10%] min-w-[120px]">Account Role</th>
                  <th className="px-6 py-4 text-center w-[11%] min-w-[140px]">Verification Badge</th>
                  <th className="px-6 py-4 text-right w-[11%] min-w-[150px]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                        <span>Loading user directory...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">No accounts found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Try clearing your search query or check the other tab.</p>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const name = user.name || user.displayName || user.fullName || 'Unnamed User';
                    const initials = name.substring(0, 2).toUpperCase();
                    const userBusinessesList = getUserBusinesses(user);
                    const bizPhone = userBusinessesList.map(b => b.phone || b.phoneNumber || b.whatsapp).find(Boolean);
                    const phone = user.phoneNumber || user.phone || user.mobileNumber || user.mobile || user.contactPhone || user.contactNumber || user.whatsappNumber || bizPhone || 'N/A';
                    const email = user.email || 'N/A';
                    const isVerified = isAccountVerified(user);
                    const isMulti = userBusinessesList.length > 1;
                    const hasJobBadge = Boolean(user.isGenuineVerified || user.tookVerification || user.hasVerificationBadge);
                    const hasVerifiedBusiness = userBusinessesList.some(b => Boolean(b.isVerified || b.isGenuineVerified || b.tookVerification || b.verifyMark || b.verificationStatus === 'verified' || b.status === 'approved'));
                    const isVendor = user.userType === 'vendor' || user.isVendor || Boolean(user.businessName) || userBusinessesList.length > 0;

                    return (
                      <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Member */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-200 shrink-0">
                              {user.profileImage || user.photoURL ? (
                                <img src={user.profileImage || user.photoURL} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <span>{initials}</span>
                              )}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 text-sm flex items-center gap-1.5 leading-tight flex-wrap">
                                {name}
                                {isVerified && <ShieldCheck className="w-4 h-4 text-emerald-600" />}
                                {isMulti && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                    <Building2 className="w-3 h-3 text-blue-600" /> {userBusinessesList.length} Businesses
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Contact */}
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <a href={`tel:${phone}`} className="flex items-center text-slate-800 font-medium gap-1.5 hover:text-blue-600 transition-colors">
                              <PhoneCall className="w-3.5 h-3.5 text-slate-400" />
                              <span>{phone}</span>
                            </a>
                            {email !== 'N/A' && (
                              <div className="flex items-center text-slate-400 gap-1.5 text-[11px]">
                                <Mail className="w-3.5 h-3.5 text-slate-300" />
                                <span className="truncate max-w-[220px]" title={email}>{email}</span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Business Listings */}
                        <td className="px-6 py-4">
                          {userBusinessesList.length === 0 ? (
                            <span className="text-slate-400 text-xs italic">No listings registered</span>
                          ) : (
                            <div className="space-y-1.5 w-full">
                              {userBusinessesList.map((b) => {
                                const isBVerified = Boolean(b.isVerified || b.isGenuineVerified || b.tookVerification || b.verifyMark || b.verificationStatus === 'verified' || b.status === 'approved');
                                return (
                                  <div key={b.id} className="flex items-center justify-between text-xs p-2 rounded-xl border bg-slate-50 border-slate-200/60 gap-3">
                                    <div className="flex flex-col min-w-0">
                                      <span className="font-semibold text-slate-800 break-words" title={b.businessName}>
                                        {b.businessName || 'Business'}
                                      </span>
                                      <span className="text-[10px] mt-0.5">
                                        {b.subscriptionStatus === 'pending_payment' ? (
                                          <span className="text-amber-800 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 inline-block">
                                            ⏳ Opted: {b.planName || (String(b.planId || b.plan).includes('small') ? 'Smart ₹499' : 'Premium ₹799')} (Pending Payment)
                                          </span>
                                        ) : b.planExpiry && new Date(b.planExpiry) < new Date() ? (
                                          <span className="text-rose-700 font-semibold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 inline-block">
                                            ⚠️ {b.planName || b.plan || 'Plan'} (Expired)
                                          </span>
                                        ) : (b.planId && b.planId !== 'free') || (b.plan && b.plan !== 'free' && b.plan !== 'none') ? (
                                          <span className="text-blue-700 font-semibold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/70 inline-block">
                                            ✓ {b.planName || (String(b.planId || b.plan).includes('small') ? 'Smart Plan' : 'Premium Plan')}
                                          </span>
                                        ) : (
                                          <span className="text-slate-400">Free Tier</span>
                                        )}
                                      </span>
                                    </div>
                                    {isBVerified ? (
                                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1 shrink-0 self-start">
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 flex items-center gap-1 shrink-0 self-start">
                                        <Clock className="w-3 h-3 text-amber-600" /> Unverified
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        {/* Role */}
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                            isVendor 
                              ? 'bg-purple-50 text-purple-700 border border-purple-200/70' 
                              : 'bg-blue-50 text-blue-700 border border-blue-200/70'
                          }`}>
                            {isVendor ? (isMulti ? 'Multi-Vendor' : 'Vendor') : 'Client / Seeker'}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4 text-center">
                          {isVerified ? (
                            <div className="flex flex-col items-center gap-1">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/70 gap-1">
                                <Check className="w-3 h-3 text-emerald-600" />
                                {hasJobBadge && hasVerifiedBusiness
                                  ? 'Verified (Both)'
                                  : hasVerifiedBusiness
                                    ? 'Verified (Services)'
                                    : 'Verified (Jobs)'}
                              </span>
                              {user.verificationAmount ? (
                                <span className="text-[10px] text-slate-400">
                                  ₹{user.verificationAmount} ({user.verificationMethod || 'Manual'})
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-500 border border-slate-200">
                              Unverified
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {userBusinessesList.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleOpenPlanModal(user)}
                                className="px-2.5 py-2 text-xs font-semibold rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                title="Assign / Upgrade Subscription Plan"
                              >
                                <Crown className="w-3.5 h-3.5 text-blue-600" />
                                <span>Plan</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenModal(user)}
                              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm ${
                                isVerified 
                                  ? 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200' 
                                  : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white'
                              }`}
                            >
                              {isVerified ? <PlusCircle className="w-4 h-4 text-slate-500" /> : <ShieldCheck className="w-4 h-4" />}
                              <span>
                                {userBusinessesList.length > 0 
                                  ? (hasVerifiedBusiness ? 'Upgrade / Add Business' : 'Verify Business') 
                                  : (isVerified ? 'Add Business' : 'Grant Verification')}
                              </span>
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

        {/* Modal for Manual Payment & Verification Grant */}
        {showModal && selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-200/90 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Manual Verification</h3>
                    <p className="text-slate-500 text-xs">Offline cash or direct UPI payment record</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleGrantManualVerification} className="p-6 space-y-4">
                {/* User Info Header */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {(selectedUser.name || 'U').substring(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 text-xs">{selectedUser.name || selectedUser.displayName || 'User Member'}</h4>
                    <p className="text-[11px] text-slate-500">{selectedUser.phoneNumber || selectedUser.phone || 'No phone'}</p>
                  </div>
                </div>

                {/* 1. Verification Type Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Verification Scope <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setVerificationType('services')}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                        verificationType === 'services' 
                          ? 'bg-blue-50/70 border-blue-600 text-blue-900 ring-2 ring-blue-100' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Wrench className="w-4 h-4 mb-1 text-blue-600" />
                      <span className="text-xs font-semibold">Services</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVerificationType('jobs')}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                        verificationType === 'jobs' 
                          ? 'bg-purple-50/70 border-purple-600 text-purple-900 ring-2 ring-purple-100' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Briefcase className="w-4 h-4 mb-1 text-purple-600" />
                      <span className="text-xs font-semibold">Jobs</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVerificationType('both')}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                        verificationType === 'both' 
                          ? 'bg-emerald-50/70 border-emerald-600 text-emerald-900 ring-2 ring-emerald-100' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Layers className="w-4 h-4 mb-1 text-emerald-600" />
                      <span className="text-xs font-semibold">Both</span>
                    </button>
                  </div>
                </div>

                {/* 2. Business Selection for Services Verification */}
                {(verificationType === 'services' || verificationType === 'both') && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      Business Listing Target
                    </label>
                    {loadingBusinesses ? (
                      <p className="text-xs text-slate-400 animate-pulse">Checking business listings...</p>
                    ) : userBusinesses.length === 0 ? (
                      <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800">
                        No registered business listings found. Profile flag will be verified automatically.
                      </div>
                    ) : (
                      <select
                        value={selectedBusinessId}
                        onChange={(e) => setSelectedBusinessId(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                      >
                        <option value="UNVERIFIED_ONLY">Unverified Businesses Only ({userBusinesses.filter(b => !(b.isVerified || b.isGenuineVerified || b.tookVerification)).length} Pending)</option>
                        <option value="ALL">All Business Listings ({userBusinesses.length} Profiles)</option>
                        <optgroup label="--- Individual Business Listings ---">
                          {userBusinesses.map(b => {
                            const isBVerified = Boolean(b.isVerified || b.isGenuineVerified || b.tookVerification || b.verifyMark);
                            return (
                              <option key={b.id} value={b.id} disabled={isBVerified}>
                                {isBVerified ? '✓ ALREADY VERIFIED: ' : '⏳ '} {b.businessName || 'Business'} ({b.city || 'No City'})
                              </option>
                            );
                          })}
                        </optgroup>
                      </select>
                    )}
                  </div>
                )}

                {/* 3. Amount Collected */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Amount Collected (₹) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative group">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-sm text-slate-400 group-focus-within:text-blue-600">₹</span>
                    <input
                      type="number"
                      required
                      value={amountCollected}
                      onChange={(e) => setAmountCollected(e.target.value)}
                      className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    />
                  </div>
                </div>

                {/* 4. Manual Payment Method */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Payment Method <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                  >
                    <option value="Manual UPI (GPay/PhonePe)">Manual UPI (GPay / PhonePe / Paytm)</option>
                    <option value="Cash Payment">Direct Cash Payment</option>
                    <option value="Bank Wire / NEFT / IMPS">Bank Transfer (NEFT / IMPS / RTGS)</option>
                    <option value="Admin Special Grant">Admin Special Grant (Free / Complimentary)</option>
                  </select>
                </div>

                {/* 5. Notes */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Transaction Notes / Ref ID
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    placeholder="e.g. PhonePe Ref #123456 collected manually"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={granting}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {granting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Activating...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Confirm & Activate</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Dedicated Plan Assignment Modal */}
        {showPlanModal && planTargetUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl border border-slate-200/90 overflow-hidden flex flex-col max-h-[92vh]">
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">Assign Vendor Subscription Plan</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      User: <span className="font-semibold text-slate-800">{planTargetUser.name || planTargetUser.displayName || 'User'}</span>
                      {planTargetUser.phoneNumber || planTargetUser.phone ? ` • Phone: ${planTargetUser.phoneNumber || planTargetUser.phone}` : ''}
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
              <form onSubmit={handleAssignPlanFromUser} className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Target Business Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Apply Plan to Business Listing <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400">
                      {planUserBusinesses.length} registered business(es)
                    </span>
                  </div>

                  {planUserBusinesses.length === 0 ? (
                    <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
                      <p className="font-semibold">No registered business found for this account.</p>
                      <p className="text-[11px] text-amber-700">
                        Please register a business listing for this user first or use the Grant Verification option.
                      </p>
                    </div>
                  ) : (
                    <select
                      value={planSelectedBusinessId}
                      onChange={(e) => setPlanSelectedBusinessId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none cursor-pointer"
                    >
                      {planUserBusinesses.length > 1 && (
                        <option value="ALL">Apply to ALL Registered Businesses ({planUserBusinesses.length})</option>
                      )}
                      {planUserBusinesses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.businessName || 'Business'} {b.planName || b.plan ? `[Current: ${b.planName || b.plan}]` : '[No active plan]'}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Opted in Mobile App Callout */}
                {(() => {
                  const targetBiz = planSelectedBusinessId === 'ALL' 
                    ? planUserBusinesses.find(b => b.subscriptionStatus === 'pending_payment' || b.totalPayable)
                    : planUserBusinesses.find(b => b.id === planSelectedBusinessId);
                  if (targetBiz && (targetBiz.subscriptionStatus === 'pending_payment' || targetBiz.totalPayable)) {
                    return (
                      <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-start gap-3">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p className="font-bold text-amber-950">
                            Vendor Opted in App: {targetBiz.planName || (String(targetBiz.planId || targetBiz.plan).includes('small') ? 'Smart Plan (₹499)' : 'Premium Plan (₹799)')}
                          </p>
                          <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                            Business <strong>"{targetBiz.businessName}"</strong> requested this plan during mobile registration (Payable: ₹{targetBiz.totalPayable || planForm.amount}). 
                            Confirm the offline payment and click <strong>Confirm & Activate Plan</strong>.
                          </p>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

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
                    disabled={assigningPlan || planUserBusinesses.length === 0}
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
