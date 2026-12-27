export type ThemePreference = 'system' | 'amoled' | 'light';

export interface ThemePalette {
  bgBase: string;
  bgSurface: string;
  bgElevated: string;
  bgHover: string;
  bgActive: string;
  bgSubtle: string;
  bgCardHeader: string;
  bgPlaybackBar: string;
  bgMiniPlayer: string;
  bgInput: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  onPrimary: string;
  accent: string;
  accentHover: string;
  accentMuted: string;
  danger: string;
  warning: string;
  borderSubtle: string;
  borderFocus: string;
  overlayDark: string;
}

export const SUPER_AMOLED_COLORS: ThemePalette = {
  // Super AMOLED palette matched to the emerald-mint Viya logo
  bgBase: '#000000',
  bgSurface: '#000000',
  bgElevated: '#121214',
  bgHover: '#1C1C1F',
  bgActive: '#262629',
  bgSubtle: '#141416',
  bgCardHeader: '#141416',
  bgPlaybackBar: '#000000',
  bgMiniPlayer: '#141416',
  bgInput: '#1C1C1F',

  // Text hierarchy
  textPrimary: '#FFFFFF',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  textInverse: '#05140C',

  // Brand & semantic accents (emerald-mint from logo)
  primary: '#19E07A',
  onPrimary: '#05140C',
  accent: '#19E07A',
  accentHover: '#38EF8B',
  accentMuted: 'rgba(25, 224, 122, 0.14)',
  danger: '#EF4444',
  warning: '#F59E0B',

  // Neutral hairlines & borders
  borderSubtle: 'rgba(255, 255, 255, 0.09)',
  borderFocus: 'rgba(255, 255, 255, 0.34)',
  overlayDark: 'rgba(0, 0, 0, 0.65)',
};

export const LIGHT_COLORS: ThemePalette = {
  // Clean Light palette matched to the emerald-mint Viya logo
  bgBase: '#F6F7F9',
  bgSurface: '#FFFFFF',
  bgElevated: '#FFFFFF',
  bgHover: '#ECEEF2',
  bgActive: '#E2E5EB',
  bgSubtle: '#F0F2F5',
  bgCardHeader: '#F7F8FA',
  bgPlaybackBar: '#FFFFFF',
  bgMiniPlayer: '#FFFFFF',
  bgInput: '#ECEEF2',

  textPrimary: '#111315',
  textSecondary: '#525866',
  textMuted: '#7A8291',
  textInverse: '#FFFFFF',

  primary: '#19E07A',
  onPrimary: '#05140C',
  accent: '#0E9F6E',
  accentHover: '#0A855C',
  accentMuted: 'rgba(14, 159, 110, 0.12)',
  danger: '#DC2626',
  warning: '#D97706',

  borderSubtle: 'rgba(17, 19, 21, 0.09)',
  borderFocus: 'rgba(17, 19, 21, 0.28)',
  overlayDark: 'rgba(17, 19, 21, 0.45)',
};

export const COLORS = SUPER_AMOLED_COLORS;

export const SPACING = {
  xxs: 4,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 40,
  xxl: 40,
  xxxl: 48,
} as const;

export const RADII = {
  xs: 4,
  sm: 4,
  md: 10,
  lg: 10,
  pill: 999,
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
