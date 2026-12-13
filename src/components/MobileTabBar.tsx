import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, LAYOUT, TYPOGRAPHY } from '../theme/tokens';
import { SpotifyLibraryIcon } from './SpotifyLibraryIcon';

export const MobileTabBar: React.FC = () => {
  const { route, navigate } = usePlayer();

  const tabs: Array<{
    name: 'home' | 'search' | 'library' | 'settings';
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }> = [
    { name: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { name: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
    { name: 'library', label: 'Your Library', icon: 'library-outline', activeIcon: 'library' },
    { name: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
  ];

  return (
    <View style={styles.bar}>
      {tabs.map((tab) => {
        const active = route.name === tab.name;
        return (
          <Pressable
            key={tab.name}
            onPress={() => navigate({ name: tab.name })}
            style={styles.tab}
          >
            {tab.name === 'library' ? (
              <SpotifyLibraryIcon
                size={22}
                color={active ? COLORS.textPrimary : COLORS.textSecondary}
                active={active}
              />
            ) : (
              <Ionicons
                name={active ? tab.activeIcon : tab.icon}
                size={22}
                color={active ? COLORS.textPrimary : COLORS.textSecondary}
              />
            )}
            <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    height: LAYOUT.mobileTabBarHeight,
    backgroundColor: 'rgba(12, 12, 12, 0.96)',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
  },
  label: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  labelActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
});
