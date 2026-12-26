import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { recommendTracksByCosineSimilarity } from '../services/songIdentity';
import { LAYOUT, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { getGreeting } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { MediaCard } from '../components/MediaCard';
import { HomeSectionSkeleton } from '../components/LoadingSkeleton';

type HomeFilter = 'all' | 'music' | 'focus';

interface HomeScreenProps {
  isDesktop: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ isDesktop }) => {
  const [filter, setFilter] = useState<HomeFilter>('all');
  const {
    catalogTracks,
    catalogAlbums,
    catalogArtists,
    catalogPlaylists,
    isCatalogLoading,
    moreLikeSection,
    newReleasesForYou,
    finishAlbums,
    smartPlaylists,
    recentlyPlayedTracks,
    cachedTrackIds,
    isOffline,
    likedTrackIds,
    skippedTrackIds,
    currentTrack,
    isPlaying,
    playTrack,
    playCollection,
    togglePlayPause,
    navigate,
    themeColors,
    settings,
  } = usePlayer();
  const COLORS = themeColors;
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const styles = useMemo(() => createStyles(themeColors, isLiquidGlass), [themeColors, isLiquidGlass]);

  const cardWidth = isDesktop ? LAYOUT.cardWidthDesktop : LAYOUT.cardWidthMobile;
  const greeting = useMemo(() => getGreeting(), []);

  const userPlaylists = useMemo(
    () => catalogPlaylists.filter((p) => p.category === 'user'),
    [catalogPlaylists]
  );

  const madeForYou = useMemo(
    () =>
      catalogPlaylists
        .filter((p) => p.category === 'made-for-you')
        .sort((a, b) => {
          const aMix = a.id.startsWith('daily-mix-') ? 0 : 1;
          const bMix = b.id.startsWith('daily-mix-') ? 0 : 1;
          return aMix - bMix;
        }),
    [catalogPlaylists]
  );

  const recommendedPlaylists = useMemo(
    () => catalogPlaylists.filter((p) => p.category === 'editorial'),
    [catalogPlaylists]
  );

  const recommendedTracks = useMemo(() => {
    const recentIds = new Set(recentlyPlayedTracks.map((t) => t.id));
    const skippedSet = new Set(skippedTrackIds);
    const likedSeedTracks = likedTrackIds
      .map((id) => catalogTracks.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    const seedTracks = [...likedSeedTracks, ...recentlyPlayedTracks].slice(0, 12);

    const basePool =
      filter === 'focus'
        ? catalogTracks.filter((t) =>
            /lofi|lo-fi|chill|ambient|instrumental|piano|acoustic|sleep|study|focus/i.test(
              `${t.title} ${t.albumTitle}`
            )
          )
        : catalogTracks;
    const pool = basePool.length > 0 ? basePool : catalogTracks;

    const ranked = recommendTracksByCosineSimilarity({
      candidates: pool,
      seedTracks,
      excludeIds: recentIds,
      skippedIds: skippedSet,
      limit: 14,
    });
    if (ranked.length >= 4) return ranked;
    return recommendTracksByCosineSimilarity({
      candidates: pool,
      seedTracks,
      skippedIds: skippedSet,
      limit: 14,
    });
  }, [catalogTracks, recentlyPlayedTracks, likedTrackIds, skippedTrackIds, filter]);

  const offlineCachedTracks = useMemo(() => {
    if (cachedTrackIds.length === 0) return [];
    return cachedTrackIds
      .map(
        (id) =>
          catalogTracks.find((t) => t.id === id) ||
          recentlyPlayedTracks.find((t) => t.id === id)
      )
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
  }, [cachedTrackIds, catalogTracks, recentlyPlayedTracks]);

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
      if (seen.has(key)) return;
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

    const dailyMixes = catalogPlaylists.filter(
      (p) => p.id !== 'playlist-liked' && p.id.startsWith('daily-mix-')
    );
    const otherPlaylists = catalogPlaylists.filter(
      (p) => p.id !== 'playlist-liked' && p.category !== 'user' && !p.id.startsWith('daily-mix-')
    );
    [...userPlaylists.filter((p) => p.id !== 'playlist-liked'), ...dailyMixes, ...otherPlaylists]
      .slice(0, 3)
      .forEach((pl) => {
        pushUnique({
          id: pl.id,
          type: 'playlist',
          title: pl.title,
          imageUrl: pl.artworkUrl,
          accentColor: pl.accentColor,
          trackIds: pl.trackIds,
        });
      });

    catalogAlbums.slice(0, 2).forEach((al) => {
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
  }, [catalogPlaylists, catalogAlbums, userPlaylists]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, !isDesktop && styles.contentMobile]}
      showsVerticalScrollIndicator={false}
    >
      {/* Greeting & Filter Chips */}
      <View style={styles.heroHeader}>
        <Text style={[styles.greeting, !isDesktop && styles.greetingMobile]}>
          {greeting}
        </Text>
        <View style={styles.chipRow}>
          {(['all', 'music', 'focus'] as HomeFilter[]).map((key) => {
            const active = filter === key;
            const label = key === 'all' ? 'All' : key === 'music' ? 'Music' : 'Focus';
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
        </View>
      </View>

      {isCatalogLoading && catalogTracks.length === 0 ? (
        <>
          <HomeSectionSkeleton />
          <HomeSectionSkeleton />
        </>
      ) : (
        <>
          {/* Offline Cached Songs */}
          {(isOffline || (catalogTracks.length === 0 && offlineCachedTracks.length > 0)) && (
            <>
              <SectionHeader
                title={isOffline ? 'Offline · Cached songs' : 'Cached songs'}
                onSeeAll={() => navigate({ name: 'library' })}
              />
              {offlineCachedTracks.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalRow}
                >
                  {offlineCachedTracks.map((track) => (
                    <MediaCard
                      key={`offline-cached-${track.id}`}
                      title={track.title}
                      subtitle={track.artistName}
                      imageUrl={track.artworkUrl}
                      accentColor={track.accentColor}
                      width={cardWidth}
                      isPlaying={isPlaying && currentTrack.id === track.id}
                      onPress={() => playTrack(track, offlineCachedTracks)}
                      onPlayPress={() =>
                        currentTrack.id === track.id
                          ? togglePlayPause()
                          : playTrack(track, offlineCachedTracks)
                      }
                    />
                  ))}
                </ScrollView>
              ) : (
                <Text style={{ ...TYPOGRAPHY.bodySmall, color: COLORS.textSecondary, marginBottom: SPACING.md }}>
                  No internet connection. Play any song while online to cache it here.
                </Text>
              )}
            </>
          )}

          {/* Quick Access Grid */}
          {quickAccessItems.length > 0 && (
            <View style={[styles.quickGrid, !isDesktop && styles.quickGridMobile]}>
              {quickAccessItems.map((item) => (
                <QuickAccessTile
                  key={`${item.type}-${item.id}`}
                  title={item.title}
                  imageUrl={item.imageUrl}
                  accentColor={item.accentColor}
                  isLikedSongs={item.isLikedSongs}
                  isDesktop={isDesktop}
                  isPlaying={isPlaying && item.trackIds.includes(currentTrack.id)}
                  onPress={() => navigate({ name: item.type, id: item.id })}
                  onPlayPress={() => {
                    if (isPlaying && item.trackIds.includes(currentTrack.id)) {
                      togglePlayPause();
                    } else if (item.trackIds.length > 0) {
                      playCollection(item.trackIds, 0);
                    } else {
                      navigate({ name: item.type, id: item.id });
                    }
                  }}
                />
              ))}
            </View>
          )}

          {/* Recommended for you (Song Recommendations Tile Grid) */}
          {recommendedTracks.length > 0 && (
            <>
              <SectionHeader
                title={filter === 'focus' ? 'Focus & chill picks' : 'Recommended for you'}
                onSeeAll={() => navigate({ name: 'search' })}
              />
              <View style={[styles.songGrid, !isDesktop && styles.songGridMobile]}>
                {recommendedTracks.slice(0, isDesktop ? 12 : 8).map((track) => (
                  <SongRecommendationTile
                    key={`rec-home-${track.id}`}
                    title={track.title}
                    artistName={track.artistName}
                    imageUrl={track.artworkUrl}
                    accentColor={track.accentColor}
                    isDesktop={isDesktop}
                    isActive={currentTrack.id === track.id}
                    isPlaying={isPlaying && currentTrack.id === track.id}
                    onPress={() => {
                      if (currentTrack.id === track.id) {
                        togglePlayPause();
                      } else {
                        playTrack(track, recommendedTracks);
                      }
                    }}
                  />
                ))}
              </View>
            </>
          )}

          {/* Made For You (Daily Mixes + Smart Mixes) */}
          {(madeForYou.length > 0 || smartPlaylists.some((sp) => sp.tracks.length > 0)) && (
            <>
              <SectionHeader title="Made for you" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {madeForYou.map((pl) => (
                  <MediaCard
                    key={pl.id}
                    title={pl.title}
                    subtitle={pl.description}
                    imageUrl={pl.artworkUrl}
                    accentColor={pl.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && pl.trackIds.includes(currentTrack.id)}
                    onPress={() => navigate({ name: 'playlist', id: pl.id })}
                    onPlayPress={() =>
                      pl.trackIds.length > 0
                        ? playCollection(pl.trackIds, 0)
                        : navigate({ name: 'playlist', id: pl.id })
                    }
                  />
                ))}
                {smartPlaylists
                  .filter((sp) => sp.tracks.length > 0)
                  .slice(0, 5)
                  .map((sp) => (
                    <MediaCard
                      key={sp.id}
                      title={sp.title}
                      subtitle={sp.subtitle}
                      imageUrl={sp.tracks[0]?.artworkUrl || ''}
                      accentColor={sp.tracks[0]?.accentColor || COLORS.accent}
                      width={cardWidth}
                      isPlaying={isPlaying && sp.tracks.some((t) => t.id === currentTrack.id)}
                      onPress={() => playTrack(sp.tracks[0], sp.tracks)}
                      onPlayPress={() => playTrack(sp.tracks[0], sp.tracks)}
                    />
                  ))}
              </ScrollView>
            </>
          )}

          {/* More like <Artist> (Meld similar artists shelf) */}
          {filter !== 'focus' && moreLikeSection && moreLikeSection.artists.length > 0 && (
            <>
              <SectionHeader title={`More like ${moreLikeSection.subject.name}`} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {moreLikeSection.artists.map((artist) => {
                  const artistTrackIds = catalogTracks
                    .filter((t) => t.artistId === artist.id)
                    .map((t) => t.id);
                  return (
                    <MediaCard
                      key={`more-like-${artist.id}`}
                      title={artist.name}
                      subtitle="Artist"
                      imageUrl={artist.imageUrl}
                      accentColor={artist.accentColor}
                      isArtist
                      width={cardWidth}
                      isPlaying={isPlaying && currentTrack.artistId === artist.id}
                      onPress={() => navigate({ name: 'artist', id: artist.id })}
                      onPlayPress={() =>
                        artistTrackIds.length > 0
                          ? playCollection(artistTrackIds, 0)
                          : navigate({ name: 'artist', id: artist.id })
                      }
                    />
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* New Releases For You (from listened artists) */}
          {filter !== 'focus' && newReleasesForYou.length > 0 && (
            <>
              <SectionHeader title="New releases for you" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {newReleasesForYou.map((album) => (
                  <MediaCard
                    key={`new-rel-${album.id}`}
                    title={album.title}
                    subtitle={`${album.releaseYear} • ${album.artistName}`}
                    imageUrl={album.artworkUrl}
                    accentColor={album.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && currentTrack.albumId === album.id}
                    onPress={() => navigate({ name: 'album', id: album.id })}
                    onPlayPress={() =>
                      album.trackIds.length > 0
                        ? playCollection(album.trackIds, 0)
                        : navigate({ name: 'album', id: album.id })
                    }
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Jump Back In (Meld half-heard albums) */}
          {finishAlbums.length > 0 && (
            <>
              <SectionHeader title="Jump back in" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {finishAlbums.map((album) => (
                  <MediaCard
                    key={`jump-back-${album.id}`}
                    title={album.title}
                    subtitle={album.artistName}
                    imageUrl={album.artworkUrl}
                    accentColor={album.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && currentTrack.albumId === album.id}
                    onPress={() => navigate({ name: 'album', id: album.id })}
                    onPlayPress={() =>
                      album.trackIds.length > 0
                        ? playCollection(album.trackIds, 0)
                        : navigate({ name: 'album', id: album.id })
                    }
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Recently Played */}
          {recentlyPlayedTracks.length > 0 && (
            <>
              <SectionHeader
                title="Recently played"
                onSeeAll={() => navigate({ name: 'recent' })}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {recentlyPlayedTracks.map((track) => (
                  <MediaCard
                    key={`recent-${track.id}`}
                    title={track.title}
                    subtitle={track.artistName}
                    imageUrl={track.artworkUrl}
                    accentColor={track.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && currentTrack.id === track.id}
                    onPress={() => navigate({ name: 'album', id: track.albumId })}
                    onPlayPress={() => {
                      if (currentTrack.id === track.id) {
                        togglePlayPause();
                      } else {
                        playTrack(track, recentlyPlayedTracks);
                      }
                    }}
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Your Imported & Saved Playlists */}
          {userPlaylists.length > 0 && (
            <>
              <SectionHeader
                title="Your playlists"
                onSeeAll={() => navigate({ name: 'library' })}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {userPlaylists.map((pl) => (
                  <MediaCard
                    key={`user-pl-${pl.id}`}
                    title={pl.title}
                    subtitle={pl.description}
                    imageUrl={pl.artworkUrl}
                    accentColor={pl.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && pl.trackIds.includes(currentTrack.id)}
                    onPress={() => navigate({ name: 'playlist', id: pl.id })}
                    onPlayPress={() =>
                      pl.trackIds.length > 0
                        ? playCollection(pl.trackIds, 0)
                        : navigate({ name: 'playlist', id: pl.id })
                    }
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Popular Albums */}
          {catalogAlbums.length > 0 && (
            <>
              <SectionHeader title="Popular albums" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {catalogAlbums.slice(0, 10).map((album) => (
                  <MediaCard
                    key={album.id}
                    title={album.title}
                    subtitle={`${album.releaseYear} • ${album.artistName}`}
                    imageUrl={album.artworkUrl}
                    accentColor={album.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && currentTrack.albumId === album.id}
                    onPress={() => navigate({ name: 'album', id: album.id })}
                    onPlayPress={() =>
                      album.trackIds.length > 0
                        ? playCollection(album.trackIds, 0)
                        : navigate({ name: 'album', id: album.id })
                    }
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Popular Artists */}
          {catalogArtists.length > 0 && (
            <>
              <SectionHeader title="Popular artists" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {catalogArtists.slice(0, 10).map((artist) => {
                  const artistTrackIds = catalogTracks
                    .filter((t) => t.artistId === artist.id)
                    .map((t) => t.id);
                  return (
                    <MediaCard
                      key={artist.id}
                      title={artist.name}
                      subtitle="Artist"
                      imageUrl={artist.imageUrl}
                      accentColor={artist.accentColor}
                      isArtist
                      width={cardWidth}
                      isPlaying={isPlaying && currentTrack.artistId === artist.id}
                      onPress={() => navigate({ name: 'artist', id: artist.id })}
                      onPlayPress={() =>
                        artistTrackIds.length > 0
                          ? playCollection(artistTrackIds, 0)
                          : navigate({ name: 'artist', id: artist.id })
                      }
                    />
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* Recommended Playlists */}
          {recommendedPlaylists.length > 0 && (
            <>
              <SectionHeader title="Recommended playlists" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {recommendedPlaylists.slice(0, 10).map((pl) => (
                  <MediaCard
                    key={pl.id}
                    title={pl.title}
                    subtitle={pl.description}
                    imageUrl={pl.artworkUrl}
                    accentColor={pl.accentColor}
                    width={cardWidth}
                    isPlaying={isPlaying && pl.trackIds.includes(currentTrack.id)}
                    onPress={() => navigate({ name: 'playlist', id: pl.id })}
                    onPlayPress={() =>
                      pl.trackIds.length > 0
                        ? playCollection(pl.trackIds, 0)
                        : navigate({ name: 'playlist', id: pl.id })
                    }
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Discovered Songs (Tile Grid) */}
          {catalogTracks.length > 0 && (
            <>
              <SectionHeader title="Discovered for you" />
              <View style={[styles.songGrid, !isDesktop && styles.songGridMobile]}>
                {catalogTracks.slice(0, isDesktop ? 12 : 8).map((track) => (
                  <SongRecommendationTile
                    key={`added-${track.id}`}
                    title={track.title}
                    artistName={track.artistName}
                    imageUrl={track.artworkUrl}
                    accentColor={track.accentColor}
                    isDesktop={isDesktop}
                    isActive={currentTrack.id === track.id}
                    isPlaying={isPlaying && currentTrack.id === track.id}
                    onPress={() => {
                      if (currentTrack.id === track.id) {
                        togglePlayPause();
                      } else {
                        playTrack(track, catalogTracks);
                      }
                    }}
                  />
                ))}
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
};

const SectionHeader: React.FC<{ title: string; onSeeAll?: () => void }> = ({
  title,
  onSeeAll,
}) => {
  const { themeColors, settings } = usePlayer();
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const styles = useMemo(() => createStyles(themeColors, isLiquidGlass), [themeColors, isLiquidGlass]);
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onSeeAll && (
        <Pressable onPress={onSeeAll}>
          <Text style={styles.seeAll}>Show all</Text>
        </Pressable>
      )}
    </View>
  );
};

const SongRecommendationTile: React.FC<{
  title: string;
  artistName: string;
  imageUrl: string;
  accentColor: string;
  isDesktop: boolean;
  isActive: boolean;
  isPlaying: boolean;
  onPress: () => void;
}> = ({
  title,
  artistName,
  imageUrl,
  accentColor,
  isDesktop,
  isActive,
  isPlaying,
  onPress,
}) => {
  const { themeColors, settings } = usePlayer();
  const COLORS = themeColors;
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const styles = useMemo(() => createStyles(themeColors, isLiquidGlass), [themeColors, isLiquidGlass]);
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.songTile,
        !isDesktop && styles.songTileMobile,
        (hovered || pressed || isActive) && { backgroundColor: COLORS.bgHover },
        Platform.OS === 'web'
          ? ({ cursor: 'pointer', transition: 'background-color 140ms ease' } as object)
          : null,
      ]}
    >
      <View style={styles.songTileArtWrap}>
        <Artwork
          uri={imageUrl}
          size={isDesktop ? 50 : 46}
          rounded="sm"
          fallbackColor={accentColor}
        />
        {(hovered || isPlaying) && (
          <View style={styles.songTileArtOverlay}>
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={16}
              color="#FFFFFF"
              style={!isPlaying ? { marginLeft: 2 } : undefined}
            />
          </View>
        )}
      </View>
      <View style={styles.songTileMeta}>
        <Text
          numberOfLines={1}
          style={[styles.songTileTitle, isActive && { color: COLORS.accent }]}
        >
          {title}
        </Text>
        <Text numberOfLines={1} style={styles.songTileArtist}>
          {artistName}
        </Text>
      </View>
      {isPlaying && (
        <Ionicons
          name="volume-medium"
          size={15}
          color={COLORS.accent}
          style={{ marginRight: 2 }}
        />
      )}
    </Pressable>
  );
};

const QuickAccessTile: React.FC<{
  title: string;
  imageUrl: string;
  accentColor: string;
  isLikedSongs?: boolean;
  isDesktop: boolean;
  isPlaying: boolean;
  onPress: () => void;
  onPlayPress: () => void;
}> = ({
  title,
  imageUrl,
  accentColor,
  isLikedSongs,
  isDesktop,
  isPlaying,
  onPress,
  onPlayPress,
}) => {
  const { themeColors, settings } = usePlayer();
  const COLORS = themeColors;
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const styles = useMemo(() => createStyles(themeColors, isLiquidGlass), [themeColors, isLiquidGlass]);
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.quickTile,
        !isDesktop && styles.quickTileMobile,
        hovered && { backgroundColor: COLORS.bgHover },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      <Artwork
        uri={imageUrl}
        size={isDesktop ? 56 : 48}
        rounded="none"
        fallbackColor={accentColor}
        isLikedSongs={isLikedSongs}
      />
      <Text numberOfLines={2} style={styles.quickTitle}>
        {title}
      </Text>
      {isDesktop && (hovered || isPlaying) && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onPlayPress();
          }}
          style={styles.quickPlayBtn}
        >
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={16}
            color={COLORS.textInverse}
            style={!isPlaying ? { marginLeft: 2 } : undefined}
          />
        </Pressable>
      )}
    </Pressable>
  );
};

const createStyles = (COLORS: ThemePalette, isLiquidGlass = false) => StyleSheet.create({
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
  heroHeader: {
    marginBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  greeting: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
  },
  greetingMobile: {
    fontSize: isLiquidGlass ? 28 : 24,
    lineHeight: isLiquidGlass ? 34 : 30,
    fontWeight: isLiquidGlass ? '800' : '700',
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: isLiquidGlass ? COLORS.bgSubtle : 'rgba(255,255,255,0.08)',
    borderWidth: isLiquidGlass ? 1 : 0,
    borderColor: isLiquidGlass ? COLORS.borderSubtle : 'transparent',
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
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.xxl,
  },
  quickGridMobile: {
    gap: SPACING.xs,
    marginBottom: SPACING.xl,
  },
  quickTile: {
    width: '32%',
    minWidth: 220,
    flexGrow: 1,
    height: 54,
    backgroundColor: COLORS.bgElevated,
    borderRadius: isLiquidGlass ? 12 : RADII.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    paddingRight: SPACING.sm,
    gap: SPACING.sm,
  },
  quickTileMobile: {
    width: '48%',
    minWidth: 148,
    height: 48,
    gap: SPACING.xs,
  },
  songGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACING.md,
    rowGap: 6,
    marginBottom: SPACING.xl,
  },
  songGridMobile: {
    columnGap: SPACING.xs,
    rowGap: 4,
  },
  songTile: {
    width: '31.8%',
    minWidth: 230,
    flexGrow: 1,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  songTileMobile: {
    width: '48%',
    minWidth: 148,
    paddingVertical: 5,
    paddingHorizontal: 4,
    gap: SPACING.xs,
  },
  songTileArtWrap: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: RADII.sm,
  },
  songTileArtOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  songTileMeta: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  songTileTitle: {
    ...TYPOGRAPHY.body,
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: -0.15,
    color: COLORS.textPrimary,
  },
  songTileArtist: {
    ...TYPOGRAPHY.caption,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  quickTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  quickPlayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    marginTop: SPACING.xs,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  seeAll: {
    ...TYPOGRAPHY.bodySmall,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  horizontalRow: {
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
});
