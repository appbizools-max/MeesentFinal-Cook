import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  Animated,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
export default function SelectionScreen({ navigation }: any) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  // Staggered slide up animated values for the three cards
  const fadeAnim1 = React.useRef(new Animated.Value(0)).current;
  const slideAnim1 = React.useRef(new Animated.Value(45)).current;

  const fadeAnim2 = React.useRef(new Animated.Value(0)).current;
  const slideAnim2 = React.useRef(new Animated.Value(45)).current;

  const fadeAnim3 = React.useRef(new Animated.Value(0)).current;
  const slideAnim3 = React.useRef(new Animated.Value(45)).current;

  React.useEffect(() => {
    Animated.stagger(150, [
      Animated.parallel([
        Animated.timing(fadeAnim1, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.spring(slideAnim1, { toValue: 0, tension: 35, friction: 8, useNativeDriver: true })
      ]),
      Animated.parallel([
        Animated.timing(fadeAnim2, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.spring(slideAnim2, { toValue: 0, tension: 35, friction: 8, useNativeDriver: true })
      ]),
      Animated.parallel([
        Animated.timing(fadeAnim3, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.spring(slideAnim3, { toValue: 0, tension: 35, friction: 8, useNativeDriver: true })
      ])
    ]).start();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40, paddingTop: insets.top + 10 }}
        showsVerticalScrollIndicator={false}
        className="px-4"
      >

        {/* Top Header */}
        <View className="mb-8 mt-2 relative">
          <View className="flex-row items-center justify-center mb-2 mt-2">
            <Text className="text-3xl font-black tracking-widest text-[#0035a0]">MEESENT</Text>
          </View>

          <Text className="text-2xl font-black text-black mb-1 text-center">
            {t('selection.header_title', 'What do you need today?')}
          </Text>
          <Text className="text-gray-500 text-[13px] font-medium mb-3 text-center">
            {t('selection.header_subtitle', 'Select a service to start your journey')}
          </Text>

          <TouchableOpacity
            onPress={() => navigation.navigate('Language')}
            className="flex-row items-center bg-white px-5 py-2.5 rounded-xl shadow-sm shadow-red-100/50 "
            style={{ alignSelf: 'center', borderWidth: 1, borderColor: '#0035a0' }}
          >
            <Ionicons name="globe-outline" size={18} color="#0035a0" />
            <Text className="text-[#0035a0] ml-2 font-bold text-[13px]">
              {t('sidebar.change_language', 'Change Language')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Jobs Card */}
        <Animated.View style={{ opacity: fadeAnim1, transform: [{ translateY: slideAnim1 }], alignItems: 'center' }}>
          <TouchableOpacity
            onPress={() => navigation.navigate('JobsWorld')}
            activeOpacity={0.9}
            className="bg-white rounded-2xl shadow-sm shadow-blue-100/50 mb-4 border border-black overflow-hidden pb-2 w-[88%]"
            style={{ borderColor: '#000000', borderWidth: 1 }}
          >
            {/* Top Row: Header with Meesent Jobs title & Job Seekers badge */}
            <View className="bg-[#169c84] rounded-br-[20px] w-full py-1.5 px-3 flex-row items-center justify-center" style={{ gap: 8 }}>
              <Text className="text-white font-black tracking-wider text-[19px]">
                Meesent Jobs
              </Text>
              <View style={{
                backgroundColor: 'rgba(255, 255, 255, 0.22)',
                borderColor: 'rgba(255, 255, 255, 0.45)',
                borderWidth: 1,
                paddingHorizontal: 7,
                paddingVertical: 2.5,
                borderRadius: 6,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
                <Ionicons name="person" size={10} color="#FFFFFF" style={{ marginRight: 3 }} />
                <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.3 }}>
                  Job Seekers
                </Text>
              </View>
            </View>

            <View className="px-3 mt-2 items-center">
              <Text className="text-black text-xs font-bold mb-2 leading-snug text-center">
                {t('selection.jobs_subtitle', 'Explore local opportunities &\ndaily work updates')}
              </Text>

              {/* Footer Items without outer background box */}
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 5,
                borderTopWidth: 1,
                borderTopColor: '#F1F5F9',
                marginTop: 2,
                width: '100%',
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                  <Image source={{ uri: 'https://img.icons8.com/fluency/48/museum.png' }} style={{ width: 14, height: 14, marginRight: 4 }} />
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#1E293B' }}>Govt. Jobs</Text>
                </View>

                <View style={{ width: 1, height: 14, backgroundColor: '#E2E8F0', marginHorizontal: 3 }} />

                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#169c84',
                  paddingVertical: 4.5,
                  paddingHorizontal: 10,
                  borderRadius: 6,
                  marginHorizontal: 5,
                }}>
                  <Ionicons name="search" size={11} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#FFFFFF' }}>Find jobs</Text>
                </View>

                <View style={{ width: 1, height: 14, backgroundColor: '#E2E8F0', marginHorizontal: 3 }} />

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                  <Image source={{ uri: 'https://img.icons8.com/color/48/briefcase.png' }} style={{ width: 14, height: 14, marginRight: 4 }} />
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#1E293B' }}>Private Jobs</Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>
        </Animated.View>
        {/* MART Card */}
        <Animated.View style={{ opacity: fadeAnim2, transform: [{ translateY: slideAnim2 }] }}>
          <TouchableOpacity
            onPress={() => navigation.navigate('ServicesWorld')}
            className="bg-white rounded-2xl shadow-sm shadow-red-100/50 mb-3 border border-black overflow-hidden pb-1.5"
            style={{ borderColor: '#000000', borderWidth: 1 }}
          >
            {/* Top Row: MART Tag, Avatars, Call Icon */}
            <View className="items-center">
              <View className="bg-[#0035a0] rounded-br-[20px] w-full py-1 self-center text-center">
                <Text className="text-white font-black tracking-widest text-[19px] text-center">Meesent Mart</Text>
              </View>

              <View className="flex-row items-center mt-1 justify-center" style={{ gap: 8 }}>
                <Image source={{ uri: 'https://img.icons8.com/color/96/worker-male--v1.png' }} style={{ width: 17, height: 17 }} />
                <Image source={{ uri: 'https://img.icons8.com/color/96/plumber.png' }} style={{ width: 17, height: 17 }} />
                <Image source={{ uri: 'https://img.icons8.com/color/96/mechanic.png' }} style={{ width: 17, height: 17 }} />
                <Image source={{ uri: 'https://img.icons8.com/color/96/medical-doctor.png' }} style={{ width: 17, height: 17 }} />
                <Image source={{ uri: 'https://img.icons8.com/color/96/housekeeper-female.png' }} style={{ width: 17, height: 17 }} />
              </View>
            </View>

            <View className="px-3 mt-1">
              <Text className="text-black text-xs font-bold mb-1 leading-snug">
                {t('selection.services_subtitle', 'Book Services, Buy Products')}
              </Text>

              {/* 3D Products Images with Labels */}
              <View className="flex-row items-start justify-between px-1 mb-1.5 mt-0">
                <View className="items-center flex-1 px-1">
                  <Image
                    source={require('../../assets/images/home_appliances.png')}
                    style={{ width: 28, height: 28, marginBottom: 2 }}
                    resizeMode="contain"
                  />
                  <Text numberOfLines={2} className="text-[9px] font-bold text-gray-600 text-center leading-tight">
                    Home Appliances
                  </Text>
                </View>
                <View className="items-center flex-1 px-1">
                  <Image
                    source={require('../../assets/images/machinery_tools.png')}
                    style={{ width: 28, height: 28, marginBottom: 2 }}
                    resizeMode="contain"
                  />
                  <Text numberOfLines={2} className="text-[9px] font-bold text-gray-600 text-center leading-tight">
                    Machinery & Tools
                  </Text>
                </View>
                <View className="items-center flex-1 px-1">
                  <Image
                    source={require('../../assets/images/industrial_supplies.png')}
                    style={{ width: 28, height: 28, marginBottom: 2 }}
                    resizeMode="contain"
                  />
                  <Text numberOfLines={2} className="text-[9px] font-bold text-gray-600 text-center leading-tight">
                    Industrial Supplies
                  </Text>
                </View>
              </View>

              {/* Bottom Gradient Button */}
              <LinearGradient
                colors={['#0035a0', '#0035a0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ borderRadius: 8, paddingVertical: 4.5, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}
              >
                <Text className="text-white font-bold text-xs tracking-wide mr-1.5">
                  Explore Services & Products
                </Text>
                <Ionicons name="chevron-forward" size={14} color="white" />
              </LinearGradient>
            </View>
          </TouchableOpacity>
        </Animated.View>


        <View className="flex-row items-center my-4">
          <View className="flex-1 h-px bg-gray-300"></View>
          <Text className="text-[15px] font-bold text-gray-600 mx-4">Just Call</Text>
          <View className="flex-1 h-px bg-gray-300"></View>
        </View>


        {/* Promo Banner */}
        <Animated.View style={{ opacity: fadeAnim3, transform: [{ translateY: slideAnim3 }] }}>
          <LinearGradient
            colors={['#0035a0', '#9fc9fcff']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 20,
              padding: 16,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 20,
              marginTop: -5,
              position: 'relative',
              overflow: 'hidden',
              height: 110,
              shadowColor: '#0035a0',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.1,
              shadowRadius: 10,
              elevation: 3,
            }}
          >
            <View style={{ flex: 1, paddingRight: 80, zIndex: 10, height: '100%', justifyContent: 'center' }}>
              <Text style={{ color: '#ffffffff', fontSize: 13, fontWeight: '800', marginBottom: 8, lineHeight: 18, width: '100%' }}>
                Get best prices from your local service experts quickly and fast.
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, alignSelf: 'flex-start' }}>
                <Ionicons name="location" size={14} color="#0035a0" />
                <Text style={{ color: '#0035a0', fontSize: 10, fontWeight: 'bold', marginLeft: 4, letterSpacing: 0.5 }}>Connecting INDIA</Text>
              </View>
            </View>

            {/* Man Image */}
            <Image
              source={require('../../assets/LocalNeeds_Jobs_2.png')}
              style={{
                position: 'absolute',
                bottom: -5,
                right: -10,
                width: 120,
                height: 120,
              }}
              resizeMode="contain"
            />
          </LinearGradient>
        </Animated.View>

      </ScrollView>
    </View>
  );
}
