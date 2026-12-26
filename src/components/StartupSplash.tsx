import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { usePlayer } from '../context/PlayerContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const VIYA_CURSIVE_PATH =
  'M 46 82 C 56 66, 68 64, 72 78 C 78 96, 84 118, 96 118 C 108 118, 122 86, 130 68 C 134 60, 126 76, 136 82 C 146 88, 160 76, 168 68 C 162 84, 156 108, 164 116 C 172 124, 190 100, 202 74 C 196 92, 192 112, 204 116 C 216 120, 232 94, 240 70 C 234 96, 224 134, 214 148 C 206 160, 190 156, 194 142 C 198 126, 228 106, 256 88 C 272 78, 294 64, 304 72 C 296 66, 274 74, 268 96 C 262 114, 276 122, 288 112 C 298 104, 308 84, 312 72 C 306 90, 300 110, 310 116 C 320 122, 342 104, 358 92';

export const StartupSplash: React.FC = () => {
  const { themeColors } = usePlayer();
  const { width } = useWindowDimensions();
  const [visible, setVisible] = useState(true);
  const [fadeOut] = useState(() => new Animated.Value(1));
  const [exitScale] = useState(() => new Animated.Value(1));
  const [strokeOffset] = useState(() => new Animated.Value(1200));
  const [dotOpacity] = useState(() => new Animated.Value(0));
  const [dotRadius] = useState(() => new Animated.Value(0));
  const [taglineOpacity] = useState(() => new Animated.Value(0));

  const strokeStart = '#1DB954';
  const strokeMid = '#a6e250';
  const strokeEnd = '#FFFFFF';
  const dotColor = '#1DB954';

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    const sequence = Animated.parallel([
      Animated.timing(strokeOffset, {
        toValue: 0,
        duration: 2100,
        easing: Easing.bezier(0.37, 0, 0.22, 1),
        useNativeDriver: false,
      }),
      Animated.sequence([
        Animated.delay(1000),
        Animated.parallel([
          Animated.timing(dotOpacity, {
            toValue: 1,
            duration: 260,
            useNativeDriver: false,
          }),
          Animated.spring(dotRadius, {
            toValue: 6,
            tension: 180,
            friction: 8,
            useNativeDriver: false,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(900),
        Animated.timing(taglineOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
    ]);

    sequence.start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(fadeOut, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: useNative,
        }),
        Animated.timing(exitScale, {
          toValue: 1.03,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: useNative,
        }),
      ]).start(() => setVisible(false));
    }, 2450);

    return () => {
      clearTimeout(timer);
      sequence.stop();
    };
  }, [fadeOut, exitScale, strokeOffset, dotOpacity, dotRadius, taglineOpacity]);

  if (!visible) return null;

  const dismiss = () => {
    Animated.timing(fadeOut, {
      toValue: 0,
      duration: 200,
      useNativeDriver: Platform.OS !== 'web',
    }).start(() => setVisible(false));
  };

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          backgroundColor: themeColors.bgBase,
          opacity: fadeOut,
          transform: [{ scale: exitScale }],
        },
      ]}
    >
      <Pressable style={styles.centerWrap} onPress={dismiss}>
        <View style={styles.card}>
          {Platform.OS === 'web' ? (
            <View style={styles.svgHost}>
              <style>{`
                @keyframes viyaDrawStroke { to { stroke-dashoffset: 0; } }
                @keyframes viyaPopDot {
                  0% { opacity: 0; transform: scale(0) translateY(8px); }
                  100% { opacity: 1; transform: scale(1) translateY(0); }
                }
              `}</style>
              <svg viewBox="0 0 400 185" style={{ width: 'min(78vw, 320px)', overflow: 'visible' }}>
                <defs>
                  <linearGradient id="viyaThemeStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={strokeStart} />
                    <stop offset="48%" stopColor={strokeMid} />
                    <stop offset="100%" stopColor={strokeEnd} />
                  </linearGradient>
                </defs>
                <path
                  d={VIYA_CURSIVE_PATH}
                  fill="none"
                  stroke="url(#viyaThemeStroke)"
                  strokeWidth={11}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={1200}
                  strokeDashoffset={1200}
                  style={{
                    filter: `drop-shadow(0 6px 18px ${themeColors.accentMuted})`,
                    animation: 'viyaDrawStroke 2.2s cubic-bezier(0.37, 0, 0.22, 1) forwards',
                  }}
                />
                <circle
                  cx={174}
                  cy={46}
                  r={6}
                  fill={dotColor}
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: 'center',
                    opacity: 0,
                    animation: 'viyaPopDot 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) 1.05s forwards',
                  }}
                />
              </svg>
            </View>
          ) : (
            <View style={styles.svgHost}>
              <Svg
                viewBox="0 0 400 185"
                width={Math.min(width * 0.78, 320)}
                height={Math.round((Math.min(width * 0.78, 320) * 185) / 400)}
              >
                <Defs>
                  <LinearGradient id="viyaNativeStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <Stop offset="0%" stopColor={strokeStart} />
                    <Stop offset="48%" stopColor={strokeMid} />
                    <Stop offset="100%" stopColor={strokeEnd} />
                  </LinearGradient>
                </Defs>
                <AnimatedPath
                  d={VIYA_CURSIVE_PATH}
                  fill="none"
                  stroke="url(#viyaNativeStroke)"
                  strokeWidth={11}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="1200"
                  strokeDashoffset={strokeOffset}
                />
                <AnimatedCircle
                  cx={174}
                  cy={46}
                  r={dotRadius}
                  fill={dotColor}
                  opacity={dotOpacity}
                />
              </Svg>
            </View>
          )}
          <Animated.Text
            style={[
              styles.tagline,
              { color: themeColors.textSecondary, opacity: taglineOpacity },
            ]}
          >
            Music, flowing seamlessly
          </Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWrap: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  svgHost: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagline: {
    ...TYPOGRAPHY.caption,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
});
