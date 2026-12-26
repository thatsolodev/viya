import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { usePlayer } from '../context/PlayerContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface ViyaLoaderProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
  label?: string;
}

const BAR_WEIGHTS = [0.55, 0.9, 0.7, 1.0];

export const ViyaLoader: React.FC<ViyaLoaderProps> = ({
  size = 'medium',
  color,
  label,
}) => {
  const { themeColors } = usePlayer();
  const barColor = color || themeColors.accent;
  const barWidth = size === 'small' ? 3 : size === 'large' ? 5 : 4;
  const barHeight = size === 'small' ? 14 : size === 'large' ? 28 : 20;
  const gap = size === 'small' ? 2.5 : size === 'large' ? 4 : 3;

  const [bars] = useState(() => BAR_WEIGHTS.map((w) => new Animated.Value(w)));

  useEffect(() => {
    const animations = bars.map((val, idx) => {
      const lo = 0.28;
      const hi = BAR_WEIGHTS[idx];
      return Animated.loop(
        Animated.sequence([
          Animated.delay(idx * 90),
          Animated.timing(val, {
            toValue: hi,
            duration: 320,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(val, {
            toValue: lo,
            duration: 320,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ])
      );
    });
    for (const anim of animations) anim.start();
    return () => {
      for (const anim of animations) anim.stop();
    };
  }, [bars]);

  return (
    <View style={styles.wrap} accessibilityRole="progressbar">
      <View style={[styles.barsRow, { height: barHeight, gap }]}>
        {bars.map((val, idx) => (
          <Animated.View
            key={`bar-${idx}`}
            style={{
              width: barWidth,
              height: barHeight,
              borderRadius: RADII.pill,
              backgroundColor: barColor,
              transform: [{ scaleY: val }],
            }}
          />
        ))}
      </View>
      {label ? (
        <Text style={[styles.label, { color: themeColors.textSecondary }]}>{label}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...TYPOGRAPHY.caption,
  },
});
