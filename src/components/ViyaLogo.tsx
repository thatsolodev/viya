import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

interface ViyaLogoProps {
  size?: number;
}

const VIYA_ICON = require('../../assets/icon.png');

/**
 * Renders Viya's official rounded app icon across headers, sidebars, and brand marks.
 */
export const ViyaLogo: React.FC<ViyaLogoProps> = ({ size = 32 }) => {
  const radius = Math.round(size * 0.26);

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
      <Image
        source={VIYA_ICON}
        style={{ width: size, height: size }}
        resizeMode="cover"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
});
