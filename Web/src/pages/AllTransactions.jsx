import React, { useState, useEffect, useMemo } from 'react';
import { Layout } from '../components/layout/Layout';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import { 
  Search, 
  Calendar, 
  Wrench, 
  Briefcase, 
  IndianRupee, 
  RefreshCw, 
  ArrowUpRight, 
  Receipt 
} from 'lucide-react';

export const AllTransactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [usersMap, setUsersMap] = useState({});
  const [vendorsMap, setVendorsMap] = useState({});
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [timeframe, setTimeframe] = useState('all'); // 'month', 'three_months', 'yearly', 'all'
  const [moduleFilter, setModuleFilter] = useState('all'); // 'all', 'services', 'jobs'

  useEffect(() => {
    // 1. Fetch Users Map
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      const uMap = {};
      snap.docs.forEach(doc => {
        uMap[doc.id] = { id: doc.id, ...doc.data() };
      });
      setUsersMap(uMap);
    }, (err) => console.warn('Users fetch notice:', err));

    // 2. Fetch Vendors Map
    const unsubVendors = onSnapshot(collection(db, 'vendors'), (snap) => {
      const vMap = {};
      snap.docs.forEach(doc => {
        vMap[doc.id] = { id: doc.id, ...doc.data() };
      });
      setVendorsMap(vMap);
    }, (err) => console.warn('Vendors fetch notice:', err));

    // 3. Fetch Real-time Transactions from payments collection
    const qPayments = query(collection(db, 'payments'));
    const unsubPayments = onSnapshot(qPayments, (snap) => {
      const data = snap.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      // Sort descending by creation date
      data.sort((a, b) => {
        const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
        const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
        return timeB - timeA;
      });

      setTransactions(data);
      setLoading(false);
    }, (err) => {
      console.warn('Payments snapshot notice:', err);
      setLoading(false);
    });

    return () => {
      unsubUsers();
      unsubVendors();
      unsubPayments();
    };
  }, []);

  const formatDate = (val) => {
    if (!val) return 'N/A';
    try {
      const d = val.toDate ? val.toDate() : new Date(val);
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return 'N/A';
    }
  };

  // Filter Transactions by Timeframe, Module, and Search
  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const tDate = t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt || 0);
      const now = new Date();
      
      // Timeframe Filter
      if (timeframe === 'month') {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(now.getDate() - 30);
        if (tDate < thirtyDaysAgo) return false;
      } else if (timeframe === 'three_months') {
        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(now.getDate() - 90);
        if (tDate < ninetyDaysAgo) return false;
      } else if (timeframe === 'yearly') {
        const yearAgo = new Date();
        yearAgo.setFullYear(now.getFullYear() - 1);
        if (tDate < yearAgo) return false;
      }

      // Module Filter
      const sourceApp = (t.sourceApp || t.module || '').toLowerCase();
      const desc = (t.description || t.planName || t.purpose || '').toLowerCase();
      
      const isJobs = sourceApp === 'jobs' || desc.includes('job') || desc.includes('genuine candidate');
      const isServices = sourceApp === 'services' || desc.includes('service') || desc.includes('vendor') || desc.includes('plan');

      if (moduleFilter === 'services' && !isServices) return false;
      if (moduleFilter === 'jobs' && !isJobs) return false;

      // Search Filter
      if (searchQuery.trim()) {
        const queryLower = searchQuery.toLowerCase();
        const orderId = (t.orderId || t.transactionId || t.id || '').toLowerCase();
        const userName = (t.userName || usersMap[t.userId]?.name || vendorsMap[t.vendorId]?.businessName || '').toLowerCase();
        const phone = (t.userPhone || t.phone || usersMap[t.userId]?.phoneNumber || vendorsMap[t.vendorId]?.phoneNumber || '').toLowerCase();

        return orderId.includes(queryLower) || userName.includes(queryLower) || phone.includes(queryLower) || desc.includes(queryLower);
      }

      return true;
    });
  }, [transactions, timeframe, moduleFilter, searchQuery, usersMap, vendorsMap]);

  // Calculate Revenue Analytics
  const totalRevenue = useMemo(() => {
    return filteredTransactions.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  }, [filteredTransactions]);

  const servicesRevenue = useMemo(() => {
    return filteredTransactions
      .filter(t => (t.sourceApp || '').toLowerCase() === 'services' || (t.description || '').toLowerCase().includes('service'))
      .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  }, [filteredTransactions]);

  const jobsRevenue = useMemo(() => {
    return filteredTransactions
      .filter(t => (t.sourceApp || '').toLowerCase() === 'jobs' || (t.description || '').toLowerCase().includes('job'))
      .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  }, [filteredTransactions]);

  return (
    <Layout title="Financial Transactions">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Financial Ledger & Transactions
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Live Ledger Sync
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Audited payment transactions across vendor subscriptions, KYC verifications, and geotargeted pincode ads.
              </p>
            </div>

            {/* Timeframe Selector */}
            <div className="flex items-center gap-1 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit">
              <button
                type="button"
                onClick={() => setTimeframe('month')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === 'month'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                30 Days
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('three_months')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === 'three_months'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                90 Days
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('yearly')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === 'yearly'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1 Year
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === 'all'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Time
              </button>
            </div>
          </div>

          {/* Analytics Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Revenue</p>
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <IndianRupee className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">₹{totalRevenue.toLocaleString()}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-0.5 flex items-center gap-1">
                <ArrowUpRight className="w-3 h-3" />
                <span>{filteredTransactions.length} payments</span>
              </p>
            </div>

            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Services Revenue</p>
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Wrench className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">₹{servicesRevenue.toLocaleString()}</p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Vendors & Local Ads</p>
            </div>

            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Jobs Revenue</p>
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Briefcase className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="text-xl font-bold text-slate-900 mt-1">₹{jobsRevenue.toLocaleString()}</p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Seeker Passes & Postings</p>
            </div>

            <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Period Filter</p>
                <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="text-base font-bold text-slate-900 mt-1">
                {timeframe === 'month' ? 'Last 30 Days' : timeframe === 'three_months' ? 'Last 90 Days' : timeframe === 'yearly' ? 'Last 365 Days' : 'Lifetime History'}
              </p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Real-time ledger</p>
            </div>
          </div>
        </div>

        {/* Toolbar: Module Filter + Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit">
            <button
              type="button"
              onClick={() => setModuleFilter('all')}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                moduleFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Modules
            </button>
            <button
              type="button"
              onClick={() => setModuleFilter('services')}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                moduleFilter === 'services'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => setModuleFilter('jobs')}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                moduleFilter === 'jobs'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Jobs
            </button>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search Order ID, name, phone, purpose..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Transactions Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200/70">
                  <th className="px-6 py-3.5">Transaction ID</th>
                  <th className="px-6 py-3.5">Payer Details</th>
                  <th className="px-6 py-3.5">Purpose & Plan</th>
                  <th className="px-6 py-3.5 text-center">Module</th>
                  <th className="px-6 py-3.5 text-right">Amount</th>
                  <th className="px-6 py-3.5">Date & Time</th>
                  <th className="px-6 py-3.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                        <span>Loading transactions ledger...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">No transactions found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Try widening your timeframe or search query.</p>
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((t) => {
                    const txnId = t.paymentId || t.transactionId || t.orderId || t.razorpay_payment_id || t.razorpay_order_id || t.id;

                    const vendor = vendorsMap[t.vendorId] || vendorsMap[t.userId] || {};
                    const user = usersMap[t.userId] || usersMap[t.vendorId] || usersMap[vendor.userId] || {};

                    const payerName = t.userName || t.name || vendor.businessName || vendor.ownerName || user.name || user.displayName || 'Customer';
                    const payerPhone = t.userPhone || t.phone || t.phoneNumber || vendor.phone || vendor.phoneNumber || user.phone || user.phoneNumber || 'N/A';

                    const desc = t.description || t.planName || t.purpose || t.serviceType || t.title || 'Payment Transaction';
                    const duration = t.duration || t.planDuration || t.selectedPlan || (t.plan ? String(t.plan).toUpperCase() : null);

                    const sourceApp = (t.sourceApp || t.module || t.app || '').toLowerCase();
                    const serviceType = (t.serviceType || '').toLowerCase();
                    const descLower = desc.toLowerCase();
                    const isJobs = sourceApp === 'jobs' || serviceType.includes('job') || descLower.includes('job') || descLower.includes('candidate') || descLower.includes('seeker');

                    const status = (t.status || 'success').toLowerCase();
                    const txnDate = t.createdAt || t.paymentDate || t.timestamp || t.date;

                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-4 font-mono font-medium text-slate-700 text-[11px] break-all">
                          {txnId}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-900">{payerName}</span>
                            <span className="text-[11px] text-slate-400">{payerPhone}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-800">{desc}</span>
                            {duration && (
                              <span className="text-[10px] text-slate-400 uppercase mt-0.5">
                                Duration: {duration}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                            isJobs 
                              ? 'bg-purple-50 text-purple-700 border border-purple-200/70' 
                              : 'bg-blue-50 text-blue-700 border border-blue-200/70'
                          }`}>
                            {isJobs ? 'Jobs' : 'Services'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right font-bold text-slate-900 text-sm">
                          ₹{Number(t.amount || 0).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 text-slate-500 text-[11px]">
                          {formatDate(txnDate)}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                            status === 'success' || status === 'paid' || status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                              : status === 'pending'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                                : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                          }`}>
                            {status.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </Layout>
  );
};
