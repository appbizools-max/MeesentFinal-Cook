import React, { useState, useEffect, useMemo } from 'react';
import { Layout } from '../components/layout/Layout';
import { collection, query, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { 
  Users, 
  Plus, 
  Trash2, 
  Mail, 
  Phone, 
  Search, 
  X, 
  Eye, 
  EyeOff, 
  Loader2,
  UserCheck,
  AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';

const ROLES = ['All', 'Employee', 'Manager', 'Support Staff', 'Accountant'];

export const Employees = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permissionError, setPermissionError] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [formData, setFormData] = useState({ 
    name: '', 
    email: '', 
    phone: '', 
    password: '', 
    role: 'Employee' 
  });

  useEffect(() => {
    const q = query(collection(db, 'employees'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setEmployees(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setPermissionError(false);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching employees:', error);
        if (error?.code === 'permission-denied') {
          setPermissionError(true);
        } else {
          toast.error('Failed to load employees');
        }
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.password.trim()) {
      toast.error('Please fill in all required fields');
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, 'employees'), {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        password: formData.password,
        role: formData.role,
        createdAt: serverTimestamp()
      });
      toast.success('Employee account created successfully');
      setShowAddModal(false);
      setFormData({ name: '', email: '', phone: '', password: '', role: 'Employee' });
      setShowPassword(false);
    } catch (error) {
      console.error('Add employee error:', error);
      toast.error('Failed to add employee');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete employee "${name || 'this member'}"?`)) {
      try {
        await deleteDoc(doc(db, 'employees', id));
        toast.success('Employee removed');
      } catch (error) {
        console.error('Delete error:', error);
        toast.error('Failed to remove employee');
      }
    }
  };

  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      const matchesRole = selectedRole === 'All' || emp.role === selectedRole;
      const queryLower = searchQuery.toLowerCase();
      const matchesSearch = 
        !searchQuery.trim() ||
        (emp.name || '').toLowerCase().includes(queryLower) ||
        (emp.email || '').toLowerCase().includes(queryLower) ||
        (emp.phone || '').toLowerCase().includes(queryLower);
      return matchesRole && matchesSearch;
    });
  }, [employees, selectedRole, searchQuery]);

  const getRoleBadge = (role) => {
    switch (role) {
      case 'Manager':
        return 'bg-purple-50 text-purple-700 border-purple-200/70';
      case 'Accountant':
        return 'bg-amber-50 text-amber-700 border-amber-200/70';
      case 'Support Staff':
        return 'bg-teal-50 text-teal-700 border-teal-200/70';
      default:
        return 'bg-blue-50 text-blue-700 border-blue-200/70';
    }
  };

  return (
    <Layout title="Employee Management">
      <div className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Employee & Staff Management
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Staff Access Active
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Create and manage internal staff credentials, assigned department roles, and dashboard permissions.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFormData({ name: '', email: '', phone: '', password: '', role: 'Employee' });
                  setShowAddModal(true);
                }}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Employee</span>
              </button>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Staff</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{employees.length} Accounts</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Managers</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">
                {employees.filter(e => e.role === 'Manager').length}
              </p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Standard Staff</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">
                {employees.filter(e => e.role === 'Employee' || !e.role).length}
              </p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Filtered View</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{filteredEmployees.length} Shown</p>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          {/* Role Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60 w-fit max-w-full">
            {ROLES.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`px-3.5 py-1.5 rounded-xl font-semibold text-xs whitespace-nowrap transition-all cursor-pointer ${
                  selectedRole === role
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {role === 'All' ? 'All Roles' : role}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone..."
              className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Permission Denied Alert Banner */}
        {permissionError && (
          <div className="bg-amber-50 border border-amber-200/90 rounded-2xl p-5 flex items-start gap-3.5 text-amber-900 shadow-sm">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-sm text-amber-900">Firestore Permission Rule Missing for Employees</p>
              <p className="text-amber-800 leading-relaxed">
                Firebase Cloud Firestore rejected access because no security rule exists for the <code className="bg-amber-100/80 px-1.5 py-0.5 rounded text-amber-900 font-mono font-medium">employees</code> collection.
              </p>
              <div className="pt-1.5">
                <p className="font-medium text-amber-900 mb-1">How to fix in Firebase Console:</p>
                <ol className="list-decimal list-inside space-y-1 text-amber-800">
                  <li>Go to <a href="https://console.firebase.google.com/" target="_blank" rel="noreferrer" className="underline font-semibold hover:text-amber-950">Firebase Console</a> &gt; Select Project <span className="font-mono font-semibold">meesent-543b7</span> &gt; <strong>Firestore Database</strong> &gt; <strong>Rules</strong> tab</li>
                  <li>Add this rule block inside <code className="font-mono bg-white/70 px-1 py-0.5 rounded border border-amber-200">match /databases/{'{database}'}/documents {'{ ... }'}</code>:</li>
                </ol>
                <pre className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto">
{`// Employees Management & Login
match /employees/{employeeId} {
  allow read, write: if true;
}`}
                </pre>
                <p className="mt-2 text-amber-700">3. Click <strong>Publish</strong>. Once published, reload this page and the employees will appear immediately.</p>
              </div>
            </div>
          </div>
        )}

        {/* Employees Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200/70">
                  <th className="px-6 py-4 w-[35%] min-w-[240px]">Employee</th>
                  <th className="px-6 py-4 w-[30%] min-w-[220px]">Contact Details</th>
                  <th className="px-6 py-4 w-[20%] min-w-[150px]">Assigned Role</th>
                  <th className="px-6 py-4 text-right w-[15%] min-w-[120px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                        <span>Loading employee directory...</span>
                      </div>
                    </td>
                  </tr>
                ) : permissionError ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-14 text-center text-slate-400 font-medium">
                      <AlertTriangle className="w-9 h-9 text-amber-500 mx-auto mb-2" />
                      <p className="text-slate-800 font-semibold text-sm">Firestore Permission Required</p>
                      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                        Missing security rule for <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-700">/employees</code> in Cloud Firestore. Follow the instructions above to publish the rule in your Firebase Console.
                      </p>
                    </td>
                  </tr>
                ) : filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">No employees found</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {searchQuery || selectedRole !== 'All' 
                          ? 'Try adjusting your search or role filter.'
                          : 'Click "Add Employee" above to register your first staff account.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => {
                    const initials = (emp.name || 'E')
                      .split(' ')
                      .map(n => n[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2);

                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 text-sm leading-tight">
                                {emp.name}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                Staff ID: {emp.id.slice(0, 8)}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-medium">{emp.email}</span>
                            </div>
                            {emp.phone && (
                              <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{emp.phone}</span>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${getRoleBadge(emp.role)}`}>
                            {emp.role || 'Employee'}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(emp.id, emp.name)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Remove employee"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Employee Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Add New Employee</h2>
                  <p className="text-xs text-slate-500">Create staff credentials for platform access</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddEmployee} className="p-6 space-y-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. John Doe"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="john@example.com"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Login Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder="Enter temporary password"
                      className="w-full pl-3.5 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 9876543210"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Assigned Role <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                  >
                    <option value="Employee">Employee</option>
                    <option value="Manager">Manager</option>
                    <option value="Support Staff">Support Staff</option>
                    <option value="Accountant">Accountant</option>
                  </select>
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
                    disabled={saving}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" />
                        <span>Create Account</span>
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
