import React, { useMemo,  useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { formatTotalDuration } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/TrackRow';

interface PlaylistDetailScreenProps {
  playlistId: string;
  isDesktop: boolean;
}

export const PlaylistDetailScreen: React.FC<PlaylistDetailScreenProps> = ({
  playlistId,
  isDesktop,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const {
    getPlaylistById,
    catalogTracks,
    ensurePlaylistLoaded,
    currentTrack,
    isPlaying,
    shuffle,
    toggleShuffle,
    playTrack,
    playCollection,
    togglePlayPause,
    addToQueue,
  } = usePlayer();

  useEffect(() => {
    ensurePlaylistLoaded(playlistId);
  }, [playlistId, ensurePlaylistLoaded]);

  const playlist = getPlaylistById(playlistId);
  if (!playlist) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Playlist not found</Text>
      </View>
    );
  }

  const tracks = playlist.trackIds
    .map((id) => catalogTracks.find((t) => t.id === id))
    .filter((t): t is (typeof catalogTracks)[number] => Boolean(t));

  const isCollectionActive =
    isPlaying && tracks.some((t) => t.id === currentTrack.id);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Tonal Hero Header */}
      <View
        style={[
          styles.hero,
          { backgroundColor: `${playlist.accentColor}38` },
          !isDesktop && styles.heroMobile,
        ]}
      >
        <Artwork
          uri={playlist.artworkUrl}
          size={isDesktop ? 196 : 164}
          rounded="sm"
          fallbackColor={playlist.accentColor}
          isLikedSongs={playlist.id === 'playlist-liked'}
        />
        <View style={[styles.heroMeta, !isDesktop && styles.heroMetaMobile]}>
          <Text style={styles.kindLabel}>PLAYLIST</Text>
          <Text style={[styles.title, !isDesktop && styles.titleMobile]}>
            {playlist.title}
          </Text>
          <Text style={styles.description}>{playlist.description}</Text>
          <Text style={styles.stats}>
            {playlist.creator} • {tracks.length} songs,{' '}
            {formatTotalDuration(tracks.map((t) => t.durationSec))}
          </Text>
        </View>
      </View>

      {/* Action Bar */}
      <View style={[styles.actionsBar, !isDesktop && styles.actionsBarMobile]}>
        <Pressable
          onPress={() => {
            if (isCollectionActive) {
              togglePlayPause();
            } else {
              playCollection(playlist.trackIds, 0);
            }
          }}
          style={styles.playFab}
          accessibilityLabel={isCollectionActive ? 'Pause playlist' : 'Play playlist'}
        >
          <Ionicons
            name={isCollectionActive ? 'pause' : 'play'}
            size={26}
            color={COLORS.textInverse}
            style={!isCollectionActive ? { marginLeft: 3 } : undefined}
          />
        </Pressable>

        <Pressable onPress={toggleShuffle} style={styles.actionIconBtn}>
          <Ionicons
            name="shuffle"
            size={24}
            color={shuffle ? COLORS.accent : COLORS.textSecondary}
          />
        </Pressable>

        <Pressable
          onPress={() => tracks.forEach((t) => addToQueue(t))}
          style={styles.actionIconBtn}
          accessibilityLabel="Add playlist to queue"
        >
          <Ionicons name="add-circle-outline" size={24} color={COLORS.textSecondary} />
        </Pressable>
      </View>

      {/* Track Table Header */}
      {isDesktop && tracks.length > 0 && (
        <View style={styles.tableHeader}>
          <Text style={[styles.colHeader, { width: 24, textAlign: 'center' }]}>#</Text>
          <Text style={[styles.colHeader, { flex: 2 }]}>Title</Text>
          <Text style={[styles.colHeader, { flex: 1.2 }]}>Album</Text>
          <View style={{ minWidth: 96, alignItems: 'flex-end' }}>
            <Ionicons name="time-outline" size={16} color={COLORS.textSecondary} />
          </View>
        </View>
      )}

      {/* Track List */}
      <View style={[styles.trackList, !isDesktop && styles.trackListMobile]}>
        {tracks.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="heart-outline" size={40} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Songs you like will appear here</Text>
            <Text style={styles.emptySub}>
              Save songs by tapping the heart icon anywhere in the app.
            </Text>
          </View>
        ) : (
          tracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              showAlbum={isDesktop}
              onPlay={() => playTrack(track, tracks)}
            />
          ))
        )}
      </View>
    </ScrollView>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  heroMobile: {
    flexDirection: 'column',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: SPACING.md,
  },
  heroMeta: {
    flex: 1,
    gap: 6,
  },
  heroMetaMobile: {
    alignItems: 'center',
    width: '100%',
  },
  kindLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    ...TYPOGRAPHY.display,
    color: COLORS.textPrimary,
  },
  titleMobile: {
    fontSize: 28,
    lineHeight: 34,
    textAlign: 'center',
  },
  description: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  stats: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
    marginTop: 4,
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  actionsBarMobile: {
    paddingHorizontal: SPACING.md,
  },
  playFab: {
    width: 54,
    height: 54,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconBtn: {
    padding: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl + SPACING.md,
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    marginBottom: SPACING.xs,
  },
  colHeader: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  trackList: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxxl,
  },
  trackListMobile: {
    paddingHorizontal: SPACING.xs,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 56,
    gap: SPACING.xs,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  emptySub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
