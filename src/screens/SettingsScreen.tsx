import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { SpatialAudioModal } from '../components/SpatialAudioModal';
import { EqualizerModal } from '../components/EqualizerModal';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { AppSettings, ThemeModeOption } from '../types/music';

interface SettingsScreenProps {
  isDesktop: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ isDesktop }) => {
  const { settings, updateSettings, preferredLanguages, reopenOnboarding, notify } = usePlayer();
  const { colors, themeMode } = useTheme();
  const [spatialModalOpen, setSpatialModalOpen] = useState(false);
  const [eqModalOpen, setEqModalOpen] = useState(false);

  const themeOptions: Array<{ key: ThemeModeOption; label: string; detail: string }> = [
    { key: 'system', label: 'System Default', detail: 'Follow device theme' },
    { key: 'amoled', label: 'Super AMOLED', detail: 'True black (#000000)' },
    { key: 'light', label: 'Light', detail: 'Clean bright surface' },
  ];

  const qualityOptions: Array<{ key: AppSettings['audioQuality']; label: string; detail: string }> = [
    { key: 'low', label: 'Low', detail: '48 kbps • Ultra saver' },
    { key: 'normal', label: 'Normal', detail: '96 kbps • Data saver' },
    { key: 'medium', label: 'Medium', detail: '128 kbps • Balanced' },
    { key: 'high', label: 'High', detail: '256 kbps • Recommended' },
    { key: 'lossless', label: 'Lossless', detail: 'Max available' },
  ];

  const formatOptions: Array<{ key: AppSettings['audioFormat']; label: string; detail: string }> = [
    { key: 'auto', label: 'Auto', detail: 'Best available' },
    { key: 'opus', label: 'Opus', detail: 'WebM • Efficient' },
    { key: 'aac', label: 'AAC / M4A', detail: 'High compatibility' },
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
      <Text style={[styles.pageTitle, { color: colors.textPrimary }]}>Settings</Text>

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Appearance</Text>
        <Text style={[styles.sectionSub, { color: colors.textSecondary }]}>
          Choose System Default, Super AMOLED, or Light theme.
        </Text>
        <View style={styles.segmentRow}>
          {themeOptions.map((opt) => {
            const active = themeMode === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => applySetting('themeMode', opt.key, `Theme: ${opt.label}`)}
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  active && { borderColor: colors.textPrimary, backgroundColor: colors.bgHover },
                ]}
              >
                <Text style={[styles.segmentLabel, { color: colors.textPrimary }, active && { color: colors.accent }]}>
                  {opt.label}
                </Text>
                <Text style={[styles.segmentDetail, { color: colors.textSecondary }]}>{opt.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Audio quality</Text>
        <Text style={[styles.sectionSub, { color: colors.textSecondary }]}>
          Choose streaming bitrate and preferred codec (Spotube-style).
        </Text>
        <View style={styles.segmentRow}>
          {qualityOptions.map((opt) => {
            const active = settings.audioQuality === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => applySetting('audioQuality', opt.key, `Audio quality: ${opt.label}`)}
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  active && { borderColor: colors.textPrimary, backgroundColor: colors.bgHover },
                ]}
              >
                <Text style={[styles.segmentLabel, { color: colors.textPrimary }, active && { color: colors.accent }]}>
                  {opt.label}
                </Text>
                <Text style={[styles.segmentDetail, { color: colors.textSecondary }]}>{opt.detail}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { marginTop: SPACING.sm, color: colors.textPrimary }]}>Streaming format</Text>
        <Text style={[styles.sectionSub, { color: colors.textSecondary }]}>
          Select preferred audio container & codec when extracting streams.
        </Text>
        <View style={styles.segmentRow}>
          {formatOptions.map((opt) => {
            const active = (settings.audioFormat || 'auto') === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => applySetting('audioFormat', opt.key, `Streaming format: ${opt.label}`)}
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  active && { borderColor: colors.textPrimary, backgroundColor: colors.bgHover },
                ]}
              >
                <Text style={[styles.segmentLabel, { color: colors.textPrimary }, active && { color: colors.accent }]}>
                  {opt.label}
                </Text>
                <Text style={[styles.segmentDetail, { color: colors.textSecondary }]}>{opt.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>3D Spatial Audio</Text>
        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
              {settings.spatialAudio?.enabled ? '3D Spatial Audio On' : '3D Spatial Audio Off'}
            </Text>
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              {settings.spatialAudio?.enabled
                ? `Preset: ${(settings.spatialAudio.preset || 'music').toUpperCase()} · HRTF binaural stage`
                : 'Immersive virtual surround, height & bass management'}
            </Text>
          </View>
          <Pressable
            onPress={() => setSpatialModalOpen(true)}
            style={[
              styles.actionPillBtn,
              { backgroundColor: colors.bgHover, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.actionPillText, { color: colors.textPrimary }]}>
              Configure
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Equalizer</Text>
        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
              {settings.equalizer?.enabled ? 'Equalizer On' : 'Equalizer Off'}
            </Text>
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              {settings.equalizer?.enabled
                ? `Preset: ${settings.equalizer.preset} · Preamp ${settings.equalizer.preampDb >= 0 ? '+' : ''}${settings.equalizer.preampDb} dB`
                : '5-band parametric EQ (60 Hz – 14 kHz) & preamp'}
            </Text>
          </View>
          <Pressable
            onPress={() => setEqModalOpen(true)}
            style={[
              styles.actionPillBtn,
              { backgroundColor: colors.bgHover, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.actionPillText, { color: colors.textPrimary }]}>
              Configure
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Playback</Text>

        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Crossfade songs</Text>
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              Smoothly blend tracks for {settings.crossfadeSeconds}s
            </Text>
          </View>
          <View style={[styles.stepper, { backgroundColor: colors.bgSurface }]}>
            <Pressable
              onPress={() => {
                const next = Math.max(0, settings.crossfadeSeconds - 1);
                applySetting('crossfadeSeconds', next, next === 0 ? 'Crossfade off' : `Crossfade: ${next}s`);
              }}
              style={[styles.stepBtn, { backgroundColor: colors.bgHover }]}
            >
              <Text style={[styles.stepText, { color: colors.textPrimary }]}>-</Text>
            </Pressable>
            <Text style={[styles.stepValue, { color: colors.textPrimary }]}>{settings.crossfadeSeconds}s</Text>
            <Pressable
              onPress={() => {
                const next = Math.min(12, settings.crossfadeSeconds + 1);
                applySetting('crossfadeSeconds', next, `Crossfade: ${next}s`);
              }}
              style={[styles.stepBtn, { backgroundColor: colors.bgHover }]}
            >
              <Text style={[styles.stepText, { color: colors.textPrimary }]}>+</Text>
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
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Display & Content</Text>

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

      <View style={[styles.card, { backgroundColor: colors.bgElevated }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Recommendations</Text>
        <View style={styles.row}>
          <View style={styles.rowMeta}>
            <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Music languages & artists</Text>
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              {preferredLanguages.length > 0
                ? `Active: ${preferredLanguages.join(', ')}`
                : 'Personalize your Daily Mixes and home feed'}
            </Text>
          </View>
          <Pressable
            onPress={reopenOnboarding}
            style={[
              styles.actionPillBtn,
              { backgroundColor: colors.bgHover, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.actionPillText, { color: colors.textPrimary }]}>Edit</Text>
          </Pressable>
        </View>
      </View>

      <Text style={[styles.version, { color: colors.textMuted }]}>Viya Music Player • v1.0.6</Text>
      <SpatialAudioModal visible={spatialModalOpen} onClose={() => setSpatialModalOpen(false)} />
      <EqualizerModal visible={eqModalOpen} onClose={() => setEqModalOpen(false)} />
    </ScrollView>
  );
};

const ToggleRow: React.FC<{
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}> = ({ title, subtitle, value, onValueChange }) => {
  const { colors, isDark } = useTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.rowMeta}>
        <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: isDark ? '#3E3E3E' : '#D1D5DB', true: colors.accent }}
        thumbColor="#FFFFFF"
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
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
    borderRadius: RADII.md,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    gap: SPACING.md,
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
  actionPillBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPillText: {
    fontSize: 13,
    fontWeight: '700',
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
