import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, LAYOUT, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from './Artwork';

interface MediaCardProps {
  title: string;
  subtitle: string;
  imageUrl?: string;
  accentColor?: string;
  isArtist?: boolean;
  isPlaying?: boolean;
  isLikedSongs?: boolean;
  width?: number;
  onPress: () => void;
  onPlayPress?: () => void;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  title,
  subtitle,
  imageUrl,
  accentColor,
  isArtist = false,
  isPlaying = false,
  isLikedSongs = false,
  width = LAYOUT.cardWidthDesktop,
  onPress,
  onPlayPress,
}) => {
  const [hovered, setHovered] = useState(false);
  const artSize = width - SPACING.sm * 2;
  const showPlay = Boolean(onPlayPress) && (hovered || isPlaying);

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.card,
        {
          width,
          backgroundColor: hovered || pressed ? COLORS.bgHover : COLORS.bgElevated,
        },
        Platform.OS === 'web' ? ({ cursor: 'pointer', transition: 'background-color 160ms ease' } as object) : null,
      ]}
    >
      <View style={[styles.artworkWrap, { width: artSize, height: artSize }]}>
        <Artwork
          uri={imageUrl}
          size={artSize}
          rounded={isArtist ? 'full' : 'sm'}
          fallbackColor={accentColor}
          isLikedSongs={isLikedSongs}
        />

        {onPlayPress && (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onPlayPress();
            }}
            style={({ pressed }) => [
              styles.playFab,
              {
                opacity: showPlay ? 1 : 0,
                transform: [{ translateY: showPlay ? 0 : 6 }, { scale: pressed ? 0.94 : 1 }],
              },
              Platform.OS === 'web'
                ? ({ transition: 'opacity 180ms ease, transform 180ms ease', cursor: 'pointer' } as object)
                : null,
            ]}
            accessibilityLabel={`Play ${title}`}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={20}
              color={COLORS.textInverse}
              style={!isPlaying ? { marginLeft: 2 } : undefined}
            />
          </Pressable>
        )}
      </View>

      <Text numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <Text numberOfLines={2} style={styles.subtitle}>
        {subtitle}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: SPACING.sm,
    borderRadius: RADII.md,
  },
  artworkWrap: {
    position: 'relative',
    marginBottom: SPACING.sm,
  },
  playFab: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  title: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  subtitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
});
