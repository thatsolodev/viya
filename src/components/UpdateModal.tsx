import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { AppUpdateInfo, checkForGitHubUpdate, getCurrentAppVersion, markUpdateDownloaded } from '../services/updateService';
import { COLORS, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';

export const UpdateModal: React.FC = () => {
  const { themeColors } = usePlayer();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const info = await checkForGitHubUpdate();
      if (!cancelled && info) {
        setUpdate(info);
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  if (!update || dismissed) return null;

  const handleDownload = () => {
    void markUpdateDownloaded(update.version);
    void Linking.openURL(update.downloadUrl);
    setDismissed(true);
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => setDismissed(true)}
    >
      <Pressable style={styles.backdrop} onPress={() => setDismissed(true)}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.topRow}>
            <View style={styles.badge}>
              <Ionicons name="cloud-download-outline" size={14} color={COLORS.accent} />
              <Text style={styles.eyebrow}>NEW UPDATE AVAILABLE</Text>
            </View>
            <Pressable
              onPress={() => setDismissed(true)}
              style={styles.closeBtn}
              accessibilityLabel="Close update popup"
            >
              <Ionicons name="close" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <Text style={styles.title}>{update.releaseName}</Text>
          <Text style={styles.versionMeta}>
            Installed: v{getCurrentAppVersion()} {'->'} Latest: v{update.version}
          </Text>

          {!!update.notes && (
            <ScrollView style={styles.notesScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.notes}>{update.notes}</Text>
            </ScrollView>
          )}

          <View style={styles.actions}>
            <Pressable
              onPress={() => setDismissed(true)}
              style={({ pressed }) => [styles.laterBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.laterText}>Later</Text>
            </Pressable>
            <Pressable
              onPress={handleDownload}
              style={({ pressed }) => [styles.downloadBtn, pressed && { opacity: 0.9 }]}
            >
              <Ionicons name="download-outline" size={18} color={COLORS.textInverse} />
              <Text style={styles.downloadText}>Download Update</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bgHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  versionMeta: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  notesScroll: {
    maxHeight: 150,
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginTop: SPACING.xs,
  },
  notes: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  laterBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgHover,
  },
  laterText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  downloadText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
