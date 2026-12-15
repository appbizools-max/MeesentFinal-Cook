import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { collection, query, onSnapshot, updateDoc, doc, deleteDoc, writeBatch, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import {
  UserCheck,
  UserX,
  Search,
  Mail,
  Phone,
  ShieldCheck,
  Calendar,
  Trash2,
  Users as UsersIcon,
  Loader2,
  Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';

export const Users = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [fallbackPhoneMap, setFallbackPhoneMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 30;

  useEffect(() => {
    const q = query(collection(db, 'users'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const usersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      // Sort in memory descending by creation date
      usersData.sort((a, b) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return dateB - dateA;
      });

      setUsers(usersData);
      setLoading(false);
    }, (err) => {
      console.warn("Users snapshot error:", err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const loadFallbackPhones = async () => {
      try {
        const [vendorsSnap, jobsSnap, resumesSnap, appsSnap, leadsSnap, adsSnap, paymentsSnap, supportSnap] = await Promise.all([
          getDocs(collection(db, 'vendors')).catch(() => null),
          getDocs(collection(db, 'jobs')).catch(() => null),
          getDocs(collection(db, 'resumes')).catch(() => null),
          getDocs(collection(db, 'job_applications')).catch(() => null),
          getDocs(collection(db, 'leads')).catch(() => null),
          getDocs(collection(db, 'pincode_ads')).catch(() => null),
          getDocs(collection(db, 'payments')).catch(() => null),
          getDocs(collection(db, 'support_messages')).catch(() => null),
        ]);
        const phoneMap = {};
        const addPhone = (uid, rawPhone) => {
          const p = (rawPhone || '').toString().trim();
          if (uid && p && !phoneMap[uid]) phoneMap[uid] = p;
        };
        if (vendorsSnap) {
          vendorsSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId || data.ownerId, data.phone || data.phoneNumber || data.whatsapp);
          });
        }
        if (jobsSnap) {
          jobsSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.postedBy || data.userId, data.contactNumber || data.whatsappNumber || data.phone);
          });
        }
        if (resumesSnap) {
          resumesSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId || d.id, data.phone || data.phoneNumber || data.mobile);
          });
        }
        if (appsSnap) {
          appsSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId || data.applicantId, data.applicantPhone || data.phone || data.phoneNumber);
          });
        }
        if (leadsSnap) {
          leadsSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId || data.customerId, data.userPhone || data.phone || data.phoneNumber);
          });
        }
        if (adsSnap) {
          adsSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId, data.phoneNumber || data.phone || data.mobileNumber);
          });
        }
        if (paymentsSnap) {
          paymentsSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId || data.vendorId, data.userPhone || data.phone || data.phoneNumber || data.contact);
          });
        }
        if (supportSnap) {
          supportSnap.docs.forEach(d => {
            const data = d.data();
            addPhone(data.userId, data.userPhone || data.phone || data.phoneNumber);
          });
        }
        setFallbackPhoneMap(phoneMap);
      } catch (_) {}
    };
    loadFallbackPhones();
  }, []);

  const getUserPhone = (user) => {
    const direct = (
      user.phoneNumber ||
      user.phone ||
      user.mobileNumber ||
      user.mobile ||
      user.contactPhone ||
      user.contactNumber ||
      user.whatsappNumber ||
      ''
    ).toString().trim();
    return direct || fallbackPhoneMap[user.id] || fallbackPhoneMap[user.uid] || fallbackPhoneMap[user.userId] || '';
  };

  const toggleUserStatus = async (userId, currentStatus) => {
    try {
      await updateDoc(doc(db, 'users', userId), {
        status: currentStatus === 'suspended' ? 'active' : 'suspended'
      });
      toast.success(currentStatus === 'suspended' ? 'User Activated' : 'User Suspended');
    } catch (error) {
      toast.error('Failed to update user status');
    }
  };

  const [grantingSeeker, setGrantingSeeker] = useState(false);

  const handleGrantAllFreeSeekerPass = async () => {
    if (!window.confirm("Grant lifetime Free Seeker Pass (Urgent Hiring Access) to ALL registered users? This ensures everyone can view and apply to Urgent Hiring jobs in the mobile app without any lock popup.")) {
      return;
    }
    setGrantingSeeker(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      const lifetimeExpiry = new Date('2099-12-31T23:59:59.000Z');
      const docs = snap.docs;
      const batchSize = 400;
      let updated = 0;

      for (let i = 0; i < docs.length; i += batchSize) {
        const batch = writeBatch(db);
        const chunk = docs.slice(i, i + batchSize);
        for (const uDoc of chunk) {
          batch.update(doc(db, 'users', uDoc.id), {
            seekerPlanActive: true,
            seekerPlanExpiry: lifetimeExpiry,
            seekerPlan: 'lifetime_free',
            seekerPlanUpdatedAt: new Date(),
          });
          updated++;
        }
        await batch.commit();
      }
      toast.success(`Free Seeker Access granted to all ${updated} users!`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to grant seeker passes: ' + err.message);
    } finally {
      setGrantingSeeker(false);
    }
  };

  const handleToggleUserSeekerPass = async (userId, currentActive) => {
    try {
      if (currentActive) {
        await updateDoc(doc(db, 'users', userId), {
          seekerPlanActive: false,
          seekerPlanUpdatedAt: new Date(),
        });
        toast.success('Seeker pass deactivated for this user');
      } else {
        await updateDoc(doc(db, 'users', userId), {
          seekerPlanActive: true,
          seekerPlanExpiry: new Date('2099-12-31T23:59:59.000Z'),
          seekerPlan: 'lifetime_free',
          seekerPlanUpdatedAt: new Date(),
        });
        toast.success('Free Seeker Pass granted to user');
      }
    } catch (err) {
      toast.error('Failed to update seeker pass: ' + err.message);
    }
  };

  const handleDeleteUser = async (userId, name) => {
    if (window.confirm(`Are you sure you want to permanently delete user "${name || 'this account'}"? This action cannot be undone.`)) {
      try {
        await deleteDoc(doc(db, 'users', userId));
        toast.success("User account deleted permanently");
      } catch (err) {
        toast.error("Failed to delete user account");
      }
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter(user => {
      const isVendor = user.userType === 'vendor' || user.isVendor || Boolean(user.businessName);
      const isGenuine = user.isGenuineVerified || user.tookVerification || user.hasVerificationBadge;

      if (activeTab === 'Vendors' && !isVendor) return false;
      if (activeTab === 'Genuine Verified' && !isGenuine) return false;
      if (activeTab === 'Suspended' && user.status !== 'suspended') return false;

      // Search filter
      const name = user.name || user.displayName || user.fullName || '';
      const phone = getUserPhone(user);
      const email = user.email || '';
      const term = searchTerm.toLowerCase();

      return name.toLowerCase().includes(term) || phone.toLowerCase().includes(term) || email.toLowerCase().includes(term);
    });
  }, [users, fallbackPhoneMap, activeTab, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, activeTab]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE));
  const paginatedUsers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredUsers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredUsers, currentPage]);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      if (isNaN(date.getTime())) return 'N/A';
      return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (_) {
      return 'N/A';
    }
  };

  // Quick stats
  const totalCount = users.length;
  const seekerActiveCount = useMemo(() => users.filter(u => u.seekerPlanActive).length, [users]);
  const vendorCount = useMemo(() => users.filter(u => u.userType === 'vendor' || u.isVendor || Boolean(u.businessName)).length, [users]);
  const genuineCount = useMemo(() => users.filter(u => u.isGenuineVerified || u.tookVerification || u.hasVerificationBadge).length, [users]);
  const suspendedCount = useMemo(() => users.filter(u => u.status === 'suspended').length, [users]);

  return (
    <Layout title="User Management">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Registered App Users
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  User Accounts Active
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Directory of customer accounts, service vendors, genuine candidate badges, and account access permissions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={grantingSeeker}
                onClick={handleGrantAllFreeSeekerPass}
                className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                title="Grants Free Lifetime Seeker Pass to all users so Urgent Hiring jobs are 100% unlocked in the live mobile app"
              >
                {grantingSeeker ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Unlock Urgent Hiring for All</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/unverified-users')}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Manual Verification Grant</span>
              </button>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Members</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{totalCount} Registered</p>
            </div>
            <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/60">
              <p className="text-[11px] font-medium text-amber-800 uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Urgent Jobs Access
              </p>
              <p className="text-lg font-bold text-amber-900 mt-0.5">{seekerActiveCount} / {totalCount} Unlocked</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Vendors & Business</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{vendorCount}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Genuine Badges</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{genuineCount}</p>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          {/* Segmented Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit max-w-full">
            {[
              { id: 'All', label: `All Members (${totalCount})` },
              { id: 'Vendors', label: `Vendors (${vendorCount})` },
              { id: 'Genuine Verified', label: `Genuine Verified (${genuineCount})` },
              { id: 'Suspended', label: `Suspended (${suspendedCount})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs whitespace-nowrap transition-all cursor-pointer ${activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by name, phone, email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Users Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200/70">
                  <th className="px-6 py-3.5 min-w-[200px]">User Member</th>
                  <th className="px-6 py-3.5 min-w-[230px]">Contact Info</th>
                  <th className="px-6 py-3.5 text-center">Account Role</th>
                  <th className="px-6 py-3.5 text-center">Urgent Jobs Access</th>
                  <th className="px-6 py-3.5 text-center">Verification Badge</th>
                  <th className="px-6 py-3.5 text-center">Status</th>
                  <th className="px-6 py-3.5">Joined Date</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                        <span>Loading registered users...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <UsersIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">No matching users found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Try widening your search or check another tab.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((user) => {
                    const name = user.name || user.displayName || user.fullName || 'Unnamed Member';
                    const initials = name.substring(0, 2).toUpperCase();
                    const phone = getUserPhone(user) || 'N/A';
                    const email = user.email || 'N/A';
                    const isVendor = user.userType === 'vendor' || user.isVendor || Boolean(user.businessName);
                    const isGenuine = user.isGenuineVerified || user.tookVerification || user.hasVerificationBadge;
                    const isSuspended = user.status === 'suspended';

                    return (
                      <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Member Info */}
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
                              <p className="font-semibold text-slate-900 text-sm flex items-center gap-1.5 leading-tight">
                                {name}
                                {isGenuine && <ShieldCheck className="w-4 h-4 text-emerald-600" />}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Contact Info */}
                        <td className="px-6 py-4 min-w-[230px]">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center text-slate-700 font-medium gap-1.5 whitespace-nowrap">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{phone}</span>
                            </div>
                            {email !== 'N/A' && (
                              <div className="flex items-center text-slate-400 gap-1.5 text-[11px]">
                                <Mail className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                <span className="truncate max-w-[260px]" title={email}>{email}</span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Role */}
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${isVendor
                              ? 'bg-purple-50 text-purple-700 border border-purple-200/70'
                              : 'bg-blue-50 text-blue-700 border border-blue-200/70'
                            }`}>
                            {isVendor ? 'Vendor' : 'Client / Seeker'}
                          </span>
                        </td>

                        {/* Urgent Jobs Access */}
                        <td className="px-6 py-4 text-center">
                          {user.seekerPlanActive ? (
                            <span
                              onClick={() => handleToggleUserSeekerPass(user.id, true)}
                              title="Click to toggle/deactivate"
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200/70 gap-1 cursor-pointer hover:bg-amber-100 transition-colors"
                            >
                              <Sparkles className="w-3 h-3 text-amber-600" />
                              Free Unlocked
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleUserSeekerPass(user.id, false)}
                              className="px-2.5 py-1 rounded-md text-[10px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 transition-colors cursor-pointer"
                            >
                              Grant Free
                            </button>
                          )}
                        </td>

                        {/* Verification Badges */}
                        <td className="px-6 py-4 text-center">
                          {isGenuine ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/70 gap-1">
                              <ShieldCheck className="w-3 h-3 text-emerald-600" />
                              Genuine Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-500 border border-slate-200">
                              Basic Member
                            </span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${isSuspended
                              ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                            }`}>
                            {isSuspended ? 'Suspended' : 'Active'}
                          </span>
                        </td>

                        {/* Joined Date */}
                        <td className="px-6 py-4 text-slate-500 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{formatDate(user.createdAt)}</span>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleUserStatus(user.id, user.status)}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${isSuspended
                                  ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border-emerald-200'
                                  : 'bg-white text-slate-600 hover:text-amber-600 hover:bg-amber-50 border-slate-200'
                                }`}
                              title={isSuspended ? 'Activate User Account' : 'Suspend User Account'}
                            >
                              {isSuspended ? <UserCheck className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteUser(user.id, name)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete User Account"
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

          {/* Pagination (30 members per page) */}
          {!loading && filteredUsers.length > 0 && (
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-500">
                Showing <span className="font-bold text-slate-800">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> to{' '}
                <span className="font-bold text-slate-800">{Math.min(currentPage * ITEMS_PER_PAGE, filteredUsers.length)}</span> of{' '}
                <span className="font-bold text-slate-800">{filteredUsers.length}</span> members
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-3 py-1.5 text-xs font-semibold text-slate-700">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </Layout>
  );
};
