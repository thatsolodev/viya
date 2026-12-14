import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { AppSettings } from '../types/music';

interface SettingsScreenProps {
  isDesktop: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ isDesktop }) => {
  const { settings, updateSettings, preferredLanguages, reopenOnboarding, notify } = usePlayer();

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
      <Text style={styles.pageTitle}>Settings</Text>

      <View style={styles.card}>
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
      </View>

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
}> = ({ title, subtitle, value, onValueChange }) => (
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
