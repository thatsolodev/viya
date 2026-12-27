import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { ViyaLogo } from './ViyaLogo';
import { ViyaCursiveNativeView } from '../../modules/viya-potoken';

interface StartupSplashAnimationProps {
  onFinish: () => void;
}

let hasPlayedStartupSplash = false;

// Smooth connected cursive path spelling "Viya" (viewBox 0 0 360 150)
const VIYA_CURSIVE_PATH =
  'M 28 42 C 36 42, 46 88, 56 112 C 62 124, 68 124, 78 104 C 92 74, 110 38, 124 34 ' +
  'C 118 62, 116 92, 126 106 C 134 116, 146 112, 156 96 ' +
  'C 164 82, 168 68, 172 66 C 166 86, 168 108, 178 110 C 188 112, 198 96, 206 76 ' +
  'C 210 66, 212 66, 210 78 C 208 98, 214 110, 224 108 C 234 106, 244 86, 250 68 ' +
  'C 246 96, 246 126, 232 138 C 218 148, 204 138, 212 122 C 222 106, 254 96, 272 86 ' +
  'C 286 78, 294 64, 282 64 C 268 64, 260 88, 268 104 C 276 116, 292 108, 300 84 ' +
  'C 304 72, 306 74, 304 90 C 302 106, 314 114, 334 98';

const TOTAL_PATH_LEN = 1150;

/**
 * Apple "hello"-inspired cursive handwriting startup animation for Viya.
 * Uses true SVG stroke-dashoffset drawing on Web and a smooth calligraphic
 * left-to-right pen reveal on native mobile, then fades out into the app.
 */
export const StartupSplashAnimation: React.FC<StartupSplashAnimationProps> = ({ onFinish }) => {
  const { colors, isDark } = useTheme();
  const [overlayOpacity] = useState(() => new Animated.Value(1));
  const [logoScale] = useState(() => new Animated.Value(0.86));
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [revealProgress] = useState(() => new Animated.Value(0));
  const [webDashOffset, setWebDashOffset] = useState(TOTAL_PATH_LEN);
  const [dotOpacity, setDotOpacity] = useState(0);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    if (hasPlayedStartupSplash) {
      onFinishRef.current();
      return;
    }
    hasPlayedStartupSplash = true;
    let cancelled = false;
    let rafId = 0;
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const drawDurationMs = 1550;

    // Fade in brand mark gently
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        speed: 14,
        bounciness: 6,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    if (Platform.OS === 'web') {
      const step = () => {
        if (cancelled) return;
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const rawT = Math.min(1, (now - startTime) / drawDurationMs);
        const eased =
          rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        setWebDashOffset(Math.round(TOTAL_PATH_LEN * (1 - eased)));
        if (rawT >= 0.45) {
          setDotOpacity(Math.min(1, (rawT - 0.45) / 0.18));
        }
        if (rawT < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    } else {
      Animated.timing(revealProgress, {
        toValue: 1,
        duration: drawDurationMs,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }

    const fadeTimer = setTimeout(() => {
      if (cancelled) return;
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start(() => {
        if (!cancelled) onFinishRef.current();
      });
    }, 1850);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(fadeTimer);
    };
  }, [logoOpacity, logoScale, overlayOpacity, revealProgress]);

  const strokeColor = isDark ? '#FFFFFF' : '#111315';
  const nativeRevealWidth = revealProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 260],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        {
          backgroundColor: colors.bgBase,
          opacity: overlayOpacity,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.logoWrap,
          {
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
          },
        ]}
      >
        <ViyaLogo size={44} />
      </Animated.View>

      {Platform.OS === 'web' ? (
        <View style={styles.svgBox}>
          <svg
            width="320"
            height="140"
            viewBox="0 0 360 150"
            fill="none"
            style={{ overflow: 'visible' }}
          >
            <defs>
              <linearGradient id="viyaCursiveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={strokeColor} />
                <stop offset="72%" stopColor={strokeColor} />
                <stop offset="100%" stopColor={colors.accent} />
              </linearGradient>
            </defs>
            <path
              d={VIYA_CURSIVE_PATH}
              stroke="url(#viyaCursiveGrad)"
              strokeWidth="7.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={TOTAL_PATH_LEN}
              strokeDashoffset={webDashOffset}
            />
            <circle
              cx="175"
              cy="44"
              r="5.2"
              fill={colors.accent}
              opacity={dotOpacity}
            />
          </svg>
        </View>
      ) : ViyaCursiveNativeView ? (
        <View style={styles.svgBox}>
          <ViyaCursiveNativeView
            strokeColor={strokeColor}
            accentColor={colors.accent}
            style={{ width: 320, height: 140 }}
          />
        </View>
      ) : (
        <View style={styles.nativeScriptBox}>
          <Animated.View style={[styles.nativeClip, { width: nativeRevealWidth }]}>
            <Text style={[styles.nativeCursiveText, { color: strokeColor }]}>Viya</Text>
          </Animated.View>
        </View>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  logoWrap: {
    marginBottom: 4,
  },
  svgBox: {
    width: 320,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeScriptBox: {
    width: 260,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeClip: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeCursiveText: {
    fontSize: 64,
    fontStyle: 'italic',
    fontWeight: '700',
    letterSpacing: -1.5,
    fontFamily: 'serif',
    width: 260,
    textAlign: 'center',
  },
});
