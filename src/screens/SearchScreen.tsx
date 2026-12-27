import React, { useMemo,  useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SEARCH_GENRES } from '../data/catalog';
import { usePlayer } from '../context/PlayerContext';
import { SpotifySearchResults, searchSpotify } from '../services/spotifyService';
import { AiMusicResponse, askMusicAssistant } from '../services/aiAssistantService';
import { useTheme } from '../context/ThemeContext';
import { readPersisted, writePersisted } from '../utils/storage';
import { ThemePalette, ICON_SIZES, LAYOUT, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from '../components/Artwork';
import { MediaCard } from '../components/MediaCard';
import { RecognizeSongModal } from '../components/RecognizeSongModal';
import { TrackRow } from '../components/TrackRow';

interface SearchScreenProps {
  isDesktop: boolean;
}

const SUGGESTED_QUERIES = ['Blinding Lights', 'Tame Impala', 'Daft Punk', 'Lofi Beats', 'Coldplay'];
const RECENT_SEARCHES_KEY = 'viya_recent_searches_v1';

export const SearchScreen: React.FC<SearchScreenProps> = ({ isDesktop }) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const [searchPageOpen, setSearchPageOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const modalInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const [searching, setSearching] = useState(false);
  const [remoteResults, setRemoteResults] = useState<SpotifySearchResults | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiMusicResponse | null>(null);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [recognizeOpen, setRecognizeOpen] = useState(false);

  const {
    catalogTracks,
    catalogAlbums,
    catalogArtists,
    catalogPlaylists,
    registerDiscoveryResults,
    navigate,
    playTrack,
    playCollection,
    currentTrack,
    isPlaying,
    likedTrackIds,
    skippedTrackIds,
    createAiPlaylist,
  } = usePlayer();

  const runAiPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setAiLoading(true);
    try {
      const res = await askMusicAssistant({
        prompt: clean,
        currentTrack,
        likedTrackIds,
        skippedTrackIds,
        catalogTracks,
        catalogArtists,
      });
      setAiResult(res);
    } finally {
      setAiLoading(false);
    }
  };

  const cardWidth = isDesktop ? LAYOUT.cardWidthDesktop : LAYOUT.cardWidthMobile;
  const trimmed = query.trim();

  const gridGap = isDesktop ? SPACING.md : SPACING.sm;
  const numColumns = gridWidth >= 860 ? 4 : gridWidth >= 560 ? 3 : 2;
  const tileWidth =
    gridWidth > 0
      ? Math.floor((gridWidth - gridGap * (numColumns - 1)) / numColumns)
      : undefined;

  const catalogRef = useRef({ catalogTracks, catalogArtists, catalogAlbums, catalogPlaylists });
  useEffect(() => {
    catalogRef.current = { catalogTracks, catalogArtists, catalogAlbums, catalogPlaylists };
  }, [catalogTracks, catalogArtists, catalogAlbums, catalogPlaylists]);

  useEffect(() => {
    let active = true;
    void readPersisted<string[]>(RECENT_SEARCHES_KEY).then((saved) => {
      if (active && Array.isArray(saved)) {
        setRecentSearches(saved.filter((item) => typeof item === 'string' && item.trim()).slice(0, 10));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 10);
      void writePersisted(RECENT_SEARCHES_KEY, next);
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      void writePersisted(RECENT_SEARCHES_KEY, next);
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    void writePersisted(RECENT_SEARCHES_KEY, []);
  };

  useEffect(() => {
    if (!trimmed) {
      return;
    }

    let active = true;
    Promise.resolve().then(() => {
      if (active) setSearching(true);
    });
    const timer = setTimeout(() => {
      searchSpotify(trimmed, 16)
        .then((res) => {
          if (!active) return;
          setRemoteResults(res);
          registerDiscoveryResults(res);
        })
        .catch(() => {
          if (!active) return;
          const q = trimmed.toLowerCase();
          const {
            catalogTracks: tracks,
            catalogArtists: artists,
            catalogAlbums: albums,
            catalogPlaylists: playlists,
          } = catalogRef.current;
          setRemoteResults({
            tracks: tracks.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                t.artistName.toLowerCase().includes(q) ||
                t.albumTitle.toLowerCase().includes(q)
            ),
            artists: artists.filter((a) => a.name.toLowerCase().includes(q)),
            albums: albums.filter(
              (a) =>
                a.title.toLowerCase().includes(q) || a.artistName.toLowerCase().includes(q)
            ),
            playlists: playlists.filter((p) => p.title.toLowerCase().includes(q)),
          });
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 280);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmed, registerDiscoveryResults]);

  const results = trimmed ? remoteResults : null;
  const hasResults = Boolean(
    results &&
      (results.tracks.length > 0 ||
        results.artists.length > 0 ||
        results.albums.length > 0 ||
        results.playlists.length > 0)
  );

  const renderMultiTypeResults = (fromModal: boolean) => {
    if (Boolean(trimmed) && !searching && !hasResults) {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="search-outline" size={40} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No results found for &ldquo;{query}&rdquo;</Text>
          <Text style={styles.emptySubtitle}>
            Check your spelling or try searching for another song, artist, album, or playlist.
          </Text>
        </View>
      );
    }
    if (!trimmed || !hasResults || !results) return null;
    const navAndMaybeClose = (target: Parameters<typeof navigate>[0]) => {
      saveRecentSearch(trimmed);
      if (fromModal) setSearchPageOpen(false);
      navigate(target);
    };
    return (
      <View style={[styles.resultsWrap, fromModal && { paddingBottom: 48 }]}>
        <View style={[styles.topSplit, !isDesktop && styles.topSplitMobile]}>
          {results.artists[0] ? (
            <View style={styles.topResultCol}>
              <Text style={styles.sectionTitle}>Top result</Text>
              <Pressable
                onPress={() => navAndMaybeClose({ name: 'artist', id: results.artists[0].id })}
                style={styles.topResultCard}
              >
                <Artwork
                  uri={results.artists[0].imageUrl}
                  size={88}
                  rounded="full"
                  fallbackColor={results.artists[0].accentColor}
                />
                <Text numberOfLines={1} style={styles.topResultTitle}>
                  {results.artists[0].name}
                </Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>Artist</Text>
                </View>
              </Pressable>
            </View>
          ) : results.tracks[0] ? (
            <View style={styles.topResultCol}>
              <Text style={styles.sectionTitle}>Top result</Text>
              <Pressable
                onPress={() => {
                  saveRecentSearch(trimmed);
                  playTrack(results.tracks[0], results.tracks);
                }}
                style={styles.topResultCard}
              >
                <Artwork
                  uri={results.tracks[0].artworkUrl}
                  size={88}
                  rounded="sm"
                  fallbackColor={results.tracks[0].accentColor}
                />
                <Text numberOfLines={1} style={styles.topResultTitle}>
                  {results.tracks[0].title}
                </Text>
                <Text numberOfLines={1} style={styles.topResultSub}>
                  Song • {results.tracks[0].artistName}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {results.tracks.length > 0 && (
            <View style={styles.songsCol}>
              <Text style={styles.sectionTitle}>Songs</Text>
              <View style={styles.songsList}>
                {results.tracks.slice(0, 5).map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    showIndex={false}
                    showAlbum={false}
                    compact
                    onPlay={() => {
                      saveRecentSearch(trimmed);
                      playTrack(track, results.tracks);
                    }}
                  />
                ))}
              </View>
            </View>
          )}
        </View>

        {results.albums.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Albums</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {results.albums.map((album) => (
                <MediaCard
                  key={album.id}
                  title={album.title}
                  subtitle={`${album.releaseYear} • ${album.artistName}`}
                  imageUrl={album.artworkUrl}
                  accentColor={album.accentColor}
                  width={cardWidth}
                  isPlaying={isPlaying && currentTrack.albumId === album.id}
                  onPress={() => navAndMaybeClose({ name: 'album', id: album.id })}
                  onPlayPress={() =>
                    album.trackIds.length > 0
                      ? playCollection(album.trackIds, 0)
                      : navAndMaybeClose({ name: 'album', id: album.id })
                  }
                />
              ))}
            </ScrollView>
          </>
        )}

        {results.artists.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Artists</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {results.artists.map((artist) => (
                <MediaCard
                  key={artist.id}
                  title={artist.name}
                  subtitle="Artist"
                  imageUrl={artist.imageUrl}
                  accentColor={artist.accentColor}
                  isArtist
                  width={cardWidth}
                  isPlaying={isPlaying && currentTrack.artistId === artist.id}
                  onPress={() => navAndMaybeClose({ name: 'artist', id: artist.id })}
                />
              ))}
            </ScrollView>
          </>
        )}

        {results.playlists.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Playlists</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {results.playlists.map((pl) => (
                <MediaCard
                  key={pl.id}
                  title={pl.title}
                  subtitle={pl.description}
                  imageUrl={pl.artworkUrl}
                  accentColor={pl.accentColor}
                  width={cardWidth}
                  isPlaying={isPlaying && pl.trackIds.includes(currentTrack.id)}
                  onPress={() => navAndMaybeClose({ name: 'playlist', id: pl.id })}
                  onPlayPress={() =>
                    pl.trackIds.length > 0
                      ? playCollection(pl.trackIds, 0)
                      : navAndMaybeClose({ name: 'playlist', id: pl.id })
                  }
                />
              ))}
            </ScrollView>
          </>
        )}
      </View>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, !isDesktop && styles.contentMobile]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>Search</Text>

      {/* Search Bar Trigger (opens dedicated Search & Recent Searches page) */}
      <Pressable
        onPress={() => {
          setSearchPageOpen(true);
          setTimeout(() => modalInputRef.current?.focus(), 80);
        }}
        style={[styles.searchBar, focused && styles.searchBarFocused]}
        accessibilityRole="search"
        accessibilityLabel="Open search"
      >
        <Ionicons name="search" size={ICON_SIZES.md} color={COLORS.textSecondary} />
        <Text numberOfLines={1} style={[styles.input, { color: query ? COLORS.textPrimary : COLORS.textSecondary }]}>
          {query || 'What do you want to listen to?'}
        </Text>
        {query.length > 0 && (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              setQuery('');
            }}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={ICON_SIZES.md} color={COLORS.textSecondary} />
          </Pressable>
        )}
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            setRecognizeOpen(true);
          }}
          accessibilityLabel="Recognize song with microphone"
          style={{ paddingLeft: SPACING.xs }}
        >
          <Ionicons name="mic-outline" size={ICON_SIZES.md} color={COLORS.accent} />
        </Pressable>
      </Pressable>

      <Modal
        visible={searchPageOpen}
        animationType="fade"
        transparent={false}
        onRequestClose={() => setSearchPageOpen(false)}
      >
        <View
          style={[
            styles.container,
            {
              backgroundColor: COLORS.bgBase,
              paddingTop: Math.max(insets.top + 8, SPACING.md),
              paddingHorizontal: isDesktop ? SPACING.xl : SPACING.md,
            },
          ]}
        >
          <View style={[styles.searchBar, styles.searchBarFocused]}>
            <Pressable
              onPress={() => setSearchPageOpen(false)}
              style={{ paddingRight: 4, minWidth: 36, minHeight: 36, justifyContent: 'center' }}
              accessibilityLabel="Close search"
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
            </Pressable>
            <TextInput
              ref={modalInputRef}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => saveRecentSearch(query)}
              autoFocus
              placeholder="What do you want to listen to?"
              placeholderTextColor={COLORS.textSecondary}
              style={[
                styles.input,
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
              ]}
            />
            {Boolean(trimmed) && searching && <ActivityIndicator size="small" color={COLORS.accent} />}
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={ICON_SIZES.md} color={COLORS.textSecondary} />
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                setSearchPageOpen(false);
                setRecognizeOpen(true);
              }}
              accessibilityLabel="Voice search"
              style={{ paddingLeft: SPACING.xs }}
            >
              <Ionicons name="mic-outline" size={ICON_SIZES.md} color={COLORS.accent} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {!trimmed && recentSearches.length > 0 && (
              <View style={styles.recentSection}>
                <View style={styles.recentHeader}>
                  <Text style={styles.recentHeading}>Recent searches</Text>
                  <Pressable onPress={clearRecentSearches} style={styles.clearRecentBtn}>
                    <Text style={styles.clearRecentText}>Clear all</Text>
                  </Pressable>
                </View>
                <View style={styles.recentList}>
                  {recentSearches.map((term) => (
                    <View key={`modal-${term}`} style={styles.recentRow}>
                      <Pressable
                        onPress={() => {
                          setQuery(term);
                          saveRecentSearch(term);
                        }}
                        style={styles.recentTermBtn}
                      >
                        <Ionicons name="time-outline" size={18} color={COLORS.textSecondary} />
                        <Text numberOfLines={1} style={styles.recentTermText}>
                          {term}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeRecentSearch(term)}
                        style={styles.recentRemoveBtn}
                        accessibilityLabel={`Remove ${term} from recent searches`}
                      >
                        <Ionicons name="close" size={17} color={COLORS.textSecondary} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            )}
            {!trimmed && recentSearches.length === 0 && (
              <Text style={{ color: COLORS.textSecondary, paddingVertical: 24, textAlign: 'center' }}>
                Search for songs, artists, albums, or playlists
              </Text>
            )}
            {renderMultiTypeResults(true)}
          </ScrollView>
        </View>
      </Modal>

      <RecognizeSongModal
        visible={recognizeOpen}
        onClose={() => setRecognizeOpen(false)}
        onVoiceQuery={(spoken) => {
          setQuery(spoken);
          saveRecentSearch(spoken);
        }}
      />

      {/* Browse All when search is empty */}
      {!trimmed && (
        <>
          
          <View style={styles.suggestionRow}>
            {SUGGESTED_QUERIES.map((tag) => (
              <Pressable
                key={tag}
                onPress={() => setQuery(tag)}
                style={styles.suggestionChip}
              >
                <Text style={styles.suggestionText}>{tag}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setAiPanelOpen((prev) => !prev)}
              style={[
                styles.suggestionChip,
                { borderColor: COLORS.accent },
                aiPanelOpen && { backgroundColor: COLORS.accentMuted },
              ]}
            >
              <Text style={[styles.suggestionText, { color: COLORS.accent }]}>
                {aiPanelOpen ? 'Hide AI' : 'Ask AI'}
              </Text>
            </Pressable>
          </View>

          {(aiPanelOpen || aiLoading || aiResult) && (
            <View
              style={{
                marginBottom: SPACING.lg,
                backgroundColor: COLORS.bgElevated,
                borderRadius: RADII.md,
                padding: SPACING.md,
                gap: SPACING.sm,
                borderWidth: 1,
                borderColor: COLORS.borderSubtle,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.sectionTitle}>{aiResult?.playlistTitle || 'AI Music Assistant'}</Text>
                {aiResult && aiResult.tracks.length > 0 && (
                  <View style={{ flexDirection: 'row', gap: SPACING.xs }}>
                    <Pressable
                      onPress={() => playTrack(aiResult.tracks[0], aiResult.tracks)}
                      style={[styles.suggestionChip, { borderColor: COLORS.accent }]}
                    >
                      <Text style={[styles.suggestionText, { color: COLORS.accent }]}>Play all</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => createAiPlaylist(aiResult.playlistTitle, aiResult.tracks)}
                      style={styles.suggestionChip}
                    >
                      <Text style={styles.suggestionText}>Save</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              <View style={{ flexDirection: 'row', gap: SPACING.xs, alignItems: 'center' }}>
                <TextInput
                  value={aiPrompt}
                  onChangeText={setAiPrompt}
                  onSubmitEditing={() => void runAiPrompt(aiPrompt)}
                  placeholder="Ask AI for a mood, vibe, genre, or similar songs…"
                  placeholderTextColor={COLORS.textSecondary}
                  style={{
                    flex: 1,
                    backgroundColor: COLORS.bgInput,
                    color: COLORS.textPrimary,
                    borderRadius: RADII.sm,
                    paddingHorizontal: SPACING.sm,
                    paddingVertical: 9,
                    ...TYPOGRAPHY.bodySmall,
                  }}
                />
                <Pressable
                  onPress={() => void runAiPrompt(aiPrompt)}
                  style={{
                    backgroundColor: COLORS.accent,
                    borderRadius: RADII.sm,
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                  }}
                >
                  <Text style={{ ...TYPOGRAPHY.bodySmall, color: COLORS.textInverse, fontWeight: '700' }}>
                    Ask
                  </Text>
                </Pressable>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.xs }}>
                {[
                  'Late-night drive',
                  'Coding focus',
                  'Gym energy',
                  'Relaxing Hindi indie',
                  'Similar to current song',
                ].map((preset) => (
                  <Pressable
                    key={preset}
                    onPress={() => {
                      setAiPrompt(preset);
                      void runAiPrompt(preset);
                    }}
                    style={styles.suggestionChip}
                  >
                    <Text style={styles.suggestionText}>{preset}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {aiLoading ? (
                <ActivityIndicator color={COLORS.accent} />
              ) : aiResult ? (
                <>
                  <Text style={styles.emptySubtitle}>{aiResult.message}</Text>
                  {aiResult.tracks.slice(0, 8).map((track, idx) => (
                    <TrackRow
                      key={`ai-${track.id}-${idx}`}
                      track={track}
                      index={idx}
                      showArtwork
                      onPlay={() => playTrack(track, aiResult.tracks)}
                    />
                  ))}
                </>
              ) : null}
            </View>
          )}

          <Text style={styles.sectionTitle}>Browse all</Text>
          <View
            onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            style={[styles.genreGrid, { gap: gridGap }]}
          >
            {SEARCH_GENRES.map((genre) => (
              <Pressable
                key={genre.id}
                onPress={() => setQuery(genre.title)}
                style={({ pressed }) => [
                  styles.genreTile,
                  {
                    backgroundColor: genre.color,
                    width: tileWidth ?? (isDesktop ? '23.5%' : '48%'),
                    opacity: pressed ? 0.88 : 1,
                  },
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                ]}
              >
                <Text numberOfLines={2} style={styles.genreTitle}>
                  {genre.title}
                </Text>
                <Image source={{ uri: genre.imageUrl }} style={styles.genreArt} />
              </Pressable>
            ))}
          </View>
        </>
      )}

      {/* Empty Search State */}
      {Boolean(trimmed) && !searching && !hasResults && (
        <View style={styles.emptyState}>
          <Ionicons name="search-outline" size={40} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No results found for &ldquo;{query}&rdquo;</Text>
          <Text style={styles.emptySubtitle}>
            Check your spelling or try searching for another song, artist, album, or playlist.
          </Text>
        </View>
      )}

      {/* Multi-Type Spotify Search Results: Top Result, Songs, Artists, Albums, Playlists */}
      {Boolean(trimmed) && Boolean(hasResults) && results && (
        <View style={styles.resultsWrap}>
          <View style={[styles.topSplit, !isDesktop && styles.topSplitMobile]}>
            {results.artists[0] ? (
              <View style={styles.topResultCol}>
                <Text style={styles.sectionTitle}>Top result</Text>
                <Pressable
                  onPress={() => navigate({ name: 'artist', id: results.artists[0].id })}
                  style={styles.topResultCard}
                >
                  <Artwork
                    uri={results.artists[0].imageUrl}
                    size={88}
                    rounded="full"
                    fallbackColor={results.artists[0].accentColor}
                  />
                  <Text numberOfLines={1} style={styles.topResultTitle}>
                    {results.artists[0].name}
                  </Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Artist</Text>
                  </View>
                </Pressable>
              </View>
            ) : results.tracks[0] ? (
              <View style={styles.topResultCol}>
                <Text style={styles.sectionTitle}>Top result</Text>
                <Pressable
                  onPress={() => playTrack(results.tracks[0], results.tracks)}
                  style={styles.topResultCard}
                >
                  <Artwork
                    uri={results.tracks[0].artworkUrl}
                    size={88}
                    rounded="sm"
                    fallbackColor={results.tracks[0].accentColor}
                  />
                  <Text numberOfLines={1} style={styles.topResultTitle}>
                    {results.tracks[0].title}
                  </Text>
                  <Text numberOfLines={1} style={styles.topResultSub}>
                    Song • {results.tracks[0].artistName}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {results.tracks.length > 0 && (
              <View style={styles.songsCol}>
                <Text style={styles.sectionTitle}>Songs</Text>
                <View style={styles.songsList}>
                  {results.tracks.slice(0, 5).map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      showIndex={false}
                      showAlbum={false}
                      compact
                      onPlay={() => playTrack(track, results.tracks)}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>

          {results.albums.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Albums</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {results.albums.map((album) => (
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

          {results.artists.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Artists</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {results.artists.map((artist) => (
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
                  />
                ))}
              </ScrollView>
            </>
          )}

          {results.playlists.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Playlists</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {results.playlists.map((pl) => (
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
        </View>
      )}
    </ScrollView>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  recentSection: {
    marginBottom: SPACING.lg,
    gap: SPACING.xs,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  clearRecentBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  clearRecentText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  recentList: {
    gap: 2,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderSubtle,
  },
  recentTermBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 10,
  },
  recentTermText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    flex: 1,
  },
  recentRemoveBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  pageTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    height: 46,
    gap: SPACING.sm,
    maxWidth: 480,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: SPACING.md,
  },
  searchBarFocused: {
    borderColor: COLORS.borderFocus,
    backgroundColor: '#2A2A2A',
  },
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    ...TYPOGRAPHY.body,
  },
  suggestionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginBottom: SPACING.xl,
  },
  suggestionChip: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  suggestionText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  genreGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  genreTile: {
    height: 112,
    borderRadius: RADII.md,
    padding: SPACING.md,
    overflow: 'hidden',
    position: 'relative',
  },
  genreTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    fontSize: 18,
    paddingRight: 48,
    zIndex: 1,
  },
  genreArt: {
    width: 68,
    height: 68,
    borderRadius: RADII.xs,
    position: 'absolute',
    right: -10,
    bottom: -8,
    transform: [{ rotate: '22deg' }],
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    gap: SPACING.xs,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  emptySubtitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  resultsWrap: {
    gap: SPACING.md,
  },
  topSplit: {
    flexDirection: 'row',
    gap: SPACING.lg,
    marginBottom: SPACING.md,
  },
  topSplitMobile: {
    flexDirection: 'column',
  },
  topResultCol: {
    flex: 1,
    minWidth: 240,
  },
  topResultCard: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  topResultTitle: {
    ...TYPOGRAPHY.h1,
    fontSize: 24,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  topResultSub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  songsCol: {
    flex: 1.6,
  },
  songsList: {
    gap: 2,
  },
  horizontalRow: {
    gap: SPACING.md,
    paddingBottom: SPACING.lg,
  },
});
