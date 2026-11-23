import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Layout } from '../components/layout/Layout';
import { collection, addDoc, getDocs, query, where, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../services/firebase';
import toast from 'react-hot-toast';
import { 
  Package, 
  Plus, 
  Trash2, 
  Briefcase, 
  Tag, 
  Search, 
  Layers, 
  RefreshCw
} from 'lucide-react';

// Product Categories (separate from service categories)
const PRODUCT_CATEGORIES = [
  { id: 'industrial_plant', name: 'Industrial Plant & Machinery' },
  { id: 'electronics', name: 'Electronics' },
  { id: 'construction_equipment', name: 'Construction Equipment' },
  { id: 'medical_equipment', name: 'Medical Equipment' },
  { id: 'agriculture_equipment', name: 'Agriculture Equipment' },
  { id: 'automotive_parts', name: 'Automotive Parts' },
  { id: 'chemicals', name: 'Chemicals' },
  { id: 'packaging_materials', name: 'Packaging Materials' },
  { id: 'safety_equipment', name: 'Safety Equipment' },
  { id: 'tools_hardware', name: 'Tools & Hardware' },
];

const PRODUCT_SUB_CATEGORIES = {
  industrial_plant: ['Boilers', 'Turbines', 'Generators', 'Compressors', 'Pumps', 'Motors', 'Transformers', 'Furnaces', 'Conveyors', 'Cranes', 'Material Handling', 'Process Equipment'],
  electronics: ['Computers', 'Laptops', 'Mobile Phones', 'Tablets', 'Televisions', 'Cameras', 'Audio Systems', 'Home Appliances', 'Office Equipment', 'Networking', 'Components'],
  construction_equipment: ['Excavators', 'Bulldozers', 'Cranes', 'Loaders', 'Mixers', 'Compactors', 'Concrete Pumps', 'Scaffolding', 'Power Tools', 'Hand Tools'],
  medical_equipment: ['Diagnostic Equipment', 'Surgical Instruments', 'Patient Monitoring', 'Imaging Systems', 'Lab Equipment', 'Hospital Furniture', 'Dental Equipment', 'Orthopedic', 'Consumables'],
  agriculture_equipment: ['Tractors', 'Harvesters', 'Plows', 'Seeders', 'Irrigation Systems', 'Sprayers', 'Crop Processing', 'Livestock Equipment', 'Greenhouse', 'Storage'],
  automotive_parts: ['Engine Parts', 'Transmission', 'Brakes', 'Suspension', 'Electrical', 'Body Parts', 'Accessories', 'Tires', 'Filters', 'Fluids'],
  chemicals: ['Industrial Chemicals', 'Solvents', 'Acids', 'Alkalis', 'Polymers', 'Resins', 'Adhesives', 'Coatings', 'Specialty Chemicals', 'Raw Materials'],
  packaging_materials: ['Boxes', 'Containers', 'Bottles', 'Bags', 'Labels', 'Wrapping', 'Pallets', 'Strapping', 'Foam', 'Cushioning'],
  safety_equipment: ['Protective Clothing', 'Safety Helmets', 'Gloves', 'Eye Protection', 'Footwear', 'Respirators', 'Fall Protection', 'Fire Safety', 'First Aid', 'Signage'],
  tools_hardware: ['Hand Tools', 'Power Tools', 'Measuring Tools', 'Cutting Tools', 'Fasteners', 'Hardware', 'Electrical Tools', 'Plumbing Tools', 'Welding Equipment', 'Storage'],
};

// Service Categories from the mobile app
const CATEGORIES = [
  { id: 'daily_needs', name: 'Daily Needs' },
  { id: 'food', name: 'Food' },
  { id: 'automobile', name: 'Automobile' },
  { id: 'baby_care', name: 'Baby Care' },
  { id: 'banquets', name: 'Banquets & Venues' },
  { id: 'beauty', name: 'Beauty & Personal Care' },
  { id: 'bills', name: 'Bills & Recharge' },
  { id: 'borewell', name: 'Borewell Services' },
  { id: 'bulk_comm', name: 'Bulk Communication Services' },
  { id: 'cake_shops', name: 'Cake Shops' },
  { id: 'caterers', name: 'Caterers' },
  { id: 'contractors', name: 'Contractors' },
  { id: 'consultants', name: 'Consultants' },
  { id: 'decorators', name: 'Decorators' },
  { id: 'doctors', name: 'Doctors & Medical' },
  { id: 'event_organizers', name: 'Event Organizers' },
  { id: 'florists', name: 'Florists' },
  { id: 'housekeeping', name: 'Housekeeping' },
  { id: 'interior_designers', name: 'Interior Designers' },
  { id: 'internet_digital', name: 'Internet & Digital' },
  { id: 'language_classes', name: 'Language Classes' },
  { id: 'modular_kitchen', name: 'Modular Kitchen' },
  { id: 'packers_movers', name: 'Packers & Movers' },
  { id: 'party_services', name: 'Party Services' },
  { id: 'pest_control', name: 'Pest Control' },
  { id: 'pet_care', name: 'Pet & Pet Care' },
  { id: 'real_estate', name: 'Real Estate' },
  { id: 'rent_hire', name: 'Rent & Hire' },
  { id: 'repairs_services', name: 'Repairs & Services' },
  { id: 'security_cctv', name: 'Security & CCTV' },
  { id: 'training_institutes', name: 'Training Institutes' },
];

const SUB_CATEGORIES = {
  daily_needs: ['Movies', 'Grocery', 'Fruits', 'Vegetables', 'Milk & Dairy', 'Medicines', 'Electricians', 'Plumbers', 'AC Repair', 'Stationery', 'Milkman', 'Paperwala', 'Gardener', 'Home Cleaning', 'Pest Control', 'Carpenter', 'Painter', 'Electronics Repair', 'Gas Agency', 'Water Supply', 'Laundry', 'Security Guard', 'Pooja Needs'],
  food: ['Restaurants', 'Breakfast', 'Lunch', 'Dinner', 'Biryani & Pulao', 'Pizza & Burger', 'Rolls & Sandwiches', 'Chinese', 'South Indian', 'North Indian', 'Sweets & Desserts', 'Bakery', 'Street Food', 'Juices & Shakes', 'Cafe & Coffee', 'Home Delivery', 'Takeaway', 'Catering Services'],
  automobile: ['New Cars', 'Used Cars', 'Sell Cars', 'New Two-Wheelers', 'Used Two-Wheelers', 'Sell Two-Wheelers', 'Car Repairs', 'Bike Repairs', 'Auto Accessories', 'Vehicle Insurance', 'Car Rentals'],
  baby_care: ['Babysitters', 'Baby Bedding', 'Baby Clothes', 'Baby Creams', 'Diapers', 'Baby Footwear', 'Grooming', 'Safety Products', 'Toys', 'Baby Health'],
  banquets: ['All Banquet Halls', '5-Star Banquet Halls', 'AC Banquet Halls', 'Non-AC Banquet Halls', 'Lawn for Events', 'Rooftop Banquet Halls', 'Wedding Venues', 'Party Halls'],
  beauty: ['Beauty Parlours', 'Beauty Services', 'Bridal Makeup', 'Bridegroom Makeup', 'Salons', 'Spas', 'Skin Care Clinics', 'Hair Care Services'],
  bills: ['Mobile Recharge', 'Electricity Bill', 'Gas Bill', 'DTH Recharge', 'Broadband Recharge', 'Water Bill'],
  borewell: ['Borewell Contractors', 'Borewell Cleaning', 'Borewell Scanning', 'Borewell Drilling'],
  bulk_comm: ['Bulk SMS', 'Bulk Email', 'IVR Services', 'VOIP Services', 'Call Centre Solutions'],
  cake_shops: ['Cake Shops', 'Cake Delivery', 'Wedding Cakes', 'Customised Cakes', 'Photo Cakes', 'Bakery'],
  caterers: ['All Caterers', 'Birthday Party Caterers', 'Housewarming Caterers', 'Wedding Caterers', 'Corporate Caterers'],
  contractors: ['Civil Contractors', 'Carpentry Contractors', 'Electrical Contractors', 'Flooring Contractors', 'Furniture Contractors', 'Plumbing Contractors', 'Builders', 'Aluminium Partition Contractors', 'Sliding Window Contractors', 'Roofing Contractors', 'Waterproofing Contractors', 'Gypsum False Ceiling Contractors', 'POP Contractors', 'PVC False Ceiling Contractors', 'Painting Contractors (Residential)', 'Painting Contractors (Commercial)', 'Painting Contractors (Interior)'],
  consultants: ['Lawyers', 'Chartered Accountants', 'Auditors', 'Income Tax Consultants', 'GST Consultants', 'Valuers', 'Business Consultants'],
  decorators: ['Mandap Decorators', 'Wedding Decorators', 'Flower Decorators', 'Party Decorators', 'Birthday Decorators', 'Balloon Decorators', 'Stage Decorators', 'Lighting Decorators', 'Hall Decorators', 'Pandal Decorators', 'Exhibition Decorators'],
  doctors: ['Ayurvedic Doctors', 'Orthopaedic Doctors', 'Cardiologists', 'Chest Specialists', 'Child Specialists', 'Dentists', 'Dermatologists', 'Diabetologists', 'ENT Specialists', 'Eye Specialists', 'Gastroenterologists', 'General Physicians', 'Gynaecologists', 'Homeopathic Doctors', 'Neurologists', 'Neurosurgeons', 'Oncologists', 'Ophthalmologists', 'Paediatricians', 'Physiotherapists', 'Psychiatrists', 'Psychologists', 'Skin & Hair Specialists', 'Urologists', 'Emergency Doctors', 'Diagnostic Centres', 'Surgeons'],
  event_organizers: ['Private Party Organizers', 'Seminar Organizers', 'Stage Show Organizers', 'Trade Fair Organizers', 'Wedding Organizers', 'Corporate Event Organizers'],
  florists: ['Florists', 'Flower Shops', 'Home Delivery Florists', '24-Hour Florists', 'Wedding Florists', 'Chocolate Bouquet Florists'],
  housekeeping: ['Cooks', 'Maids', 'Drivers', 'Gardeners', 'Laundry Services', 'Cleaning Services', 'Security Staff'],
  interior_designers: ['Architects', 'Residential Interior Designers', 'Commercial Interior Designers', 'Interior Decorators', 'Modular Kitchen Designers', 'Interior Architects', 'Furnishing Contractors'],
  internet_digital: ['Internet Service Providers', 'Web Designers', 'Cyber Cafes', 'WiFi Providers', 'Digital Marketing Services'],
  language_classes: ['Chinese', 'English', 'French', 'German', 'Hindi', 'Japanese', 'Spanish', 'IELTS / TOEFL Coaching'],
  modular_kitchen: ['Chimneys', 'Cabinets', 'Gas Stoves', 'Built-in Hobs', 'Shutters', 'U-Shaped Kitchens', 'Complete Modular Kitchens'],
  packers_movers: ['Local', 'National', 'International', 'Automobile Movers', 'Commercial Movers', 'Transporters'],
  party_services: ['DJ on Hire', 'Event Organisers', 'Photographers', 'Party Organisers for Children', 'Playback Singers', 'Anchors / MCs'],
  pest_control: ['Residential Pest Control', 'Commercial Pest Control', 'Termite Control', 'Rodent Control'],
  pet_care: ['Pet Accessories', 'Pet Food', 'Pet Shops', 'Veterinary Doctors', 'Grooming Services'],
  real_estate: ['Buy Property', 'Rent Property', 'Sell Property', 'Post Free Property Ads', 'Commercial Property'],
  rent_hire: ['Car on Rent', 'Costumes on Rent', 'Mini Bus on Rent', 'AC on Rent', 'Furniture on Rent', 'Generator on Rent'],
  repairs_services: ['AC Repair', 'Car Repair', 'Computer Repair', 'Laptop Repair', 'Mobile Repair', 'Motorcycle Repair', 'Refrigerator Repair', 'TV Repair', 'Washing Machine Repair', 'Water Purifier Repair'],
  security_cctv: ['Bodyguards', 'CCTV Cameras', 'Detectives', 'Locks', 'Security Services', 'Walkie Talkies', 'Access Control Systems'],
  training_institutes: ['Basic Computing', 'Computer Hardware', 'Networking', 'Database Training', 'Engineering Design', 'Mobile Development', 'Multimedia & Design', 'Software Development', 'Spoken English'],
};

export const Brand = () => {
  const [activeTab, setActiveTab] = useState('service');
  const [category, setCategory] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [brandName, setBrandName] = useState('');
  const [productName, setProductName] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const currentCategories = activeTab === 'product' ? PRODUCT_CATEGORIES : CATEGORIES;
  const currentSubCategories = activeTab === 'product' ? PRODUCT_SUB_CATEGORIES : SUB_CATEGORIES;

  const fetchBrands = useCallback(async () => {
    setFetching(true);
    try {
      const q = query(collection(db, 'brands'), where('type', '==', activeTab));
      const snapshot = await getDocs(q);
      const brandsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setBrands(brandsData);
    } catch (error) {
      console.error('Failed to fetch brands:', error);
      toast.error('Failed to load brands');
    } finally {
      setFetching(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchBrands();
  }, [fetchBrands]);

  const handleCategoryChange = (e) => {
    setCategory(e.target.value);
    setSubCategory('');
  };

  const handleAddBrand = async (e) => {
    e.preventDefault();
    if (!category || !subCategory || !brandName.trim()) {
      toast.error('Please fill all required fields');
      return;
    }

    if (activeTab === 'product' && !productName.trim()) {
      toast.error('Please enter product name');
      return;
    }

    setLoading(true);
    try {
      const categoryName = currentCategories.find((c) => c.id === category)?.name || category;
      const brandData = {
        category,
        categoryName,
        subCategory,
        brandName: brandName.trim(),
        type: activeTab,
        createdAt: new Date().toISOString(),
      };

      if (activeTab === 'product') {
        brandData.productName = productName.trim();
        brandData.productDescription = productDescription.trim();
        brandData.productPrice = productPrice.trim();
      }

      await addDoc(collection(db, 'brands'), brandData);
      toast.success(`${activeTab === 'product' ? 'Product' : 'Brand'} registered successfully`);
      setBrandName('');
      setProductName('');
      setProductDescription('');
      setProductPrice('');
      setCategory('');
      setSubCategory('');
      fetchBrands();
    } catch (error) {
      toast.error('Failed to add brand');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBrand = async (id, name) => {
    if (!window.confirm(`Are you sure you want to remove "${name || 'this item'}"?`)) return;
    try {
      await deleteDoc(doc(db, 'brands', id));
      toast.success('Removed successfully');
      setBrands((prev) => prev.filter((b) => b.id !== id));
    } catch (error) {
      console.error(error);
      toast.error('Failed to delete brand');
    }
  };

  const filteredBrands = useMemo(() => {
    if (!searchQuery.trim()) return brands;
    const queryLower = searchQuery.toLowerCase();
    return brands.filter((b) => {
      const bName = (b.brandName || '').toLowerCase();
      const cName = (b.categoryName || '').toLowerCase();
      const sName = (b.subCategory || '').toLowerCase();
      const pName = (b.productName || '').toLowerCase();
      return (
        bName.includes(queryLower) ||
        cName.includes(queryLower) ||
        sName.includes(queryLower) ||
        pName.includes(queryLower)
      );
    });
  }, [brands, searchQuery]);

  return (
    <Layout title="Brand Management">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Professional Header */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Brand & Product Directory
                </h1>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Active Directory
                </div>
              </div>
              <p className="text-sm text-slate-500">
                Organize authorized brands and manufacturing lines for services and retail products.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button 
                type="button"
                onClick={fetchBrands}
                disabled={fetching}
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 text-slate-500 ${fetching ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Current Directory</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{brands.length} Total</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Active Mode</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5 capitalize">{activeTab} Brands</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Category Options</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{currentCategories.length} Categories</p>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Filtered View</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{filteredBrands.length} Listed</p>
            </div>
          </div>
        </div>

        {/* Professional Segmented Tab Switcher */}
        <div className="flex items-center gap-2 bg-slate-100/80 p-1.5 rounded-2xl w-fit border border-slate-200/60">
          <button
            type="button"
            onClick={() => {
              setActiveTab('service');
              setCategory('');
              setSubCategory('');
            }}
            className={`px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'service'
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className={`w-4 h-4 ${activeTab === 'service' ? 'text-blue-600' : 'text-slate-400'}`} />
            <span>Service Brands</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('product');
              setCategory('');
              setSubCategory('');
            }}
            className={`px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'product'
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className={`w-4 h-4 ${activeTab === 'product' ? 'text-blue-600' : 'text-slate-400'}`} />
            <span>Product Catalog</span>
          </button>
        </div>

        {/* Add Brand Form Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-7">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Register New {activeTab === 'product' ? 'Product & Brand' : 'Service Brand'}
              </h2>
              <p className="text-xs text-slate-500">
                Map a brand name to a specific category and sub-category for users to browse.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddBrand} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={category}
                  onChange={handleCategoryChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                >
                  <option value="">Select Category</option>
                  {currentCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Sub Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  required
                  disabled={!category}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
                >
                  <option value="">{category ? 'Select Sub Category' : 'Choose a category first'}</option>
                  {category && currentSubCategories[category]?.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Brand Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  required
                  placeholder="e.g. Samsung, Voltas, Urban Company"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                />
              </div>
            </div>

            {activeTab === 'product' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-100">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Product Model / Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    required
                    placeholder="e.g. Galaxy S24 Ultra, Heavy Duty Pump"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Indicative Price
                  </label>
                  <div className="relative group w-full">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                      <span className="text-sm font-semibold">₹</span>
                    </div>
                    <input
                      type="text"
                      value={productPrice}
                      onChange={(e) => setProductPrice(e.target.value)}
                      placeholder="e.g. 1,29,999 or Price on Request"
                      className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Brief Product Description
                  </label>
                  <input
                    type="text"
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    placeholder="Short specs or key highlights"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>{loading ? 'Adding entry...' : `Register ${activeTab === 'product' ? 'Product' : 'Brand'}`}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Directory Listing Section */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {activeTab === 'service' ? 'Service Brands Directory' : 'Product Catalog Directory'}
                </h2>
                <p className="text-xs text-slate-500">
                  {filteredBrands.length} of {brands.length} entries matching current filter
                </p>
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search brand, category..."
                className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-xs font-medium focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition-all"
              />
            </div>
          </div>

          {fetching ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
              <p className="text-sm font-medium">Loading catalog...</p>
            </div>
          ) : filteredBrands.length === 0 ? (
            <div className="py-16 text-center border-2 border-dashed border-slate-100 rounded-2xl">
              <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-base font-semibold text-slate-700">No entries found</p>
              <p className="text-xs text-slate-400 mt-1">
                {searchQuery ? 'Try clearing your search query.' : 'Use the form above to add your first entry.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBrands.map((brand) => {
                const categoryDisplayName = 
                  brand.categoryName || 
                  (brand.type === 'product' 
                    ? PRODUCT_CATEGORIES.find((c) => c.id === brand.category)?.name 
                    : CATEGORIES.find((c) => c.id === brand.category)?.name) ||
                  brand.category;

                return (
                  <div
                    key={brand.id}
                    className="p-5 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-sm transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 flex items-center justify-center shrink-0">
                            <Tag className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900 text-sm leading-tight">
                              {brand.brandName}
                            </h3>
                            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                              {brand.type === 'product' ? 'Product Brand' : 'Service Brand'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteBrand(brand.id, brand.brandName)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/60">
                          {categoryDisplayName}
                        </span>
                        <span className="text-slate-300 text-xs">/</span>
                        <span className="text-[11px] font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/40">
                          {brand.subCategory}
                        </span>
                      </div>

                      {brand.type === 'product' && (brand.productName || brand.productPrice) && (
                        <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                          {brand.productName && (
                            <p className="text-xs font-semibold text-slate-800">
                              {brand.productName}
                            </p>
                          )}
                          {brand.productPrice && (
                            <p className="text-xs font-bold text-emerald-700">
                              {brand.productPrice.startsWith('₹') ? brand.productPrice : `₹${brand.productPrice}`}
                            </p>
                          )}
                          {brand.productDescription && (
                            <p className="text-[11px] text-slate-500 line-clamp-2">
                              {brand.productDescription}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>
    </Layout>
  );
};
