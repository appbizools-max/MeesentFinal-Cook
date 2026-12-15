import React, { useState, useEffect, useMemo } from 'react';
import {
  Search, 
  MapPin, 
  Briefcase, 
  Plus,
  Trash2, 
  Edit3, 
  X,
  Image as ImageIcon,
  Eye,
  Calendar, 
  EyeOff,
  Star, 
  FileText,
  Loader2,
  ExternalLink,
  Phone,
  Flame,
  GraduationCap
} from 'lucide-react';
import { db, storage } from '../services/firebase';
import { collection, addDoc, query, orderBy, deleteDoc, doc, serverTimestamp, updateDoc, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { toast } from 'react-hot-toast';
import { Layout } from '../components/layout/Layout';
import { useLocation, Link } from 'react-router-dom';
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

const JOB_TYPES = [
  'Full Time',
  'Part Time',
  'Full time / Part time',
  'Contract',
  'Freelance',
  'Internship',
  'Work From Home'
];

const SALARY_TYPES = [
  'Per Month',
  'Per Year',
  'Per Hour',
  'Project Basis'
];

const EXPERIENCE_PRESETS = [
  'Fresher',
  '0 - 1 Year',
  '1 - 3 Years',
  '2 - 5 Years',
  '5+ Years'
];

// Generates an official high-resolution government recruitment banner graphic from text
const generateTextBannerBlob = (text, category = 'GOVT RECRUITMENT', department = '') => {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');

    // Background Gradient (Deep royal navy blue)
    const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
    gradient.addColorStop(0, '#001a4d');
    gradient.addColorStop(0.5, '#00266e');
    gradient.addColorStop(1, '#0035a0');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1200, 630);

    // Decorative frame borders
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, 1140, 570);
    ctx.strokeRect(40, 40, 1120, 550);

    // Category Pill Badge
    const badgeText = (category || 'OFFICIAL RECRUITMENT').toUpperCase();
    ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const badgeWidth = ctx.measureText(badgeText).width + 50;
    const badgeX = (1200 - badgeWidth) / 2;
    const badgeY = 65;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeWidth, 44, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.stroke();
    } else {
      ctx.fillRect(badgeX, badgeY, badgeWidth, 44);
    }

    ctx.fillStyle = '#fde047'; // Gold
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 600, badgeY + 22);

    // Main Content: Parse user lines or wrap text
    const rawLines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const lines = [];
    const maxLineLength = 980;
    ctx.font = 'bold 46px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    rawLines.forEach(l => {
      const words = l.split(' ');
      let cur = words[0] || '';
      for (let i = 1; i < words.length; i++) {
        const test = cur + ' ' + words[i];
        if (ctx.measureText(test).width < maxLineLength) {
          cur = test;
        } else {
          lines.push(cur);
          cur = words[i];
        }
      }
      lines.push(cur);
    });

    const displayLines = lines.slice(0, 5);
    const lineHeight = 64;
    const totalHeight = displayLines.length * lineHeight;
    const startY = 315 - (totalHeight / 2) + 20;

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;

    displayLines.forEach((line, idx) => {
      ctx.fillText(line, 600, startY + (idx * lineHeight));
    });

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    // Bottom Department Tag if present
    if (department && department.trim()) {
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.fillText(department.trim().toUpperCase(), 600, 560);
    }

    canvas.toBlob((blob) => {
      resolve(blob);
    }, 'image/png');
  });
};

const getInitialFormState = (category = 'Private Jobs') => ({
  title: '',
  company: '',
  category: category,
  subCategory: category === 'Private Jobs' ? 'New Job' : 'Post',
  jobType: 'Full Time',
  minSalary: '',
  maxSalary: '',
  salary: '',
  salaryType: 'Per Month',
  experience: 'Fresher',
  vacancies: '1',
  state: category === 'Central Govt' ? 'All India' : 'Telangana',
  district: '',
  pincode: '',
  constituency: '',
  address: '',
  location: '',
  contactNumber: '',
  whatsappNumber: '',
  lastDate: '',
  applyLink: '',
  qualification: '',
  description: '',
  isUrgentHiring: false,
  isTopVisibility: false,
  status: 'Active',
  imageUrl: '',
  bannerMode: 'text', // 'text' or 'image'
  bannerText: '',     // Text for Banner
  isVerified: true,
  whatsappClicks: 0,
  viewCount: 0,
});

export const JobPortal = () => {
  const location = useLocation();
  const isPaidPostMode = location.pathname.includes('/paid');
  const isUserPostMode = location.pathname.includes('/user');
  
  const [selectedLocation, setSelectedLocation] = useState('All');
  const [dateFilter, setDateFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [viewJobModal, setViewJobModal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [usersMap, setUsersMap] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('Private');
  const [activeSubTab, setActiveSubTab] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'Active' | 'Inactive'
  
  // Reschedule State
  const [rescheduleData, setRescheduleData] = useState({ id: null, date: '', title: '' });
  
  // Form State
  const [formData, setFormData] = useState(getInitialFormState('Private Jobs'));

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  // Derived unique districts from PINCODES dataset based on selected state
  const availableDistricts = useMemo(() => {
    const dSet = new Set();
    const stFilter = (formData.state || '').toLowerCase().trim();
    for (let i = 0; i < PINCODES.length; i++) {
      const item = PINCODES[i];
      if (!stFilter || (item.state && item.state.toLowerCase().trim() === stFilter)) {
        if (item.city) {
          dSet.add(item.city.trim().toUpperCase());
        }
      }
    }
    return Array.from(dSet).sort((a, b) => a.localeCompare(b));
  }, [formData.state]);

  // Handle Pincode Auto-detection (same logic as mobile app)
  const handlePincodeChange = (e) => {
    const cleanPin = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
    const updated = { ...formData, pincode: cleanPin };

    if (cleanPin.length === 6) {
      const match = PINCODES.find(p => p.pincode === cleanPin);
      if (match) {
        if (match.area) updated.constituency = match.area;
        if (match.city) updated.district = match.city.toUpperCase();
        if (match.state) updated.state = match.state;
        if (match.city && match.state) {
          updated.location = `${match.city}, ${match.state}`;
        }
      }
    }
    setFormData(updated);
  };

  useEffect(() => {
    // Live listener for Users
    const unsubscribeUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      const map = {};
      snapshot.docs.forEach(doc => {
        map[doc.id] = doc.data();
      });
      setUsersMap(map);
    }, (error) => {
      console.warn("Users snapshot permission notice:", error?.message);
    });

    // Live listener for Jobs
    const q = query(collection(db, 'jobs'), orderBy('createdAt', 'desc'));
    const unsubscribeJobs = onSnapshot(q, (querySnapshot) => {
      const now = new Date();
      const jobsData = querySnapshot.docs.map(doc => {
        const data = doc.data();
        let currentStatus = data.status || 'Active';
        const rawExp = data.expiryDate || data.lastDate;
        if (currentStatus !== 'Hidden' && currentStatus !== 'Inactive') {
          if (rawExp) {
            const deadline = rawExp.toDate
              ? rawExp.toDate()
              : new Date(typeof rawExp === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawExp.trim()) ? `${rawExp.trim()}T23:59:59` : rawExp);
            if (!isNaN(deadline.getTime()) && deadline < now) {
              currentStatus = 'Expired';
            }
          } else if ((data.source === 'User' || data.postedBy) && data.createdAt) {
            const created = data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt);
            const diffDays = (now.getTime() - created.getTime()) / (1000 * 3600 * 24);
            if (diffDays > 60) {
              currentStatus = 'Expired';
            }
          }
        }
        return { id: doc.id, ...data, status: currentStatus };
      });
      setJobs(jobsData);
    }, (error) => {
      console.warn("Jobs snapshot permission notice:", error?.message);
    });

    return () => {
      unsubscribeUsers();
      unsubscribeJobs();
    };
  }, []);

  useEffect(() => {
    setActiveTab('Private');
    setActiveSubTab('All');
    setStatusFilter('All');
    setSelectedLocation('All');
    setDateFilter('all');
  }, [location.pathname]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || uploading) return;

    if (!formData.title.trim()) {
      toast.error('Please enter a job title');
      return;
    }

    const isPrivate = formData.category === 'Private Jobs';

    if (isPrivate) {
      if (!formData.company.trim()) {
        toast.error('Please enter the employer or company name');
        return;
      }
      if (!formData.minSalary && !formData.salary) {
        toast.error('Please enter minimum salary');
        return;
      }
      if (!formData.contactNumber && !formData.whatsappNumber) {
        toast.error('Please enter a contact number');
        return;
      }
    }

    setLoading(true);
    try {
      let finalImageUrl = isPrivate ? '' : formData.imageUrl;
      // Banner handling only for Govt jobs (removed for Private Jobs)
      if (!isPrivate) {
        if (formData.bannerMode === 'text') {
          const bannerTextToRender = (formData.bannerText && formData.bannerText.trim()) || formData.title.trim() || 'GOVERNMENT RECRUITMENT NOTIFICATION';
          setUploading(true);
          const bannerBlob = await generateTextBannerBlob(bannerTextToRender, formData.category, formData.company);
          const imageRef = ref(storage, `jobs/text_banner_${Date.now()}.png`);
          const uploadTask = await uploadBytes(imageRef, bannerBlob, { contentType: 'image/png' });
          finalImageUrl = await getDownloadURL(uploadTask.ref);
        } else if (imageFile) {
          setUploading(true);
          const imageRef = ref(storage, `jobs/${Date.now()}_${imageFile.name.replace(/[^a-zA-Z0-9.]/g, '_')}`);
          const uploadTask = await uploadBytes(imageRef, imageFile);
          finalImageUrl = await getDownloadURL(uploadTask.ref);
        }
      }

      const minSalaryNum = formData.minSalary ? parseInt(String(formData.minSalary).replace(/[^0-9]/g, ''), 10) : 0;
      const maxSalaryNum = formData.maxSalary ? parseInt(String(formData.maxSalary).replace(/[^0-9]/g, ''), 10) : 0;

      const formattedSalary = minSalaryNum > 0
        ? (maxSalaryNum > 0 ? `₹${minSalaryNum.toLocaleString('en-IN')} - ₹${maxSalaryNum.toLocaleString('en-IN')}` : `₹${minSalaryNum.toLocaleString('en-IN')}`)
        : (formData.salary || '');

      const computedLocation = formData.location || (formData.district ? `${formData.district}, ${formData.state || 'India'}` : (formData.state || 'India'));

      const jobPayload = {
        ...formData,
        title: formData.title.trim(),
        company: formData.company.trim() || (isPrivate ? 'Confidential Employer' : formData.category),
        category: formData.category,
        subCategory: formData.subCategory || (isPrivate ? 'New Job' : 'Post'),
        jobType: isPrivate ? (formData.jobType || 'Full Time') : (formData.subCategory || 'Post'),
        minSalary: minSalaryNum || null,
        maxSalary: maxSalaryNum || null,
        salary: formattedSalary,
        salaryType: formData.salaryType || 'Per Month',
        experience: formData.experience || '',
        vacancies: Number(formData.vacancies) || 1,
        state: formData.state || '',
        district: formData.district || '',
        pincode: formData.pincode ? String(formData.pincode).trim() : '',
        constituency: formData.constituency ? formData.constituency.trim() : '',
        address: formData.address ? formData.address.trim() : '',
        location: computedLocation,
        contactNumber: formData.contactNumber ? String(formData.contactNumber).trim() : '',
        whatsappNumber: formData.whatsappNumber ? String(formData.whatsappNumber).trim() : (formData.contactNumber ? String(formData.contactNumber).trim() : ''),
        lastDate: formData.lastDate || '',
        expiryDate: formData.lastDate ? new Date(`${formData.lastDate}T23:59:59`) : null,
        applyLink: formData.applyLink ? formData.applyLink.trim() : '',
        qualification: formData.qualification ? formData.qualification.trim() : '',
        description: formData.description ? formData.description.trim() : '',
        isUrgentHiring: Boolean(formData.isUrgentHiring),
        isTopVisibility: Boolean(formData.isTopVisibility),
        imageUrl: isPrivate ? '' : finalImageUrl, // Image removed for Private Jobs
        bannerMode: isPrivate ? null : (formData.bannerMode || 'text'),
        bannerText: isPrivate ? '' : (formData.bannerText ? formData.bannerText.trim() : ''),
        source: isEditing ? (jobs.find(j => j.id === editingId)?.source || 'Admin') : 'Admin',
        isVerified: true,
        updatedAt: serverTimestamp(),
      };

      if (isEditing) {
        await updateDoc(doc(db, 'jobs', editingId), jobPayload);
        toast.success('Job listing updated successfully');
      } else {
        const docRef = await addDoc(collection(db, 'jobs'), {
          ...jobPayload,
          createdAt: serverTimestamp(),
          applicationsCount: 0,
        });
        toast.success(isPrivate ? 'Private job posted successfully' : 'Government recruitment announced');

        // Broadcast notification record
        try {
          const mainCategoryTitle = jobPayload.category.includes('Central')
            ? 'Central Govt Alert'
            : jobPayload.category.includes('State')
            ? 'State Govt Alert'
            : `${jobPayload.category} Alert`;

          const notificationBodyText = `${jobPayload.title} announced. Tap to apply on Meesent!`;

          await addDoc(collection(db, 'notifications'), {
            title: mainCategoryTitle,
            body: notificationBodyText,
            category: jobPayload.category,
            subCategory: jobPayload.subCategory || 'Job',
            jobId: docRef.id,
            createdAt: serverTimestamp(),
            type: jobPayload.category.includes('Govt') ? 'govt_job' : 'job'
          });
        } catch (notifErr) {
          console.warn('Notification log notice:', notifErr?.message);
        }
      }
      setShowAddModal(false);
      resetForm();
    } catch (error) {
      console.error('Submit error:', error);
      toast.error(`Operation failed: ${error.message || 'Check connection'}`);
    } finally {
      setLoading(false);
      setUploading(false);
    }
  };

  const handleEditClick = (job) => {
    setFormData({
      title: job.title || '',
      company: job.company || '',
      category: job.category || 'Private Jobs',
      subCategory: job.subCategory || (job.category === 'Private Jobs' ? 'New Job' : 'Post'),
      jobType: job.jobType || job.type || 'Full Time',
      minSalary: job.minSalary || '',
      maxSalary: job.maxSalary || '',
      salary: job.salary || '',
      salaryType: job.salaryType || 'Per Month',
      experience: job.experience || 'Fresher',
      vacancies: job.vacancies || '1',
      state: job.state || 'Telangana',
      district: job.district || '',
      pincode: job.pincode || '',
      constituency: job.constituency || '',
      address: job.address || '',
      location: job.location || '',
      contactNumber: job.contactNumber || '',
      whatsappNumber: job.whatsappNumber || '',
      lastDate: job.lastDate || '',
      applyLink: job.applyLink || job.applyUrl || '',
      qualification: job.qualification || '',
      description: job.description || '',
      isUrgentHiring: Boolean(job.isUrgentHiring),
      isTopVisibility: Boolean(job.isTopVisibility),
      status: job.status || 'Active',
      imageUrl: job.imageUrl || '',
      bannerMode: job.bannerMode || (job.bannerText ? 'text' : (job.imageUrl ? 'image' : 'text')),
      bannerText: job.bannerText || '',
      isVerified: job.isVerified ?? true,
      whatsappClicks: job.whatsappClicks || 0,
      viewCount: job.viewCount || 0,
    });
    setEditingId(job.id);
    setIsEditing(true);
    setImagePreview(job.imageUrl || null);
    setImageFile(null);
    setShowAddModal(true);
  };

  const toggleHideStatus = async (id, currentStatus) => {
    const newStatus = currentStatus === 'Hidden' ? 'Active' : 'Hidden';
    try {
      await updateDoc(doc(db, 'jobs', id), { status: newStatus });
      toast.success(`Job marked as ${newStatus}`);
    } catch (error) {
      toast.error('Update failed');
    }
  };

  const handleRescheduleClick = (job) => {
    setRescheduleData({ id: job.id, date: job.lastDate || '', title: job.title });
    setShowRescheduleModal(true);
  };

  const confirmReschedule = async () => {
    if (!rescheduleData.date) {
      toast.error("Please select a valid date");
      return;
    }
    setLoading(true);
    try {
      await updateDoc(doc(db, 'jobs', rescheduleData.id), {
        lastDate: rescheduleData.date,
        expiryDate: rescheduleData.date ? new Date(`${rescheduleData.date}T23:59:59`) : null,
        status: 'Active'
      });
      toast.success('Deadline rescheduled successfully');
      setShowRescheduleModal(false);
    } catch (error) {
      toast.error('Failed to update deadline');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    const defaultCat = activeTab === 'Private' ? 'Private Jobs' : activeTab === 'Central' ? 'Central Govt' : 'State Govt';
    setFormData(getInitialFormState(defaultCat));
    setImageFile(null);
    setImagePreview(null);
    setIsEditing(false);
    setEditingId(null);
  };

  const handleDeleteJob = async (id) => {
    if (!id) return;
    if (window.confirm('Delete this recruitment permanently?')) {
      try {
        await deleteDoc(doc(db, 'jobs', id));
        toast.success('Job deleted successfully');
      } catch (error) {
        try {
          await updateDoc(doc(db, 'jobs', id), { status: 'Hidden', hiddenAt: new Date().toISOString() });
          toast.success('Job hidden successfully');
        } catch (updateErr) {
          toast.error(`Delete failed: ${error.message || 'Permission denied'}`);
        }
      }
    }
  };

  const uniqueLocations = useMemo(() => {
    return Array.from(new Set(jobs.map(j => j.location).filter(Boolean)));
  }, [jobs]);

  const isJobActive = (job) => {
    const st = (job?.status || 'Active').toLowerCase();
    return st === 'active';
  };

  const modeJobs = useMemo(() => {
    return jobs.filter(job => {
      if (isPaidPostMode) return job.isPaid === true;
      if (isUserPostMode) return job.source === 'User';
      return job.source !== 'User';
    });
  }, [jobs, isPaidPostMode, isUserPostMode]);

  const activeModeCount = useMemo(() => modeJobs.filter(isJobActive).length, [modeJobs]);
  const inactiveModeCount = useMemo(() => modeJobs.filter(j => !isJobActive(j)).length, [modeJobs]);

  const filteredJobs = useMemo(() => {
    return modeJobs.filter(job => {
      const matchesSearch = 
        !searchQuery.trim() ||
        job.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.company?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const catLower = (job.category || '').toLowerCase();
      const isGovtCategory = catLower.includes('central') || catLower.includes('state') || catLower.includes('govt') || catLower.includes('government');
      const matchesTab = activeTab === 'All'
        ? true
        : activeTab === 'Private'
          ? !isGovtCategory
          : catLower.includes(activeTab.toLowerCase());
      const matchesSubTab = activeSubTab === 'All' || (() => {
        const sub = (job.subCategory || job.jobType || '').toLowerCase();
        const tab = activeSubTab.toLowerCase();
        if (tab === 'post' || tab === 'job') {
          return sub === 'post' || sub === 'job' || (!sub.includes('key') && !sub.includes('hall') && !sub.includes('admit') && !sub.includes('result'));
        }
        if (tab === 'key') return sub.includes('key') || sub.includes('paper');
        if (tab === 'hall ticket' || tab === 'hallticket') return sub.includes('hall') || sub.includes('ticket') || sub.includes('admit');
        if (tab === 'result') return sub.includes('result');
        return sub === tab;
      })();
      const matchesLocation = selectedLocation === 'All' || job.location === selectedLocation;

      let matchesDate = true;
      if (dateFilter !== 'all' && job.createdAt) {
        const createdDate = new Date(job.createdAt.seconds * 1000);
        const now = new Date();
        const diffDays = Math.ceil(Math.abs(now - createdDate) / (1000 * 60 * 60 * 24));
        
        if (dateFilter === 'today') matchesDate = diffDays <= 1;
        else if (dateFilter === 'week') matchesDate = diffDays <= 7;
        else if (dateFilter === 'month') matchesDate = diffDays <= 30;
      }

      const matchesStatus = statusFilter === 'All'
        ? true
        : statusFilter === 'Active'
          ? isJobActive(job)
          : !isJobActive(job);

      return matchesSearch && matchesTab && matchesSubTab && matchesLocation && matchesDate && matchesStatus;
    });
  }, [modeJobs, searchQuery, activeTab, activeSubTab, selectedLocation, dateFilter, statusFilter]);

  return (
    <Layout title="Jobs Portal">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {isPaidPostMode 
                    ? 'Paid Post Jobs & Premium Visibility' 
                    : isUserPostMode 
                      ? 'User Submitted Job Openings' 
                      : 'Job Recruitment & Public Employment Portal'}
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  {isPaidPostMode ? 'Paid Listings' : isUserPostMode ? 'User Directory' : 'Recruitment Active'}
                </div>
              </div>
              <p className="text-sm text-slate-500">
                {isPaidPostMode 
                  ? 'Review premium sponsored job postings, employer boost fees, and applicant funnels.'
                  : isUserPostMode 
                    ? 'Manage free standard job posts submitted directly by verified app employers.'
                    : 'Publish corporate vacancies, central government exams, and state recruitment notifications.'}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/banners"
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-slate-500" />
                <span>Job Banners</span>
              </Link>
              {!isPaidPostMode && !isUserPostMode && (
                <button
                  type="button"
                  onClick={() => { resetForm(); setShowAddModal(true); }}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Post New Job</span>
                </button>
              )}
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                {isUserPostMode ? 'Total User Jobs' : isPaidPostMode ? 'Total Paid Jobs' : 'Total Listings'}
              </p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{modeJobs.length} Total</p>
            </div>
            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100">
              <p className="text-[11px] font-medium text-emerald-700 uppercase tracking-wider">Active Jobs</p>
              <p className="text-lg font-bold text-emerald-900 mt-0.5">{activeModeCount}</p>
            </div>
            <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-100">
              <p className="text-[11px] font-medium text-rose-700 uppercase tracking-wider">Inactive / Expired</p>
              <p className="text-lg font-bold text-rose-900 mt-0.5">{inactiveModeCount}</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Filtered View</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{filteredJobs.length} Listed</p>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Category Segmented Switcher */}
            {!isUserPostMode && !isPaidPostMode && (
              <div className="flex items-center gap-1 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60">
                {[
                  { id: 'Private', label: 'Private Jobs' },
                  { id: 'Central', label: 'Central Govt' },
                  { id: 'State', label: 'State Govt' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { setActiveTab(tab.id); setActiveSubTab('All'); }}
                    className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {/* Active / Inactive Separation Tabs */}
            <div className="flex items-center gap-1 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60">
              {[
                { id: 'All', label: `All (${modeJobs.length})` },
                { id: 'Active', label: `Active (${activeModeCount})` },
                { id: 'Inactive', label: `Inactive (${inactiveModeCount})` },
              ].map((stTab) => (
                <button
                  key={stTab.id}
                  type="button"
                  onClick={() => setStatusFilter(stTab.id)}
                  className={`px-3 py-1.5 rounded-xl font-semibold text-xs transition-all cursor-pointer ${
                    statusFilter === stTab.id
                      ? stTab.id === 'Active'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : stTab.id === 'Inactive'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {stTab.label}
                </button>
              ))}
            </div>

            {/* Sub-Category Chips for Government mode */}
            {activeTab !== 'Private' && !isUserPostMode && !isPaidPostMode && (
              <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200/50">
                {['All', 'Post', 'Key', 'Hall Ticket', 'Result'].map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setActiveSubTab(sub)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      activeSubTab === sub
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}

            {/* Location Selector */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
              <MapPin className="w-3.5 h-3.5 text-slate-400 mr-1.5" />
              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="bg-transparent border-none text-xs font-semibold text-slate-700 outline-none cursor-pointer pr-4"
              >
                <option value="All">All Locations</option>
                {uniqueLocations.map(loc => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>

            {/* Date Filter */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
              <Calendar className="w-3.5 h-3.5 text-slate-400 mr-1.5" />
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="bg-transparent border-none text-xs font-semibold text-slate-700 outline-none cursor-pointer pr-4"
              >
                <option value="all">Any Date</option>
                <option value="today">Posted Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
              </select>
            </div>
          </div>

          {/* Search Box */}
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search job title, company..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Directory Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200/70">
                  <th className="px-6 py-3.5">
                    {activeTab === 'Private' ? 'Job Title & Employer' : 'Recruitment Notification'}
                  </th>
                  <th className="px-6 py-3.5 text-center">
                    {activeTab === 'Private' ? 'Category / Location' : 'Govt Department & Type'}
                  </th>
                  <th className="px-6 py-3.5 text-center">Status</th>
                  <th className="px-6 py-3.5 text-center">
                    {activeTab === 'Private' ? 'Applications' : 'Deadline / Last Date'}
                  </th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredJobs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <Briefcase className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">No job openings found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Try widening your search terms or category filters.</p>
                    </td>
                  </tr>
                ) : (
                  filteredJobs.map((job) => {
                    const userName = usersMap[job.postedBy]?.name || usersMap[job.postedBy]?.displayName || 'Unknown';
                    const initials = userName.substring(0, 2).toUpperCase();
                    const rawImg = job.imageUrl || usersMap[job.postedBy]?.profileImage;
                    const imgUrl = (rawImg && !String(rawImg).startsWith('file://')) ? rawImg : null;

                    return (
                      <tr 
                        key={job.id} 
                        className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                        onClick={() => setViewJobModal(job)}
                      >
                        {/* Title & Employer */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-slate-100 rounded-xl overflow-hidden flex-shrink-0 border border-slate-200 flex items-center justify-center relative">
                              {imgUrl ? (
                                <img src={imgUrl} className="w-full h-full object-cover" alt="" />
                              ) : (
                                <span className="font-bold text-slate-600 text-xs">{initials}</span>
                              )}
                              {job.isTopVisibility && (
                                <div className="absolute -top-1 -right-1 bg-amber-500 rounded-full p-0.5 shadow-sm border border-white">
                                  <Star className="w-2.5 h-2.5 text-white fill-white" />
                                </div>
                              )}
                            </div>
                            <div className="truncate max-w-sm">
                              <h4 className="font-semibold text-slate-900 text-sm truncate flex items-center gap-1.5 leading-tight">
                                {job.title}
                                {job.isTopVisibility && (
                                  <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded text-[9px] uppercase tracking-wider font-semibold border border-amber-200">
                                    Top Vis
                                  </span>
                                )}
                              </h4>
                              <p className="text-xs text-slate-400 truncate mt-0.5">
                                {job.source === 'User' || job.postedBy ? (
                                  <span className="text-blue-600 font-medium">
                                    User: {userName} {job.contactNumber ? `(${job.contactNumber})` : ''} • {job.company || 'Employer'}
                                  </span>
                                ) : (
                                  activeTab === 'Private' ? (job.company || 'Private Employer') : (job.company || job.category || 'Govt Department')
                                )}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Category & Location */}
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                            job.category === 'Central Govt'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                              : job.category === 'State Govt'
                                ? 'bg-teal-50 text-teal-700 border border-teal-200/70'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}>
                            {job.category || 'Private Job'}
                          </span>
                          {activeTab === 'Private' ? (
                            job.location && (
                              <span className="block mt-1 text-[11px] font-medium text-slate-500 truncate">
                                📍 {job.location}
                              </span>
                            )
                          ) : (
                            job.subCategory && (
                              <span className="block mt-1 text-[10px] text-slate-400 uppercase">
                                {job.subCategory}
                              </span>
                            )
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                            job.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                              : job.status === 'Hidden'
                                ? 'bg-slate-100 text-slate-500 border-slate-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200/70'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              job.status === 'Active'
                                ? 'bg-emerald-500'
                                : job.status === 'Hidden'
                                  ? 'bg-slate-400'
                                  : 'bg-rose-500'
                            }`} />
                            {job.status}
                          </span>
                        </td>

                        {/* Applications or Deadline */}
                        <td className="px-6 py-4 text-center">
                          {activeTab === 'Private' ? (
                            <div className="flex flex-col items-center gap-1">
                              <span className="text-xs font-semibold text-slate-700">
                                {job.applicationsCount || 0} applicants
                              </span>
                              <div className="flex items-center gap-1 text-[10px]">
                                <span className="text-emerald-600">{job.acceptedCount || 0} accepted</span>
                                <span className="text-slate-300">•</span>
                                <span className="text-rose-500">{job.rejectedCount || 0} rejected</span>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center">
                              {job.lastDate ? (
                                <>
                                  <span className="font-semibold text-xs text-slate-900">
                                    {job.lastDate}
                                  </span>
                                  <span className="text-[10px] text-slate-400">Deadline</span>
                                </>
                              ) : (
                                <span className="text-xs text-slate-400 italic">No Deadline</span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Quick Actions */}
                        <td className="px-6 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {job.imageUrl && (
                              <button 
                                type="button"
                                onClick={() => window.open(job.imageUrl, '_blank')} 
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" 
                                title="View Banner"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </button>
                            )}
                            <button 
                              type="button"
                              onClick={() => handleEditClick(job)} 
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" 
                              title="Edit Info"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => toggleHideStatus(job.id, job.status)} 
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer" 
                              title={job.status === 'Hidden' ? 'Show Job' : 'Hide Job'}
                            >
                              {job.status === 'Hidden' ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4" />}
                            </button>
                            <button 
                              type="button"
                              onClick={() => handleRescheduleClick(job)} 
                              className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer" 
                              title="Reschedule Deadline"
                            >
                              <Calendar className="w-4 h-4" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => handleDeleteJob(job.id)} 
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer" 
                              title="Delete permanently"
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

        {/* Add / Edit Job Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-4xl rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden max-h-[92vh] flex flex-col">
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {isEditing 
                      ? (formData.category === 'Private Jobs' ? 'Update Job Information' : 'Update Recruitment Info') 
                      : (formData.category === 'Private Jobs' ? 'Post New Private Job' : 'Post New Government Recruitment')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formData.category === 'Private Jobs'
                      ? 'Configure job specifications, salary, pincode location, and contact numbers'
                      : 'Configure government recruitment notification, apply links, and official banner graphic'}
                  </p>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowAddModal(false)} 
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Category & Urgency Switcher Bar */}
                <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-700">Category:</span>
                      <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl">
                        {['Private Jobs', 'Central Govt', 'State Govt'].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              const newSub = cat === 'Private Jobs' ? 'New Job' : 'Post';
                              const newState = cat === 'Central Govt' ? 'All India' : (formData.state === 'All India' ? 'Telangana' : formData.state);
                              setFormData(prev => ({ 
                                ...prev, 
                                category: cat, 
                                subCategory: newSub,
                                state: newState,
                                isUrgentHiring: cat === 'Private Jobs' ? prev.isUrgentHiring : false,
                                isTopVisibility: cat === 'Private Jobs' ? prev.isTopVisibility : false,
                              }));
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              formData.category === cat
                                ? 'bg-blue-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Hiring Urgency & Top Visibility Badges (ONLY SHOWN FOR PRIVATE JOBS) */}
                    {formData.category === 'Private Jobs' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, isUrgentHiring: !prev.isUrgentHiring }))}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                            formData.isUrgentHiring
                              ? 'bg-amber-100 text-amber-800 border-amber-300 shadow-2xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <Flame className={`w-3.5 h-3.5 ${formData.isUrgentHiring ? 'text-amber-600 fill-amber-500' : 'text-slate-400'}`} />
                          <span>{formData.isUrgentHiring ? '🔥 Urgent Hiring' : 'Standard Urgency'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, isTopVisibility: !prev.isTopVisibility }))}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                            formData.isTopVisibility
                              ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-2xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${formData.isTopVisibility ? 'text-blue-600 fill-blue-600' : 'text-slate-400'}`} />
                          <span>{formData.isTopVisibility ? '⭐ Featured Top Visibility' : 'Normal Visibility'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* CONDITIONAL FORM LAYOUT BASED ON CATEGORY */}
                {formData.category === 'Private Jobs' ? (
                  /* PRIVATE JOBS FORM: Full specifications from mobile app without banner image */
                  <div className="space-y-6">
                    {/* Section 1: Basic Information */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <Briefcase className="w-4 h-4 text-blue-600" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Basic Job Information
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Job Title <span className="text-red-500">*</span>
                          </label>
                          <input
                            required
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. Senior React Developer / Accountant / Delivery Executive"
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Company / Employer Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            required
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. Meesent Technologies Pvt Ltd"
                            value={formData.company}
                            onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Sub-Category</label>
                          <select 
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={formData.subCategory} 
                            onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                          >
                            {['New Job', 'Job Match', 'Nearby Job', 'Urgent Hiring', 'Work From Home', 'Freshers', 'Application', 'Deadline', 'Recommended'].map(opt => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Job Type <span className="text-red-500">*</span></label>
                          <select
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={formData.jobType}
                            onChange={(e) => setFormData({ ...formData, jobType: e.target.value })}
                          >
                            {JOB_TYPES.map(type => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700">Experience Required</label>
                            <select
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                              value={formData.experience}
                              onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                            >
                              {EXPERIENCE_PRESETS.map(exp => (
                                <option key={exp} value={exp}>{exp}</option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700">Vacancies</label>
                            <input
                              type="number"
                              min="1"
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                              placeholder="e.g. 1"
                              value={formData.vacancies}
                              onChange={(e) => setFormData({ ...formData, vacancies: e.target.value })}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Section 2: Compensation & Salary */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <span className="text-emerald-600 font-bold text-sm">₹</span>
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Salary Range & Compensation
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Min Salary (₹) <span className="text-red-500">*</span>
                          </label>
                          <div className="relative flex items-center">
                            <span className="absolute left-3.5 text-slate-400 font-bold text-xs">₹</span>
                            <input
                              type="number"
                              className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                              placeholder="e.g. 20000"
                              value={formData.minSalary}
                              onChange={(e) => setFormData({ ...formData, minSalary: e.target.value })}
                            />
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Max Salary (₹) (Optional)</label>
                          <div className="relative flex items-center">
                            <span className="absolute left-3.5 text-slate-400 font-bold text-xs">₹</span>
                            <input
                              type="number"
                              className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                              placeholder="e.g. 35000"
                              value={formData.maxSalary}
                              onChange={(e) => setFormData({ ...formData, maxSalary: e.target.value })}
                            />
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Frequency</label>
                          <select
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={formData.salaryType}
                            onChange={(e) => setFormData({ ...formData, salaryType: e.target.value })}
                          >
                            {SALARY_TYPES.map(st => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Section 3: Location Scope & Pincode Auto-Fill */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-blue-600" />
                          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                            Location Scope & Postal Pincode
                          </h4>
                        </div>
                        <span className="text-[11px] text-blue-600 font-medium">
                          💡 Entering 6-digit Pincode auto-fills Area, District & State
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Target State <span className="text-red-500">*</span></label>
                          <select
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={formData.state}
                            onChange={(e) => setFormData({ ...formData, state: e.target.value, district: '' })}
                          >
                            {INDIAN_STATES.map(st => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">District / City</label>
                          {availableDistricts.length > 0 ? (
                            <select
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                              value={formData.district}
                              onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                            >
                              <option value="">Select District</option>
                              {availableDistricts.map(d => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                              placeholder="e.g. Hyderabad"
                              value={formData.district}
                              onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                            />
                          )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Postal Pincode (6-digits) <span className="text-red-500">*</span>
                          </label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. 500081"
                            maxLength={6}
                            value={formData.pincode}
                            onChange={handlePincodeChange}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Constituency / Area / Mandal <span className="text-red-500">*</span>
                          </label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. Hitech City / Tirupati"
                            value={formData.constituency}
                            onChange={(e) => setFormData({ ...formData, constituency: e.target.value })}
                          />
                        </div>

                        <div className="md:col-span-2 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Full Workplace Address <span className="text-red-500">*</span>
                          </label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. Plot No 42, Mindspace Tech Park, Madhapur, Hyderabad"
                            value={formData.address}
                            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section 4: Contact Details & Expiry */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <Phone className="w-4 h-4 text-blue-600" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Contacts, Expiry & Links
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Call Contact Number (10-digits) <span className="text-red-500">*</span>
                          </label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. 9876543210"
                            maxLength={10}
                            value={formData.contactNumber}
                            onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value.replace(/[^0-9]/g, '') })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            WhatsApp Contact Number (10-digits) <span className="text-red-500">*</span>
                          </label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. 9876543210"
                            maxLength={10}
                            value={formData.whatsappNumber}
                            onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value.replace(/[^0-9]/g, '') })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Application Deadline / Expiry Date <span className="text-red-500">*</span>
                          </label>
                          <input
                            required
                            type="date"
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={formData.lastDate}
                            onChange={(e) => setFormData({ ...formData, lastDate: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Apply Link / Official Website URL</label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="https://... (Apply link)"
                            value={formData.applyLink}
                            onChange={(e) => setFormData({ ...formData, applyLink: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section 5: Qualifications & Job Description */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <GraduationCap className="w-4 h-4 text-blue-600" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Job Qualifications & Detailed Description
                        </h4>
                      </div>

                      <div className="space-y-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Job Qualification & Requirements <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            required
                            rows={3}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="What qualifications, degrees, skills, or certifications are required for this role?"
                            value={formData.qualification}
                            onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Detailed Job Description <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            required
                            rows={4}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="Describe the role, day-to-day responsibilities, perks, and working conditions in detail..."
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* GOVERNMENT RECRUITMENT FORM: Central Govt / State Govt */
                  <div className="space-y-6">
                    {/* Government Banner Selection: Text Banner vs Upload Image */}
                    <div className="p-4 bg-slate-50/80 border border-slate-200/90 rounded-2xl space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div>
                          <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <ImageIcon className="w-4 h-4 text-blue-600" />
                            <span>Recruitment Banner Display</span>
                          </label>
                          <p className="text-[11px] text-slate-500">
                            Choose to display a custom poster image or write text for an official graphic banner.
                          </p>
                        </div>

                        {/* Banner Mode Toggle */}
                        <div className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-xl shadow-xs self-start sm:self-auto">
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, bannerMode: 'text' }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                              formData.bannerMode === 'text'
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Text for Banner</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, bannerMode: 'image' }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                              formData.bannerMode === 'image'
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                            }`}
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Upload Image</span>
                          </button>
                        </div>
                      </div>

                      {formData.bannerMode === 'text' ? (
                        <div className="pt-1">
                          <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-700">
                              Text for Banner
                            </label>
                            <textarea
                              rows={3}
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                              placeholder="Enter banner text (e.g. APPSC Group 1 Notification 2026 - 150 Vacancies - Apply Online)"
                              value={formData.bannerText}
                              onChange={(e) => setFormData({ ...formData, bannerText: e.target.value })}
                            />
                          </div>
                        </div>
                      ) : (
                        <div
                          className="relative h-44 w-full bg-white border-2 border-dashed border-blue-200 rounded-xl flex flex-col items-center justify-center overflow-hidden cursor-pointer hover:border-blue-500 transition-colors group"
                          onClick={() => document.getElementById('govtImageInput').click()}
                        >
                          {imagePreview ? (
                            <img src={imagePreview} alt="Preview" className="w-full h-full object-contain bg-slate-900" />
                          ) : (
                            <div className="text-center p-4 flex flex-col items-center gap-1.5">
                              <ImageIcon className="w-8 h-8 text-blue-500 group-hover:scale-110 transition-transform" />
                              <p className="text-xs font-semibold text-slate-800">Upload Official Circular Banner Image</p>
                              <p className="text-[11px] text-slate-400">Recommended size: 900 × 1000 px (PNG, JPG up to 5MB)</p>
                            </div>
                          )}
                          <input type="file" id="govtImageInput" className="hidden" accept="image/*" onChange={handleImageChange} />
                        </div>
                      )}
                    </div>

                    {/* Government Recruitment Details */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Recruitment Information
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Recruitment / Examination Title <span className="text-red-500">*</span>
                          </label>
                          <input
                            required
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. APPSC Group 1 Officer Recruitment 2026 / SSC CGL Exam 2026"
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Government Department / Authority <span className="text-red-500">*</span>
                          </label>
                          <input
                            required
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. Staff Selection Commission (SSC) / UPSC"
                            value={formData.company}
                            onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Notice Type / Sub-Category</label>
                          <select 
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={
                              formData.subCategory === 'Job' ? 'Post' :
                              formData.subCategory?.includes('Key') ? 'Key' :
                              formData.subCategory?.includes('Hall') || formData.subCategory?.includes('Admit') ? 'Hall Ticket' :
                              formData.subCategory === 'Result' ? 'Result' :
                              (formData.subCategory || 'Post')
                            } 
                            onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                          >
                            <option value="Post">Post</option>
                            <option value="Hall Ticket">Hall Ticket</option>
                            <option value="Key">Key</option>
                            <option value="Result">Result</option>
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Target Jurisdiction / State <span className="text-red-500">*</span>
                          </label>
                          {formData.category === 'Central Govt' ? (
                            <select
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                              value={formData.state || 'All India'}
                              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                            >
                              <option value="All India">All India (National)</option>
                              {INDIAN_STATES.map(st => (
                                <option key={st} value={st}>{st}</option>
                              ))}
                            </select>
                          ) : (
                            <select
                              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                              value={formData.state}
                              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                            >
                              {INDIAN_STATES.map(st => (
                                <option key={st} value={st}>{st}</option>
                              ))}
                            </select>
                          )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Last Date to Apply / Deadline <span className="text-red-500">*</span>
                          </label>
                          <input
                            required
                            type="date"
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                            value={formData.lastDate}
                            onChange={(e) => setFormData({ ...formData, lastDate: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">
                            Official Apply Link / Website URL
                          </label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="https://... (Official Portal)"
                            value={formData.applyLink}
                            onChange={(e) => setFormData({ ...formData, applyLink: e.target.value })}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Official Helpline / WhatsApp Number (Optional)</label>
                          <input
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. 011-24368686 / +91 9573838144"
                            value={formData.contactNumber}
                            onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                          />
                        </div>

                        <div className="md:col-span-2 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Educational Qualification & Eligibility Criteria</label>
                          <textarea
                            rows={3}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="e.g. Any Bachelor's Degree / 10th / 12th Pass, Age limit 18-32 years"
                            value={formData.qualification}
                            onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                          />
                        </div>

                        <div className="md:col-span-2 flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-slate-700">Notification Overview & Vacancy Details</label>
                          <textarea
                            rows={4}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                            placeholder="Describe the recruitment details, post-wise vacancies, selection process, and exam scheme..."
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                  <button 
                    type="button" 
                    onClick={() => setShowAddModal(false)} 
                    className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={loading || uploading} 
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading Image...</span>
                      </>
                    ) : loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving Job...</span>
                      </>
                    ) : (
                      <>
                        <Briefcase className="w-4 h-4" />
                        <span>{isEditing ? 'Save Changes' : 'Broadcast Job'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Reschedule Modal */}
        {showRescheduleModal && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 bg-amber-50 rounded-xl flex items-center justify-center border border-amber-200/60">
                    <Calendar className="w-4 h-4 text-amber-600" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-900">Reschedule Deadline</h4>
                    <p className="text-xs text-slate-500 truncate max-w-[200px]">{rescheduleData.title}</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowRescheduleModal(false)} 
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">New Deadline Date</label>
                  <input 
                    type="date" 
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                    value={rescheduleData.date} 
                    onChange={(e) => setRescheduleData({ ...rescheduleData, date: e.target.value })} 
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button 
                    type="button"
                    onClick={() => setShowRescheduleModal(false)} 
                    className="px-4 py-2 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="button"
                    onClick={confirmReschedule} 
                    disabled={loading} 
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    Confirm Date
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* View Job Details Modal */}
        {viewJobModal && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-4xl rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden max-h-[92vh] flex flex-col">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-50 text-blue-700 rounded-xl flex items-center justify-center border border-blue-200/60 shrink-0">
                    <Briefcase className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900 leading-tight">
                        {viewJobModal.title || 'Untitled Job'}
                      </h4>
                      {viewJobModal.isUrgentHiring && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                          🔥 Urgent
                        </span>
                      )}
                      {viewJobModal.isTopVisibility && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                          ⭐ Featured
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {viewJobModal.company || 'Employer'} • {viewJobModal.category || 'General'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button 
                    type="button"
                    onClick={() => {
                      const targetJob = viewJobModal;
                      setViewJobModal(null);
                      handleEditClick(targetJob);
                    }} 
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Job</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => { handleDeleteJob(viewJobModal.id); setViewJobModal(null); }} 
                    className="px-3 py-1.5 bg-white hover:bg-red-50 text-red-600 border border-slate-200 hover:border-red-200 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => setViewJobModal(null)} 
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto flex-1 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Left Column */}
                  <div className="md:col-span-2 space-y-4">
                    {/* Qualification */}
                    {viewJobModal.qualification && (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
                        <h5 className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                          <span>Qualifications & Requirements</span>
                        </h5>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          {viewJobModal.qualification}
                        </p>
                      </div>
                    )}

                    {/* Job Description */}
                    {viewJobModal.description && (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
                        <h5 className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-blue-600" />
                          <span>Job Description</span>
                        </h5>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          {viewJobModal.description}
                        </p>
                      </div>
                    )}

                    {/* Government Banner Graphic (Only if exists) */}
                    {viewJobModal.imageUrl && (
                      <div className="rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100">
                        <img src={viewJobModal.imageUrl} alt="Banner" className="w-full max-h-72 object-contain mx-auto" />
                      </div>
                    )}

                    {/* Location & Address */}
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60">
                      <h5 className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" />
                        <span>Location Scope & Address</span>
                      </h5>
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-slate-900">
                          {viewJobModal.location || `${viewJobModal.district || ''}, ${viewJobModal.state || 'India'}`}
                        </p>
                        {viewJobModal.constituency && (
                          <p className="text-slate-600">
                            <span className="font-medium text-slate-500">Constituency / Area:</span> {viewJobModal.constituency}
                          </p>
                        )}
                        {viewJobModal.pincode && (
                          <p className="text-slate-600">
                            <span className="font-medium text-slate-500">Postal Pincode:</span> {viewJobModal.pincode}
                          </p>
                        )}
                        {viewJobModal.address && (
                          <p className="text-slate-600 pt-1 border-t border-slate-200/50">
                            <span className="font-medium text-slate-500">Address:</span> {viewJobModal.address}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column Specifications */}
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60 space-y-3 text-xs">
                      <h5 className="font-semibold text-slate-700">Specifications</h5>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Job Type:</span>
                        <span className="font-semibold text-slate-700">{viewJobModal.jobType || 'Full Time'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Salary:</span>
                        <span className="font-semibold text-emerald-700">
                          {viewJobModal.salary || (viewJobModal.minSalary ? `₹${viewJobModal.minSalary.toLocaleString()}` : 'Not Disclosed')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Experience:</span>
                        <span className="font-semibold text-slate-700">{viewJobModal.experience || 'Not Specified'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Vacancies:</span>
                        <span className="font-semibold text-slate-700">{viewJobModal.vacancies || 1}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Status:</span>
                        <span className="font-semibold text-slate-700">{viewJobModal.status}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Deadline:</span>
                        <span className="font-semibold text-slate-700">{viewJobModal.lastDate || 'None'}</span>
                      </div>
                    </div>

                    {/* Contacts Box */}
                    {(viewJobModal.contactNumber || viewJobModal.whatsappNumber) && (
                      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60 space-y-2.5 text-xs">
                        <h5 className="font-semibold text-slate-700 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-blue-600" />
                          <span>Contact Information</span>
                        </h5>
                        {viewJobModal.contactNumber && (
                          <div className="flex justify-between items-center">
                            <span className="text-slate-500">Call Phone:</span>
                            <a href={`tel:${viewJobModal.contactNumber}`} className="font-bold text-blue-600 hover:underline">
                              {viewJobModal.contactNumber}
                            </a>
                          </div>
                        )}
                        {viewJobModal.whatsappNumber && (
                          <div className="flex justify-between items-center">
                            <span className="text-slate-500">WhatsApp:</span>
                            <a href={`https://wa.me/91${viewJobModal.whatsappNumber}`} target="_blank" rel="noreferrer" className="font-bold text-emerald-600 hover:underline">
                              +91 {viewJobModal.whatsappNumber}
                            </a>
                          </div>
                        )}
                      </div>
                    )}

                    {viewJobModal.applyLink && (
                      <a
                        href={viewJobModal.applyLink}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Open Official Apply Link</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
};
