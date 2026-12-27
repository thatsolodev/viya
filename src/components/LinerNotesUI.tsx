import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { RADII, SPACING, ThemePalette } from '../theme/tokens';
import { Artwork } from './Artwork';

export const PrimaryButton: React.FC<{
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}> = ({ label, onPress, disabled, loading, icon }) => {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      style={({ pressed }) => [
        {
          minHeight: 44,
          paddingHorizontal: SPACING.lg,
          borderRadius: RADII.pill,
          backgroundColor: colors.primary,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACING.sm,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        focused && { outlineWidth: 2, outlineColor: colors.accent },
        Platform.OS === 'web' && !disabled ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.onPrimary} />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={colors.onPrimary} />
      ) : null}
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onPrimary }}>{label}</Text>
    </Pressable>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, actionLabel = 'See all', onAction }) => {
  const { colors } = useTheme();
  return (
    <View style={sharedStyles.sectionHeader}>
      <Text style={[sharedStyles.sectionTitle, { color: colors.textPrimary }]}>{title}</Text>
      {onAction && (
        <Pressable
          onPress={onAction}
          style={sharedStyles.seeAllBtn}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${title}`}
        >
          <Text style={[sharedStyles.seeAllText, { color: colors.textSecondary }]}>
            {actionLabel}
          </Text>
        </Pressable>
      )}
    </View>
  );
};

export const ArtistAvatar: React.FC<{
  name: string;
  imageUrl?: string;
  size: number;
  accentColor?: string;
  onPress?: () => void;
}> = ({ name, imageUrl, size, accentColor, onPress }) => {
  const { colors } = useTheme();
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0] || '?').slice(0, 2).toUpperCase();

  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={name}
      style={({ pressed }) => [
        { width: size + 8, alignItems: 'center', gap: 8, opacity: pressed && onPress ? 0.78 : 1 },
        Platform.OS === 'web' && onPress ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      {imageUrl ? (
        <Artwork uri={imageUrl} size={size} rounded="full" fallbackColor={accentColor} />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: colors.bgElevated,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: Math.max(16, Math.round(size * 0.24)), fontWeight: '700', color: colors.textPrimary }}>
            {initials}
          </Text>
        </View>
      )}
      <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.textPrimary, textAlign: 'center' }}>
        {name}
      </Text>
    </Pressable>
  );
};

export const SongRow: React.FC<{
  title: string;
  subtitle: string;
  artworkUrl: string;
  accentColor?: string;
  isCurrent?: boolean;
  isPlaying?: boolean;
  onPress: () => void;
  onMorePress?: () => void;
}> = ({ title, subtitle, artworkUrl, accentColor, isCurrent, isPlaying, onPress, onMorePress }) => {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={`${title} by ${subtitle}`}
      style={({ pressed }) => [
        sharedStyles.songRow,
        {
          backgroundColor: colors.bgBase,
          borderBottomColor: colors.borderSubtle,
          opacity: pressed ? 0.78 : 1,
        },
        focused && { outlineWidth: 2, outlineColor: colors.accent },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      <Artwork uri={artworkUrl} size={48} rounded="sm" fallbackColor={accentColor} />
      <View style={sharedStyles.songMeta}>
        <View style={sharedStyles.songTitleLine}>
          {isCurrent && (
            <View style={sharedStyles.eqWrap}>
              <View style={[sharedStyles.eqBar, { height: isPlaying ? 12 : 6, backgroundColor: colors.accent }]} />
              <View style={[sharedStyles.eqBar, { height: isPlaying ? 16 : 9, backgroundColor: colors.accent }]} />
              <View style={[sharedStyles.eqBar, { height: isPlaying ? 10 : 5, backgroundColor: colors.accent }]} />
            </View>
          )}
          <Text numberOfLines={2} style={[sharedStyles.songTitle, { color: isCurrent ? colors.accent : colors.textPrimary }]}>
            {title}
          </Text>
        </View>
        <Text numberOfLines={1} style={[sharedStyles.songSub, { color: colors.textSecondary }]}>
          {subtitle}
        </Text>
      </View>
      {onMorePress && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onMorePress();
          }}
          style={sharedStyles.moreBtn}
          accessibilityLabel={`More options for ${title}`}
        >
          <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
        </Pressable>
      )}
    </Pressable>
  );
};

export const CoverTile: React.FC<{
  title: string;
  subtitle?: string;
  imageUrl: string;
  size: number;
  accentColor?: string;
  isPlaying?: boolean;
  onPress: () => void;
}> = ({ title, subtitle, imageUrl, size, accentColor, isPlaying, onPress }) => {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        { width: size, gap: 6, opacity: pressed ? 0.8 : 1 },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      <Artwork uri={imageUrl} size={size} rounded="sm" fallbackColor={accentColor} />
      <Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 19, fontWeight: '600', color: isPlaying ? colors.accent : colors.textPrimary }}>
        {title}
      </Text>
      {subtitle ? (
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.textSecondary }}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
};

export const LinerSheet: React.FC<{
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ visible, title, onClose, children }) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createSheetStyles(colors), [colors]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, SPACING.lg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel={`Close ${title}`}>
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
};

export const LinerEmptyState: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, subtitle, actionLabel, onAction }) => {
  const { colors } = useTheme();
  return (
    <View style={sharedStyles.emptyBox}>
      <Ionicons name={icon} size={32} color={colors.textSecondary} />
      <Text style={[sharedStyles.emptyTitle, { color: colors.textPrimary }]}>{title}</Text>
      {subtitle ? (
        <Text style={[sharedStyles.emptySub, { color: colors.textSecondary }]}>{subtitle}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <PrimaryButton label={actionLabel} onPress={onAction} />
      ) : null}
    </View>
  );
};

const sharedStyles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  seeAllBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  songRow: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  songMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  songTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eqWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 16,
    paddingBottom: 2,
  },
  eqBar: {
    width: 3,
    borderRadius: 1.5,
  },
  songTitle: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '600',
    flex: 1,
  },
  songSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  moreBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 320,
  },
});

const createSheetStyles = (COLORS: ThemePalette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: COLORS.overlayDark,
    },
    sheet: {
      maxHeight: '88%',
      backgroundColor: COLORS.bgElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: COLORS.borderSubtle,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    title: {
      fontSize: 19,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.bgHover,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
