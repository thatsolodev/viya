import React, { useMemo,  useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { formatTotalDuration } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/TrackRow';

interface AlbumDetailScreenProps {
  albumId: string;
  isDesktop: boolean;
}

export const AlbumDetailScreen: React.FC<AlbumDetailScreenProps> = ({
  albumId,
  isDesktop,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const {
    getAlbumById,
    getArtistById,
    catalogTracks,
    ensureAlbumLoaded,
    savedAlbumIds,
    toggleSaveAlbum,
    currentTrack,
    isPlaying,
    playTrack,
    playCollection,
    togglePlayPause,
    addToQueue,
    navigate,
  } = usePlayer();

  useEffect(() => {
    ensureAlbumLoaded(albumId);
  }, [albumId, ensureAlbumLoaded]);

  const album = getAlbumById(albumId);
  if (!album) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Album not found</Text>
      </View>
    );
  }

  const artist = getArtistById(album.artistId);
  const albumTracksFromCatalog = catalogTracks.filter((t) => t.albumId === album.id);
  const tracks =
    album.trackIds.length > 0
      ? album.trackIds
          .map((id) => catalogTracks.find((t) => t.id === id))
          .filter((t): t is (typeof catalogTracks)[number] => Boolean(t))
      : albumTracksFromCatalog;

  const isSaved = savedAlbumIds.includes(album.id);
  const isCollectionActive = isPlaying && tracks.some((t) => t.id === currentTrack.id);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View
        style={[
          styles.hero,
          { backgroundColor: `${album.accentColor}38` },
          !isDesktop && styles.heroMobile,
        ]}
      >
        <Artwork
          uri={album.artworkUrl}
          size={isDesktop ? 196 : 164}
          rounded="sm"
          fallbackColor={album.accentColor}
        />
        <View style={[styles.heroMeta, !isDesktop && styles.heroMetaMobile]}>
          <Text style={styles.kindLabel}>ALBUM</Text>
          <Text style={[styles.title, !isDesktop && styles.titleMobile]}>
            {album.title}
          </Text>
          <View style={styles.artistLine}>
            {artist && (
              <Artwork
                uri={artist.imageUrl}
                size={24}
                rounded="full"
                fallbackColor={artist.accentColor}
              />
            )}
            <Pressable onPress={() => navigate({ name: 'artist', id: album.artistId })}>
              <Text style={styles.artistLink}>{album.artistName}</Text>
            </Pressable>
            <Text style={styles.metaText}>
              • {album.releaseYear} • {tracks.length} songs,{' '}
              {formatTotalDuration(tracks.map((t) => t.durationSec))}
            </Text>
          </View>
        </View>
      </View>

      {/* Actions */}
      <View style={[styles.actionsBar, !isDesktop && styles.actionsBarMobile]}>
        <Pressable
          onPress={() => {
            if (isCollectionActive) {
              togglePlayPause();
            } else {
              playCollection(album.trackIds, 0);
            }
          }}
          style={styles.playFab}
        >
          <Ionicons
            name={isCollectionActive ? 'pause' : 'play'}
            size={26}
            color={COLORS.textInverse}
            style={!isCollectionActive ? { marginLeft: 3 } : undefined}
          />
        </Pressable>

        <Pressable
          onPress={() => toggleSaveAlbum(album.id)}
          style={styles.actionBtn}
          accessibilityLabel={isSaved ? 'Remove from Library' : 'Save to Library'}
        >
          <Ionicons
            name={isSaved ? 'checkmark-circle' : 'add-circle-outline'}
            size={28}
            color={isSaved ? COLORS.accent : COLORS.textSecondary}
          />
        </Pressable>

        <Pressable
          onPress={() => tracks.forEach((t) => addToQueue(t))}
          style={styles.actionBtn}
          accessibilityLabel="Add album to queue"
        >
          <Ionicons name="list-outline" size={24} color={COLORS.textSecondary} />
        </Pressable>
      </View>

      {/* Track Table Header */}
      {isDesktop && (
        <View style={styles.tableHeader}>
          <Text style={[styles.colHeader, { width: 24, textAlign: 'center' }]}>#</Text>
          <Text style={[styles.colHeader, { flex: 2 }]}>Title</Text>
          <View style={{ minWidth: 96, alignItems: 'flex-end' }}>
            <Ionicons name="time-outline" size={16} color={COLORS.textSecondary} />
          </View>
        </View>
      )}

      <View style={[styles.trackList, !isDesktop && styles.trackListMobile]}>
        {tracks.map((track, idx) => (
          <TrackRow
            key={track.id}
            track={track}
            index={idx}
            showArtwork={false}
            showAlbum={false}
            onPlay={() => playTrack(track, tracks)}
          />
        ))}
      </View>

      <View style={[styles.copyright, !isDesktop && { paddingHorizontal: SPACING.md }]}>
        <Text style={styles.copyrightText}>
          {album.releaseYear} • {album.genre} • {album.artistName}
        </Text>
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
    gap: 8,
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
  artistLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  artistLink: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  metaText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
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
  actionBtn: {
    padding: 6,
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
  },
  trackListMobile: {
    paddingHorizontal: SPACING.xs,
  },
  copyright: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  copyrightText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 56,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
});
