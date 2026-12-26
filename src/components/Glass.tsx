import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { usePlayer } from '../context/PlayerContext';
import { LIQUID_GLASS_TOKENS } from '../theme/tokens';

export type LiquidGlassVariant = 'smoky' | 'lens' | 'capsule' | 'sheet';

export interface GlassProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  borderRadius?: number;
  fallbackBackgroundColor?: string;
  forceGlass?: boolean;
  variant?: LiquidGlassVariant;
  pressed?: boolean;
  shimmer?: boolean;
  interactive?: boolean;
}

let cachedReduceMotion: boolean | null = null;
let cachedReduceTransparency: boolean | null = null;

/**
 * Unified <Glass> component:
 * - iOS 26+: native `expo-glass-effect` GlassView
 * - Android & older iOS: `expo-blur` BlurView + translucent smoky tint + specular rim + soft shadow
 * - Web/Electron: backdrop-filter blur + saturate + directional specular inset highlights
 * - Reduce Transparency: solid high-contrast fallback
 */
export const Glass: React.FC<GlassProps> = ({
  children,
  style,
  intensity,
  borderRadius = 24,
  fallbackBackgroundColor,
  forceGlass = false,
  variant = 'smoky',
  pressed = false,
  shimmer = false,
  interactive = false,
}) => {
  const { themeColors, settings, resolvedColorMode } = usePlayer();
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass' || forceGlass;
  const isLight = resolvedColorMode === 'light';
  const [reduceMotion, setReduceMotion] = useState(cachedReduceMotion ?? false);
  const [reduceTransparency, setReduceTransparency] = useState(cachedReduceTransparency ?? false);
  const [pressScale] = useState(() => new Animated.Value(1));
  const [pressBrighten] = useState(() => new Animated.Value(0));
  const [shimmerAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let mounted = true;
    if (cachedReduceMotion === null) {
      AccessibilityInfo.isReduceMotionEnabled?.()
        .then((v) => {
          cachedReduceMotion = Boolean(v);
          if (mounted) setReduceMotion(cachedReduceMotion);
        })
        .catch(() => { });
    }
    if (cachedReduceTransparency === null && Platform.OS === 'ios' && AccessibilityInfo.isReduceTransparencyEnabled) {
      AccessibilityInfo.isReduceTransparencyEnabled()
        .then((v) => {
          cachedReduceTransparency = Boolean(v);
          if (mounted) setReduceTransparency(cachedReduceTransparency);
        })
        .catch(() => { });
    }
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      pressScale.setValue(1);
      pressBrighten.setValue(pressed ? 1 : 0);
      return;
    }
    Animated.parallel([
      Animated.spring(pressScale, {
        toValue: pressed ? 0.94 : 1,
        friction: 6,
        tension: 240,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(pressBrighten, {
        toValue: pressed ? 1 : 0,
        duration: pressed ? 90 : 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [pressed, reduceMotion, pressScale, pressBrighten]);

  useEffect(() => {
    if (!shimmer || !isLiquidGlass || reduceMotion) {
      shimmerAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 3600,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 3600,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer, isLiquidGlass, reduceMotion, shimmerAnim]);

  if (!isLiquidGlass) {
    return (
      <View
        style={[
          {
            borderRadius,
            backgroundColor: fallbackBackgroundColor || themeColors.bgElevated,
            borderColor: themeColors.borderSubtle,
          },
          style,
        ]}
      >
        {children}
      </View>
    );
  }

  // Native iOS 26+ Liquid Glass via expo-glass-effect
  const nativeGlassAvailable =
    Platform.OS === 'ios' && !reduceTransparency && isLiquidGlassAvailable();

  if (nativeGlassAvailable) {
    return (
      <Animated.View
        style={[
          styles.nativeClip,
          { borderRadius, transform: [{ scale: pressScale }] },
          style,
        ]}
      >
        <GlassView
          glassEffectStyle={variant === 'lens' || variant === 'capsule' ? 'regular' : 'clear'}
          isInteractive={interactive || variant === 'lens'}
          colorScheme={isLight ? 'light' : 'dark'}
          tintColor={
            isLight
              ? 'rgba(255, 255, 255, 0.48)'
              : variant === 'lens'
                ? 'rgba(255, 255, 255, 0.10)'
                : 'rgba(255, 255, 255, 0.04)'
          }
          style={[StyleSheet.absoluteFill, { borderRadius }]}
        />
        {children}
      </Animated.View>
    );
  }

  const isRegular = variant === 'lens' || variant === 'capsule';
  const smokyBg = reduceTransparency
    ? isLight
      ? 'rgba(250, 250, 253, 0.96)'
      : '#14141C'
    : variant === 'sheet'
      ? isLight
        ? LIQUID_GLASS_TOKENS.sheetFillLight
        : LIQUID_GLASS_TOKENS.sheetFillDark
      : isRegular
        ? isLight
          ? LIQUID_GLASS_TOKENS.regularFillLight
          : LIQUID_GLASS_TOKENS.regularFillDark
        : isLight
          ? LIQUID_GLASS_TOKENS.floatingFillLight
          : LIQUID_GLASS_TOKENS.floatingFillDark;

  const borderColor = isLight
    ? isRegular
      ? LIQUID_GLASS_TOKENS.regularBorderLight
      : LIQUID_GLASS_TOKENS.floatingBorderLight
    : isRegular
      ? LIQUID_GLASS_TOKENS.regularBorderDark
      : LIQUID_GLASS_TOKENS.floatingBorderDark;

  const glassTint = isLight ? 'light' : 'dark';
  const glassIntensity =
    intensity ??
    (isRegular
      ? LIQUID_GLASS_TOKENS.blurIntensityRegular
      : LIQUID_GLASS_TOKENS.blurIntensityFloating);

  const webBlurPx = isRegular ? '20px' : '34px';
  const webGlassStyle =
    Platform.OS === 'web'
      ? ({
        ...(reduceTransparency
          ? null
          : {
            backdropFilter: `blur(${webBlurPx}) saturate(160%)`,
            WebkitBackdropFilter: `blur(${webBlurPx}) saturate(160%)`,
          }),
        boxShadow: isLight
          ? isRegular
            ? '0 4px 14px rgba(20, 20, 45, 0.10)'
            : '0 8px 24px rgba(20, 20, 45, 0.14)'
          : '0 10px 28px rgba(0, 0, 0, 0.45)',
      } as object)
      : null;

  const nativeShadowStyle = isLight
    ? {
      shadowColor: '#14142D',
      shadowOffset: { width: 0, height: isRegular ? 4 : 8 },
      shadowOpacity: isRegular ? 0.10 : 0.14,
      shadowRadius: isRegular ? 14 : 24,
      elevation: isRegular ? 4 : 8,
    }
    : null;

  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.04, 0.14],
  });

  return (
    <Animated.View
      style={[
        styles.clipWrap,
        {
          borderRadius,
          backgroundColor: smokyBg,
          borderColor,
          transform: [{ scale: pressScale }],
        },
        nativeShadowStyle,
        webGlassStyle,
        style,
      ]}
    >
      {!reduceTransparency && Platform.OS !== 'web' && (
        <BlurView
          intensity={glassIntensity}
          tint={glassTint}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
      )}

      {/* 1px top highlight inset 13px each side per Liquid Glass spec */}
      <View
        pointerEvents="none"
        style={[
          styles.topSpecularRim,
          {
            marginHorizontal: 13,
            backgroundColor: isLight
              ? LIQUID_GLASS_TOKENS.highlightLight
              : LIQUID_GLASS_TOKENS.highlightDark,
          },
        ]}
      />

      {shimmer && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#FFFFFF',
              opacity: shimmerOpacity,
            },
          ]}
        />
      )}

      {/* Brighten overlay on press */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: '#FFFFFF',
            opacity: pressBrighten.interpolate({
              inputRange: [0, 1],
              outputRange: [0, isLight ? 0.24 : 0.14],
            }),
          },
        ]}
      />

      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  nativeClip: {
    overflow: 'hidden',
  },
  clipWrap: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  topSpecularRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.75,
  },
});
