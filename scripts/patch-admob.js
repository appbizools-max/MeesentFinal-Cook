const fs = require('fs');
const path = require('path');

const targetFile = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-google-mobile-ads',
  'android',
  'src',
  'main',
  'java',
  'io',
  'invertase',
  'googlemobileads',
  'ReactNativeGoogleMobileAdsModule.kt'
);

if (fs.existsSync(targetFile)) {
  let content = fs.readFileSync(targetFile, 'utf8');
  const original = content;

  // Clean up any repeated reactApplicationContext chains from previous runs
  content = content.replace(/(reactApplicationContext\.)+currentActivity/g, 'reactApplicationContext.currentActivity');

  // Safely replace references to currentActivity if not already prefixed with reactApplicationContext.
  content = content.replace(/(?<!reactApplicationContext\.)currentActivity \?: reactApplicationContext/g, 'reactApplicationContext.currentActivity ?: reactApplicationContext');
  content = content.replace(/(?<!reactApplicationContext\.)val activity = currentActivity/g, 'val activity = reactApplicationContext.currentActivity');
  content = content.replace(/(?<!reactApplicationContext\.)currentActivity\?\.runOnUiThread/g, 'reactApplicationContext.currentActivity?.runOnUiThread');
  content = content.replace(/(?<!reactApplicationContext\.)currentActivity!!/g, 'reactApplicationContext.currentActivity!!');

  // Comment out AgeRestrictedTreatment for play-services-ads compatibility
  content = content.replace(/^import com\.google\.android\.gms\.ads\.AgeRestrictedTreatment/m, '// import com.google.android.gms.ads.AgeRestrictedTreatment');
  if (content.includes('if (requestConfiguration.hasKey("ageRestrictedTreatment")) {') && !content.includes('/*\n    if (requestConfiguration.hasKey("ageRestrictedTreatment")) {')) {
    content = content.replace(
      '    if (requestConfiguration.hasKey("ageRestrictedTreatment")) {',
      '    /*\n    if (requestConfiguration.hasKey("ageRestrictedTreatment")) {'
    ).replace(
      'builder.setAgeRestrictedTreatment(AgeRestrictedTreatment.UNSPECIFIED)\n      }\n    }',
      'builder.setAgeRestrictedTreatment(AgeRestrictedTreatment.UNSPECIFIED)\n      }\n    }\n    */'
    );
  }

  if (content !== original) {
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log('✅ Patched react-native-google-mobile-ads for React Native 0.81 Kotlin compatibility');
  } else {
    console.log('ℹ️ react-native-google-mobile-ads already properly patched');
  }
}

const pkgFile = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-google-mobile-ads',
  'package.json'
);

if (fs.existsSync(pkgFile)) {
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    if (pkg.sdkVersions?.android?.googleMobileAds !== '23.6.0') {
      pkg.sdkVersions.android.googleMobileAds = '23.6.0';
      fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2), 'utf8');
      console.log('✅ Patched react-native-google-mobile-ads to use play-services-ads 23.6.0');
    }
  } catch (e) {
    console.warn('⚠️ Could not patch react-native-google-mobile-ads package.json:', e.message);
  }
}

const commonJavaFile = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-google-mobile-ads',
  'android',
  'src',
  'main',
  'java',
  'io',
  'invertase',
  'googlemobileads',
  'ReactNativeGoogleMobileAdsCommon.java'
);

if (fs.existsSync(commonJavaFile)) {
  let javaContent = fs.readFileSync(commonJavaFile, 'utf8');
  if (javaContent.includes('AdSize.getLargeAnchoredAdaptiveBannerAdSize')) {
    javaContent = javaContent.replace(
      'AdSize.getLargeAnchoredAdaptiveBannerAdSize',
      'AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize'
    );
    fs.writeFileSync(commonJavaFile, javaContent, 'utf8');
    console.log('✅ Patched ReactNativeGoogleMobileAdsCommon.java for play-services-ads 23.6.0 compatibility');
  }
}
