export const COLORS = {
  // Core dark charcoal & near-black surfaces
  bgBase: '#000000',
  bgSurface: '#121212',
  bgElevated: '#181818',
  bgHover: '#282828',
  bgActive: '#2A2A2A',
  bgSubtle: '#1E1E1E',
  bgCardHeader: '#1A1A1A',
  bgPlaybackBar: '#000000',
  bgMiniPlayer: '#222224',
  bgInput: '#242424',

  // Text hierarchy
  textPrimary: '#FFFFFF',
  textSecondary: '#B3B3B3',
  textMuted: '#727272',
  textInverse: '#000000',

  // Brand & semantic accents
  accent: '#1DB954',
  accentHover: '#1ED760',
  accentMuted: 'rgba(29, 185, 84, 0.16)',
  danger: '#E91429',
  warning: '#F59B23',

  // Hairlines & borders
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderFocus: 'rgba(255, 255, 255, 0.32)',
  overlayDark: 'rgba(0, 0, 0, 0.55)',
} as const;

export const SPACING = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const RADII = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  pill: 9999,
} as const;

export const TYPOGRAPHY = {
  display: {
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '800' as const,
    letterSpacing: -1.2,
  },
  h1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700' as const,
    letterSpacing: -0.6,
  },
  h2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.4,
  },
  h3: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500' as const,
  },
  bodyRegular: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
  },
  bodySmall: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400' as const,
  },
  caption: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500' as const,
    letterSpacing: 0.2,
  },
} as const;

export const ICON_SIZES = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
} as const;

export const LAYOUT = {
  desktopBreakpoint: 900,
  sidebarWidth: 268,
  playbackBarHeight: 84,
  headerHeight: 64,
  mobileTabBarHeight: 58,
  mobileMiniPlayerHeight: 58,
  cardWidthDesktop: 182,
  cardWidthMobile: 152,
} as const;
