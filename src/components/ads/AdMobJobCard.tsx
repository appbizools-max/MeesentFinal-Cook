import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import mobileAds, { BannerAd, BannerAdSize, TestIds } from 'react-native-google-mobile-ads';

interface AdMobJobCardProps {
  adUnitId?: string;
  style?: any;
}

// User's Production AdMob IDs
export const ADMOB_APP_ID = 'ca-app-pub-6882525720998233~4257413896';
export const ADMOB_JOB_AD_UNIT_ID = 'ca-app-pub-6882525720998233/7801266607';

let adsInitPromise: Promise<any> | null = null;
const ensureMobileAdsInit = () => {
  if (!adsInitPromise) {
    adsInitPromise = mobileAds().initialize();
  }
  return adsInitPromise;
};

export const AdMobJobCard: React.FC<AdMobJobCardProps> = ({ adUnitId, style }) => {
  const [isSdkReady, setIsSdkReady] = useState(false);
  const [adLoaded, setAdLoaded] = useState(false);
  const [adError, setAdError] = useState(false);

  useEffect(() => {
    let mounted = true;
    ensureMobileAdsInit()
      .then(() => {
        if (mounted) setIsSdkReady(true);
      })
      .catch(() => {
        if (mounted) setIsSdkReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Use Google official Test ID during development to avoid internal-error.
  // In production builds, use the registered AdMob unit ID.
  const resolvedAdUnitId = __DEV__
    ? TestIds.ADAPTIVE_BANNER
    : (adUnitId || ADMOB_JOB_AD_UNIT_ID);

  // If ad failed to fill or load, hide completely so no empty dump box is shown
  if (adError) {
    return null;
  }

  return (
    <View
      style={[
        styles.adCardContainer,
        !adLoaded && styles.hiddenContainer,
        style,
      ]}
    >
      {/* Top Header Badge - only shown once ad actually fills */}
      {adLoaded && (
        <View style={styles.adHeader}>
          <View style={styles.adBadge}>
            <Text style={styles.adBadgeText}>SPONSORED</Text>
          </View>
          <Text style={styles.adDisclaimerText}>Ad • Google AdMob</Text>
        </View>
      )}

      {/* Ad Box */}
      <View style={[styles.adMediaBox, !adLoaded && styles.hiddenMediaBox]}>
        {isSdkReady && (
          <BannerAd
            unitId={resolvedAdUnitId}
            size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
            requestOptions={{
              requestNonPersonalizedAdsOnly: true,
            }}
            onAdLoaded={() => {
              console.log('✅ Google AdMob ad loaded successfully');
              setAdLoaded(true);
              setAdError(false);
            }}
            onAdFailedToLoad={(error) => {
              console.warn('⚠️ Google AdMob waiting for fill:', error);
              setAdError(true);
            }}
          />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  adCardContainer: {
    backgroundColor: 'transparent',
    borderRadius: 12,
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 0,
  },
  hiddenContainer: {
    height: 0,
    marginVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    borderWidth: 0,
    elevation: 0,
    opacity: 0,
    overflow: 'hidden',
  },
  adHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  adBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  adBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1D4ED8',
    letterSpacing: 0.5,
  },
  adDisclaimerText: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '500',
  },
  adMediaBox: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  hiddenMediaBox: {
    minHeight: 0,
    backgroundColor: 'transparent',
  },
});

export default AdMobJobCard;
