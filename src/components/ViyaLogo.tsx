import React from 'react';
import { StyleSheet, View } from 'react-native';

interface ViyaLogoProps {
  size?: number;
}

/**
 * Brand mark matching Meld's Viya SVG logo:
 * 36x36 rounded square (#B4E874) with three #131811 equalizer bars.
 */
export const ViyaLogo: React.FC<ViyaLogoProps> = ({ size = 32 }) => {
  const scale = size / 36;
  const radius = 10 * scale;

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
      <View
        style={[
          styles.bar,
          {
            left: 9.5 * scale,
            top: 13.5 * scale,
            width: 3.4 * scale,
            height: 9 * scale,
            borderRadius: 1.7 * scale,
          },
        ]}
      />
      <View
        style={[
          styles.bar,
          {
            left: 16.3 * scale,
            top: 8.5 * scale,
            width: 3.4 * scale,
            height: 19 * scale,
            borderRadius: 1.7 * scale,
          },
        ]}
      />
      <View
        style={[
          styles.bar,
          {
            left: 23.1 * scale,
            top: 12 * scale,
            width: 3.4 * scale,
            height: 12 * scale,
            borderRadius: 1.7 * scale,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#B2E672',
    position: 'relative',
    overflow: 'hidden',
  },
  bar: {
    position: 'absolute',
    backgroundColor: '#131811',
  },
});
