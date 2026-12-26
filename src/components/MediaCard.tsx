import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { LAYOUT, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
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
  const { themeColors, settings } = usePlayer();
  const COLORS = themeColors;
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const styles = useMemo(() => createStyles(themeColors, isLiquidGlass), [themeColors, isLiquidGlass]);
  const [hovered, setHovered] = useState(false);
  const artSize = width;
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
          opacity: pressed ? 0.88 : 1,
        },
        Platform.OS === 'web'
          ? ({ cursor: 'pointer', transition: 'opacity 150ms ease, transform 180ms ease' } as object)
          : null,
      ]}
    >
      <View
        style={[
          styles.artworkWrap,
          {
            width: artSize,
            height: artSize,
            borderRadius: isArtist ? artSize / 2 : isLiquidGlass ? 14 : 10,
            transform: [{ scale: hovered ? 1.015 : 1 }],
          },
          Platform.OS === 'web' ? ({ transition: 'transform 180ms ease' } as object) : null,
        ]}
      >
        <Artwork
          uri={imageUrl}
          size={artSize}
          rounded={isArtist ? 'full' : 'md'}
          fallbackColor={accentColor}
          isLikedSongs={isLikedSongs}
        />
        <View
          pointerEvents="none"
          style={[
            styles.artworkRim,
            {
              borderRadius: isArtist ? artSize / 2 : isLiquidGlass ? 14 : 10,
              borderColor: COLORS.borderSubtle,
            },
          ]}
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
                transform: [{ translateY: showPlay ? 0 : 4 }, { scale: pressed ? 0.92 : 1 }],
              },
              Platform.OS === 'web'
                ? ({ transition: 'opacity 160ms ease, transform 160ms ease', cursor: 'pointer' } as object)
                : null,
            ]}
            accessibilityLabel={`Play ${title}`}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={17}
              color={COLORS.textInverse}
              style={!isPlaying ? { marginLeft: 2 } : undefined}
            />
          </Pressable>
        )}
      </View>

      <Text
        numberOfLines={1}
        style={[
          styles.title,
          isArtist && styles.titleCentered,
          isPlaying && { color: COLORS.accent },
        ]}
      >
        {title}
      </Text>
      <Text
        numberOfLines={isArtist ? 1 : 2}
        style={[styles.subtitle, isArtist && styles.subtitleCentered]}
      >
        {subtitle}
      </Text>
    </Pressable>
  );
};

const createStyles = (COLORS: ThemePalette, isLiquidGlass = false) => StyleSheet.create({
  card: {
    paddingVertical: 2,
  },
  artworkWrap: {
    position: 'relative',
    marginBottom: SPACING.xs + 2,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: isLiquidGlass ? 0.22 : 0.16,
    shadowRadius: isLiquidGlass ? 14 : 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  artworkRim: {
    ...StyleSheet.absoluteFill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  playFab: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  title: {
    ...TYPOGRAPHY.body,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.15,
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  titleCentered: {
    textAlign: 'center',
  },
  subtitle: {
    ...TYPOGRAPHY.bodySmall,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  subtitleCentered: {
    textAlign: 'center',
  },
});
