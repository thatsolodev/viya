import React, { useMemo,  useState } from 'react';
import { Image, StyleSheet, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII } from '../theme/tokens';

interface ArtworkProps {
  uri?: string;
  size: number;
  rounded?: 'none' | 'xs' | 'sm' | 'md' | 'full';
  fallbackColor?: string;
  isLikedSongs?: boolean;
  style?: ViewStyle;
}

export const Artwork: React.FC<ArtworkProps> = ({
  uri,
  size,
  rounded = 'sm',
  fallbackColor,
  isLikedSongs = false,
  style,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const resolvedFallbackColor = fallbackColor ?? COLORS.bgHover;
  const [failed, setFailed] = useState(false);

  const borderRadius =
    rounded === 'full'
      ? size / 2
      : rounded === 'none'
        ? 0
        : RADII[rounded];

  if (isLikedSongs) {
    return (
      <View
        style={[
          styles.likedBox,
          { width: size, height: size, borderRadius },
          style,
        ]}
      >
        <Ionicons name="heart" size={Math.max(14, size * 0.42)} color="#FFFFFF" />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: resolvedFallbackColor,
        },
        style,
      ]}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name="musical-notes" size={Math.max(16, size * 0.36)} color={COLORS.textSecondary} />
      )}
    </View>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  likedBox: {
    backgroundColor: '#4F378B',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
