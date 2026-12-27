import React from 'react';
import { StyleSheet, View } from 'react-native';

interface ViyaLogoProps {
  size?: number;
}

/**
 * Viya V-wave equalizer brand mark matching the app icon:
 * 8 rounded vertical bars in emerald-mint on pure black.
 */
export const ViyaLogo: React.FC<ViyaLogoProps> = ({ size = 32 }) => {
  const s = size / 36;
  const radius = 9 * s;
  const barW = 2.2 * s;

  // Symmetric 8-bar V-wave: (topY, height, color)
  const bars: Array<{ x: number; y: number; h: number; color: string }> = [
    { x: 5.5, y: 13.5, h: 7.0, color: '#2EE878' },
    { x: 9.0, y: 10.5, h: 12.5, color: '#45F16D' },
    { x: 12.5, y: 13.0, h: 12.5, color: '#1EE07E' },
    { x: 15.8, y: 15.5, h: 12.5, color: '#0FD985' },
    { x: 19.0, y: 15.5, h: 12.5, color: '#0FD985' },
    { x: 22.3, y: 13.0, h: 12.5, color: '#1EE07E' },
    { x: 25.8, y: 10.5, h: 12.5, color: '#45F16D' },
    { x: 29.3, y: 13.5, h: 7.0, color: '#2EE878' },
  ];

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
      ]}
      accessibilityLabel="Viya logo"
    >
      {bars.map((b, idx) => (
        <View
          key={idx}
          style={[
            styles.bar,
            {
              left: b.x * s,
              top: b.y * s,
              width: barW,
              height: b.h * s,
              borderRadius: barW / 2,
              backgroundColor: b.color,
            },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#000000',
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  bar: {
    position: 'absolute',
  },
});
