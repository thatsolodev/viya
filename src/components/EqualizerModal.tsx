import React, { useMemo, useRef } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { EQ_BAND_LABELS, EQ_PRESETS } from '../services/equalizerService';
import { RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import type { EqPresetOption } from '../types/music';

interface EqualizerModalProps {
  visible: boolean;
  onClose: () => void;
}

const TRACK_HEIGHT = 156;
const MIN_DB = -12;
const MAX_DB = 12;

const BandSlider: React.FC<{
  label: string;
  db: number;
  onChange: (nextDb: number) => void;
  colors: ThemePalette;
}> = ({ label, db, onChange, colors }) => {
  const startLocYRef = useRef(0);
  const startPageYRef = useRef(0);

  const emitFromRelY = (relY: number) => {
    const clamped = Math.max(0, Math.min(TRACK_HEIGHT, relY));
    const ratio = 1 - clamped / TRACK_HEIGHT;
    const snapped = Math.round(MIN_DB + ratio * (MAX_DB - MIN_DB));
    onChange(Math.max(MIN_DB, Math.min(MAX_DB, snapped)));
  };

  const ratio = (db - MIN_DB) / (MAX_DB - MIN_DB);
  const fillHeight = Math.max(4, Math.round(ratio * TRACK_HEIGHT));
  const thumbBottom = Math.max(0, Math.min(TRACK_HEIGHT - 16, Math.round(ratio * (TRACK_HEIGHT - 16))));

  return (
    <View style={bandStyles.col}>
      <Text style={[bandStyles.dbText, { color: db === 0 ? colors.textMuted : colors.accent }]}>
        {db > 0 ? `+${db}` : `${db}`}
      </Text>
      <View
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(evt) => {
          startLocYRef.current = evt.nativeEvent.locationY;
          startPageYRef.current = evt.nativeEvent.pageY;
          emitFromRelY(evt.nativeEvent.locationY);
        }}
        onResponderMove={(evt) => {
          const delta = evt.nativeEvent.pageY - startPageYRef.current;
          emitFromRelY(startLocYRef.current + delta);
        }}
        style={[
          bandStyles.trackHit,
          Platform.OS === 'web' ? ({ cursor: 'ns-resize', userSelect: 'none' } as object) : null,
        ]}
      >
        <View style={[bandStyles.trackBg, { backgroundColor: colors.borderSubtle }]}>
          <View
            style={[
              bandStyles.centerTick,
              { backgroundColor: colors.borderFocus },
            ]}
          />
          <View
            style={[
              bandStyles.trackFill,
              { height: fillHeight, backgroundColor: colors.accent },
            ]}
          />
        </View>
        <View
          style={[
            bandStyles.thumb,
            {
              bottom: thumbBottom,
              backgroundColor: colors.textPrimary,
              borderColor: colors.accent,
            },
          ]}
        />
      </View>
      <Text style={[bandStyles.freqText, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
};

const bandStyles = StyleSheet.create({
  col: {
    alignItems: 'center',
    width: 30,
    gap: 8,
  },
  dbText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  trackHit: {
    width: 30,
    height: TRACK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    width: 4,
    height: TRACK_HEIGHT,
    borderRadius: 2,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  centerTick: {
    position: 'absolute',
    top: TRACK_HEIGHT / 2 - 0.5,
    left: 0,
    right: 0,
    height: 1,
  },
  trackFill: {
    width: '100%',
    borderRadius: 2,
  },
  thumb: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  freqText: {
    fontSize: 10,
    fontWeight: '700',
  },
});

export const EqualizerModal: React.FC<EqualizerModalProps> = ({ visible, onClose }) => {
  const { settings, updateSettings, themeColors, notify } = usePlayer();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);

  const activePreset: EqPresetOption = settings.eqPreset || 'flat';
  const currentGains =
    activePreset === 'custom' &&
    Array.isArray(settings.customEqGains) &&
    settings.customEqGains.length === 10
      ? settings.customEqGains
      : EQ_PRESETS[activePreset]?.gainsDb || EQ_PRESETS.flat.gainsDb;

  const handleBandChange = (idx: number, nextDb: number) => {
    const nextGains = [...currentGains];
    nextGains[idx] = nextDb;
    updateSettings({ eqPreset: 'custom', customEqGains: nextGains });
  };

  const resetFlat = () => {
    updateSettings({
      eqPreset: 'flat',
      customEqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    notify('Equalizer reset to Flat');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="options-outline" size={20} color={themeColors.accent} />
              <Text style={styles.title}>Equalizer & Surround</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable onPress={resetFlat} style={styles.resetBtn}>
                <Text style={styles.resetText}>Reset</Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close equalizer">
                <Ionicons name="close" size={20} color={themeColors.textPrimary} />
              </Pressable>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Dolby Atmos / Spatial Surround */}
            <View style={styles.atmosCard}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.atmosTitle}>Dolby Atmos / Spatial Surround</Text>
                <Text style={styles.atmosSub}>
                  Hardware Virtualizer + 3D surround soundstage
                </Text>
              </View>
              <Switch
                value={Boolean(settings.spatialAudio)}
                onValueChange={(v) => {
                  updateSettings({ spatialAudio: v });
                  notify(v ? 'Spatial Surround on' : 'Spatial Surround off');
                }}
                trackColor={{ false: themeColors.bgActive, true: themeColors.accent }}
                thumbColor={themeColors.textPrimary}
              />
            </View>

            {/* Presets */}
            <Text style={styles.label}>Presets</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetRow}
            >
              {(Object.keys(EQ_PRESETS) as EqPresetOption[]).map((key) => {
                const active = activePreset === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      updateSettings({
                        eqPreset: key,
                        ...(key !== 'custom' ? { customEqGains: [...EQ_PRESETS[key].gainsDb] } : {}),
                      });
                      notify(`Equalizer: ${EQ_PRESETS[key].label}`);
                    }}
                    style={[styles.presetChip, active && styles.presetChipActive]}
                  >
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                      {EQ_PRESETS[key].label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* 10-Band Vertical Sliders */}
            <Text style={styles.label}>10-Band Graphic Equalizer (-12 dB to +12 dB)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.slidersCard}
            >
              {EQ_BAND_LABELS.map((band, idx) => (
                <BandSlider
                  key={band}
                  label={band}
                  db={currentGains[idx] ?? 0}
                  onChange={(val) => handleBandChange(idx, val)}
                  colors={themeColors}
                />
              ))}
            </ScrollView>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayDark,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: COLORS.bgSurface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderColor: COLORS.borderSubtle,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.xxl,
      maxHeight: '85%',
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    title: {
      ...TYPOGRAPHY.h3,
      color: COLORS.textPrimary,
    },
    resetBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.bgSubtle,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    resetText: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      fontWeight: '700',
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: COLORS.bgSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      gap: SPACING.md,
    },
    atmosCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
      backgroundColor: COLORS.bgElevated,
      borderRadius: RADII.md,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    atmosTitle: {
      ...TYPOGRAPHY.body,
      color: COLORS.textPrimary,
      fontWeight: '700',
    },
    atmosSub: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginTop: 2,
    },
    label: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    presetRow: {
      gap: 8,
      paddingVertical: 2,
    },
    presetChip: {
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.bgSubtle,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    presetChipActive: {
      backgroundColor: COLORS.accent,
      borderColor: COLORS.accent,
    },
    presetText: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      fontWeight: '700',
    },
    presetTextActive: {
      color: COLORS.textInverse,
    },
    slidersCard: {
      backgroundColor: COLORS.bgElevated,
      borderRadius: RADII.md,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.sm,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      gap: 10,
      minWidth: '100%',
      justifyContent: 'space-between',
    },
  });
