import type { AppThemeOption } from '../types/music';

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
  accent: string;
  accentHover: string;
  accentMuted: string;
  danger: string;
  warning: string;
  borderSubtle: string;
  borderFocus: string;
  overlayDark: string;
}

export const AMOLED_THEME: ThemePalette = {
  bgBase: '#000000',
  bgSurface: '#000000',
  bgElevated: '#070707',
  bgHover: '#141414',
  bgActive: '#1A1A1A',
  bgSubtle: '#0A0A0A',
  bgCardHeader: '#050505',
  bgPlaybackBar: '#000000',
  bgMiniPlayer: '#090909',
  bgInput: '#0F0F0F',
  textPrimary: '#FFFFFF',
  textSecondary: '#A8A8A8',
  textMuted: '#686868',
  textInverse: '#000000',
  accent: '#1DB954',
  accentHover: '#1ED760',
  accentMuted: 'rgba(29, 185, 84, 0.18)',
  danger: '#E91429',
  warning: '#F59B23',
  borderSubtle: 'rgba(255, 255, 255, 0.07)',
  borderFocus: 'rgba(255, 255, 255, 0.30)',
  overlayDark: 'rgba(0, 0, 0, 0.72)',
};

export const AMOLED_LIGHT_THEME: ThemePalette = {
  bgBase: '#FFFFFF',
  bgSurface: '#FFFFFF',
  bgElevated: '#F7F8FA',
  bgHover: '#EFF1F5',
  bgActive: '#E4E7EC',
  bgSubtle: '#F2F4F7',
  bgCardHeader: '#FAFAFA',
  bgPlaybackBar: '#FFFFFF',
  bgMiniPlayer: '#FFFFFF',
  bgInput: '#F2F4F7',
  textPrimary: '#000000',
  textSecondary: '#4B5563',
  textMuted: '#71717A',
  textInverse: '#FFFFFF',
  accent: '#1DB954',
  accentHover: '#16A34A',
  accentMuted: 'rgba(29, 185, 84, 0.14)',
  danger: '#DC2626',
  warning: '#D97706',
  borderSubtle: 'rgba(0, 0, 0, 0.09)',
  borderFocus: 'rgba(0, 0, 0, 0.28)',
  overlayDark: 'rgba(0, 0, 0, 0.38)',
};

export const LIQUID_GLASS_DARK_THEME: ThemePalette = {
  bgBase: '#06060A',
  bgSurface: '#0E0E14',
  bgElevated: 'rgba(255, 255, 255, 0.065)',
  bgHover: 'rgba(255, 255, 255, 0.10)',
  bgActive: 'rgba(255, 255, 255, 0.12)',
  bgSubtle: 'rgba(255, 255, 255, 0.09)',
  bgCardHeader: '#0E0E14',
  bgPlaybackBar: 'rgba(40, 40, 48, 0.55)',
  bgMiniPlayer: 'rgba(40, 40, 48, 0.55)',
  bgInput: 'rgba(255, 255, 255, 0.09)',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(255, 255, 255, 0.62)',
  textMuted: 'rgba(255, 255, 255, 0.42)',
  textInverse: '#06060A',
  accent: '#FF5C7A',
  accentHover: '#FF8FA3',
  accentMuted: 'rgba(255, 92, 122, 0.18)',
  danger: '#FF5C7A',
  warning: '#FFA53D',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderFocus: 'rgba(255, 255, 255, 0.22)',
  overlayDark: 'rgba(6, 6, 10, 0.72)',
};

export const LIQUID_GLASS_LIGHT_THEME: ThemePalette = {
  bgBase: '#ECEEF4',
  bgSurface: '#F4F5FA',
  bgElevated: 'rgba(255, 255, 255, 0.78)',
  bgHover: 'rgba(11, 11, 18, 0.06)',
  bgActive: 'rgba(11, 11, 18, 0.09)',
  bgSubtle: 'rgba(11, 11, 18, 0.05)',
  bgCardHeader: '#FFFFFF',
  bgPlaybackBar: 'rgba(255, 255, 255, 0.76)',
  bgMiniPlayer: 'rgba(255, 255, 255, 0.78)',
  bgInput: 'rgba(255, 255, 255, 0.78)',
  textPrimary: '#0B0B12',
  textSecondary: 'rgba(11, 11, 18, 0.68)',
  textMuted: 'rgba(11, 11, 18, 0.45)',
  textInverse: '#FFFFFF',
  accent: '#B80F3D',
  accentHover: '#FF5C7A',
  accentMuted: 'rgba(255, 92, 122, 0.15)',
  danger: '#B80F3D',
  warning: '#D97706',
  borderSubtle: 'rgba(11, 11, 18, 0.10)',
  borderFocus: 'rgba(11, 11, 18, 0.26)',
  overlayDark: 'rgba(11, 11, 18, 0.36)',
};

export const THEMES: Record<AppThemeOption, ThemePalette> = {
  amoled: AMOLED_THEME,
  'liquid-glass': LIQUID_GLASS_DARK_THEME,
};

export const LIQUID_GLASS_TOKENS = {
  backdropDark: '#06060A',
  backdropLight: '#F4F4F8',
  // Regular glass (chips, buttons, capsules): blur 40 (~20px)
  regularFillDark: 'rgba(255, 255, 255, 0.09)',
  regularBorderDark: 'rgba(255, 255, 255, 0.15)',
  regularFillLight: 'rgba(255, 255, 255, 0.68)',
  regularBorderLight: 'rgba(11, 11, 18, 0.10)',
  // Floating glass (tab bar, mini player, menus): blur 70 (~34px)
  floatingFillDark: 'rgba(40, 40, 48, 0.55)',
  floatingBorderDark: 'rgba(255, 255, 255, 0.16)',
  floatingFillLight: 'rgba(255, 255, 255, 0.76)',
  floatingBorderLight: 'rgba(11, 11, 18, 0.12)',
  // Sheet glass (bottom action sheets): radius 34
  sheetFillDark: 'rgba(28, 26, 34, 0.92)',
  sheetFillLight: 'rgba(250, 250, 253, 0.92)',
  // Top highlight (1px inset 13px each side)
  highlightDark: 'rgba(255, 255, 255, 0.22)',
  highlightLight: '#FFFFFF',
  // Active tab pill
  activeTabBgDark: 'rgba(255, 255, 255, 0.12)',
  activeTabBgLight: 'rgba(11, 11, 18, 0.08)',
  // Blur intensities from Expo scale in design sheet
  blurIntensityRegular: 40,
  blurIntensityFloating: 70,
  springPressScale: 0.962,
} as const;

export function getThemeColors(
  theme: AppThemeOption = 'amoled',
  colorMode: 'dark' | 'light' = 'dark'
): ThemePalette {
  if (theme === 'liquid-glass') {
    return colorMode === 'light' ? LIQUID_GLASS_LIGHT_THEME : LIQUID_GLASS_DARK_THEME;
  }
  return colorMode === 'light' ? AMOLED_LIGHT_THEME : AMOLED_THEME;
}

export const COLORS: ThemePalette = { ...AMOLED_THEME };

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
