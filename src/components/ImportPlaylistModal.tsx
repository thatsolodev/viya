import React, { useMemo,  useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { importExternalPlaylist } from '../services/playlistImportService';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

export const ImportPlaylistModal: React.FC = () => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const { isImportModalOpen, setImportModalOpen, addImportedPlaylist } = usePlayer();

  const [titleInput, setTitleInput] = useState('');
  const [sourceInput, setSourceInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isImportModalOpen) return null;

  const closeModal = () => {
    if (isImporting) return;
    setError(null);
    setProgress(null);
    setImportModalOpen(false);
  };

  const handleImport = async () => {
    setError(null);
    setProgress(null);
    setIsImporting(true);
    try {
      const result = await importExternalPlaylist({
        input: sourceInput,
        customTitle: titleInput,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setTitleInput('');
      setSourceInput('');
      setProgress(null);
      setImportModalOpen(false);
      addImportedPlaylist(result.playlist, result.tracks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import playlist.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      visible={isImportModalOpen}
      transparent
      animationType="fade"
      onRequestClose={closeModal}
    >
      <Pressable style={styles.backdrop} onPress={closeModal}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.topRow}>
            <Text style={styles.eyebrow}>IMPORT PLAYLIST</Text>
            <Pressable
              onPress={closeModal}
              disabled={isImporting}
              style={styles.closeBtn}
              accessibilityLabel="Close import playlist"
            >
              <Ionicons name="close" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <Text style={styles.title}>Import from other apps</Text>
          <Text style={styles.description}>
            Paste a Spotify or YouTube Music playlist link, or paste a song list (Artist - Title, CSV, or M3U) from Apple Music, Tidal, or SoundCloud.
          </Text>

          <Text style={styles.fieldLabel}>Playlist name (optional)</Text>
          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder="e.g. Road Trip Mix"
            placeholderTextColor={COLORS.textMuted}
            editable={!isImporting}
            style={[
              styles.input,
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />

          <Text style={[styles.fieldLabel, { marginTop: SPACING.sm }]}>
            Playlist URL or track list
          </Text>
          <TextInput
            value={sourceInput}
            onChangeText={(text) => {
              setSourceInput(text);
              if (error) setError(null);
            }}
            placeholder={'https://open.spotify.com/playlist/...\nor\nThe Weeknd - Blinding Lights\nDaft Punk - Instant Crush'}
            placeholderTextColor={COLORS.textMuted}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
            editable={!isImporting}
            style={[
              styles.textarea,
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />

          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {isImporting && (
            <View style={styles.progressRow}>
              <ActivityIndicator size="small" color={COLORS.accent} />
              <Text style={styles.progressText}>
                {progress
                  ? `Matching tracks (${progress.done} / ${progress.total})…`
                  : 'Fetching playlist…'}
              </Text>
            </View>
          )}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={closeModal}
              disabled={isImporting}
              style={[
                styles.cancelBtn,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleImport}
              disabled={isImporting || !sourceInput.trim()}
              style={[
                styles.primaryBtn,
                (isImporting || !sourceInput.trim()) && { opacity: 0.45 },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              <Ionicons name="download-outline" size={16} color={COLORS.textInverse} />
              <Text style={styles.primaryBtnText}>
                {isImporting ? 'Importing…' : 'Import'}
              </Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  eyebrow: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
    letterSpacing: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  description: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
    lineHeight: 19,
  },
  fieldLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontSize: 14,
  },
  textarea: {
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontSize: 13,
    minHeight: 112,
    maxHeight: 180,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.sm,
    padding: 10,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.danger,
    flex: 1,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.sm,
  },
  progressText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgInput,
  },
  cancelBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  primaryBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
