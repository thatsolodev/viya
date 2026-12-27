import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from './Artwork';

export const PlaylistPickerModal: React.FC = () => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const {
    playlistPickerTrack,
    setPlaylistPickerTrack,
    catalogPlaylists,
    likedTrackIds,
    createUserPlaylist,
    toggleTrackInPlaylist,
  } = usePlayer();

  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const editablePlaylists = useMemo(
    () => catalogPlaylists.filter((pl) => pl.category === 'user'),
    [catalogPlaylists]
  );

  if (!playlistPickerTrack) return null;

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    createUserPlaylist(trimmed, playlistPickerTrack);
    setNewName('');
    setCreating(false);
    setPlaylistPickerTrack(null);
  };

  return (
    <Modal
      visible={Boolean(playlistPickerTrack)}
      transparent
      animationType="fade"
      onRequestClose={() => setPlaylistPickerTrack(null)}
    >
      <Pressable
        style={styles.backdrop}
        onPress={() => setPlaylistPickerTrack(null)}
      >
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.topRow}>
            <Text style={styles.eyebrow}>ADD TO PLAYLIST</Text>
            <Pressable
              onPress={() => setPlaylistPickerTrack(null)}
              style={styles.closeBtn}
              accessibilityLabel="Close playlist picker"
            >
              <Ionicons name="close" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.trackRow}>
            <Artwork
              uri={playlistPickerTrack.artworkUrl}
              size={42}
              rounded="xs"
              fallbackColor={playlistPickerTrack.accentColor}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.trackTitle}>
                {playlistPickerTrack.title}
              </Text>
              <Text numberOfLines={1} style={styles.trackSub}>
                {playlistPickerTrack.artistName}
              </Text>
            </View>
          </View>

          {creating ? (
            <View style={styles.createRow}>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="Playlist name"
                placeholderTextColor={COLORS.textMuted}
                autoFocus
                onSubmitEditing={handleCreate}
                style={[
                  styles.input,
                  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
                ]}
              />
              <Pressable
                onPress={handleCreate}
                disabled={!newName.trim()}
                style={[styles.createBtn, !newName.trim() && { opacity: 0.45 }]}
              >
                <Text style={styles.createBtnText}>Create</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setCreating(true)}
              style={styles.newPlBtn}
            >
              <Ionicons name="add" size={18} color={COLORS.textInverse} />
              <Text style={styles.newPlText}>New playlist</Text>
            </Pressable>
          )}

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {editablePlaylists.map((pl) => {
              const isLiked = pl.id === 'playlist-liked';
              const ids = isLiked ? likedTrackIds : pl.trackIds;
              const hasTrack = ids.includes(playlistPickerTrack.id);
              return (
                <Pressable
                  key={pl.id}
                  onPress={() => toggleTrackInPlaylist(pl.id, playlistPickerTrack)}
                  style={({ pressed }) => [
                    styles.plRow,
                    pressed && { backgroundColor: COLORS.bgHover },
                  ]}
                >
                  <Artwork
                    uri={pl.artworkUrl}
                    size={44}
                    rounded="xs"
                    fallbackColor={pl.accentColor}
                    isLikedSongs={isLiked}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.plTitle}>
                      {pl.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.plSub}>
                      {ids.length} {ids.length === 1 ? 'song' : 'songs'}
                    </Text>
                  </View>
                  <Ionicons
                    name={hasTrack ? 'checkmark-circle' : 'add-circle-outline'}
                    size={22}
                    color={hasTrack ? COLORS.accent : COLORS.textSecondary}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    backgroundColor: '#181818',
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.accent,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bgHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.bgSurface,
    padding: SPACING.xs,
    borderRadius: RADII.sm,
  },
  trackTitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  trackSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  newPlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    borderRadius: RADII.pill,
    paddingVertical: 10,
  },
  newPlText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  createRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    height: 40,
    color: COLORS.textPrimary,
    ...TYPOGRAPHY.bodySmall,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  createBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
    height: 40,
  },
  createBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  list: {
    maxHeight: 280,
  },
  plRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.xs,
    borderRadius: RADII.sm,
  },
  plTitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  plSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
});
