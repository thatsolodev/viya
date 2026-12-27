import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';
import {
  LIGHT_COLORS,
  SUPER_AMOLED_COLORS,
  ThemePalette,
  ThemePreference,
} from '../theme/tokens';

interface ThemeContextValue {
  themeMode: ThemePreference;
  resolvedTheme: 'amoled' | 'light';
  isDark: boolean;
  colors: ThemePalette;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'system',
  resolvedTheme: 'amoled',
  isDark: true,
  colors: SUPER_AMOLED_COLORS,
});

export const ThemeProvider: React.FC<{
  themeMode?: ThemePreference;
  children: React.ReactNode;
}> = ({ themeMode = 'system', children }) => {
  const systemScheme = useColorScheme();

  const resolvedTheme: 'amoled' | 'light' =
    themeMode === 'system'
      ? systemScheme === 'light'
        ? 'light'
        : 'amoled'
      : themeMode;

  const isDark = resolvedTheme === 'amoled';
  const colors = isDark ? SUPER_AMOLED_COLORS : LIGHT_COLORS;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.backgroundColor = colors.bgBase;
      document.body.style.backgroundColor = colors.bgBase;
      document.body.style.color = colors.textPrimary;
    }
  }, [colors.bgBase, colors.textPrimary]);

  const value = useMemo(
    () => ({
      themeMode,
      resolvedTheme,
      isDark,
      colors,
    }),
    [themeMode, resolvedTheme, isDark, colors]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
