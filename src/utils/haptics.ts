import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Triggers a light tactile impact on supported native devices (iOS/Android).
 * Safe no-op on web or unsupported hardware.
 */
export function triggerLightHaptic(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
