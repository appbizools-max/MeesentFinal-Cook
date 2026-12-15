import './src/suppressWarnings';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import mobileAds from 'react-native-google-mobile-ads';
import RootNavigator from './src/navigation/RootNavigator';
import ErrorBoundary from './src/components/ErrorBoundary';
import './src/i18n';

// Keep native OS splash screen (logo) visible until RootNavigator finishes loading
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  useEffect(() => {
    // Initialize Google Mobile Ads SDK once when app launches
    mobileAds()
      .initialize()
      .then(adapterStatuses => {
        console.log('✅ Google Mobile Ads SDK initialized successfully:', adapterStatuses);
      })
      .catch(err => {
        console.warn('⚠️ Google Mobile Ads SDK init error:', err);
      });
  }, []);

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <RootNavigator />
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
