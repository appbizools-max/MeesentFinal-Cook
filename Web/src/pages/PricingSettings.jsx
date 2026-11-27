import React, { useState, useEffect } from 'react';
import { Layout } from '../components/layout/Layout';
import { doc, getDoc, setDoc, collection, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../services/firebase';
import {
  Save,
  RefreshCw,
  ShieldCheck,
  Crown,
  Zap,
  Megaphone,
  UserCheck,
  Sparkles,
  TrendingUp,
  Award,
  Check,
  Briefcase,
  Layers,
  Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';

export const PricingSettings = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [pricing, setPricing] = useState({
    verification: 199,
    servicesVerification: 199,
    jobsVerification: 99,
    pincodeAdPrice: 99,
    servicesPincodeAdWeekly: 29,
    servicesPincodeAdMonthly: 99,
    jobsPincodeAdWeekly: 29,
    jobsPincodeAdMonthly: 99,
    jobSeekerWeeklyPassPrice: 9,
    jobSeekerMonthlyPassPrice: 29,
    jobSeekerYearlyPassPrice: 199,
    jobTopVisibilityPrice: 99,
    jobsTopVisibilityPrice: 99,
    topVisibilityPrice: 99,
    jobSeekerPass: {
      weekly: 9,
      monthly: 29,
      yearly: 199
    },
    bigPlan: {
      monthly: 799,
      sixMonths: 4599,
      yearly: 9199
    },
    smallPlan: {
      monthly: 499,
      sixMonths: 2899,
      yearly: 5699
    },
    maintenancePlan: {
      monthly: 199
    }
  });

  useEffect(() => {
    fetchPricing();
  }, []);

  const fetchPricing = async () => {
    setLoading(true);
    try {
      const docSnap = await getDoc(doc(db, 'config', 'service_pricing'));
      if (docSnap.exists()) {
        const data = docSnap.data();
        setPricing({
          ...data,
          jobSeekerWeeklyPassPrice: data.jobSeekerWeeklyPassPrice ?? data.jobSeekerPass?.weekly ?? 9,
          jobSeekerMonthlyPassPrice: data.jobSeekerMonthlyPassPrice ?? data.jobSeekerPass?.monthly ?? 29,
          jobSeekerYearlyPassPrice: data.jobSeekerYearlyPassPrice ?? data.jobSeekerPass?.yearly ?? 199,
          jobTopVisibilityPrice: data.jobTopVisibilityPrice ?? data.jobsTopVisibilityPrice ?? data.topVisibilityPrice ?? 99,
          jobsTopVisibilityPrice: data.jobTopVisibilityPrice ?? data.jobsTopVisibilityPrice ?? data.topVisibilityPrice ?? 99,
          topVisibilityPrice: data.jobTopVisibilityPrice ?? data.jobsTopVisibilityPrice ?? data.topVisibilityPrice ?? 99,
          jobSeekerPass: {
            weekly: data.jobSeekerWeeklyPassPrice ?? data.jobSeekerPass?.weekly ?? 9,
            monthly: data.jobSeekerMonthlyPassPrice ?? data.jobSeekerPass?.monthly ?? 29,
            yearly: data.jobSeekerYearlyPassPrice ?? data.jobSeekerPass?.yearly ?? 199,
          },
          maintenancePlan: {
            monthly: data.maintenancePlan?.monthly ?? data.maintenanceMonthly ?? 199
          }
        });
        setLastSynced(new Date());
        setLoading(false);
        return;
      }
    } catch (error) {
      console.warn('Client getDoc for pricing restricted, fetching via server API...', error);
    }

    try {
      const res = await fetch('http://localhost:5000/api/pricing');
      const resData = await res.json();
      if (resData.success && resData.pricing) {
        const data = resData.pricing;
        setPricing({
          ...data,
          jobSeekerWeeklyPassPrice: data.jobSeekerWeeklyPassPrice ?? data.jobSeekerPass?.weekly ?? 9,
          jobSeekerMonthlyPassPrice: data.jobSeekerMonthlyPassPrice ?? data.jobSeekerPass?.monthly ?? 29,
          jobSeekerYearlyPassPrice: data.jobSeekerYearlyPassPrice ?? data.jobSeekerPass?.yearly ?? 199,
          jobSeekerPass: {
            weekly: data.jobSeekerWeeklyPassPrice ?? data.jobSeekerPass?.weekly ?? 9,
            monthly: data.jobSeekerMonthlyPassPrice ?? data.jobSeekerPass?.monthly ?? 29,
            yearly: data.jobSeekerYearlyPassPrice ?? data.jobSeekerPass?.yearly ?? 199,
          },
          maintenancePlan: {
            monthly: data.maintenancePlan?.monthly ?? data.maintenanceMonthly ?? 199
          }
        });
        setLastSynced(new Date());
      }
    } catch (apiError) {
      console.error('Failed to load pricing from API:', apiError);
      toast.error('Failed to load pricing');
    } finally {
      setLoading(false);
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

  const handleSave = async () => {
    setSaving(true);
    let saved = false;

    // Ensure sync between flat keys and nested jobSeekerPass object
    const payload = {
      ...pricing,
      jobTopVisibilityPrice: pricing.jobTopVisibilityPrice ?? 99,
      jobsTopVisibilityPrice: pricing.jobTopVisibilityPrice ?? 99,
      topVisibilityPrice: pricing.jobTopVisibilityPrice ?? 99,
      jobSeekerPass: {
        weekly: pricing.jobSeekerWeeklyPassPrice ?? 9,
        monthly: pricing.jobSeekerMonthlyPassPrice ?? 29,
        yearly: pricing.jobSeekerYearlyPassPrice ?? 199,
      }
    };

    // 1. Try direct Firestore write
    try {
      await setDoc(doc(db, 'config', 'service_pricing'), payload, { merge: true });
      toast.success('Pricing configuration saved & published live');
      setLastSynced(new Date());
      saved = true;
    } catch (fsErr) {
      console.warn('Direct Firestore write restricted/failed, trying backend server API...', fsErr);
    }

    // 2. Fallback to server API if direct write failed
    if (!saved) {
      try {
        const response = await fetch('http://localhost:5000/api/pricing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const resData = await response.json();
        if (resData.success) {
          toast.success('Pricing configuration saved via backend server');
          setLastSynced(new Date());
          saved = true;
        } else {
          throw new Error(resData.error || 'Server save failed');
        }
      } catch (backendErr) {
        console.error('Backend pricing API error:', backendErr);
        toast.error(`Failed to save pricing: ${backendErr?.message || 'Check server connection'}`);
      }
    }

    setSaving(false);
  };

  const InputField = ({ label, value, onChange, badge, helper }) => (
    <div className="flex flex-col gap-1.5 w-full">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700">
          {label}
        </label>
        {badge && (
          <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/50">
            {badge}
          </span>
        )}
      </div>
      <div className="relative group w-full">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
          <span className="text-sm font-semibold">₹</span>
        </div>
        <input
          type="number"
          value={value}
          onChange={onChange}
          onWheel={(e) => e.currentTarget.blur()}
          className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
      </div>
      {helper && (
        <span className="text-[11px] text-slate-400">{helper}</span>
      )}
    </div>
  );

  if (loading) {
    return (
      <Layout title="Pricing Settings">
        <div className="flex items-center justify-center h-[70vh]">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-3 border-slate-200 border-t-blue-600 rounded-full animate-spin"></div>
            <p className="text-sm font-medium text-slate-500">Loading pricing configuration...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Pricing & Plans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Pricing & Monetization Settings
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Live Config
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Manage global rates for service verifications, job seeker passes, targeted pincode ads, and vendor subscription tiers.
              </p>
              {lastSynced && (
                <p className="text-xs text-slate-400">
                  Last synced: {lastSynced.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={fetchPricing}
                disabled={loading || saving}
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
                <span>Reload</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Saving changes...' : 'Save & Publish'}</span>
              </button>
            </div>
          </div>

          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Services Verification</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">₹{pricing.servicesVerification ?? pricing.verification ?? 199}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Candidate Verification</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">₹{pricing.jobsVerification ?? 99}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Weekly Seeker Pass</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">₹{pricing.jobSeekerWeeklyPassPrice ?? 9}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Smart Vendor Base</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">₹{pricing.smallPlan?.monthly ?? 499} /mo</p>
            </div>
          </div>
        </div>

        {/* SECTION 1: SERVICES MODULE */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Services Module</h2>
              <p className="text-xs text-slate-500">One-time provider onboarding verification and local geotargeted ads</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Lifetime Verification Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Business Lifetime Verification</h3>
                      <p className="text-xs text-slate-500">Mandatory provider identity onboarding fee</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                    One-time
                  </span>
                </div>

                <div className="pt-2">
                  <InputField
                    label="Verification Fee"
                    value={pricing.servicesVerification ?? pricing.verification ?? 199}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({ ...pricing, servicesVerification: val, verification: val });
                    }}
                    badge="₹ INR"
                    helper="Charged when a service provider submits documents for KYC verification."
                  />
                </div>
              </div>
            </div>

            {/* Targeted Ads Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                      <Megaphone className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Services Geotargeted Ads</h3>
                      <p className="text-xs text-slate-500">Sponsored listing rates per postal pincode</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                    Per Pincode
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <InputField
                    label="Weekly Ad Rate"
                    value={pricing.servicesPincodeAdWeekly ?? 29}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({ ...pricing, servicesPincodeAdWeekly: val });
                    }}
                    badge="₹ / week"
                    helper="7-day local visibility"
                  />
                  <InputField
                    label="Monthly Ad Rate"
                    value={pricing.servicesPincodeAdMonthly ?? pricing.servicesPincodeAdPrice ?? pricing.pincodeAdPrice ?? 99}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({ ...pricing, servicesPincodeAdMonthly: val, servicesPincodeAdPrice: val, pincodeAdPrice: val });
                    }}
                    badge="₹ / month"
                    helper="30-day continuous banner"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 2: JOBS MODULE */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Jobs & Candidate Module</h2>
              <p className="text-xs text-slate-500">Candidate verification badge, seeker unlock passes, employer visibility, and job ads</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">

            {/* Candidate Verification */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Candidate Verification</h3>
                    <p className="text-xs text-slate-500">Genuine Badge Fee</p>
                  </div>
                </div>
                <InputField
                  label="Verification Rate"
                  value={pricing.jobsVerification ?? 99}
                  onChange={(e) => setPricing({ ...pricing, jobsVerification: parseInt(e.target.value) || 0 })}
                  badge="One-time"
                  helper="Grants verified trust badge on candidate profile."
                />
              </div>
            </div>

            {/* Premium Job Seeker Pass */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Job Seeker Pass</h3>
                    <p className="text-xs text-slate-500">Employer Contact Access</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <InputField
                    label="Weekly Pass"
                    value={pricing.jobSeekerWeeklyPassPrice ?? 9}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({
                        ...pricing,
                        jobSeekerWeeklyPassPrice: val,
                        jobSeekerPass: { ...pricing.jobSeekerPass, weekly: val }
                      });
                    }}
                    badge="7 Days"
                  />
                  <InputField
                    label="Monthly Pass"
                    value={pricing.jobSeekerMonthlyPassPrice ?? 29}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({
                        ...pricing,
                        jobSeekerMonthlyPassPrice: val,
                        jobSeekerPass: { ...pricing.jobSeekerPass, monthly: val }
                      });
                    }}
                    badge="30 Days"
                  />
                  <InputField
                    label="Annual Pass"
                    value={pricing.jobSeekerYearlyPassPrice ?? 199}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({
                        ...pricing,
                        jobSeekerYearlyPassPrice: val,
                        jobSeekerPass: { ...pricing.jobSeekerPass, yearly: val }
                      });
                    }}
                    badge="365 Days"
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-[11px] text-slate-500">
                    💡 Urgent Hiring jobs in the mobile app are unlocked for all users with an active Seeker Pass.
                  </p>
                  <button
                    type="button"
                    onClick={handleGrantAllFreeSeekerPass}
                    disabled={grantingSeeker}
                    className="w-full py-2 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 text-amber-800 border border-amber-200/80 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {grantingSeeker ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-600" />}
                    <span>Unlock Urgent Hiring for All</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Jobs Geotargeted Ads */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Job Pincode Ads</h3>
                    <p className="text-xs text-slate-500">Targeted Openings</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <InputField
                    label="Weekly Rate"
                    value={pricing.jobsPincodeAdWeekly ?? 29}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({ ...pricing, jobsPincodeAdWeekly: val });
                    }}
                    badge="₹ / week"
                  />
                  <InputField
                    label="Monthly Rate"
                    value={pricing.jobsPincodeAdMonthly ?? pricing.jobsPincodeAdPrice ?? 99}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      setPricing({ ...pricing, jobsPincodeAdMonthly: val, jobsPincodeAdPrice: val });
                    }}
                    badge="₹ / month"
                  />
                </div>
              </div>
            </div>

            {/* Top Visibility Upgrade */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Top Visibility Upgrade</h3>
                    <p className="text-xs text-slate-500">Employer 30-Day Boost</p>
                  </div>
                </div>
                <InputField
                  label="Visibility Boost Rate"
                  value={pricing.jobTopVisibilityPrice ?? pricing.jobsTopVisibilityPrice ?? pricing.topVisibilityPrice ?? 99}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 0;
                    setPricing({
                      ...pricing,
                      jobTopVisibilityPrice: val,
                      jobsTopVisibilityPrice: val,
                      topVisibilityPrice: val
                    });
                  }}
                  badge="30 Days"
                  helper="Pin job post to top of candidate feed for 30 consecutive days."
                />
              </div>
            </div>

          </div>
        </div>

        {/* SECTION 3: VENDOR SUBSCRIPTION TIERS */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/60 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Vendor Subscription Plans</h2>
              <p className="text-xs text-slate-500">Business membership tiers, verified leads entitlement, and profile maintenance rates</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

            {/* Premium Plan (Big Plan) */}
            <div className="bg-white rounded-2xl border-2 border-blue-600/30 p-6 shadow-sm flex flex-col justify-between relative hover:border-blue-600/50 transition-colors">
              <div className="space-y-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Premium Plan</h3>
                      <p className="text-xs text-slate-500">High Volume / Big Plan</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80">
                    Top Tier
                  </span>
                </div>

                <div className="space-y-4">
                  <InputField
                    label="Monthly Rate"
                    value={pricing.bigPlan.monthly}
                    onChange={(e) => setPricing({ ...pricing, bigPlan: { ...pricing.bigPlan, monthly: parseInt(e.target.value) || 0 } })}
                    badge="1 Month"
                  />
                  <InputField
                    label="6-Month Rate"
                    value={pricing.bigPlan.sixMonths}
                    onChange={(e) => setPricing({ ...pricing, bigPlan: { ...pricing.bigPlan, sixMonths: parseInt(e.target.value) || 0 } })}
                    badge="6 Months"
                  />
                  <InputField
                    label="Yearly Rate"
                    value={pricing.bigPlan.yearly}
                    onChange={(e) => setPricing({ ...pricing, bigPlan: { ...pricing.bigPlan, yearly: parseInt(e.target.value) || 0 } })}
                    badge="12 Months"
                  />
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Maximum priority lead delivery</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Verified Gold Business badge</span>
                </div>
              </div>
            </div>

            {/* Smart Plan (Small Plan) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                      <Zap className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Smart Plan</h3>
                      <p className="text-xs text-slate-500">Standard / Small Plan</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Essential
                  </span>
                </div>

                <div className="space-y-4">
                  <InputField
                    label="Monthly Rate"
                    value={pricing.smallPlan.monthly}
                    onChange={(e) => setPricing({ ...pricing, smallPlan: { ...pricing.smallPlan, monthly: parseInt(e.target.value) || 0 } })}
                    badge="1 Month"
                  />
                  <InputField
                    label="6-Month Rate"
                    value={pricing.smallPlan.sixMonths}
                    onChange={(e) => setPricing({ ...pricing, smallPlan: { ...pricing.smallPlan, sixMonths: parseInt(e.target.value) || 0 } })}
                    badge="6 Months"
                  />
                  <InputField
                    label="Yearly Rate"
                    value={pricing.smallPlan.yearly}
                    onChange={(e) => setPricing({ ...pricing, smallPlan: { ...pricing.smallPlan, yearly: parseInt(e.target.value) || 0 } })}
                    badge="12 Months"
                  />
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Regular verified local leads</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Standard listing search ranking</span>
                </div>
              </div>
            </div>

            {/* Profile Maintenance Plan */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
              <div className="space-y-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                      <Award className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Profile Maintenance</h3>
                      <p className="text-xs text-slate-500">Presence Protection Plan</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Monthly
                  </span>
                </div>

                <div className="space-y-4">
                  <InputField
                    label="Monthly Subscription Rate"
                    value={pricing.maintenancePlan?.monthly ?? 199}
                    onChange={(e) => setPricing({ ...pricing, maintenancePlan: { ...pricing.maintenancePlan, monthly: parseInt(e.target.value) || 0 } })}
                    badge="Per Month"
                    helper="Retains verified status and keeps profile public above free listings."
                  />

                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/70 space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-700 font-medium">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Recommended Star badge displayed</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700 font-medium">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Active business search index</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-400 font-normal">
                      <span className="w-3.5 text-center text-slate-300">✕</span>
                      <span>No guaranteed leads included</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <p className="text-[11px] text-slate-400">
                  Ideal for seasonal or retaining existing business rating without purchasing fresh lead packages.
                </p>
              </div>
            </div>

          </div>
        </div>

      </div>
    </Layout>
  );
};
