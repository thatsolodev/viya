import React from 'react';
import { StyleSheet, View } from 'react-native';

interface SpotifyLibraryIconProps {
  size?: number;
  color: string;
  active?: boolean;
}

/**
 * Spotify-style "Your Library" icon: two vertical bars and one leaning bar,
 * outlined when inactive and filled when active.
 */
export const SpotifyLibraryIcon: React.FC<SpotifyLibraryIconProps> = ({
  size = 22,
  color,
  active = false,
}) => {
  const barWidth = Math.max(3, Math.round(size * 0.22));
  const barHeight = Math.round(size * 0.82);
  const gap = Math.max(2, Math.round(size * 0.1));
  const stroke = Math.max(1.5, Math.round(size * 0.08 * 10) / 10);
  const radius = Math.max(1, Math.round(size * 0.06));

  const barStyle = active
    ? { backgroundColor: color }
    : { borderWidth: stroke, borderColor: color, backgroundColor: 'transparent' };

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          gap,
        },
      ]}
    >
      <View
        style={[
          {
            width: barWidth,
            height: barHeight,
            borderRadius: radius,
          },
          barStyle,
        ]}
      />
      <View
        style={[
          {
            width: barWidth,
            height: barHeight,
            borderRadius: radius,
          },
          barStyle,
        ]}
      />
      <View
        style={[
          {
            width: barWidth,
            height: barHeight,
            borderRadius: radius,
            marginLeft: Math.max(1, Math.round(size * 0.06)),
            transform: [{ rotate: '-18deg' }],
          },
          barStyle,
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
