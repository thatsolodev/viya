import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { LibraryFilter, LibrarySort, LibraryViewMode } from '../types/music';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, ICON_SIZES, LAYOUT, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from '../components/Artwork';
import { MediaCard } from '../components/MediaCard';
import { SpotifyLibraryIcon } from '../components/SpotifyLibraryIcon';
import { TrackRow } from '../components/TrackRow';

interface LibraryScreenProps {
  isDesktop: boolean;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({ isDesktop }) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [sort, setSort] = useState<LibrarySort>('recent');
  const [viewMode, setViewMode] = useState<LibraryViewMode>('list');
  const [searchText, setSearchText] = useState('');
  const [gridWidth, setGridWidth] = useState(0);

  const gridGap = isDesktop ? SPACING.md : SPACING.sm;
  const gridColumns = isDesktop
    ? Math.max(2, Math.floor((gridWidth + gridGap) / (LAYOUT.cardWidthDesktop + gridGap)))
    : 2;
  const gridCardWidth =
    gridWidth > 0
      ? Math.floor((gridWidth - gridGap * (gridColumns - 1)) / gridColumns)
      : isDesktop
        ? LAYOUT.cardWidthDesktop
        : 152;

  const {
    catalogPlaylists,
    catalogAlbums,
    catalogArtists,
    catalogTracks,
    likedTrackIds,
    savedAlbumIds,
    followedArtistIds,
    recentlyPlayedTracks,
    cachedTrackIds,
    clearCachedSongs,
    setImportModalOpen,
    settings,
    currentTrack,
    isPlaying,
    playTrack,
    playCollection,
    navigate,
  } = usePlayer();

  const items = useMemo(() => {
    const list: Array<{
      key: string;
      type: 'playlist' | 'album' | 'artist';
      id: string;
      title: string;
      creator: string;
      subtitle: string;
      imageUrl: string;
      accentColor: string;
      isLikedSongs?: boolean;
      trackIds: string[];
    }> = [];

    if (filter === 'all' || filter === 'playlists') {
      catalogPlaylists.forEach((pl) => {
        const trackIds = pl.id === 'playlist-liked' ? likedTrackIds : pl.trackIds;
        list.push({
          key: `pl-${pl.id}`,
          type: 'playlist',
          id: pl.id,
          title: pl.title,
          creator: pl.creator,
          subtitle: pl.id === 'playlist-liked' ? `Playlist • ${trackIds.length} songs` : `Playlist • ${pl.creator}`,
          imageUrl: pl.artworkUrl,
          accentColor: pl.accentColor,
          isLikedSongs: pl.id === 'playlist-liked',
          trackIds,
        });
      });
    }

    if (filter === 'all' || filter === 'albums') {
      catalogAlbums.filter((a) => savedAlbumIds.includes(a.id)).forEach((album) => {
        list.push({
          key: `al-${album.id}`,
          type: 'album',
          id: album.id,
          title: album.title,
          creator: album.artistName,
          subtitle: `Album • ${album.artistName}`,
          imageUrl: album.artworkUrl,
          accentColor: album.accentColor,
          trackIds: album.trackIds,
        });
      });
    }

    if (filter === 'all' || filter === 'artists') {
      catalogArtists.filter((a) => followedArtistIds.includes(a.id)).forEach((artist) => {
        const artistTracks = catalogTracks.filter((t) => t.artistId === artist.id).map((t) => t.id);
        list.push({
          key: `ar-${artist.id}`,
          type: 'artist',
          id: artist.id,
          title: artist.name,
          creator: artist.name,
          subtitle: 'Artist',
          imageUrl: artist.imageUrl,
          accentColor: artist.accentColor,
          trackIds: artistTracks,
        });
      });
    }

    const q = searchText.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (i) =>
            i.title.toLowerCase().includes(q) || i.creator.toLowerCase().includes(q)
        )
      : list;

    if (sort === 'alphabetical') {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sort === 'creator') {
      return [...filtered].sort((a, b) => a.creator.localeCompare(b.creator));
    }
    return filtered;
  }, [
    filter,
    sort,
    searchText,
    catalogPlaylists,
    catalogAlbums,
    catalogArtists,
    catalogTracks,
    likedTrackIds,
    savedAlbumIds,
    followedArtistIds,
  ]);

  const recentTracks = useMemo(
    () => recentlyPlayedTracks.slice(0, 8),
    [recentlyPlayedTracks]
  );

  const cachedTracks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return cachedTrackIds
      .map(
        (id) =>
          catalogTracks.find((t) => t.id === id) ||
          recentlyPlayedTracks.find((t) => t.id === id)
      )
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
      .filter((t) =>
        q ? t.title.toLowerCase().includes(q) || t.artistName.toLowerCase().includes(q) : true
      );
  }, [cachedTrackIds, catalogTracks, recentlyPlayedTracks, searchText]);

  const cycleSort = () => {
    setSort((prev) =>
      prev === 'recent' ? 'alphabetical' : prev === 'alphabetical' ? 'creator' : 'recent'
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, !isDesktop && styles.contentMobile]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <Text numberOfLines={1} style={[styles.pageTitle, !isDesktop && styles.pageTitleMobile]}>
          Your Library
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setImportModalOpen(true)}
            style={styles.importBtn}
            accessibilityLabel="Import playlist"
          >
            <Ionicons name="add" size={ICON_SIZES.md} color={COLORS.textPrimary} />
            <Text style={styles.importBtnText}>Import</Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
            style={styles.viewToggle}
            accessibilityLabel="Toggle view mode"
          >
            <Ionicons
              name={viewMode === 'list' ? 'grid-outline' : 'list-outline'}
              size={ICON_SIZES.md}
              color={COLORS.textSecondary}
            />
          </Pressable>
        </View>
      </View>

      {/* Filter & Search Controls */}
      <View style={[styles.controlsBar, !isDesktop && styles.controlsBarMobile]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterChips}
        >
          {(['all', 'playlists', 'albums', 'artists', 'cached'] as LibraryFilter[]).map((key) => {
            const active = filter === key;
            const label = key === 'all' ? 'All' : key === 'cached' ? 'Cached' : key.charAt(0).toUpperCase() + key.slice(1);
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={[styles.rightControls, !isDesktop && styles.rightControlsMobile]}>
          <View style={[styles.inlineSearch, !isDesktop && styles.inlineSearchMobile]}>
            <Ionicons name="search" size={14} color={COLORS.textSecondary} />
            <TextInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Filter library"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.inlineInput}
            />
          </View>
          <Pressable onPress={cycleSort} style={styles.sortBtn}>
            <Ionicons name="swap-vertical" size={15} color={COLORS.textSecondary} />
            <Text style={styles.sortText}>
              {sort === 'recent' ? 'Recents' : sort === 'alphabetical' ? 'A–Z' : 'Creator'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Library Items */}
      {filter === 'cached' ? (
        cachedTracks.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="cloud-offline-outline" size={36} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No cached songs yet</Text>
            <Text style={styles.emptySub}>
              Songs you play are automatically cached for faster replay.
            </Text>
          </View>
        ) : (
          <View style={{ marginTop: SPACING.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.sm }}>
              <Text style={styles.sectionTitle}>Cached songs ({cachedTracks.length})</Text>
              <View style={{ flexDirection: 'row', gap: SPACING.xs }}>
                <Pressable
                  onPress={() => playTrack(cachedTracks[0], cachedTracks)}
                  style={styles.sortBtn}
                >
                  <Ionicons name="play" size={14} color={COLORS.accent} />
                  <Text style={[styles.sortText, { color: COLORS.accent }]}>Play all</Text>
                </Pressable>
                <Pressable onPress={() => void clearCachedSongs()} style={styles.sortBtn}>
                  <Text style={styles.sortText}>Clear cache</Text>
                </Pressable>
              </View>
            </View>
            {cachedTracks.map((t, idx) => (
              <TrackRow
                key={`cached-tab-${t.id}-${idx}`}
                track={t}
                index={idx}
                showAlbum={isDesktop}
                onPlay={() => playTrack(t, cachedTracks)}
              />
            ))}
          </View>
        )
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <SpotifyLibraryIcon size={36} color={COLORS.textMuted} active={false} />
          <Text style={styles.emptyTitle}>Nothing matches your filter</Text>
          <Text style={styles.emptySub}>Try clearing your search or switching tabs.</Text>
        </View>
      ) : viewMode === 'grid' ? (
        <View
          onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
          style={[styles.grid, { gap: gridGap }]}
        >
          {items.map((item) => (
            <MediaCard
              key={item.key}
              title={item.title}
              subtitle={item.subtitle}
              imageUrl={item.imageUrl}
              accentColor={item.accentColor}
              isArtist={item.type === 'artist'}
              isLikedSongs={item.isLikedSongs}
              width={gridCardWidth}
              isPlaying={isPlaying && item.trackIds.includes(currentTrack.id)}
              onPress={() => navigate({ name: item.type, id: item.id })}
              onPlayPress={() =>
                item.trackIds.length > 0
                  ? playCollection(item.trackIds, 0)
                  : navigate({ name: item.type, id: item.id })
              }
            />
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const active = isPlaying && item.trackIds.includes(currentTrack.id);
            return (
              <Pressable
                key={item.key}
                onPress={() => navigate({ name: item.type, id: item.id })}
                style={[styles.listRow, settings.compactLibrary && { paddingVertical: 5 }]}
              >
                <Artwork
                  uri={item.imageUrl}
                  size={settings.compactLibrary ? 40 : 52}
                  rounded={item.type === 'artist' ? 'full' : 'xs'}
                  fallbackColor={item.accentColor}
                  isLikedSongs={item.isLikedSongs}
                />
                <View style={styles.listMeta}>
                  <Text
                    numberOfLines={1}
                    style={[styles.listTitle, active && { color: COLORS.accent }]}
                  >
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.listSub}>
                    {item.subtitle}
                  </Text>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    if (item.trackIds.length > 0) {
                      playCollection(item.trackIds, 0);
                    } else {
                      navigate({ name: item.type, id: item.id });
                    }
                  }}
                  style={styles.playSmallBtn}
                >
                  <Ionicons name="play" size={16} color={COLORS.textPrimary} />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Cached Songs quick section in All view */}
      {filter === 'all' && cachedTracks.length > 0 && (
        <View style={{ marginTop: SPACING.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.sm }}>
            <Text style={styles.sectionTitle}>Cached songs ({cachedTracks.length})</Text>
            <View style={{ flexDirection: 'row', gap: SPACING.xs }}>
              <Pressable onPress={() => setFilter('cached')} style={styles.sortBtn}>
                <Text style={styles.sortText}>See all</Text>
              </Pressable>
              <Pressable onPress={() => void clearCachedSongs()} style={styles.sortBtn}>
                <Text style={styles.sortText}>Clear</Text>
              </Pressable>
            </View>
          </View>
          {cachedTracks.slice(0, 5).map((t, idx) => (
            <TrackRow
              key={`lib-cached-${t.id}-${idx}`}
              track={t}
              index={idx}
              showAlbum={isDesktop}
              onPlay={() => playTrack(t, cachedTracks)}
            />
          ))}
        </View>
      )}

      {/* Recently Played */}
      {recentTracks.length > 0 && (
        <>
          <Pressable
            onPress={() => navigate({ name: 'recent' })}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.xl, marginBottom: SPACING.sm }}
          >
            <Text style={styles.sectionTitle}>Recently played</Text>
            <Text style={{ ...TYPOGRAPHY.caption, color: COLORS.textSecondary, fontWeight: '700' }}>
              See all
            </Text>
          </Pressable>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recentRow}
          >
            {recentTracks.map((t) => (
              <MediaCard
                key={`lib-recent-${t.id}`}
                title={t.title}
                subtitle={t.artistName}
                imageUrl={t.artworkUrl}
                accentColor={t.accentColor}
                width={isDesktop ? 164 : 144}
                isPlaying={isPlaying && currentTrack.id === t.id}
                onPress={() => navigate({ name: 'album', id: t.albumId })}
                onPlayPress={() => playTrack(t, recentTracks)}
              />
            ))}
          </ScrollView>
        </>
      )}
    </ScrollView>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxxl,
  },
  contentMobile: {
    paddingHorizontal: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  pageTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    flex: 1,
  },
  pageTitleMobile: {
    fontSize: 24,
    lineHeight: 30,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexShrink: 0,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgElevated,
  },
  importBtnText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  viewToggle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgElevated,
  },
  controlsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  controlsBarMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterChips: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgElevated,
  },
  chipActive: {
    backgroundColor: COLORS.textPrimary,
  },
  chipText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.textInverse,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rightControlsMobile: {
    width: '100%',
    justifyContent: 'space-between',
  },
  inlineSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.xs,
    paddingHorizontal: 10,
    height: 36,
    width: 160,
  },
  inlineSearchMobile: {
    flex: 1,
    width: undefined,
  },
  inlineInput: {
    flex: 1,
    color: COLORS.textPrimary,
    ...TYPOGRAPHY.caption,
    paddingVertical: 0,
    includeFontPadding: false,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sortText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  list: {
    gap: 4,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 8,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.sm,
  },
  listMeta: {
    flex: 1,
    minWidth: 0,
  },
  listTitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  listSub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  playSmallBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  recentRow: {
    gap: SPACING.md,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: SPACING.xs,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  emptySub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
});
