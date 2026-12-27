import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { EQ_BANDS, EQ_PRESETS } from '../audio/spatialAudioEngine';
import { EqualizerPreset, EqualizerSettings } from '../types/music';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { InteractiveSlider } from './InteractiveSlider';

interface EqualizerModalProps {
  visible: boolean;
  onClose: () => void;
}

const DEFAULT_EQ: EqualizerSettings = {
  enabled: false,
  preset: 'flat',
  preampDb: 0,
  bandsDb: [0, 0, 0, 0, 0],
};

function dbToRatio(db: number): number {
  return Math.max(0, Math.min(1, (db + 12) / 24));
}

function ratioToDb(ratio: number): number {
  return Math.round((ratio * 24 - 12) * 2) / 2; // 0.5 dB steps
}

function formatDb(db: number): string {
  const rounded = Math.round(db * 10) / 10;
  if (rounded > 0) return `+${rounded.toFixed(1)} dB`;
  return `${rounded.toFixed(1)} dB`;
}

export const EqualizerModal: React.FC<EqualizerModalProps> = ({ visible, onClose }) => {
  const { settings, updateSettings, notify } = usePlayer();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const eq: EqualizerSettings = {
    ...DEFAULT_EQ,
    ...(settings.equalizer || {}),
    bandsDb: settings.equalizer?.bandsDb?.length === 5
      ? settings.equalizer.bandsDb
      : DEFAULT_EQ.bandsDb,
  };

  const patchEq = (patch: Partial<EqualizerSettings>) => {
    updateSettings({
      equalizer: {
        ...eq,
        ...patch,
      },
    });
  };

  const applyPreset = (presetKey: Exclude<EqualizerPreset, 'custom'>) => {
    const p = EQ_PRESETS[presetKey];
    patchEq({
      enabled: true,
      preset: presetKey,
      preampDb: p.preampDb,
      bandsDb: [...p.bandsDb],
    });
    notify(`Equalizer: ${p.label}`);
  };

  const updateBand = (index: number, db: number) => {
    const nextBands: [number, number, number, number, number] = [...eq.bandsDb];
    nextBands[index] = db;
    patchEq({
      enabled: true,
      preset: 'custom',
      bandsDb: nextBands,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlayDark }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bgElevated,
              borderColor: colors.borderSubtle,
              paddingBottom: Math.max(insets.bottom + 16, SPACING.lg),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.badgeIcon, { backgroundColor: colors.accentMuted }]}>
                <Ionicons name="options" size={20} color={colors.accent} />
              </View>
              <View>
                <Text style={[styles.title, { color: colors.textPrimary }]}>Equalizer</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  5-band parametric EQ & preamp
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
              accessibilityLabel="Close Equalizer"
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                    Enable Equalizer
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                    {eq.enabled
                      ? `Active · ${eq.preset === 'custom' ? 'Custom' : EQ_PRESETS[eq.preset].label}`
                      : 'Bypassed · Flat response'}
                  </Text>
                </View>
                <Switch
                  value={eq.enabled}
                  onValueChange={(val) => {
                    patchEq({ enabled: val });
                    notify(val ? 'Equalizer enabled' : 'Equalizer off');
                  }}
                  trackColor={{ false: isDark ? '#3E3E3E' : '#D1D5DB', true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            {/* Presets */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>PRESETS</Text>
              <Pressable
                onPress={() => applyPreset('flat')}
                style={styles.resetBtn}
                accessibilityLabel="Reset equalizer to flat"
              >
                <Text style={[styles.resetText, { color: colors.accent }]}>Reset flat</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetRow}
            >
              {(Object.keys(EQ_PRESETS) as Exclude<EqualizerPreset, 'custom'>[]).map((key) => {
                const item = EQ_PRESETS[key];
                const active = eq.enabled && eq.preset === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => applyPreset(key)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active ? colors.primary : colors.bgSurface,
                        borderColor: active ? colors.primary : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        { color: active ? colors.onPrimary : colors.textPrimary },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Preamp */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.sliderHeader}>
                <Text style={[styles.sliderLabel, { color: colors.textPrimary }]}>Preamp</Text>
                <Text style={[styles.sliderVal, { color: colors.accent }]}>
                  {formatDb(eq.preampDb)}
                </Text>
              </View>
              <InteractiveSlider
                value={dbToRatio(eq.preampDb)}
                onChange={(r) => patchEq({ enabled: true, preampDb: ratioToDb(r) })}
                step={0.04}
                accessibilityLabel="Preamp gain"
              />
            </View>

            {/* 5 Frequency Bands */}
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              FREQUENCY BANDS (-12 dB TO +12 dB)
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}
            >
              {EQ_BANDS.map((band, idx) => {
                const db = eq.bandsDb[idx] ?? 0;
                return (
                  <View key={band.hz} style={styles.bandRow}>
                    <View style={styles.sliderHeader}>
                      <Text style={[styles.sliderLabel, { color: colors.textPrimary }]}>
                        {band.label}
                      </Text>
                      <Text style={[styles.sliderVal, { color: colors.accent }]}>
                        {formatDb(db)}
                      </Text>
                    </View>
                    <InteractiveSlider
                      value={dbToRatio(db)}
                      onChange={(r) => updateBand(idx, ratioToDb(r))}
                      step={0.04}
                      accessibilityLabel={`${band.label} band`}
                    />
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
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
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  card: {
    borderRadius: RADII.md,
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
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  resetBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  resetText: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetRow: {
    gap: SPACING.sm,
    paddingRight: SPACING.md,
  },
  presetChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bandRow: {
    gap: 4,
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
  sliderVal: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
