import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, auth } from '../services/firebase';
import { Layout } from '../components/layout/Layout';
import { toast } from 'react-hot-toast';
import {
  CheckCircle2,
  XCircle,
  Trash2,
  Phone,
  MessageCircle,
  MapPin,
  Calendar,
  Loader2,
  Image as ImageIcon,
  Plus,
  X,
  Upload,
} from 'lucide-react';

export const Interviews = () => {
  const [interviews, setInterviews] = useState([]);
  const [usersMap, setUsersMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Pending');
  const [previewItem, setPreviewItem] = useState(null);

  // Admin Add Interview Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [contactNumber, setContactNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [locationText, setLocationText] = useState('');
  const [pincode, setPincode] = useState('');

  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data();
      });
      setUsersMap(map);
    });

    const q = query(collection(db, 'interviews'), orderBy('createdAt', 'desc'));
    const unsubInt = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setInterviews(list);
        setLoading(false);
      },
      (err) => {
        console.error('Error loading interviews:', err);
        setLoading(false);
      }
    );

    return () => {
      unsubUsers();
      unsubInt();
    };
  }, []);

  const handleDecision = async (item, nextStatus) => {
    try {
      await updateDoc(doc(db, 'interviews', item.id), {
        status: nextStatus,
        reviewedAt: serverTimestamp(),
        reviewedBy: auth.currentUser?.uid || 'admin',
      });

      // Notify the user who posted the interview
      if (item.postedBy) {
        const isApproved = nextStatus === 'Approved';
        const title = isApproved ? 'Interview Post Approved ✅' : 'Interview Post Rejected ❌';
        const body = isApproved
          ? 'Your interview poster has been approved by Admin and is now live in the Meesent app.'
          : 'Your interview poster was not approved by Admin. Please check the image and details and try again.';

        await addDoc(collection(db, 'notifications'), {
          userId: item.postedBy,
          title,
          body,
          message: body,
          type: isApproved ? 'interview_approved' : 'interview_rejected',
          module: 'jobs',
          interviewId: item.id,
          read: false,
          createdAt: new Date().toISOString(),
        }).catch(() => {});
      }

      toast.success(`Interview ${nextStatus.toLowerCase()} & user notified`);
    } catch (err) {
      console.error('Error updating interview:', err);
      toast.error(err?.message || 'Failed to update interview status');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this interview poster permanently?')) return;
    try {
      await deleteDoc(doc(db, 'interviews', id));
      toast.success('Interview deleted');
    } catch (err) {
      toast.error(err?.message || 'Failed to delete interview');
    }
  };

  const handleAdminAdd = async (e) => {
    e.preventDefault();
    if (!imageFile) {
      toast.error('Please select a 900×1000 interview image');
      return;
    }
    setUploading(true);
    try {
      const storageRef = ref(storage, `interviews/admin/${Date.now()}_${imageFile.name.replace(/[^a-zA-Z0-9.]/g, '_')}`);
      await uploadBytes(storageRef, imageFile);
      const downloadURL = await getDownloadURL(storageRef);

      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 60);
      expiry.setHours(23, 59, 59, 999);

      await addDoc(collection(db, 'interviews'), {
        imageUrl: downloadURL,
        contactNumber: contactNumber.trim(),
        whatsappNumber: whatsappNumber.trim(),
        location: locationText.trim(),
        pincode: pincode.trim(),
        postedBy: auth.currentUser?.uid || 'admin',
        source: 'Admin',
        status: 'Approved',
        expiryDate: expiry,
        createdAt: serverTimestamp(),
      });

      toast.success('Interview published live');
      setShowAddModal(false);
      setImageFile(null);
      setImagePreview(null);
      setContactNumber('');
      setWhatsappNumber('');
      setLocationText('');
      setPincode('');
    } catch (err) {
      toast.error(err?.message || 'Failed to publish interview');
    } finally {
      setUploading(false);
    }
  };

  const counts = useMemo(() => ({
    Pending: interviews.filter((i) => i.status === 'Pending').length,
    Approved: interviews.filter((i) => i.status === 'Approved').length,
    Rejected: interviews.filter((i) => i.status === 'Rejected').length,
    All: interviews.length,
  }), [interviews]);

  const filtered = useMemo(() => {
    if (activeTab === 'All') return interviews;
    return interviews.filter((i) => i.status === activeTab);
  }, [interviews, activeTab]);

  const formatDate = (val) => {
    if (!val) return 'N/A';
    try {
      const d = val.toDate ? val.toDate() : new Date(val);
      return isNaN(d.getTime()) ? 'N/A' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return 'N/A';
    }
  };

  return (
    <Layout title="Interviews Approval">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Interview Posters &amp; Approvals</h1>
            <p className="text-sm text-slate-500 mt-1">
              Review 900×1000 interview images posted by users. Approving or rejecting notifies the user immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Interview</span>
          </button>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit">
          {['Pending', 'Approved', 'Rejected', 'All'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs transition-all cursor-pointer ${
                activeTab === tab
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <p className="text-sm text-slate-500">Loading interviews...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center">
            <ImageIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-700">No {activeTab.toLowerCase()} interviews</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((item) => {
              const poster = usersMap[item.postedBy] || {};
              const posterName = item.source === 'Admin' ? 'Admin' : (poster.name || poster.displayName || 'User');
              const statusColors =
                item.status === 'Approved'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : item.status === 'Rejected'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';

              return (
                <div key={item.id} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                  <div
                    className="relative aspect-[9/10] bg-slate-100 cursor-pointer overflow-hidden"
                    onClick={() => setPreviewItem(item)}
                  >
                    <img src={item.imageUrl} alt="Interview" className="w-full h-full object-cover" />
                    <span className={`absolute top-3 left-3 px-2.5 py-1 text-[11px] font-bold rounded-lg border ${statusColors}`}>
                      {item.status || 'Pending'}
                    </span>
                  </div>

                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div className="font-bold text-slate-900">Posted by: {posterName}</div>
                      {(item.location || item.pincode) && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{[item.constituency, item.location, item.pincode].filter(Boolean).join(', ')}</span>
                        </div>
                      )}
                      {item.contactNumber && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-blue-500" />
                          <span>{item.contactNumber}</span>
                        </div>
                      )}
                      {item.whatsappNumber && (
                        <div className="flex items-center gap-1.5">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{item.whatsappNumber}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Expires: {formatDate(item.expiryDate)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                      {item.status !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => handleDecision(item, 'Approved')}
                          className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                      )}
                      {item.status !== 'Rejected' && (
                        <button
                          type="button"
                          onClick={() => handleDecision(item, 'Rejected')}
                          className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-slate-200 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Full Image Preview Modal */}
        {previewItem && (
          <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4" onClick={() => setPreviewItem(null)}>
            <div className="relative max-w-md w-full bg-white rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="absolute top-3 right-3 p-1.5 bg-black/60 text-white rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img src={previewItem.imageUrl} alt="Interview" className="w-full aspect-[9/10] object-contain bg-slate-900" />
            </div>
          </div>
        )}

        {/* Admin Add Interview Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-2xl shadow-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-900">Add Interview Poster (900×1000)</h2>
                <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAdminAdd} className="p-6 space-y-4">
                <div className="relative border-2 border-dashed border-slate-200 rounded-xl h-48 flex items-center justify-center bg-slate-50 overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setImageFile(f);
                        setImagePreview(URL.createObjectURL(f));
                      }
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer z-10"
                  />
                  {imagePreview ? (
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-contain" />
                  ) : (
                    <div className="text-center text-slate-500 text-xs">
                      <Upload className="w-7 h-7 mx-auto mb-1 text-slate-400" />
                      Click to upload 900×1000 poster
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  placeholder="Location / District (e.g. Hyderabad, Telangana)"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Pincode (Optional)"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="tel"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Call (Optional)"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                  <input
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="WhatsApp (Optional)"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-semibold cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={uploading} className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50">
                    {uploading ? 'Publishing...' : 'Publish'}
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
