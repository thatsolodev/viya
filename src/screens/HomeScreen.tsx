import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { RADII, SPACING, ThemePalette } from '../theme/tokens';
import { Album, Artist, Playlist, Track } from '../types/music';
import { getGreeting } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { MediaCard } from '../components/MediaCard';
import { HomeSectionSkeleton } from '../components/LoadingSkeleton';

type HomeFilter = 'all' | 'music' | 'focus';
type PlaylistTab = 'yours' | 'recommended';

interface HomeScreenProps {
  isDesktop: boolean;
}

function splitArtistNames(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ isDesktop }) => {
  const { width } = useWindowDimensions();
  const { colors: COLORS, isDark } = useTheme();
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const [filter, setFilter] = useState<HomeFilter>('all');
  const [playlistTab, setPlaylistTab] = useState<PlaylistTab>('yours');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const {
    catalogTracks,
    catalogAlbums,
    catalogArtists,
    catalogPlaylists,
    isCatalogLoading,
    moreLikeSection,
    newReleasesForYou,
    finishAlbums,
    recentlyPlayedTracks,
    currentTrack,
    isPlaying,
    isBuffering,
    playTrack,
    playCollection,
    togglePlayPause,
    setMenuTrack,
    navigate,
  } = usePlayer();

  const greeting = useMemo(() => getGreeting(), []);
  const sideMargin = isDesktop ? SPACING.lg : SPACING.md;
  const contentWidth = Math.max(300, width - sideMargin * 2);

  // 2. Quick grid: 2-column tiles, 6 items (exempt from cross-section deduplication)
  const quickAccessItems = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'playlist' | 'album';
      title: string;
      imageUrl: string;
      accentColor: string;
      isLikedSongs?: boolean;
      trackIds: string[];
    }> = [];
    const seen = new Set<string>();
    const pushUnique = (item: (typeof items)[number]) => {
      const key = `${item.type}-${item.id}`;
      if (seen.has(key) || items.length >= 6) return;
      seen.add(key);
      items.push(item);
    };

    const likedPl = catalogPlaylists.find((p) => p.id === 'playlist-liked');
    if (likedPl) {
      pushUnique({
        id: likedPl.id,
        type: 'playlist',
        title: likedPl.title,
        imageUrl: likedPl.artworkUrl,
        accentColor: likedPl.accentColor,
        isLikedSongs: true,
        trackIds: likedPl.trackIds,
      });
    }

    const userPls = catalogPlaylists.filter(
      (p) => p.category === 'user' && p.id !== 'playlist-liked'
    );
    const dailyMixes = catalogPlaylists.filter(
      (p) => p.id !== 'playlist-liked' && p.id.startsWith('daily-mix-')
    );
    const otherPls = catalogPlaylists.filter(
      (p) => p.id !== 'playlist-liked' && p.category !== 'user' && !p.id.startsWith('daily-mix-')
    );

    [...userPls, ...dailyMixes, ...otherPls].forEach((pl) => {
      pushUnique({
        id: pl.id,
        type: 'playlist',
        title: pl.title,
        imageUrl: pl.artworkUrl,
        accentColor: pl.accentColor,
        trackIds: pl.trackIds,
      });
    });

    catalogAlbums.forEach((al) => {
      pushUnique({
        id: al.id,
        type: 'album',
        title: al.title,
        imageUrl: al.artworkUrl,
        accentColor: al.accentColor,
        trackIds: al.trackIds,
      });
    });

    return items.slice(0, 6);
  }, [catalogPlaylists, catalogAlbums]);

  // Deduplicated sections: no song, album, or playlist repeats across sections 3..9
  const {
    featuredPlaylist,
    recentSongs,
    madeForYouPlaylists,
    recommendedSongs,
    mergedArtists,
    gridAlbums,
    yourPlaylists,
    recommendedPlaylists,
  } = useMemo(() => {
    const usedTrackIds = new Set<string>();
    const usedAlbumIds = new Set<string>();
    const usedPlaylistIds = new Set<string>();

    const focusRegex = /lofi|lo-fi|chill|ambient|instrumental|piano|acoustic|sleep|study|focus|calm|soft|night|midnight|rain|jazz|slow|unplugged|breeze/i;
    const matchesFilter = (text: string) => {
      if (filter === 'all') return true;
      if (filter === 'focus') return focusRegex.test(text);
      // 'music': active vocal/mainstream tracks & mixes (exclude pure sleep/study/ambient when others exist)
      return !/sleep|study|white noise|meditation/i.test(text);
    };

    // 3. Featured: "Daily Mix 1" (or focus-matched playlist when Focus is active)
    const dailyMix1 =
      (filter === 'focus'
        ? catalogPlaylists.find((p) => focusRegex.test(`${p.title} ${p.description}`))
        : null) ||
      catalogPlaylists.find((p) => p.id === 'daily-mix-1') ||
      catalogPlaylists.find((p) => p.title.toLowerCase() === 'daily mix 1') ||
      catalogPlaylists.find((p) => p.category === 'made-for-you') ||
      catalogPlaylists[0] ||
      null;
    if (dailyMix1) {
      usedPlaylistIds.add(dailyMix1.id);
    }

    // 4. Recently played (deduped & filtered)
    const recentCandidates = recentlyPlayedTracks.filter((t) =>
      matchesFilter(`${t.title} ${t.albumTitle} ${t.artistName}`)
    );
    const recentPool =
      filter === 'focus' && recentCandidates.length === 0
        ? recentlyPlayedTracks.slice().sort((a, b) => b.durationSec - a.durationSec)
        : recentCandidates;
    const recent: Track[] = [];
    for (const t of recentPool) {
      if (usedTrackIds.has(t.id)) continue;
      usedTrackIds.add(t.id);
      recent.push(t);
      if (recent.length >= 10) break;
    }

    // 5. Made for you (larger covers with stacked-sleeve edge, filtered)
    const mfyCandidates = catalogPlaylists.filter(
      (p) =>
        p.category === 'made-for-you' &&
        !usedPlaylistIds.has(p.id) &&
        matchesFilter(`${p.title} ${p.description}`)
    );
    const mfyPool =
      mfyCandidates.length > 0
        ? mfyCandidates
        : catalogPlaylists.filter((p) => p.category === 'made-for-you' && !usedPlaylistIds.has(p.id));
    const madeForYou: Playlist[] = [];
    for (const pl of mfyPool) {
      if (usedPlaylistIds.has(pl.id)) continue;
      usedPlaylistIds.add(pl.id);
      madeForYou.push(pl);
      if (madeForYou.length >= 8) break;
    }

    // 6. Recommended songs (5 rows, merges Discovered for you & catalogTracks, excludes recently played)
    const recPool = catalogTracks.filter((t) => !usedTrackIds.has(t.id));
    const filteredPool = recPool.filter((t) =>
      matchesFilter(`${t.title} ${t.albumTitle} ${t.artistName}`)
    );
    const effectivePool =
      filteredPool.length > 0
        ? filteredPool
        : filter === 'focus'
          ? recPool.slice().reverse()
          : recPool;
    const recSongs: Track[] = [];
    for (const t of effectivePool) {
      if (usedTrackIds.has(t.id)) continue;
      usedTrackIds.add(t.id);
      recSongs.push(t);
      if (recSongs.length >= 5) break;
    }

    // 7. Artists: merge "More like..." artists + catalogArtists + split combined singer strings
    const albumArtworkSet = new Set(
      [...catalogAlbums, ...newReleasesForYou, ...finishAlbums].map((a) => a.artworkUrl).filter(Boolean)
    );
    const artistMap = new Map<string, Artist>();
    const addArtist = (a: Artist) => {
      const splitNames = splitArtistNames(a.name);
      const names = splitNames.length > 0 ? splitNames : [a.name];
      names.forEach((singleName, idx) => {
        const normKey = singleName.toLowerCase();
        if (artistMap.has(normKey)) return;
        // Avoid film/album poster URLs on artist circles
        const isPosterUrl = !a.imageUrl || albumArtworkSet.has(a.imageUrl);
        artistMap.set(normKey, {
          ...a,
          id: idx === 0 ? a.id : `${a.id}-${idx}`,
          name: singleName,
          imageUrl: isPosterUrl ? '' : a.imageUrl,
        });
      });
    };
    (moreLikeSection?.artists || []).forEach(addArtist);
    catalogArtists.forEach(addArtist);
    // If still sparse, derive artists from tracks with initials fallback
    if (artistMap.size < 6) {
      for (const t of catalogTracks) {
        for (const singer of splitArtistNames(t.artistName)) {
          const normKey = singer.toLowerCase();
          if (artistMap.has(normKey)) continue;
          artistMap.set(normKey, {
            id: t.artistId,
            name: singer,
            imageUrl: '',
            monthlyListeners: '',
            verified: false,
            genres: [],
            bio: '',
            accentColor: t.accentColor,
          });
          if (artistMap.size >= 10) break;
        }
        if (artistMap.size >= 10) break;
      }
    }
    const artists = Array.from(artistMap.values()).slice(0, 10);

    // 8. Albums: 2x2 grid (4 unique albums)
    const albumsPool = [...newReleasesForYou, ...finishAlbums, ...catalogAlbums];
    const albums: Album[] = [];
    for (const al of albumsPool) {
      if (usedAlbumIds.has(al.id)) continue;
      usedAlbumIds.add(al.id);
      albums.push(al);
      if (albums.length >= 4) break;
    }

    // 9. Playlists: Your playlists vs Recommended playlists (two-tab switch)
    const yours: Playlist[] = [];
    const recommended: Playlist[] = [];
    for (const pl of catalogPlaylists) {
      if (usedPlaylistIds.has(pl.id)) continue;
      usedPlaylistIds.add(pl.id);
      if (pl.category === 'user') {
        yours.push(pl);
      } else {
        recommended.push(pl);
      }
    }

    return {
      featuredPlaylist: dailyMix1,
      recentSongs: recent,
      madeForYouPlaylists: madeForYou,
      recommendedSongs: recSongs,
      mergedArtists: artists,
      gridAlbums: albums,
      yourPlaylists: yours,
      recommendedPlaylists: recommended,
    };
  }, [
    catalogPlaylists,
    catalogTracks,
    catalogAlbums,
    catalogArtists,
    recentlyPlayedTracks,
    newReleasesForYou,
    finishAlbums,
    moreLikeSection,
    filter,
  ]);

  const activePlaylists =
    playlistTab === 'yours'
      ? yourPlaylists.length > 0
        ? yourPlaylists
        : recommendedPlaylists
      : recommendedPlaylists.length > 0
        ? recommendedPlaylists
        : yourPlaylists;

  const isFeaturedPlaying =
    Boolean(featuredPlaylist) &&
    isPlaying &&
    featuredPlaylist!.trackIds.includes(currentTrack.id);

  const albumGridWidth = isDesktop
    ? Math.floor((Math.min(contentWidth, 860) - SPACING.md) / 2)
    : Math.floor((contentWidth - SPACING.md) / 2);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: COLORS.bgBase }]}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: sideMargin },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. Header, greeting and filter chips */}
      <View style={styles.headerBlock}>
        <Text style={styles.greeting} numberOfLines={2}>
          {greeting}
        </Text>
        <View style={styles.filterRow}>
          {(['all', 'music', 'focus'] as HomeFilter[]).map((key) => {
            const active = filter === key;
            const label = key === 'all' ? 'All' : key === 'music' ? 'Music' : 'Focus';
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                onFocus={() => setFocusedKey(`filter-${key}`)}
                onBlur={() => setFocusedKey(null)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.filterChip,
                  active && styles.filterChipActive,
                  focusedKey === `filter-${key}` && styles.focusRing,
                  pressed && styles.pressedItem,
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                ]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isCatalogLoading && catalogTracks.length <= 2 ? (
        <View style={styles.sectionBlock}>
          <HomeSectionSkeleton />
          <HomeSectionSkeleton />
        </View>
      ) : null}

      {/* 2. Quick grid: 2-column tiles, 6 items */}
      {quickAccessItems.length > 0 && (
        <View style={[styles.sectionBlock, styles.quickGrid]}>
          {quickAccessItems.map((item) => {
            const tilePlaying = isPlaying && item.trackIds.includes(currentTrack.id);
            const focusId = `quick-${item.type}-${item.id}`;
            return (
              <Pressable
                key={focusId}
                onPress={() => navigate({ name: item.type, id: item.id })}
                onFocus={() => setFocusedKey(focusId)}
                onBlur={() => setFocusedKey(null)}
                accessibilityRole="button"
                accessibilityLabel={item.title}
                style={({ pressed }) => [
                  styles.quickTile,
                  !isDesktop && styles.quickTileMobile,
                  focusedKey === focusId && styles.focusRing,
                  pressed && styles.pressedItem,
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                ]}
              >
                <Artwork
                  uri={item.imageUrl}
                  size={56}
                  rounded="sm"
                  fallbackColor={item.accentColor}
                  isLikedSongs={item.isLikedSongs}
                />
                <View style={styles.quickTileMeta}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.quickTileTitle,
                      tilePlaying && { color: COLORS.accent },
                    ]}
                  >
                    {item.title}
                  </Text>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    if (tilePlaying) {
                      togglePlayPause();
                    } else {
                      playCollection(item.trackIds, 0);
                    }
                  }}
                  style={styles.quickPlayHit}
                  accessibilityLabel={`Play ${item.title}`}
                >
                  <Ionicons
                    name={tilePlaying ? 'pause' : 'play'}
                    size={16}
                    color={tilePlaying ? COLORS.accent : COLORS.textSecondary}
                  />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* 3. Featured: one large Daily Mix 1 card, full width, artwork bleeding to edge */}
      {featuredPlaylist && (
        <View style={styles.sectionBlock}>
          <Pressable
            onPress={() => navigate({ name: 'playlist', id: featuredPlaylist.id })}
            onFocus={() => setFocusedKey('featured-mix')}
            onBlur={() => setFocusedKey(null)}
            accessibilityRole="button"
            accessibilityLabel={`Featured: ${featuredPlaylist.title}`}
            style={({ pressed }) => [
              styles.featuredCard,
              !isDark && styles.lightSoftShadow,
              focusedKey === 'featured-mix' && styles.focusRing,
              pressed && styles.pressedItem,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
          >
            {featuredPlaylist.artworkUrl ? (
              <Image
                source={{ uri: featuredPlaylist.artworkUrl }}
                style={styles.featuredArtwork}
                resizeMode="cover"
              />
            ) : (
              <View
                style={[
                  styles.featuredArtwork,
                  { backgroundColor: featuredPlaylist.accentColor },
                ]}
              />
            )}
            <View style={styles.featuredScrim} />
            <View style={styles.featuredOverlay}>
              <View style={styles.featuredTextCol}>
                <Text style={styles.featuredEyebrow}>Featured mix</Text>
                <Text numberOfLines={2} style={styles.featuredTitle}>
                  {featuredPlaylist.title}
                </Text>
                <Text numberOfLines={2} style={styles.featuredSub}>
                  {featuredPlaylist.description}
                </Text>
              </View>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  if (isFeaturedPlaying) {
                    togglePlayPause();
                  } else {
                    playCollection(featuredPlaylist.trackIds, 0);
                  }
                }}
                accessibilityLabel={
                  isFeaturedPlaying ? `Pause ${featuredPlaylist.title}` : `Play ${featuredPlaylist.title}`
                }
                style={({ pressed }) => [
                  styles.primaryPlayBtn,
                  pressed && { transform: [{ scale: 0.94 }] },
                ]}
              >
                {isBuffering && isFeaturedPlaying ? (
                  <ActivityIndicator size="small" color={COLORS.onPrimary} />
                ) : (
                  <Ionicons
                    name={isFeaturedPlaying ? 'pause' : 'play'}
                    size={20}
                    color={COLORS.onPrimary}
                    style={!isFeaturedPlaying ? { marginLeft: 2 } : undefined}
                  />
                )}
              </Pressable>
            </View>
          </Pressable>
        </View>
      )}

      {/* 4. Recently played: small square covers (112px), title and singer */}
      {recentSongs.length > 0 && (
        <View style={styles.sectionBlock}>
          <SectionHeader
            title="Recently played"
            onSeeAll={() => navigate({ name: 'recent' })}
            styles={styles}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.railContent}
          >
            {recentSongs.map((track) => {
              const active = currentTrack.id === track.id;
              const focusId = `recent-${track.id}`;
              return (
                <Pressable
                  key={focusId}
                  onPress={() => playTrack(track, recentSongs)}
                  onFocus={() => setFocusedKey(focusId)}
                  onBlur={() => setFocusedKey(null)}
                  accessibilityRole="button"
                  accessibilityLabel={`${track.title} by ${track.artistName}`}
                  style={({ pressed }) => [
                    styles.recentItem,
                    focusedKey === focusId && styles.focusRing,
                    pressed && styles.pressedItem,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <Artwork
                    uri={track.artworkUrl}
                    size={112}
                    rounded="sm"
                    fallbackColor={track.accentColor}
                  />
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.itemTitle,
                      active && { color: COLORS.accent },
                    ]}
                  >
                    {track.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.itemMeta}>
                    {splitArtistNames(track.artistName).join(' · ') || track.artistName}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* 5. Made for you: larger covers (168px) with a stacked-sleeve edge */}
      {madeForYouPlaylists.length > 0 && (
        <View style={styles.sectionBlock}>
          <SectionHeader title="Made for you" styles={styles} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.railContent}
          >
            {madeForYouPlaylists.map((pl) => {
              const focusId = `mfy-${pl.id}`;
              const active = isPlaying && pl.trackIds.includes(currentTrack.id);
              return (
                <Pressable
                  key={focusId}
                  onPress={() => navigate({ name: 'playlist', id: pl.id })}
                  onFocus={() => setFocusedKey(focusId)}
                  onBlur={() => setFocusedKey(null)}
                  accessibilityRole="button"
                  accessibilityLabel={pl.title}
                  style={({ pressed }) => [
                    styles.sleeveCard,
                    focusedKey === focusId && styles.focusRing,
                    pressed && styles.pressedItem,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <View style={styles.sleeveStack}>
                    <View style={styles.sleeveEdgeBack} />
                    <View style={styles.sleeveEdgeMid} />
                    <Artwork
                      uri={pl.artworkUrl}
                      size={168}
                      rounded="sm"
                      fallbackColor={pl.accentColor}
                    />
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.itemTitle,
                      active && { color: COLORS.accent },
                    ]}
                  >
                    {pl.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.itemMeta}>
                    {pl.description}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* 6. Recommended songs: vertical list of 5 rows with accent equalizer on playing row */}
      {recommendedSongs.length > 0 && (
        <View style={styles.sectionBlock}>
          <SectionHeader title="Recommended songs" styles={styles} />
          <View style={styles.songList}>
            {recommendedSongs.map((track) => {
              const isCurrent = currentTrack.id === track.id;
              const isRowPlaying = isCurrent && isPlaying;
              const focusId = `rec-song-${track.id}`;
              return (
                <Pressable
                  key={focusId}
                  onPress={() => {
                    if (isCurrent) {
                      togglePlayPause();
                    } else {
                      playTrack(track, recommendedSongs);
                    }
                  }}
                  onFocus={() => setFocusedKey(focusId)}
                  onBlur={() => setFocusedKey(null)}
                  accessibilityRole="button"
                  accessibilityLabel={`${track.title} by ${track.artistName}`}
                  style={({ pressed }) => [
                    styles.songRow,
                    focusedKey === focusId && styles.focusRing,
                    pressed && styles.pressedItem,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <Artwork
                    uri={track.artworkUrl}
                    size={48}
                    rounded="sm"
                    fallbackColor={track.accentColor}
                  />
                  <View style={styles.songRowMeta}>
                    <View style={styles.songTitleLine}>
                      {isCurrent && (
                        <View style={styles.eqWrap}>
                          <View
                            style={[
                              styles.eqBar,
                              { height: isRowPlaying ? 12 : 6, backgroundColor: COLORS.accent },
                            ]}
                          />
                          <View
                            style={[
                              styles.eqBar,
                              { height: isRowPlaying ? 16 : 9, backgroundColor: COLORS.accent },
                            ]}
                          />
                          <View
                            style={[
                              styles.eqBar,
                              { height: isRowPlaying ? 10 : 5, backgroundColor: COLORS.accent },
                            ]}
                          />
                        </View>
                      )}
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.songTitle,
                          isCurrent && { color: COLORS.accent },
                        ]}
                      >
                        {track.title}
                      </Text>
                    </View>
                    <Text numberOfLines={1} style={styles.songArtist}>
                      {splitArtistNames(track.artistName).join(' · ') || track.artistName}
                    </Text>
                  </View>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      setMenuTrack({ track });
                    }}
                    style={styles.songMenuBtn}
                    accessibilityLabel={`More options for ${track.title}`}
                  >
                    <Ionicons
                      name="ellipsis-vertical"
                      size={18}
                      color={COLORS.textSecondary}
                    />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* 7. Artists: circles without boxes, first one large, rest smaller */}
      {mergedArtists.length > 0 && (
        <View style={styles.sectionBlock}>
          <SectionHeader title="Artists" styles={styles} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.artistRailContent}
          >
            {mergedArtists.map((artist, idx) => {
              const circleSize = idx === 0 ? 120 : 84;
              const focusId = `artist-${artist.id}-${idx}`;
              return (
                <Pressable
                  key={focusId}
                  onPress={() => navigate({ name: 'artist', id: artist.id })}
                  onFocus={() => setFocusedKey(focusId)}
                  onBlur={() => setFocusedKey(null)}
                  accessibilityRole="button"
                  accessibilityLabel={artist.name}
                  style={({ pressed }) => [
                    styles.artistCircleItem,
                    { width: circleSize + 8 },
                    focusedKey === focusId && styles.focusRing,
                    pressed && styles.pressedItem,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  {artist.imageUrl ? (
                    <Artwork
                      uri={artist.imageUrl}
                      size={circleSize}
                      rounded="full"
                      fallbackColor={artist.accentColor}
                    />
                  ) : (
                    <View
                      style={[
                        styles.artistInitialsCircle,
                        {
                          width: circleSize,
                          height: circleSize,
                          borderRadius: circleSize / 2,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.artistInitialsText,
                          { fontSize: idx === 0 ? 28 : 20 },
                        ]}
                      >
                        {getInitials(artist.name)}
                      </Text>
                    </View>
                  )}
                  <Text numberOfLines={2} style={styles.artistCircleName}>
                    {artist.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* 8. Albums: 2x2 grid with title and year */}
      {gridAlbums.length > 0 && (
        <View style={styles.sectionBlock}>
          <SectionHeader title="Albums" styles={styles} />
          <View style={styles.albumGrid}>
            {gridAlbums.map((album) => {
              const focusId = `album-${album.id}`;
              return (
                <Pressable
                  key={focusId}
                  onPress={() => navigate({ name: 'album', id: album.id })}
                  onFocus={() => setFocusedKey(focusId)}
                  onBlur={() => setFocusedKey(null)}
                  accessibilityRole="button"
                  accessibilityLabel={`${album.title}, ${album.releaseYear}`}
                  style={({ pressed }) => [
                    styles.albumGridCard,
                    { width: albumGridWidth },
                    focusedKey === focusId && styles.focusRing,
                    pressed && styles.pressedItem,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <Artwork
                    uri={album.artworkUrl}
                    size={albumGridWidth}
                    rounded="sm"
                    fallbackColor={album.accentColor}
                  />
                  <Text numberOfLines={2} style={styles.itemTitle}>
                    {album.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.itemMeta}>
                    {album.releaseYear ? String(album.releaseYear) : album.artistName}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* 9. Playlists: Your playlists + Recommended behind a two-tab switch */}
      {(yourPlaylists.length > 0 || recommendedPlaylists.length > 0) && (
        <View style={styles.sectionBlock}>
          <View style={styles.playlistHeaderRow}>
            <Text style={styles.sectionTitle}>Playlists</Text>
            <View style={styles.tabSwitch}>
              {(['yours', 'recommended'] as PlaylistTab[]).map((tab) => {
                const active = playlistTab === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => setPlaylistTab(tab)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>
                      {tab === 'yours' ? 'Your playlists' : 'Recommended'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.railContent}
          >
            {activePlaylists.map((pl) => (
              <MediaCard
                key={`pl-${pl.id}`}
                title={pl.title}
                subtitle={pl.description || pl.creator}
                imageUrl={pl.artworkUrl}
                accentColor={pl.accentColor}
                width={isDesktop ? 168 : 148}
                isLikedSongs={pl.id === 'playlist-liked'}
                isPlaying={isPlaying && pl.trackIds.includes(currentTrack.id)}
                onPress={() => navigate({ name: 'playlist', id: pl.id })}
                onPlayPress={() => playCollection(pl.trackIds, 0)}
              />
            ))}
          </ScrollView>
        </View>
      )}
    </ScrollView>
  );
};

const SectionHeader: React.FC<{
  title: string;
  onSeeAll?: () => void;
  styles: ReturnType<typeof createStyles>;
}> = ({ title, onSeeAll, styles }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {onSeeAll && (
      <Pressable
        onPress={onSeeAll}
        style={styles.seeAllBtn}
        accessibilityRole="button"
        accessibilityLabel={`See all ${title}`}
      >
        <Text style={styles.seeAll}>See all</Text>
      </Pressable>
    )}
  </View>
);

const createStyles = (COLORS: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      paddingTop: SPACING.md,
      paddingBottom: 148,
    },
    headerBlock: {
      gap: SPACING.md,
    },
    greeting: {
      fontSize: 32,
      lineHeight: 34,
      fontWeight: '700',
      letterSpacing: -0.64,
      color: COLORS.textPrimary,
      fontFamily:
        Platform.OS === 'web'
          ? '"Bricolage Grotesque", system-ui, sans-serif'
          : undefined,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    filterChip: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: SPACING.md,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.bgElevated,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    filterChipActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    filterText: {
      fontSize: 14,
      fontWeight: '600',
      color: COLORS.textPrimary,
    },
    filterTextActive: {
      color: COLORS.onPrimary,
      fontWeight: '700',
    },
    sectionBlock: {
      marginTop: SPACING.xl, // 40px between sections
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    sectionTitle: {
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '600',
      letterSpacing: -0.3,
      color: COLORS.textPrimary,
      fontFamily:
        Platform.OS === 'web'
          ? '"Bricolage Grotesque", system-ui, sans-serif'
          : undefined,
    },
    seeAllBtn: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: SPACING.xs,
    },
    seeAll: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    quickGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    quickTile: {
      width: '32%',
      minWidth: 220,
      height: 56,
      borderRadius: RADII.sm,
      backgroundColor: COLORS.bgElevated,
      flexDirection: 'row',
      alignItems: 'center',
      overflow: 'hidden',
    },
    quickTileMobile: {
      width: '48.6%',
      minWidth: 0,
    },
    quickTileMeta: {
      flex: 1,
      paddingHorizontal: SPACING.sm,
    },
    quickTileTitle: {
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '600',
      color: COLORS.textPrimary,
    },
    quickPlayHit: {
      width: 44,
      height: 56,
      alignItems: 'center',
      justifyContent: 'center',
    },
    featuredCard: {
      width: '100%',
      height: 220,
      borderRadius: RADII.md,
      overflow: 'hidden',
      position: 'relative',
      backgroundColor: COLORS.bgElevated,
    },
    lightSoftShadow: {
      shadowColor: '#17140F',
      shadowOpacity: 0.12,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 4,
    },
    featuredArtwork: {
      ...StyleSheet.absoluteFill,
      width: '100%',
      height: '100%',
    },
    featuredScrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(18, 16, 14, 0.42)',
    },
    featuredOverlay: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding: SPACING.md,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: SPACING.md,
    },
    featuredTextCol: {
      flex: 1,
      gap: 4,
    },
    featuredEyebrow: {
      fontSize: 12,
      fontWeight: '600',
      color: '#F3EEE6',
      opacity: 0.85,
    },
    featuredTitle: {
      fontSize: 22,
      lineHeight: 25,
      fontWeight: '700',
      color: '#F3EEE6',
    },
    featuredSub: {
      fontSize: 13,
      lineHeight: 17,
      color: 'rgba(243, 238, 230, 0.85)',
    },
    primaryPlayBtn: {
      width: 44,
      height: 44,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    railContent: {
      gap: SPACING.md,
      paddingRight: SPACING.md,
    },
    recentItem: {
      width: 112,
      gap: 6,
    },
    sleeveCard: {
      width: 168,
      gap: 6,
    },
    sleeveStack: {
      position: 'relative',
      paddingTop: 8,
    },
    sleeveEdgeBack: {
      position: 'absolute',
      top: 0,
      left: 14,
      right: 14,
      height: 6,
      borderTopLeftRadius: RADII.sm,
      borderTopRightRadius: RADII.sm,
      backgroundColor: COLORS.borderSubtle,
    },
    sleeveEdgeMid: {
      position: 'absolute',
      top: 4,
      left: 7,
      right: 7,
      height: 6,
      borderTopLeftRadius: RADII.sm,
      borderTopRightRadius: RADII.sm,
      backgroundColor: COLORS.bgElevated,
      borderTopWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    itemTitle: {
      fontSize: 15,
      lineHeight: 19,
      fontWeight: '600',
      color: COLORS.textPrimary,
    },
    itemMeta: {
      fontSize: 12,
      lineHeight: 16,
      color: COLORS.textSecondary,
    },
    songList: {
      gap: 2,
    },
    songRow: {
      height: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      backgroundColor: COLORS.bgBase,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    songRowMeta: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    songTitleLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    eqWrap: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 2,
      height: 16,
      paddingBottom: 2,
    },
    eqBar: {
      width: 3,
      borderRadius: 1.5,
    },
    songTitle: {
      fontSize: 15,
      lineHeight: 19,
      fontWeight: '600',
      color: COLORS.textPrimary,
      flex: 1,
    },
    songArtist: {
      fontSize: 12,
      lineHeight: 16,
      color: COLORS.textSecondary,
    },
    songMenuBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    artistRailContent: {
      gap: SPACING.md,
      alignItems: 'flex-start',
      paddingRight: SPACING.md,
    },
    artistCircleItem: {
      alignItems: 'center',
      gap: 8,
    },
    artistInitialsCircle: {
      backgroundColor: COLORS.bgElevated,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    artistInitialsText: {
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    artistCircleName: {
      fontSize: 13,
      lineHeight: 17,
      fontWeight: '600',
      color: COLORS.textPrimary,
      textAlign: 'center',
    },
    albumGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.md,
    },
    albumGridCard: {
      gap: 6,
    },
    playlistHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    tabSwitch: {
      flexDirection: 'row',
      backgroundColor: COLORS.bgElevated,
      borderRadius: RADII.pill,
      padding: 3,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    tabBtn: {
      minHeight: 38,
      paddingHorizontal: 14,
      borderRadius: RADII.pill,
      justifyContent: 'center',
    },
    tabBtnActive: {
      backgroundColor: COLORS.primary,
    },
    tabBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    tabBtnTextActive: {
      color: COLORS.onPrimary,
      fontWeight: '700',
    },
    pressedItem: {
      opacity: 0.78,
    },
    focusRing: {
      outlineWidth: 2,
      outlineColor: COLORS.accent,
    } as object,
  });
