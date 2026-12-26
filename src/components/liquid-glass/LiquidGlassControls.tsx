import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../../context/PlayerContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { InteractiveSlider } from '../InteractiveSlider';
import { LiquidGlassSurface, LiquidGlassVariant } from '../LiquidGlassSurface';

interface LiquidGlassButtonProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  variant?: LiquidGlassVariant;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: React.ReactNode;
}

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  label,
  icon,
  onPress,
  variant = 'lens',
  style,
  accessibilityLabel,
  children,
}) => {
  const { themeColors } = usePlayer();
  const [pressed, setPressed] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : undefined}
    >
      <LiquidGlassSurface
        variant={variant}
        pressed={pressed}
        borderRadius={RADII.pill}
        style={[styles.glassBtn, style]}
      >
        {children || (
          <View style={styles.btnInner}>
            {icon && <Ionicons name={icon} size={18} color={themeColors.textPrimary} />}
            {label && (
              <Text style={[styles.btnLabel, { color: themeColors.textPrimary }]}>{label}</Text>
            )}
          </View>
        )}
      </LiquidGlassSurface>
    </Pressable>
  );
};

interface LiquidGlassIconButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  size?: number;
  iconSize?: number;
  onPress: () => void;
  active?: boolean;
  variant?: LiquidGlassVariant;
  shimmer?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export const LiquidGlassIconButton: React.FC<LiquidGlassIconButtonProps> = ({
  icon,
  size = 44,
  iconSize = 20,
  onPress,
  active = false,
  variant = 'smoky',
  shimmer = false,
  accessibilityLabel,
  style,
  children,
}) => {
  const { themeColors, resolvedColorMode } = usePlayer();
  const isLight = resolvedColorMode === 'light';
  const [pressed, setPressed] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : undefined}
    >
      <LiquidGlassSurface
        variant={active ? 'capsule' : variant}
        pressed={pressed}
        shimmer={shimmer}
        borderRadius={size / 2}
        style={[
          styles.iconBtn,
          { width: size, height: size },
          style,
        ]}
      >
        {children || (
          <Ionicons
            name={icon}
            size={iconSize}
            color={active ? (isLight ? themeColors.accent : '#FFFFFF') : themeColors.textPrimary}
          />
        )}
      </LiquidGlassSurface>
    </Pressable>
  );
};

interface LiquidGlassSliderProps {
  value: number;
  onChange: (nextValue: number) => void;
  step?: number;
  accessibilityLabel?: string;
}

export const LiquidGlassSlider: React.FC<LiquidGlassSliderProps> = ({
  value,
  onChange,
  step = 0.05,
  accessibilityLabel,
}) => {
  const { themeColors, resolvedColorMode } = usePlayer();
  const isLight = resolvedColorMode === 'light';
  return (
    <View style={styles.sliderWrap}>
      <InteractiveSlider
        value={value}
        onChange={onChange}
        height={8}
        liquidGlass
        trackColor={isLight ? 'rgba(11, 11, 18, 0.14)' : 'rgba(255, 255, 255, 0.14)'}
        fillColor={isLight ? themeColors.textPrimary : '#FFFFFF'}
        step={step}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
};

export const LiquidGlassNavigationBar: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => (
  <LiquidGlassSurface variant="capsule" borderRadius={RADII.pill} style={style}>
    {children}
  </LiquidGlassSurface>
);

export const LiquidGlassMiniPlayer: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => (
  <LiquidGlassSurface variant="smoky" borderRadius={20} style={style}>
    {children}
  </LiquidGlassSurface>
);

interface LiquidGlassBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const LiquidGlassBottomSheet: React.FC<LiquidGlassBottomSheetProps> = ({
  visible,
  onClose,
  children,
}) => {
  const { resolvedColorMode } = usePlayer();
  const isLight = resolvedColorMode === 'light';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={[
          styles.sheetBackdrop,
          isLight && { backgroundColor: 'rgba(11, 11, 18, 0.36)' },
        ]}
        onPress={onClose}
      >
        <Pressable style={styles.sheetWrap} onPress={(e) => e.stopPropagation()}>
          <LiquidGlassSurface variant="sheet" borderRadius={28} style={styles.sheetCard}>
            <View
              style={[
                styles.sheetHandle,
                isLight && { backgroundColor: 'rgba(11, 11, 18, 0.22)' },
              ]}
            />
            {children}
          </LiquidGlassSurface>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

interface LiquidGlassSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  rightSlot?: React.ReactNode;
}

export const LiquidGlassSearchBar: React.FC<LiquidGlassSearchBarProps> = ({
  value,
  onChangeText,
  placeholder = 'Search…',
  rightSlot,
}) => {
  const { themeColors } = usePlayer();
  return (
    <LiquidGlassSurface variant="smoky" borderRadius={RADII.pill} style={styles.searchBar}>
      <Ionicons name="search" size={18} color={themeColors.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={themeColors.textMuted}
        style={[styles.searchInput, { color: themeColors.textPrimary }]}
      />
      {rightSlot}
    </LiquidGlassSurface>
  );
};

interface SegmentedOption<T extends string> {
  key: T;
  label: string;
  detail?: string;
}

interface LiquidGlassSegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  selectedKey: T;
  onSelect: (key: T) => void;
}

export function LiquidGlassSegmentedControl<T extends string>({
  options,
  selectedKey,
  onSelect,
}: LiquidGlassSegmentedControlProps<T>) {
  const { themeColors, resolvedColorMode } = usePlayer();
  const isLight = resolvedColorMode === 'light';
  return (
    <View style={styles.segmentWrap}>
      {options.map((opt) => {
        const active = opt.key === selectedKey;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onSelect(opt.key)}
            style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : undefined}
          >
            <LiquidGlassSurface
              variant={active ? 'lens' : 'smoky'}
              borderRadius={14}
              style={[
                styles.segmentItem,
                active && {
                  borderTopColor: isLight
                    ? 'rgba(11, 11, 18, 0.22)'
                    : 'rgba(255, 255, 255, 0.62)',
                },
              ]}
            >
              <Text style={[styles.segmentLabel, { color: themeColors.textPrimary }]}>
                {opt.label}
              </Text>
              {opt.detail && (
                <Text style={[styles.segmentDetail, { color: themeColors.textSecondary }]}>
                  {opt.detail}
                </Text>
              )}
            </LiquidGlassSurface>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  glassBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnLabel: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '700',
  },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderWrap: {
    paddingVertical: 4,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  sheetWrap: {
    width: '100%',
  },
  sheetCard: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    ...TYPOGRAPHY.body,
    paddingVertical: 2,
  },
  segmentWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  segmentItem: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 120,
    gap: 2,
  },
  segmentLabel: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '700',
  },
  segmentDetail: {
    ...TYPOGRAPHY.caption,
  },
});
