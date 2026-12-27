import React from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { SpotifyLibraryIcon } from './SpotifyLibraryIcon';

export const MobileTabBar: React.FC = () => {
  const { route, navigate, settings } = usePlayer();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const tabs: Array<{
    name: 'home' | 'search' | 'library' | 'settings';
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }> = [
    { name: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { name: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
    { name: 'library', label: 'Library', icon: 'library-outline', activeIcon: 'library' },
    { name: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
  ];

  const bottomOffset = Math.max(insets.bottom, 10);

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingBottom: bottomOffset,
        },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.bgElevated,
            borderColor: colors.borderSubtle,
            shadowColor: '#17140F',
            shadowOpacity: isDark ? 0 : 0.08,
            shadowRadius: isDark ? 0 : 12,
            shadowOffset: { width: 0, height: 4 },
            elevation: isDark ? 0 : 4,
          },
        ]}
      >
        {tabs.map((tab) => {
          const active = route.name === tab.name;
          const activePillBg = isDark ? colors.bgActive : colors.primary;
          const activeFg = isDark ? colors.accent : colors.onPrimary;
          const iconColor = active ? activeFg : colors.textSecondary;

          return (
            <Pressable
              key={tab.name}
              onPress={() => {
                if (settings.hardwareAcceleration && Platform.OS !== 'web') {
                  LayoutAnimation.configureNext({
                    duration: 210,
                    update: { type: LayoutAnimation.Types.easeInEaseOut },
                    create: {
                      type: LayoutAnimation.Types.easeInEaseOut,
                      property: LayoutAnimation.Properties.opacity,
                    },
                  });
                }
                navigate({ name: tab.name });
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              style={({ pressed }) => [
                styles.tab,
                active && [styles.tabActive, { backgroundColor: activePillBg }],
                pressed && { opacity: 0.8 },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              {tab.name === 'library' ? (
                <SpotifyLibraryIcon size={20} color={iconColor} active={active} />
              ) : (
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={20}
                  color={iconColor}
                />
              )}
              {active && (
                <Text numberOfLines={1} style={[styles.labelActive, { color: activeFg }]}>
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: SPACING.md,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },
  bar: {
    height: 60,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    paddingHorizontal: 16,
    borderRadius: RADII.pill,
    gap: 7,
  },
  tabActive: {
    paddingHorizontal: 18,
  },
  labelActive: {
    ...TYPOGRAPHY.bodySmall,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});
