import React, { useState } from 'react';
import { View, Image, ActivityIndicator, StyleSheet, ImageStyle, StyleProp } from 'react-native';

const prefetchedUrls = new Set<string>();

export const prefetchImages = (urls: (string | undefined | null)[]) => {
  urls.forEach((url) => {
    if (url && typeof url === 'string' && url.startsWith('http') && !prefetchedUrls.has(url)) {
      prefetchedUrls.add(url);
      Image.prefetch(url).catch(() => {});
    }
  });
};

interface CachedPosterImageProps {
  uri: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
}

export const CachedPosterImage: React.FC<CachedPosterImageProps> = ({
  uri,
  style,
  resizeMode = 'cover',
}) => {
  const [loading, setLoading] = useState(true);

  return (
    <View style={[styles.wrapper, style]}>
      <Image
        source={{ uri, cache: 'force-cache' }}
        style={StyleSheet.absoluteFill}
        resizeMode={resizeMode}
        fadeDuration={120}
        onLoadEnd={() => setLoading(false)}
        onError={() => setLoading(false)}
      />
      {loading && (
        <View style={styles.loaderOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color="#0035a0" />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
  },
});

export default CachedPosterImage;
