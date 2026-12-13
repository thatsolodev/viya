import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, ICON_SIZES, LAYOUT, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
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
  } = usePlayer();

  return (
    <View style={[styles.bar, !isDesktop && styles.barMobile]}>
      <View style={styles.left}>
        {isDesktop ? (
          <View style={styles.navArrows}>
            <Pressable
              onPress={goBack}
              disabled={!canGoBack}
              style={[
                styles.circleBtn,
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
                styles.circleBtn,
                !canGoForward && styles.circleBtnDisabled,
                Platform.OS === 'web' && canGoForward ? ({ cursor: 'pointer' } as object) : null,
              ]}
              accessibilityLabel="Go forward"
            >
              <Ionicons name="chevron-forward" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => navigate({ name: 'home' })}
            style={[
              styles.mobileBrand,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
          >
            <ViyaLogo size={28} />
            <Text style={styles.mobileBrandText}>Viya</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.right}>
        <Pressable
          onPress={() => setJamModalOpen(true)}
          style={[
            styles.iconPill,
            jamSession && styles.iconPillActive,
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
            styles.iconPill,
            route.name === 'queue' && styles.iconPillActive,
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
            styles.circleBtn,
            route.name === 'recent' && styles.circleBtnActive,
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
            styles.circleBtn,
            route.name === 'settings' && styles.circleBtnActive,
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
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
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
  navArrows: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnDisabled: {
    opacity: 0.4,
  },
  circleBtnActive: {
    backgroundColor: COLORS.bgActive,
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
    backgroundColor: 'rgba(0,0,0,0.55)',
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
