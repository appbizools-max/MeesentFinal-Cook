import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Linking,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { db, auth } from '../../services/firebase';
import { collection, query, onSnapshot, doc } from 'firebase/firestore';
import AdMobJobCard from '../../components/ads/AdMobJobCard';
import CachedPosterImage, { prefetchImages } from '../../components/CachedPosterImage';

const { width } = Dimensions.get('window');

const cleanAndNormalize = (str: string): string[] => {
  if (!str) return [];
  return str
    .toLowerCase()
    .split(/[\s,.-]+/)
    .map(word => word.replace(/[^a-z0-9]/g, '').replace(/[aeiouy]/g, ''))
    .filter(word => word.length > 1);
};

const locationsMatch = (locA: string, locB: string): boolean => {
  const normA = cleanAndNormalize(locA);
  const normB = cleanAndNormalize(locB);
  if (normA.length === 0 || normB.length === 0) return false;
  return normA.some(a => normB.some(b => a === b || a.includes(b) || b.includes(a)));
};

export default function InterviewsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userCity, setUserCity] = useState('');
  const [userPincode, setUserPincode] = useState('');
  const [selectedInterview, setSelectedInterview] = useState<any>(null);

  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;
    const unsubUser = onSnapshot(doc(db, 'users', userId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data?.city) setUserCity(data.city);
        if (data?.pincode) setUserPincode(data.pincode);
      }
    });
    return () => unsubUser();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'interviews'));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const now = new Date();
        const raw = snapshot.docs
          .map((d: any) => ({ id: d.id, ...d.data() }))
          .filter((item: any) => {
            if (item.status !== 'Approved') return false;
            if (!item.imageUrl) return false;
            if (item.expiryDate) {
              const exp = item.expiryDate.toDate ? item.expiryDate.toDate() : new Date(item.expiryDate);
              if (!isNaN(exp.getTime()) && exp < now) return false;
            }
            return true;
          });

        // Order: user's location first, then all remaining interviews, newest first within each group
        const sorted = raw.sort((a: any, b: any) => {
          const aLocMatch =
            (userPincode && a.pincode === userPincode) ||
            (userCity && locationsMatch(a.location || a.district || '', userCity));
          const bLocMatch =
            (userPincode && b.pincode === userPincode) ||
            (userCity && locationsMatch(b.location || b.district || '', userCity));

          if (aLocMatch && !bLocMatch) return -1;
          if (!aLocMatch && bLocMatch) return 1;

          const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
          const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
          return dateB - dateA;
        });

        setInterviews(sorted);
        prefetchImages(sorted.slice(0, 10).map((i: any) => i.imageUrl));
        setLoading(false);
        setRefreshing(false);
      },
      (err) => {
        console.error('Error fetching interviews:', err);
        setLoading(false);
        setRefreshing(false);
      }
    );
    return () => unsub();
  }, [userCity, userPincode]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 600);
  }, []);

  const handleCall = (phone: string) => {
    const clean = (phone || '').replace(/\D/g, '');
    if (clean) Linking.openURL(`tel:${clean}`);
  };

  const handleWhatsApp = (phone: string) => {
    const clean = (phone || '').replace(/\D/g, '');
    if (!clean) return;
    const formatted = clean.length === 10 ? `91${clean}` : clean;
    Linking.openURL(`whatsapp://send?phone=${formatted}`);
  };

  const localInterviews = interviews.filter((item) =>
    (userPincode && item.pincode === userPincode) ||
    (userCity && locationsMatch(item.location || item.district || '', userCity))
  );
  const otherInterviews = interviews.filter((item) => !localInterviews.some((l) => l.id === item.id));
  const orderedList = [...localInterviews, ...otherInterviews];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Interviews</Text>
          {userCity ? (
            <Text style={styles.headerSub}>📍 {userCity} first, followed by all locations</Text>
          ) : (
            <Text style={styles.headerSub}>Walk-in & recruitment interview posters</Text>
          )}
        </View>
        <TouchableOpacity
          style={styles.postBtn}
          onPress={() => navigation.navigate('PostJob', { initialMode: 'interview' })}
          activeOpacity={0.85}
        >
          <Ionicons name="add-circle" size={16} color="#ffffff" />
          <Text style={styles.postBtnText}>Post</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0035a0" />
        </View>
      ) : orderedList.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyWrap}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#0035a0']} />}
        >
          <Ionicons name="images-outline" size={56} color="#cbd5e1" />
          <Text style={styles.emptyTitle}>No Interviews Posted Yet</Text>
          <Text style={styles.emptySub}>Approved interview posters will appear here.</Text>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 + insets.bottom }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#0035a0']} />}
        >
          {orderedList.map((item, index) => {
            const hasCall = Boolean(item.contactNumber && item.contactNumber.trim());
            const hasWa = Boolean(item.whatsappNumber && item.whatsappNumber.trim());
            const showAdAfter = (index + 1) % 3 === 0;

            return (
              <View key={item.id || index} style={{ marginBottom: 16 }}>
                <TouchableOpacity
                  activeOpacity={0.92}
                  style={styles.imageCard}
                  onPress={() => setSelectedInterview(item)}
                >
                  <CachedPosterImage
                    uri={item.imageUrl}
                    style={styles.interviewImage}
                    resizeMode="cover"
                  />

                  {(hasCall || hasWa) && (
                    <View style={styles.floatingActions}>
                      {hasCall && (
                        <TouchableOpacity
                          style={[styles.iconCircleBtn, { backgroundColor: '#2563eb' }]}
                          onPress={() => handleCall(item.contactNumber)}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="call" size={16} color="#ffffff" />
                        </TouchableOpacity>
                      )}
                      {hasWa && (
                        <TouchableOpacity
                          style={[styles.iconCircleBtn, { backgroundColor: '#16a34a' }]}
                          onPress={() => handleWhatsApp(item.whatsappNumber)}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="logo-whatsapp" size={17} color="#ffffff" />
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </TouchableOpacity>

                {showAdAfter && (
                  <View style={{ marginTop: 14 }}>
                    <AdMobJobCard />
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Full Image Popup Modal */}
      <Modal
        visible={Boolean(selectedInterview)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedInterview(null)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setSelectedInterview(null)}
          />
          <View style={styles.modalCard}>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setSelectedInterview(null)}
            >
              <Ionicons name="close" size={22} color="#ffffff" />
            </TouchableOpacity>

            {selectedInterview?.imageUrl && (
              <Image
                source={{ uri: selectedInterview.imageUrl }}
                style={styles.modalImage}
                resizeMode="contain"
              />
            )}

            {(selectedInterview?.contactNumber || selectedInterview?.whatsappNumber) && (
              <View style={styles.modalFooter}>
                {selectedInterview?.contactNumber ? (
                  <TouchableOpacity
                    style={[styles.modalActionBtn, { backgroundColor: '#2563eb' }]}
                    onPress={() => handleCall(selectedInterview.contactNumber)}
                  >
                    <Ionicons name="call" size={16} color="#ffffff" />
                    <Text style={styles.modalActionText}>Call</Text>
                  </TouchableOpacity>
                ) : null}
                {selectedInterview?.whatsappNumber ? (
                  <TouchableOpacity
                    style={[styles.modalActionBtn, { backgroundColor: '#16a34a' }]}
                    onPress={() => handleWhatsApp(selectedInterview.whatsappNumber)}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color="#ffffff" />
                    <Text style={styles.modalActionText}>WhatsApp</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerTitle: { fontSize: 20, fontWeight: '900', color: '#0f172a' },
  headerSub: { fontSize: 11, fontWeight: '600', color: '#0035a0', marginTop: 2 },
  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0035a0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 5,
  },
  postBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#334155', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#64748b', marginTop: 4, textAlign: 'center' },
  imageCard: {
    width: '100%',
    aspectRatio: 9 / 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'relative',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  interviewImage: {
    width: '100%',
    height: '100%',
  },
  floatingActions: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    gap: 8,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: width - 32,
    maxWidth: 440,
    backgroundColor: '#0f172a',
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImage: {
    width: '100%',
    aspectRatio: 9 / 10,
    backgroundColor: '#0f172a',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: '#ffffff',
  },
  modalActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    gap: 6,
  },
  modalActionText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
