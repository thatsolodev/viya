import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

interface SkeletonProps {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const SkeletonBlock: React.FC<SkeletonProps> = ({
  width,
  height,
  borderRadius = RADII.xs,
  style,
}) => {
  const [opacity] = useState(() => new Animated.Value(0.35));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.75, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.block,
        {
          width: width as number,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
};

export const HomeSectionSkeleton: React.FC = () => (
  <View style={styles.section}>
    <SkeletonBlock width={180} height={24} style={{ marginBottom: 14 }} />
    <View style={styles.row}>
      {[0, 1, 2, 3].map((idx) => (
        <View key={idx} style={styles.card}>
          <SkeletonBlock width={156} height={156} borderRadius={RADII.sm} />
          <SkeletonBlock width={120} height={14} style={{ marginTop: 10 }} />
          <SkeletonBlock width={90} height={12} style={{ marginTop: 6 }} />
        </View>
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({
  block: {
    backgroundColor: COLORS.bgSubtle,
  },
  section: {
    marginBottom: 28,
  },
  row: {
    flexDirection: 'row',
    gap: 16,
  },
  card: {
    padding: 12,
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.md,
  },
});
