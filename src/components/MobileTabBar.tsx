import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlayer } from '../context/PlayerContext';
import { RADII, TYPOGRAPHY } from '../theme/tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { SpotifyLibraryIcon } from './SpotifyLibraryIcon';

export const MobileTabBar: React.FC = () => {
  const { route, navigate, themeColors, resolvedColorMode, settings } = usePlayer();
  const insets = useSafeAreaInsets();
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const isLight = resolvedColorMode === 'light';

  const barBg = isLight ? '#FFFFFF' : '#0C0C0E';

  const activePillBg = isLiquidGlass
    ? isLight
      ? 'rgba(11, 11, 18, 0.08)'
      : 'rgba(255, 255, 255, 0.12)'
    : isLight
      ? 'rgba(15, 23, 42, 0.08)'
      : 'rgba(255, 255, 255, 0.13)';

  const activePillBorder = isLiquidGlass
    ? isLight
      ? 'rgba(11, 11, 18, 0.12)'
      : 'rgba(255, 255, 255, 0.16)'
    : 'transparent';

  const tabLayoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const hasMeasuredRef = useRef(false);
  const [dropletReady, setDropletReady] = useState(false);
  const [dropletX] = useState(() => new Animated.Value(8));
  const [dropletStretch] = useState(() => new Animated.Value(1));

  const animateDropletTo = useCallback(
    (tabName: string, immediate = false) => {
      const box = tabLayoutsRef.current[tabName];
      if (!box) return;
      const targetX = box.x + Math.max(0, (box.width - 96) / 2);
      if (immediate || !hasMeasuredRef.current) {
        hasMeasuredRef.current = true;
        dropletX.setValue(targetX);
        dropletStretch.setValue(1);
        setDropletReady(true);
        return;
      }
      dropletX.stopAnimation();
      dropletStretch.stopAnimation();
      Animated.parallel([
        Animated.timing(dropletX, {
          toValue: targetX,
          duration: 190,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(dropletStretch, {
            toValue: 1.16,
            duration: 90,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.spring(dropletStretch, {
            toValue: 1,
            friction: 8,
            tension: 200,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    },
    [dropletX, dropletStretch]
  );

  useEffect(() => {
    animateDropletTo(route.name);
  }, [route.name, animateDropletTo]);

  const handleTabLayout = (name: string, e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    tabLayoutsRef.current[name] = { x, width };
    if (route.name === name) {
      animateDropletTo(name, !hasMeasuredRef.current);
    }
  };

  const tabs: {
    name: 'home' | 'search' | 'library' | 'settings';
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { name: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { name: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
    { name: 'library', label: 'Library', icon: 'library-outline', activeIcon: 'library' },
    { name: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
  ];

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
      pointerEvents="box-none"
    >
      <LiquidGlassSurface
        borderRadius={RADII.pill}
        fallbackBackgroundColor={barBg}
        style={[
          styles.floatingBar,
          {
            borderColor: themeColors.borderSubtle,
            shadowOpacity: isLight ? 0.12 : 0.38,
          },
        ]}
      >
        {dropletReady && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.dropletIndicator,
              {
                width: 96,
                backgroundColor: activePillBg,
                borderColor: activePillBorder,
                borderWidth: isLiquidGlass ? 1 : 0,
                transform: [{ translateX: dropletX }, { scaleX: dropletStretch }],
              },
            ]}
          />
        )}

        {tabs.map((tab) => {
          const active = route.name === tab.name;
          const iconColor = active ? themeColors.textPrimary : themeColors.textSecondary;

          return (
            <Pressable
              key={tab.name}
              onLayout={(e) => handleTabLayout(tab.name, e)}
              onPress={() => navigate({ name: tab.name })}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              style={({ pressed }) => [
                styles.tabItem,
                active && styles.tabItemActive,
                pressed && { opacity: 0.82, transform: [{ scale: 0.95 }] },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              {tab.name === 'library' ? (
                <SpotifyLibraryIcon size={21} color={iconColor} active={active} />
              ) : (
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={21}
                  color={iconColor}
                />
              )}
              {active && (
                <Text numberOfLines={1} style={[styles.activeLabel, { color: themeColors.textPrimary }]}>
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </LiquidGlassSurface>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 14,
    paddingTop: 4,
    backgroundColor: 'transparent',
  },
  floatingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
    position: 'relative',
  },
  dropletIndicator: {
    position: 'absolute',
    left: 0,
    top: 6,
    bottom: 6,
    borderRadius: RADII.pill,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 48,
    zIndex: 1,
  },
  tabItemActive: {
    paddingHorizontal: 16,
    gap: 8,
  },
  activeLabel: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '700',
    fontSize: 13,
  },
});
