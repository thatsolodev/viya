import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { EqualizerModal } from '../components/EqualizerModal';
import { usePlayer } from '../context/PlayerContext';
import { RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { EQ_PRESETS } from '../services/equalizerService';
import { AppSettings, AppThemeOption, ColorModeOption, EqPresetOption, LyricsStyleOption } from '../types/music';

interface SettingsScreenProps {
  isDesktop: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ isDesktop }) => {
  const { settings, updateSettings, themeColors, preferredLanguages, reopenOnboarding, notify } = usePlayer();
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [eqOpen, setEqOpen] = useState(false);

  const themeOptions: { key: AppThemeOption; label: string }[] = [
    { key: 'amoled', label: 'AMOLED' },
    { key: 'liquid-glass', label: 'Liquid Glass' },
  ];

  const colorModeOptions: { key: ColorModeOption; label: string }[] = [
    { key: 'system', label: 'System' },
    { key: 'dark', label: 'Dark' },
    { key: 'light', label: 'Light' },
  ];

  const lyricsStyleOptions: { key: LyricsStyleOption; label: string }[] = [
    { key: 'classic', label: 'Lines' },
    { key: 'ship', label: 'Ship' },
    { key: 'aesthetic', label: 'Fisheye' },
    { key: 'typography', label: 'Typography' },
    { key: 'messages', label: 'Messages' },
    { key: 'code', label: 'Code' },
    { key: 'constellation', label: 'Constellation' },
    { key: 'slot', label: 'Slot' },
  ];

  const qualityOptions: { key: AppSettings['audioQuality']; label: string; detail: string }[] = [
    { key: 'low', label: 'Low', detail: '48 kbps' },
    { key: 'normal', label: 'Normal', detail: '96 kbps' },
    { key: 'medium', label: 'Medium', detail: '128 kbps' },
    { key: 'high', label: 'High', detail: '256 kbps' },
    { key: 'lossless', label: 'Lossless', detail: 'Max' },
  ];

  const formatOptions: { key: AppSettings['audioFormat']; label: string; detail: string }[] = [
    { key: 'auto', label: 'Auto', detail: 'Best' },
    { key: 'opus', label: 'Opus', detail: 'WebM' },
    { key: 'aac', label: 'AAC', detail: 'M4A' },
  ];

  const applySetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K], message: string) => {
    updateSettings({ [key]: value } as Partial<AppSettings>);
    notify(message);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, !isDesktop && styles.contentMobile]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.pageTitle, { color: themeColors.textPrimary }]}>Settings</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Appearance</Text>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Theme</Text>
          <View style={styles.segmentedTrack}>
            {themeOptions.map((opt) => {
              const active = (settings.theme || 'amoled') === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => applySetting('theme', opt.key, `Theme: ${opt.label}`)}
                  style={[styles.segmentedPill, active && styles.segmentedPillActive]}
                >
                  <Text style={[styles.segmentedPillText, active && styles.segmentedPillTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Color mode</Text>
          <View style={styles.segmentedTrack}>
            {colorModeOptions.map((opt) => {
              const active = (settings.colorMode || 'system') === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => applySetting('colorMode', opt.key, `Color Mode: ${opt.label}`)}
                  style={[styles.segmentedPill, active && styles.segmentedPillActive]}
                >
                  <Text style={[styles.segmentedPillText, active && styles.segmentedPillTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Lyrics style</Text>
          <View style={styles.chipWrap}>
            {lyricsStyleOptions.map((opt) => {
              const active = (settings.lyricsStyle || 'classic') === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => applySetting('lyricsStyle', opt.key, `Lyrics Style: ${opt.label}`)}
                  style={[styles.compactChip, active && styles.compactChipActive]}
                >
                  <Text style={[styles.compactChipText, active && styles.compactChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: themeColors.bgElevated, borderColor: themeColors.borderSubtle },
        ]}
      >
        <Text style={styles.sectionTitle}>Audio quality</Text>
        <Text style={styles.sectionSub}>
          Choose streaming bitrate and preferred codec (Spotube-style).
        </Text>
        <View style={styles.segmentRow}>
          {qualityOptions.map((opt) => {
            const active = settings.audioQuality === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => applySetting('audioQuality', opt.key, `Audio quality: ${opt.label}`)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>
                  {opt.label}
                </Text>
                <Text style={styles.segmentDetail}>{opt.detail}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { marginTop: SPACING.sm }]}>Streaming format</Text>
        <Text style={styles.sectionSub}>
          Select preferred audio container & codec when extracting streams.
        </Text>
        <View style={styles.segmentRow}>
          {formatOptions.map((opt) => {
            const active = (settings.audioFormat || 'auto') === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => applySetting('audioFormat', opt.key, `Streaming format: ${opt.label}`)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>
                  {opt.label}
                </Text>
                <Text style={styles.segmentDetail}>{opt.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Playback</Text>

        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={styles.rowTitle}>Crossfade songs</Text>
            <Text style={styles.rowSub}>
              Smoothly blend tracks for {settings.crossfadeSeconds}s
            </Text>
          </View>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => {
                const next = Math.max(0, settings.crossfadeSeconds - 1);
                applySetting('crossfadeSeconds', next, next === 0 ? 'Crossfade off' : `Crossfade: ${next}s`);
              }}
              style={styles.stepBtn}
            >
              <Text style={styles.stepText}>-</Text>
            </Pressable>
            <Text style={styles.stepValue}>{settings.crossfadeSeconds}s</Text>
            <Pressable
              onPress={() => {
                const next = Math.min(12, settings.crossfadeSeconds + 1);
                applySetting('crossfadeSeconds', next, `Crossfade: ${next}s`);
              }}
              style={styles.stepBtn}
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        </View>

        <ToggleRow
          title="Gapless playback"
          subtitle="Eliminate silence between consecutive album tracks."
          value={settings.gaplessPlayback}
          onValueChange={(v) => applySetting('gaplessPlayback', v, v ? 'Gapless playback on' : 'Gapless playback off')}
        />

        <ToggleRow
          title="Normalize volume"
          subtitle="Set the same volume level across all tracks."
          value={settings.normalizeVolume}
          onValueChange={(v) => applySetting('normalizeVolume', v, v ? 'Volume normalization on' : 'Volume normalization off')}
        />

        <ToggleRow
          title="Smart Shuffle"
          subtitle="Blend similar recommended tracks into your shuffled queue."
          value={Boolean(settings.smartShuffle)}
          onValueChange={(v) => applySetting('smartShuffle', v, v ? 'Smart Shuffle on' : 'Smart Shuffle off')}
        />

        <ToggleRow
          title="Skip non-music segments"
          subtitle="Skip intros, outros, and sponsorships via SponsorBlock."
          value={settings.skipNonMusicSegments !== false}
          onValueChange={(v) =>
            applySetting('skipNonMusicSegments', v, v ? 'SponsorBlock skip on' : 'SponsorBlock skip off')
          }
        />

        <ToggleRow
          title="Spatial Surround (Atmos-style)"
          subtitle="Expand stereo into an immersive 3D surround soundstage."
          value={Boolean(settings.spatialAudio)}
          onValueChange={(v) =>
            applySetting('spatialAudio', v, v ? 'Spatial Surround on' : 'Spatial Surround off')
          }
        />

        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={styles.rowTitle}>Equalizer & Dolby Atmos</Text>
            <Text style={styles.rowSub}>
              Preset: {EQ_PRESETS[settings.eqPreset || 'flat']?.label || 'Flat'} •{' '}
              {settings.spatialAudio ? 'Surround On' : 'Surround Off'}
            </Text>
          </View>
          <Pressable
            onPress={() => setEqOpen(true)}
            style={[styles.compactChip, styles.compactChipActive]}
          >
            <Text style={[styles.compactChipText, styles.compactChipTextActive]}>
              Open EQ
            </Text>
          </Pressable>
        </View>
      </View>

      <EqualizerModal visible={eqOpen} onClose={() => setEqOpen(false)} />

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Display & Content</Text>

        <ToggleRow
          title="Allow explicit content"
          subtitle="Play tracks marked with an explicit label."
          value={settings.showExplicit}
          onValueChange={(v) => applySetting('showExplicit', v, v ? 'Explicit content allowed' : 'Explicit content hidden')}
        />

        <ToggleRow
          title="Compact library layout"
          subtitle="Show tighter row spacing in Your Library."
          value={settings.compactLibrary}
          onValueChange={(v) => applySetting('compactLibrary', v, v ? 'Compact library enabled' : 'Standard library spacing')}
        />

        <ToggleRow
          title="Hardware acceleration"
          subtitle="Use GPU compositing for smooth UI transitions."
          value={settings.hardwareAcceleration}
          onValueChange={(v) => applySetting('hardwareAcceleration', v, v ? 'Hardware acceleration on' : 'Hardware acceleration off')}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Recommendations</Text>
        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={styles.rowTitle}>Music languages & artists</Text>
            <Text style={styles.rowSub}>
              {preferredLanguages.length > 0
                ? `Active: ${preferredLanguages.join(', ')}`
                : 'Personalize your Daily Mixes and home feed'}
            </Text>
          </View>
          <Pressable onPress={reopenOnboarding} style={styles.stepBtn}>
            <Text style={[styles.stepText, { paddingHorizontal: 10, fontSize: 13 }]}>Edit</Text>
          </Pressable>
        </View>
      </View>

      <Text style={styles.version}>Viya Music Player • v1.0.0</Text>
    </ScrollView>
  );
};

const ToggleRow: React.FC<{
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}> = ({ title, subtitle, value, onValueChange }) => {
  const { themeColors } = usePlayer();
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.rowMeta}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#3E3E3E', true: COLORS.accent }}
        thumbColor="#FFFFFF"
      />
    </Pressable>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxxl,
    maxWidth: 760,
  },
  contentMobile: {
    paddingHorizontal: SPACING.md,
  },
  pageTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginBottom: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    gap: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.pill,
    padding: 3,
    gap: 3,
  },
  segmentedPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedPillActive: {
    backgroundColor: COLORS.bgActive,
  },
  segmentedPillText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  segmentedPillTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  compactChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgSurface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  compactChipActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  compactChipText: {
    ...TYPOGRAPHY.caption,
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  compactChipTextActive: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  eqGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  eqBandCol: {
    width: 44,
    alignItems: 'center',
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.sm,
    paddingVertical: 6,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  eqStepBtn: {
    width: 24,
    height: 22,
    borderRadius: 6,
    backgroundColor: COLORS.bgHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eqStepText: {
    color: COLORS.textPrimary,
    fontWeight: '700',
    fontSize: 13,
  },
  eqDbText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  eqFreqText: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  lfmInputs: {
    gap: 8,
  },
  lfmInput: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.textPrimary,
    ...TYPOGRAPHY.bodySmall,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  sectionSub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginTop: -8,
  },
  segmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  segmentBtn: {
    flex: 1,
    minWidth: 140,
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.sm,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  segmentBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentMuted,
  },
  segmentLabel: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  segmentLabelActive: {
    color: COLORS.accent,
  },
  segmentDetail: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  rowMeta: {
    flex: 1,
  },
  rowTitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  rowSub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.pill,
    padding: 4,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.bgHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    color: COLORS.textPrimary,
    fontWeight: '700',
    fontSize: 16,
  },
  stepValue: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '700',
    minWidth: 28,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  version: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    marginTop: SPACING.sm,
  },
});
