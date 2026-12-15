import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Dimensions,
  StyleSheet,
  Image,
  ActivityIndicator,
  FlatList,
  Linking,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ALL_PRODUCTS, subscribeProducts } from '../../data/products';
import { LinearGradient } from 'expo-linear-gradient';
import { collection, query, where, getDocs, doc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../../services/firebase';
import leadService from '../../services/lead.service';

const { width } = Dimensions.get('window');
const PRIMARY_COLOR = '#2563EB';

export default function ProductsScreen({ route, navigation }: any) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [activeTabId, setActiveTabId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubGroup, setSelectedSubGroup] = useState<{ categoryName: string; subCategory: string; items: string[] } | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  // Vendor listing state
  const [vendors, setVendors] = useState<any[]>([]);
  const [filteredVendors, setFilteredVendors] = useState<any[]>([]);
  const [loadingVendors, setLoadingVendors] = useState(true);

  // Mart banners state
  const [martBanners, setMartBanners] = useState<any[]>([]);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [productsList, setProductsList] = useState<any[]>(() => [...ALL_PRODUCTS]);

  useEffect(() => {
    return subscribeProducts(setProductsList);
  }, []);

  // Hierarchy search recommendations (Layer 3 Items, Layer 2 Folders, Layer 1 Categories)
  const recommendations = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const recs: {
      type: 'item' | 'subcategory' | 'category';
      title: string;
      subtitle: string;
      category: string;
      subCategory: string;
      icon: any;
      id?: string;
    }[] = [];

    // 1. Check Layer 3 items in ALL_PRODUCTS
    ALL_PRODUCTS.forEach((prod: any) => {
      const subItems = prod.subItems || {};
      Object.keys(subItems).forEach(sub => {
        const items: string[] = subItems[sub] || [];
        items.forEach(item => {
          if (item.toLowerCase().includes(q)) {
            recs.push({
              type: 'item',
              title: item,
              subtitle: `Micro-Category in ${sub} • ${prod.name}`,
              category: prod.name,
              subCategory: item,
              icon: 'pricetag',
            });
          }
        });
      });
    });

    // 2. Check Layer 2 sub-categories
    ALL_PRODUCTS.forEach((prod: any) => {
      (prod.subCategories || []).forEach((sub: string) => {
        if (sub.toLowerCase().includes(q)) {
          const itemCount = (prod.subItems && prod.subItems[sub]) ? prod.subItems[sub].length : 0;
          recs.push({
            type: 'subcategory',
            title: sub,
            subtitle: `Folder in ${prod.name}${itemCount > 0 ? ` (${itemCount} items)` : ''}`,
            category: prod.name,
            subCategory: sub,
            icon: 'folder',
          });
        }
      });
    });

    // 3. Check Layer 1 categories
    ALL_PRODUCTS.forEach((prod: any) => {
      if (prod.name.toLowerCase().includes(q)) {
        recs.push({
          type: 'category',
          title: prod.name,
          subtitle: `Main Category (${prod.subCategories?.length || 0} sub-categories)`,
          category: prod.name,
          subCategory: '',
          icon: 'grid',
          id: prod.id,
        });
      }
    });

    return recs.slice(0, 6);
  }, [searchQuery]);

  useEffect(() => {
    const q = query(collection(db, 'banners'));
    const unsubscribeBanners = onSnapshot(q, (snapshot) => {
      const allList = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter((b: any) => b.isActive !== false);

      const martList = allList.filter((b: any) => {
        const t = String(b.type || '').toLowerCase();
        return t === 'productmart' || t === 'mart' || t.includes('productmart') || t.includes('mart');
      });
      setMartBanners(martList);
    }, (err) => {
      console.warn("Mart banners snapshot listener warning:", err?.message);
    });

    return () => unsubscribeBanners();
  }, []);

  useEffect(() => {
    try {
      const catParam = route?.params?.category ? String(route.params.category) : '';
      const catParamLower = catParam ? catParam.toLowerCase() : '';
      if (catParamLower && catParamLower !== 'all') {
        const found = ALL_PRODUCTS.find(p => {
          const pId = p?.id ? String(p.id) : '';
          const pName = p?.name ? String(p.name) : '';
          const pNameLower = pName ? pName.toLowerCase() : '';
          return pId === catParam ||
            pNameLower === catParamLower ||
            (pNameLower && pNameLower.includes(catParamLower)) ||
            (catParamLower && catParamLower.includes(pNameLower));
        });
        if (found) {
          setActiveTabId(found.id);
        }
      }
    } catch (error) {
      console.error('Error in ProductsScreen useEffect:', error);
    }
  }, [route?.params?.category]);

  // Fetch manufacturer vendors directly from Firestore (fast, no GPS needed)
  useEffect(() => {
    fetchManufacturerVendors();
  }, []);

  const fetchManufacturerVendors = async () => {
    setLoadingVendors(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'vendors'), where('type', '==', 'product'))
      );
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // Filter only approved/active
      const active = all.filter(v => {
        const isApprovedOrActive = v.status === 'approved' || v.status === 'active' || !v.status;
        const isExpired = v.planExpiry && new Date(v.planExpiry) < new Date();
        return isApprovedOrActive && !isExpired;
      });

      // Same priority algorithm as services listing (geofire.ts getTier)
      const getTier = (biz: any) => {
        const now = new Date();
        const hasExpiry = biz.planExpiry
          ? (biz.planExpiry.toDate ? biz.planExpiry.toDate() : new Date(biz.planExpiry))
          : null;
        const isPlanActive = hasExpiry && hasExpiry > now;
        if (biz.planId === 'big' && isPlanActive) return 4;   // Premium plan
        if (biz.planId === 'small' && isPlanActive) return 3;  // Smart plan
        if (biz.plan === 'growth' || biz.isBoosted === true) return 2.5; // Boosted
        if (biz.planId === 'maintenance' && isPlanActive) return 2; // Profile Maintenance Plan
        return 1; // Free
      };

      const sorted = active.sort((a, b) => getTier(b) - getTier(a));

      setVendors(sorted);
      setFilteredVendors(sorted);
    } catch (error) {
      console.error('Error fetching manufacturer vendors:', error);
    } finally {
      setLoadingVendors(false);
    }
  };

  // Filter vendors by search query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredVendors(vendors);
      return;
    }
    const q = searchQuery.toLowerCase();
    setFilteredVendors(
      vendors.filter(v =>
        (v.businessName && v.businessName.toLowerCase().includes(q)) ||
        (v.description && v.description.toLowerCase().includes(q)) ||
        (v.category && v.category.toLowerCase().includes(q)) ||
        (v.subCategory && v.subCategory.toLowerCase().includes(q)) ||
        (v.location && v.location.toLowerCase().includes(q))
      )
    );
  }, [searchQuery, vendors]);

  const getSubKey = (sub: string) => {
    try {
      const safeSub = sub ? String(sub) : '';
      return safeSub.toLowerCase()
        .replace(/ & /g, '_')
        .replace(/ \/ /g, '_')
        .replace(/ /g, '_')
        .replace(/-/g, '_')
        .replace(/[^a-z0-9_]/g, '');
    } catch (error) {
      return 'unknown';
    }
  };

  const renderSubCategory = (sub: string, categoryName: string, product?: any) => {
    try {
      const subKey = getSubKey(sub);
      const translatedSub = t(`subcategories.${subKey}`);
      const displaySub = translatedSub === `subcategories.${subKey}` ? sub : translatedSub;
      const microItems: string[] = product?.subItems && Array.isArray(product.subItems[sub]) ? product.subItems[sub] : [];

      return (
        <TouchableOpacity
          key={`${categoryName}-${sub}`}
          style={styles.pill}
          onPress={() => {
            if (microItems.length > 0) {
              setSelectedSubGroup({ categoryName, subCategory: sub, items: microItems });
              scrollRef.current?.scrollTo({ y: 0, animated: true });
            } else {
              navigation.navigate('BusinessList', { category: categoryName, subCategory: sub });
            }
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.pillText} numberOfLines={2}>
            {displaySub}
          </Text>
        </TouchableOpacity>
      );
    } catch (error) {
      return (
        <TouchableOpacity key={`${categoryName}-${sub}`} style={styles.pill}
          onPress={() => navigation.navigate('BusinessList', { category: categoryName, subCategory: sub })}>
          <Text style={styles.pillText} numberOfLines={2}>{sub}</Text>
        </TouchableOpacity>
      );
    }
  };

  const renderVendorCard = ({ item }: { item: any }) => {
    const now = new Date();
    const isPremiumActive = item.planId === 'big' && item.planExpiry && new Date(item.planExpiry) > now;
    return (
      <TouchableOpacity
        style={styles.vendorCard}
        onPress={() => navigation.navigate('ServiceDetail', { service: item })}
        activeOpacity={0.93}
      >
        {(() => {
          const realImg = (item.image && typeof item.image === 'string' && item.image.trim() !== '' && !item.image.includes('picsum.photos'))
            ? item.image
            : (item.businessImage && typeof item.businessImage === 'string' && item.businessImage.trim() !== '' && !item.businessImage.includes('picsum.photos'))
              ? item.businessImage
              : (Array.isArray(item.images) && item.images.length > 0 && item.images[0] && typeof item.images[0] === 'string' && item.images[0].trim() !== '' && !item.images[0].includes('picsum.photos'))
                ? item.images[0]
                : null;

          if (realImg) {
            return (
              <Image
                source={{ uri: realImg }}
                style={styles.vendorImage}
                resizeMode="cover"
              />
            );
          }

          return (
            <View style={[styles.vendorImage, { backgroundColor: '#ffffff', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0', padding: 6 }]}>
              <Text style={{ fontSize: 13, fontWeight: '900', color: '#3b82f6', letterSpacing: -0.3, textAlign: 'center' }}>
                Business
              </Text>
            </View>
          );
        })()}
        <View style={styles.vendorInfo}>
          <View style={styles.vendorBadgeRow}>
            <View style={styles.mBadge}>
              <Ionicons name="cube-outline" size={10} color="#1e40af" style={{ marginRight: 3 }} />
              <Text style={styles.mBadgeText}>Manufacturer</Text>
            </View>
            {isPremiumActive && (
              <View style={styles.trustedBadge}>
                <Ionicons name="shield-checkmark" size={10} color="#1e40af" style={{ marginRight: 2 }} />
                <Text style={styles.trustedBadgeText}>Trusted</Text>
              </View>
            )}
            {(item.tookVerification || item.isVerified || item.verifyMark || item.verificationStatus === 'verified') && (
              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark-circle" size={10} color="#15803d" style={{ marginRight: 2 }} />
                <Text style={styles.verifiedBadgeText}>Verified</Text>
              </View>
            )}
          </View>
          <Text style={styles.vendorName} numberOfLines={1}>{item.businessName}</Text>
          {item.subCategory ? (
            <Text style={styles.vendorSub} numberOfLines={1}>{item.subCategory}</Text>
          ) : null}
          <View style={styles.vendorMeta}>
            <Ionicons name="location-outline" size={12} color="#64748b" />
            <Text style={styles.vendorLocation} numberOfLines={1}>{item.location || item.city || 'Local Area'}</Text>
          </View>
        </View>
        <View style={styles.vendorActions}>
          <TouchableOpacity
            style={styles.vendorCallBtn}
            onPress={() => {
              const businessName = item.businessName || 'this business';
              Alert.alert(
                'Confirm Call',
                `Do you want to call ${businessName}?`,
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'OK',
                    onPress: () => {
                      leadService.recordCall(item);
                      Linking.openURL(`tel:${item.phone}`);
                    },
                  },
                ]
              );
            }}
          >
            <Ionicons name="call" size={16} color="white" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.vendorWaBtn}
            onPress={() => {
              const businessName = item.businessName || 'this business';
              Alert.alert(
                'Open WhatsApp',
                `Do you want to chat with ${businessName} on WhatsApp?`,
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'OK',
                    onPress: () => {
                      leadService.recordWhatsApp(item);
                      Linking.openURL(`whatsapp://send?phone=${item.phone}`);
                    },
                  },
                ]
              );
            }}
          >
            <Ionicons name="logo-whatsapp" size={16} color="white" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const showVendors = false;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.topContainer}>
        {/* Top Search Bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, marginTop: 10, marginBottom: 15 }}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 10 }}>
            <Ionicons name="chevron-back" size={28} color="#1e293b" />
          </TouchableOpacity>
          <View style={[styles.searchBar, { flex: 1, marginHorizontal: 0, marginTop: 0, marginBottom: 0 }]}>
            <Ionicons name="search" size={20} color="#94a3b8" />
            <TextInput
              placeholder="Search categories, subcategories..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>
        </View>

      </SafeAreaView>

      <View style={styles.splitContainer}>
        {/* Left Vertical Category Sidebar */}
        <View style={styles.leftSidebar}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: 8, paddingBottom: 80 + insets.bottom }}
          >
            {['all', ...productsList.map(p => p.id)].map((id) => {
              const product = productsList.find(p => p.id === id);
              const translatedTab = id === 'all'
                ? t('products.all_tab')
                : (product
                  ? (() => { const trans = t(`product_categories.${product.id}`); return trans.startsWith('product_categories.') ? product.name : trans; })()
                  : id);
              const isActive = activeTabId === id;
              return (
                <TouchableOpacity
                  key={id}
                  onPress={() => { setActiveTabId(id); setSelectedSubGroup(null); }}
                  style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
                  activeOpacity={0.8}
                >
                  {isActive && <View style={styles.sidebarActiveBar} />}
                  <View style={[styles.sidebarIconCircle, isActive && styles.sidebarIconCircleActive]}>
                    {id === 'all' ? (
                      <Ionicons name="grid" size={20} color={isActive ? PRIMARY_COLOR : '#64748b'} />
                    ) : (
                      <Ionicons name="cube-outline" size={20} color={isActive ? PRIMARY_COLOR : '#64748b'} />
                    )}
                  </View>
                  <Text style={[styles.sidebarLabel, isActive && styles.sidebarLabelActive]} numberOfLines={2}>
                    {translatedTab}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Right Content Area */}
        <View style={styles.rightContent}>

      {showVendors ? (
        /* --- Vendor Search Results & Smart Recommendations --- */
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 80 + insets.bottom }}
        >
          {/* Smart Hierarchy Recommendations */}
          {recommendations.length > 0 && (
            <View style={styles.recContainer}>
              <View style={styles.recHeaderRow}>
                <Ionicons name="sparkles" size={14} color={PRIMARY_COLOR} />
                <Text style={styles.recHeaderTitle}>Category & Item Recommendations</Text>
              </View>
              {recommendations.map((rec, idx) => (
                <TouchableOpacity
                  key={`${rec.type}-${rec.title}-${idx}`}
                  style={styles.recItem}
                  onPress={() => {
                    if (rec.type === 'category') {
                      setActiveTabId(rec.id || 'all');
                      setSearchQuery('');
                    } else {
                      navigation.navigate('BusinessList', {
                        category: rec.category,
                        subCategory: rec.subCategory,
                      });
                    }
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[
                    styles.recIconCircle,
                    rec.type === 'item' ? styles.recIconItem : rec.type === 'subcategory' ? styles.recIconSub : styles.recIconCat
                  ]}>
                    <Ionicons
                      name={rec.icon}
                      size={14}
                      color={rec.type === 'item' ? '#2563eb' : rec.type === 'subcategory' ? '#d97706' : '#7c3aed'}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.recItemTitle} numberOfLines={1}>{rec.title}</Text>
                    <Text style={styles.recItemSub} numberOfLines={1}>{rec.subtitle}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.resultsHeader}>
            <Text style={styles.resultsCount}>
              {loadingVendors ? 'Searching...' : `${filteredVendors.length} Manufacturer${filteredVendors.length !== 1 ? 's' : ''} found`}
            </Text>
          </View>
          {loadingVendors ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={PRIMARY_COLOR} />
              <Text style={styles.loadingText}>Finding manufacturers...</Text>
            </View>
          ) : filteredVendors.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="cube-outline" size={48} color="#cbd5e1" />
              <Text style={styles.emptyText}>No manufacturers found for "{searchQuery}"</Text>
            </View>
          ) : (
            <View style={{ padding: 15 }}>
              {filteredVendors.map((item) => (
                <View key={item.id} style={{ marginBottom: 12 }}>
                  {renderVendorCard({ item })}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        /* --- Category Pills View --- */
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ ...styles.contentPadding, paddingBottom: 20 + insets.bottom }}
        >
          {/* Bulk Sourcing Banner / Product Mart Banner Slider */}
          {martBanners.length > 0 ? (
            <View style={{ borderRadius: 24, overflow: 'hidden', height: 180, marginBottom: 30, position: 'relative', backgroundColor: '#0f172a' }}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                  const index = Math.round(e.nativeEvent.contentOffset.x / (width - 108));
                  setActiveBannerIndex(index);
                }}
                style={{ height: 180 }}
              >
                {martBanners.map((banner: any, index: number) => {
                  const bannerPhone = (banner.phoneNumber || banner.mobileNumber || banner.phone || '').toString().trim();
                  return (
                  <View key={banner.id || index} style={{ width: width - 108, height: 180, position: 'relative' }}>
                    <Image
                      source={{ uri: banner.imageUrl || banner.image || '' }}
                      style={{ width: '100%', height: '100%', borderRadius: 24 }}
                      resizeMode="cover"
                    />
                    {banner.title ? (
                      <View style={{ position: 'absolute', bottom: 12, left: 12, backgroundColor: '#2563eb', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, maxWidth: '85%' }}>
                        <Text style={{ color: 'white', fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
                          {banner.title}
                        </Text>
                      </View>
                    ) : null}
                    {bannerPhone ? (
                      <TouchableOpacity
                        style={{ position: 'absolute', bottom: 10, right: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, gap: 4, elevation: 4 }}
                        activeOpacity={0.85}
                        onPress={() => Linking.openURL(`tel:${bannerPhone}`)}
                      >
                        <Ionicons name="call" size={12} color="#ffffff" />
                        <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>Call</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  );
                })}
              </ScrollView>
              {martBanners.length > 1 && (
                <View style={{ position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' }}>
                  {martBanners.map((_, i) => (
                    <View
                      key={i}
                      style={[
                        { height: 6, borderRadius: 3 },
                        i === activeBannerIndex ? { width: 16, backgroundColor: 'white' } : { width: 6, backgroundColor: 'rgba(255,255,255,0.5)' },
                      ]}
                    />
                  ))}
                </View>
              )}
            </View>
          ) : (
            <LinearGradient
              colors={['#1e293b', '#0f172a']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.eliteBanner}
            >
              <View style={styles.bannerContent}>
                <View style={styles.badgeWrap}>
                  <Ionicons name="pricetag" size={12} color="#f59e0b" />
                  <Text style={styles.badgeText}>{t('products.wholesale_deals')}</Text>
                </View>
                <Text style={styles.eliteTitle}>{t('products.global_sourcing')}</Text>
                <Text style={styles.eliteDesc}>{t('products.global_desc')}</Text>
              </View>
              <Ionicons name="cube" size={80} color="rgba(255,255,255,0.05)" style={styles.bannerBgIcon} />
            </LinearGradient>
          )}

          {selectedSubGroup ? (
            (() => {
              const q = searchQuery.trim().toLowerCase();
              const visibleItems = q
                ? selectedSubGroup.items.filter(item => item.toLowerCase().includes(q))
                : selectedSubGroup.items;

              return (
                <View style={styles.section}>
                  <View style={styles.gridContainer}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }}>
                      <TouchableOpacity
                        onPress={() => setSelectedSubGroup(null)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="arrow-back" size={20} color="#1e293b" />
                        <Text style={[styles.sectionHeader, { marginBottom: 0, flexShrink: 1 }]} numberOfLines={1}>
                          {selectedSubGroup.subCategory}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => navigation.navigate('BusinessList', { category: selectedSubGroup.categoryName, subCategory: selectedSubGroup.subCategory })}
                        style={{ backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: '#bfdbfe' }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: PRIMARY_COLOR }}>View All</Text>
                      </TouchableOpacity>
                    </View>

                    {visibleItems.length === 0 ? (
                      <View style={[styles.emptyContainer, { paddingVertical: 40 }]}>
                        <Ionicons name="cube-outline" size={44} color="#cbd5e1" />
                        <Text style={styles.emptyText}>No subcategories found for "{searchQuery}"</Text>
                      </View>
                    ) : (
                      <View style={styles.pillGrid}>
                        {visibleItems.map((item: string) => renderSubCategory(item, selectedSubGroup.categoryName))}
                      </View>
                    )}
                  </View>
                </View>
              );
            })()
          ) : (() => {
            const q = searchQuery.trim().toLowerCase();
            const filteredProducts = productsList
              .filter(p => activeTabId === 'all' || p.id === activeTabId)
              .map(product => {
                const subs: string[] = Array.isArray(product.subCategories) ? product.subCategories : [];
                if (!q) return { ...product, displayItems: subs.map(s => ({ label: s, isMicro: false })) };

                const catMatch = (product.name || '').toLowerCase().includes(q);
                if (catMatch) {
                  return { ...product, displayItems: subs.map(s => ({ label: s, isMicro: false })) };
                }

                const matched: { label: string; isMicro: boolean }[] = [];
                subs.forEach(sub => {
                  if (sub.toLowerCase().includes(q)) {
                    matched.push({ label: sub, isMicro: false });
                  }
                  const microItems: string[] = product.subItems && Array.isArray(product.subItems[sub]) ? product.subItems[sub] : [];
                  microItems.forEach(item => {
                    if (item.toLowerCase().includes(q)) {
                      matched.push({ label: item, isMicro: true });
                    }
                  });
                });

                if (matched.length === 0) return null;
                return { ...product, displayItems: matched };
              })
              .filter(Boolean);

            if (filteredProducts.length === 0) {
              return (
                <View style={[styles.emptyContainer, { paddingVertical: 40 }]}>
                  <Ionicons name="cube-outline" size={44} color="#cbd5e1" />
                  <Text style={styles.emptyText}>No subcategories found for "{searchQuery}"</Text>
                </View>
              );
            }

            return filteredProducts.map((product: any) => (
              <View key={product.id} style={styles.section}>
                <View style={styles.gridContainer}>
                  <Text style={styles.sectionHeader}>
                    {(() => { const trans = t(`product_categories.${product.id}`); return trans.startsWith('product_categories.') ? product.name : trans; })()}
                  </Text>
                  <View style={styles.pillGrid}>
                    {(product.displayItems || []).map((entry: { label: string; isMicro: boolean }) =>
                      renderSubCategory(entry.label, product.name, entry.isMicro ? undefined : product)
                    )}
                  </View>
                </View>
              </View>
            ));
          })()}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  topContainer: {
    backgroundColor: '#ffffff',
    paddingBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    marginHorizontal: 15,
    marginTop: 10,
    marginBottom: 15,
    height: 42,
    borderRadius: 10,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    color: '#1e293b',
  },
  tabsWrapper: { paddingBottom: 0 },
  tabsScroll: { paddingHorizontal: 15 },
  tabItem: { marginRight: 12, paddingVertical: 10, alignItems: 'center' },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tabContentActive: { backgroundColor: '#eff6ff', borderColor: '#dbeafe' },
  tabText: { fontSize: 14, fontWeight: '700', color: '#64748b' },
  tabTextActive: { color: PRIMARY_COLOR },
  contentPadding: { paddingHorizontal: 15, paddingTop: 20 },
  section: { marginBottom: 30 },
  sectionHeader: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 15 },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
    width: '48%',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  gridContainer: { padding: 5 },
  pillText: { fontSize: 13, fontWeight: '700', color: '#334155', textAlign: 'center', flexShrink: 1 },
  folderPill: {
    borderColor: '#fed7aa',
    backgroundColor: '#fffdf5',
  },
  pillActiveFolder: {
    borderColor: '#93c5fd',
    backgroundColor: '#eff6ff',
  },
  pillTextActiveFolder: {
    color: '#1d4ed8',
  },
  layer3Container: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    marginTop: 4,
  },
  layer3Header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  layer3Title: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1e293b',
    flexShrink: 1,
  },
  layer3CountBadge: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  layer3CountText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369a1',
  },
  layer3HintText: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 10,
  },
  layer3PillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  microPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    maxWidth: '100%',
  },
  microPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e40af',
    flexShrink: 1,
  },
  viewAllSubPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563eb',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  viewAllSubText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  // Hierarchy Recommendations styles
  splitContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#ffffff',
  },
  leftSidebar: {
    width: 84,
    backgroundColor: '#f8fafc',
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
  },
  sidebarItem: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    position: 'relative',
  },
  sidebarItemActive: {
    backgroundColor: '#ffffff',
  },
  sidebarActiveBar: {
    position: 'absolute',
    right: 0,
    top: 8,
    bottom: 8,
    width: 3.5,
    backgroundColor: PRIMARY_COLOR,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },
  sidebarIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 5,
  },
  sidebarIconCircleActive: {
    backgroundColor: '#eff6ff',
    borderColor: PRIMARY_COLOR,
  },
  sidebarLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 13,
  },
  sidebarLabelActive: {
    fontWeight: '800',
    color: PRIMARY_COLOR,
  },
  rightContent: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  recContainer: {
    backgroundColor: '#ffffff',
    marginHorizontal: 15,
    marginTop: 10,
    marginBottom: 12,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  recHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 6,
  },
  recHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1e293b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  recItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
    gap: 10,
  },
  recIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recIconItem: {
    backgroundColor: '#eff6ff',
  },
  recIconSub: {
    backgroundColor: '#fef3c7',
  },
  recIconCat: {
    backgroundColor: '#f3e8ff',
  },
  recItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  recItemSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  eliteBanner: {
    padding: 30,
    minHeight: 180,
    borderRadius: 24,
    marginBottom: 30,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerContent: { flex: 1, zIndex: 1 },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    alignSelf: 'flex-start',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  badgeText: { color: '#fbbf24', fontSize: 10, fontWeight: 'bold', marginLeft: 5, textTransform: 'uppercase', letterSpacing: 0.5 },
  eliteTitle: { fontSize: 22, fontWeight: '900', color: 'white', letterSpacing: -0.5, marginBottom: 6 },
  eliteDesc: { fontSize: 13, color: 'rgba(255,255,255,0.7)', lineHeight: 20 },
  bannerBgIcon: { position: 'absolute', right: -15, bottom: -15, transform: [{ rotate: '-15deg' }] },
  // Vendor Card
  resultsHeader: { paddingHorizontal: 15, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  resultsCount: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#64748b', fontSize: 14 },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 40 },
  emptyText: { color: '#94a3b8', fontSize: 14, textAlign: 'center' },
  vendorCard: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  vendorImage: { width: 90, height: 90, backgroundColor: '#f1f5f9' },
  vendorInfo: { flex: 1, padding: 10 },
  vendorBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginBottom: 4 },
  vendorName: { fontSize: 14, fontWeight: '700', color: '#1e293b', marginBottom: 2 },
  vendorSub: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  vendorMeta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  vendorLocation: { fontSize: 11, color: '#64748b', flex: 1 },
  vendorActions: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, gap: 8 },
  vendorCallBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  vendorWaBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' },
  mBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#dbeafe' },
  mBadgeText: { fontSize: 9, fontWeight: '700', color: '#1e40af' },
  trustedBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#dbeafe' },
  trustedBadgeText: { fontSize: 9, fontWeight: '700', color: '#1e40af' },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f0fdf4', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#bbf7d0' },
  verifiedBadgeText: { fontSize: 9, fontWeight: '700', color: '#15803d' },
  // Ad Banner Styles
  adBannerContainer: {
    marginBottom: 20,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    height: 125,
    backgroundColor: '#f1f5f9',
  },
  adBannerCarousel: {
    height: 125,
  },
  adBannerSlide: {
    width: width - 30,
    height: 125,
    position: 'relative',
  },
  adBannerImage: {
    width: '100%',
    height: '100%',
  },
  adBannerOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 90,
    justifyContent: 'flex-end',
    padding: 12,
  },
  adSponsoredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(37,99,235,0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
    gap: 4,
  },
  adSponsoredBadgeText: {
    color: 'white',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  adSlideTitle: {
    color: 'white',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  adSlideDesc: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  adDotRow: {
    position: 'absolute',
    bottom: 10,
    right: 15,
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  adDot: {
    height: 6,
    borderRadius: 3,
  },
  adDotActive: {
    width: 16,
    backgroundColor: 'white',
  },
  adDotInactive: {
    width: 6,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
});
