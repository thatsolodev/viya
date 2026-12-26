import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { ICON_SIZES, LAYOUT, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { Glass } from './Glass';
import { ViyaLogo } from './ViyaLogo';

interface TopBarProps {
  isDesktop: boolean;
  title?: string;
}

export const TopBar: React.FC<TopBarProps> = ({ isDesktop, title }) => {
  const {
    canGoBack,
    canGoForward,
    goBack,
    goForward,
    navigate,
    route,
    jamSession,
    setJamModalOpen,
    themeColors,
    resolvedColorMode,
    settings,
  } = usePlayer();
  const COLORS = themeColors;
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const styles = useMemo(
    () => createStyles(themeColors, isLiquidGlass, resolvedColorMode === 'light'),
    [themeColors, isLiquidGlass, resolvedColorMode]
  );

  return (
    <View style={[styles.bar, !isDesktop && styles.barMobile]}>
      <View style={styles.left}>
        {isDesktop ? (
          <Glass
            variant="smoky"
            borderRadius={RADII.pill}
            fallbackBackgroundColor={COLORS.bgSubtle}
            style={styles.navArrowsPill}
          >
            <Pressable
              onPress={goBack}
              disabled={!canGoBack}
              style={[
                styles.capsuleIconBtn,
                !canGoBack && styles.circleBtnDisabled,
                Platform.OS === 'web' && canGoBack ? ({ cursor: 'pointer' } as object) : null,
              ]}
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
            </Pressable>
            <Pressable
              onPress={goForward}
              disabled={!canGoForward}
              style={[
                styles.capsuleIconBtn,
                !canGoForward && styles.circleBtnDisabled,
                Platform.OS === 'web' && canGoForward ? ({ cursor: 'pointer' } as object) : null,
              ]}
              accessibilityLabel="Go forward"
            >
              <Ionicons name="chevron-forward" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </Glass>
        ) : (
          <Pressable
            onPress={() => navigate({ name: 'home' })}
            style={[
              styles.mobileBrand,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
          >
            <ViyaLogo size={26} />
            <Text style={styles.mobileBrandText}>Viya</Text>
          </Pressable>
        )}
      </View>

      <Glass
        variant="smoky"
        borderRadius={RADII.pill}
        fallbackBackgroundColor={COLORS.bgSubtle}
        style={styles.rightCapsule}
      >
        <Pressable
          onPress={() => setJamModalOpen(true)}
          style={[
            styles.capsuleAction,
            jamSession && styles.capsuleActionActive,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
          ]}
          accessibilityLabel="Audio Jam"
        >
          <Ionicons
            name="people-outline"
            size={ICON_SIZES.sm}
            color={jamSession ? COLORS.accent : COLORS.textPrimary}
          />
          {isDesktop && (
            <Text style={[styles.pillText, jamSession && { color: COLORS.accent }]}>
              {jamSession ? `Jam · ${jamSession.code}` : 'Jam'}
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => {
            if (route.name === 'queue') {
              goBack();
            } else {
              navigate({ name: 'queue' });
            }
          }}
          style={[
            styles.capsuleAction,
            route.name === 'queue' && styles.capsuleActionActive,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
          ]}
          accessibilityLabel="Open Queue"
        >
          <Ionicons
            name="list"
            size={ICON_SIZES.sm}
            color={route.name === 'queue' ? COLORS.accent : COLORS.textPrimary}
          />
          {isDesktop && <Text style={styles.pillText}>Queue</Text>}
        </Pressable>

        <Pressable
          onPress={() => {
            if (route.name === 'recent') {
              goBack();
            } else {
              navigate({ name: 'recent' });
            }
          }}
          style={[
            styles.capsuleIconBtn,
            route.name === 'recent' && styles.capsuleActionActive,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
          ]}
          accessibilityLabel="Recently played"
        >
          <Ionicons
            name="time-outline"
            size={18}
            color={route.name === 'recent' ? COLORS.accent : COLORS.textPrimary}
          />
        </Pressable>

        <Pressable
          onPress={() => {
            if (route.name === 'settings') {
              goBack();
            } else {
              navigate({ name: 'settings' });
            }
          }}
          style={[
            styles.capsuleIconBtn,
            route.name === 'settings' && styles.capsuleActionActive,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
          ]}
          accessibilityLabel="Open Settings"
        >
          <Ionicons
            name="settings-outline"
            size={18}
            color={route.name === 'settings' ? COLORS.accent : COLORS.textPrimary}
          />
        </Pressable>
      </Glass>
    </View>
  );
};

const createStyles = (
  COLORS: ThemePalette,
  isLiquidGlass = false,
  isLight = false
) => StyleSheet.create({
  bar: {
    height: LAYOUT.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
  },
  barMobile: {
    height: 54,
    paddingHorizontal: SPACING.md,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  navArrowsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    gap: 2,
  },
  rightCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    gap: 2,
  },
  capsuleIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 17,
  },
  capsuleActionActive: {
    backgroundColor: isLiquidGlass
      ? isLight
        ? 'rgba(11, 11, 18, 0.08)'
        : 'rgba(255, 255, 255, 0.16)'
      : COLORS.bgActive,
  },
  circleBtnDisabled: {
    opacity: 0.35,
  },
  mobileBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  mobileBrandText: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: COLORS.textInverse,
    fontWeight: '800',
    fontSize: 13,
  },
  mobileTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: isLiquidGlass
      ? isLight
        ? 'rgba(255,255,255,0.68)'
        : 'rgba(255,255,255,0.10)'
      : isLight
        ? COLORS.bgSubtle
        : 'rgba(0,0,0,0.55)',
    borderWidth: isLiquidGlass ? 1 : 0,
    borderColor: isLiquidGlass ? COLORS.borderSubtle : 'transparent',
  },
  iconPillActive: {
    backgroundColor: COLORS.bgActive,
  },
  pillText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
});
