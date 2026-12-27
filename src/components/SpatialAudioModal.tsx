import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import {
  SPATIAL_PRESETS,
  SpatialAudioRuntimeStatus,
  spatialAudioEngine,
} from '../audio/spatialAudioEngine';
import { SpatialAudioPreset, SpatialAudioSettings } from '../types/music';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { InteractiveSlider } from './InteractiveSlider';

interface SpatialAudioModalProps {
  visible: boolean;
  onClose: () => void;
}

const DEFAULT_SPATIAL: SpatialAudioSettings = {
  enabled: false,
  abBypass: false,
  preset: 'music',
  width: 0.72,
  height: 0.58,
  roomSize: 0.32,
  bass: 0.55,
};

export const SpatialAudioModal: React.FC<SpatialAudioModalProps> = ({ visible, onClose }) => {
  const { settings, updateSettings, notify } = usePlayer();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<SpatialAudioRuntimeStatus | null>(null);

  const spatial: SpatialAudioSettings = {
    ...DEFAULT_SPATIAL,
    ...(settings.spatialAudio || {}),
  };

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void spatialAudioEngine.getStatus().then((res) => {
      if (active) setStatus(res);
    });
    return () => {
      active = false;
    };
  }, [visible, spatial.enabled, spatial.abBypass]);

  const patchSpatial = (patch: Partial<SpatialAudioSettings>) => {
    updateSettings({
      spatialAudio: {
        ...spatial,
        ...patch,
      },
    });
  };

  const selectPreset = (presetKey: SpatialAudioPreset) => {
    const p = SPATIAL_PRESETS[presetKey];
    patchSpatial({
      preset: presetKey,
      width: p.width,
      height: p.height,
      roomSize: p.roomSize,
      bass: p.bass,
      enabled: true,
      abBypass: false,
    });
    notify(`3D Spatial Audio: ${p.label}`);
  };

  const isBypassedForSpeaker = Boolean(status?.bypassedForSpeaker);
  const isActuallyProcessing = spatial.enabled && !spatial.abBypass && !isBypassedForSpeaker;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlayDark }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bgElevated,
              borderColor: colors.borderSubtle,
              paddingBottom: Math.max(insets.bottom + 16, SPACING.xl),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.badgeIcon, { backgroundColor: colors.accentMuted }]}>
                <Ionicons name="headset" size={20} color={colors.accent} />
              </View>
              <View>
                <Text style={[styles.title, { color: colors.textPrimary }]}>3D Spatial Audio</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  Real-time HRTF binaural stage
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.bgHover },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
              accessibilityLabel="Close 3D Spatial Audio"
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Master Toggle + A/B Comparison */}
            <View style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle }]}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                    Enable 3D Spatial Audio
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                    {isBypassedForSpeaker
                      ? 'Auto-bypassed on mono/phone speaker'
                      : isActuallyProcessing
                        ? 'Active · 7-channel HRTF + bass management'
                        : spatial.abBypass && spatial.enabled
                          ? 'A/B Bypass active (matched volume)'
                          : 'Off · Standard stereo output'}
                  </Text>
                </View>
                <Switch
                  value={spatial.enabled}
                  onValueChange={(val) => {
                    patchSpatial({ enabled: val, abBypass: false });
                    notify(val ? '3D Spatial Audio enabled' : '3D Spatial Audio off');
                  }}
                  trackColor={{ false: isDark ? '#3E3E3E' : '#D1D5DB', true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.abRow}>
                <Pressable
                  disabled={!spatial.enabled}
                  onPress={() => patchSpatial({ abBypass: !spatial.abBypass })}
                  style={[
                    styles.abBtn,
                    {
                      backgroundColor: spatial.abBypass ? colors.warning : colors.bgHover,
                      opacity: spatial.enabled ? 1 : 0.45,
                    },
                  ]}
                >
                  <Ionicons
                    name="swap-horizontal"
                    size={16}
                    color={spatial.abBypass ? '#000000' : colors.textPrimary}
                  />
                  <Text
                    style={[
                      styles.abText,
                      { color: spatial.abBypass ? '#000000' : colors.textPrimary },
                    ]}
                  >
                    {spatial.abBypass ? 'A/B: Original Stereo (Bypassed)' : 'A/B Compare (Tap for Original)'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Presets */}
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>PRESETS</Text>
            <View style={styles.presetGrid}>
              {(Object.keys(SPATIAL_PRESETS) as SpatialAudioPreset[]).map((key) => {
                const item = SPATIAL_PRESETS[key];
                const active = spatial.preset === key && spatial.enabled;
                return (
                  <Pressable
                    key={key}
                    onPress={() => selectPreset(key)}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: active ? colors.accentMuted : colors.bgSurface,
                        borderColor: active ? colors.accent : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetTitle,
                        { color: active ? colors.accent : colors.textPrimary },
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Text style={[styles.presetDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                      {item.description}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Sliders */}
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>STAGE TUNING</Text>
            <View style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle }]}>
              <SliderRow
                label="Width (Surround ±110°)"
                value={spatial.width}
                onChange={(v) => patchSpatial({ width: v })}
                colors={colors}
              />
              <SliderRow
                label="Height (Elevation +45°)"
                value={spatial.height}
                onChange={(v) => patchSpatial({ height: v })}
                colors={colors}
              />
              <SliderRow
                label="Room Size (Reflections)"
                value={spatial.roomSize}
                onChange={(v) => patchSpatial({ roomSize: v })}
                colors={colors}
              />
              <SliderRow
                label="Bass (<120 Hz Centered)"
                value={spatial.bass}
                onChange={(v) => patchSpatial({ bass: v })}
                colors={colors}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  onChange: (val: number) => void;
  colors: ReturnType<typeof useTheme>['colors'];
}> = ({ label, value, onChange, colors }) => (
  <View style={styles.sliderBlock}>
    <View style={styles.sliderHeader}>
      <Text style={[styles.sliderLabel, { color: colors.textPrimary }]}>{label}</Text>
      <Text style={[styles.sliderPct, { color: colors.accent }]}>{Math.round(value * 100)}%</Text>
    </View>
    <InteractiveSlider
      value={value}
      onChange={onChange}
      step={0.05}
      accessibilityLabel={label}
    />
  </View>
);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  badgeIcon: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...TYPOGRAPHY.h2,
    fontSize: 19,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  card: {
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  rowTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
  },
  rowSub: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  abRow: {
    marginTop: 4,
  },
  abBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADII.md,
  },
  abText: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 4,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  presetCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    borderWidth: 1,
    gap: 4,
  },
  presetTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
  },
  presetDesc: {
    ...TYPOGRAPHY.caption,
    lineHeight: 15,
  },
  sliderBlock: {
    gap: 2,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '600',
  },
  sliderPct: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
