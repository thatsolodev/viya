import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';
import { LIKED_PLAYLIST_TEMPLATE } from '../data/catalog';
import { COLORS, ThemePalette, getThemeColors } from '../theme/tokens';
import { readPersisted, readWebSync, removePersisted, writePersisted } from '../utils/storage';
import {
  RadioQueueSnapshot,
  appendTrackToQueue,
  clearUpcomingQueue,
  computeNextQueueState,
  computePrevTransition,
  createRadioSnapshot,
  insertTrackNext,
  mergeRadioRecommendations,
  removeTrackAtOrById,
  removeUpcomingAtOffset,
  reorderUpcomingQueue,
  shuffleQueueTail,
  unshuffleQueueTail,
} from './queueUtils';
import { deduplicateTracksByIdentity, rankAndDiversifyRadioTracks } from '../services/songIdentity';
import { savePlaybackState } from './playerPersistence';
import { SmartPlaylist, buildSmartPlaylists } from '../services/smartPlaylistService';
import { ViyaWrappedStats, computeViyaWrapped } from '../services/wrappedService';
import { randomToken } from '../utils/crypto';
import { Album, AppRoute, AppSettings, Artist, JamSession, ListeningRecord, Playlist, RepeatMode, Track } from '../types/music';
import { streamPlayer } from '../audio/streamPlayer';
import { ytIframePlayer } from '../audio/ytIframePlayer';
import {
  ResolvedAudioCandidate,
  TrackMatchRecord,
  fetchYouTubeAudioCandidates,
  resolveTrackToYouTube,
} from '../services/youtubeMusicService';
import { fetchSaavnStreamForTrack } from '../services/saavnService';
import { fetchMonochromeFlacStream } from '../services/monochromeService';
import { getPodcastEpisodeStreamUrl } from '../services/podcastService';
import { SkipSegment, fetchSponsorBlockSegments } from '../services/sponsorBlockService';
import { clearSongCache, getCachedTrackIds, getCachedTrackStream, rememberTrackStream } from '../services/audioCacheService';
import {
  JamMessage,
  JamReplayGuard,
  createJamReplayGuard,
  generateJamRoomCode,
  isValidJamCode,
  normalizeJamCode,
  pollJamMessages,
  publishJamMessage,
} from '../services/jamService';
import {
  SpotifySearchResults,
  discoverSpotifyCatalog,
  fetchSpotifyAlbumTracks,
  fetchSpotifyArtistDetails,
  fetchSpotifyPlaylistTracks,
} from '../services/spotifyService';
import {
  MoreLikeRecommendation,
  buildMeldSongRadioQueue,
  generateMeldHomeRecommendations,
} from '../services/recommendationEngine';

const FALLBACK_TRACK: Track = {
  id: 'loading-track',
  title: 'Discovering music…',
  artistId: 'loading-artist',
  artistName: 'Spotify Discovery',
  albumId: 'loading-album',
  albumTitle: 'Viya',
  durationSec: 200,
  artworkUrl: '',
  accentColor: '#2E6F5E',
  plays: '0',
  releaseYear: 2025,
  synthRootHz: 220,
  synthChord: [220, 261.63, 329.63, 392],
};

interface PlayerContextValue {
  // Navigation
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  goBack: () => void;
  goForward: () => void;
  canGoBack: boolean;
  canGoForward: boolean;

  // Live Spotify Discovery Catalog
  catalogTracks: Track[];
  catalogAlbums: Album[];
  catalogArtists: Artist[];
  catalogPlaylists: Playlist[];
  isCatalogLoading: boolean;
  registerDiscoveryResults: (results: SpotifySearchResults) => void;
  ensurePlaylistLoaded: (playlistId: string) => Promise<void>;
  ensureAlbumLoaded: (albumId: string) => Promise<void>;
  ensureArtistLoaded: (artistId: string) => Promise<void>;

  // Playback state
  currentTrack: Track;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  queue: Track[];
  upNext: Track[];
  isNowPlayingModalOpen: boolean;
  setNowPlayingModalOpen: (open: boolean) => void;
  isResolvingStream: boolean;
  isBuffering: boolean;
  isOffline: boolean;
  activeMatch: TrackMatchRecord | null;
  playlistPickerTrack: Track | null;
  setPlaylistPickerTrack: (track: Track | null) => void;
  createUserPlaylist: (name: string, initialTrack?: Track) => Playlist;
  toggleTrackInPlaylist: (playlistId: string, track: Track) => void;

  // Meld-powered Spotify recommendations
  moreLikeSection: MoreLikeRecommendation | null;
  newReleasesForYou: Album[];
  finishAlbums: Album[];
  isRecommendationsLoading: boolean;

  // Song Radio, Jam, Sleep Timer & Notices
  radioSeed: Track | null;
  startSongRadio: (track: Track) => void;
  toggleSongRadio: (track: Track) => void;
  stopRadio: () => void;
  jamSession: JamSession | null;
  isJamModalOpen: boolean;
  setJamModalOpen: (open: boolean) => void;
  startAudioJam: () => void;
  joinAudioJam: (code: string) => boolean;
  leaveAudioJam: () => void;
  sleepEndTime: number | null;
  sleepRemainingMin: number | null;
  setSleepTimer: (minutes: number | null) => void;
  stopAfterCurrent: boolean;
  toggleStopAfterCurrent: () => void;
  skippedTrackIds: string[];
  wrappedStats: ViyaWrappedStats;
  smartPlaylists: SmartPlaylist[];
  enablePlaylistCollaboration: (playlistId: string) => string | null;
  reorderPlaylistTracks: (playlistId: string, fromIdx: number, toIdx: number) => void;
  createAiPlaylist: (title: string, tracks: Track[]) => Playlist;
  notice: string | null;
  notify: (message: string) => void;
  menuTrack: { track: Track; queueOffset?: number } | null;
  setMenuTrack: (entry: { track: Track; queueOffset?: number } | null) => void;

  // Playback actions
  playTrack: (track: Track, collectionTracks?: Track[], options?: { keepRadio?: boolean }) => void;
  playCollection: (trackIds: string[], startIndex?: number) => void;
  togglePlayPause: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  removeQueueItemAt: (upcomingOffset: number) => void;
  reorderQueue: (fromOffset: number, toOffset: number) => void;
  clearUpNext: () => void;
  loadMoreQueue: () => Promise<void>;
  isLoadingMoreQueue: boolean;

  // Library & user collections
  likedTrackIds: string[];
  toggleLikeTrack: (trackId: string) => void;
  isTrackLiked: (trackId: string) => boolean;
  savedAlbumIds: string[];
  toggleSaveAlbum: (albumId: string) => void;
  followedArtistIds: string[];
  toggleFollowArtist: (artistId: string) => void;
  recentlyPlayedTrackIds: string[];
  recentlyPlayedTracks: Track[];
  clearRecentlyPlayed: () => void;
  cachedTrackIds: string[];
  clearCachedSongs: () => Promise<void>;

  // Playlist import
  isImportModalOpen: boolean;
  setImportModalOpen: (open: boolean) => void;
  addImportedPlaylist: (playlist: Playlist, tracks: Track[]) => void;

  // First-time onboarding & taste preferences
  onboardingReady: boolean;
  onboardingCompleted: boolean;
  preferredLanguages: string[];
  completeOnboarding: (languages: string[], artists: Artist[]) => void;
  skipOnboarding: () => void;
  reopenOnboarding: () => void;

  // Settings
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  themeColors: ThemePalette;
  resolvedColorMode: 'dark' | 'light';

  // Catalog helpers
  getTrackById: (id: string) => Track | undefined;
  getAlbumById: (id: string) => Album | undefined;
  getArtistById: (id: string) => Artist | undefined;
  getPlaylistById: (id: string) => Playlist | undefined;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const INITIAL_SETTINGS: AppSettings = {
  audioQuality: 'high',
  audioFormat: 'auto',
  theme: 'amoled',
  colorMode: 'system',
  lyricsStyle: 'classic',
  eqPreset: 'flat',
  customEqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  smartShuffle: false,
  skipNonMusicSegments: true,
  spatialAudio: false,
  crossfadeSeconds: 4,
  gaplessPlayback: true,
  normalizeVolume: true,
  showExplicit: true,
  compactLibrary: false,
  hardwareAcceleration: true,
};

function mergeById<T extends { id: string }>(prev: T[], incoming: T[]): T[] {
  if (!incoming.length) return prev;
  const map = new Map<string, T>();
  for (const item of prev) map.set(item.id, item);
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      map.set(item.id, { ...existing, ...item });
    }
  }
  return Array.from(map.values());
}

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation stack (atomic state to prevent history/index desync)
  const [navState, setNavState] = useState<{ history: AppRoute[]; index: number }>({
    history: [{ name: 'home' }],
    index: 0,
  });
  const history = navState.history;
  const historyIndex = navState.index;
  const route = history[historyIndex];

  const navigate = useCallback((next: AppRoute) => {
    setNavState((prev) => {
      const current = prev.history[prev.index];
      if (
        current &&
        current.name === next.name &&
        ('id' in current ? current.id : undefined) === ('id' in next ? next.id : undefined)
      ) {
        return prev;
      }
      const trimmed = prev.history.slice(0, prev.index + 1);
      return {
        history: [...trimmed, next],
        index: trimmed.length,
      };
    });
  }, []);

  const goBack = useCallback(() => {
    setNavState((prev) => ({
      ...prev,
      index: Math.max(0, prev.index - 1),
    }));
  }, []);

  const goForward = useCallback(() => {
    setNavState((prev) => ({
      ...prev,
      index: Math.min(prev.history.length - 1, prev.index + 1),
    }));
  }, []);

  // Live Spotify Discovery Catalog + persisted user playlists
  const [userPlaylists, setUserPlaylists] = useState<Playlist[]>(() =>
    readWebSync<Playlist[]>('viya_user_playlists_v1', [])
  );
  const [catalogTracks, setCatalogTracks] = useState<Track[]>([]);
  const [catalogAlbums, setCatalogAlbums] = useState<Album[]>([]);
  const [catalogArtists, setCatalogArtists] = useState<Artist[]>([]);
  const [catalogPlaylists, setCatalogPlaylists] = useState<Playlist[]>(() => [
    LIKED_PLAYLIST_TEMPLATE,
    ...readWebSync<Playlist[]>('viya_user_playlists_v1', []),
  ]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);

  // Restore saved playback state on launch
  const savedPlayback = useMemo(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem('viya_playback_v1');
        if (raw) {
          return JSON.parse(raw) as {
            queue?: Track[];
            currentIndex?: number;
            positionSec?: number;
            shuffle?: boolean;
            repeatMode?: RepeatMode;
            volume?: number;
          };
        }
      } catch {
        // ignore storage errors
      }
    }
    return null;
  }, []);

  // Playback state
  const [queue, setQueue] = useState<Track[]>(() =>
    Array.isArray(savedPlayback?.queue) ? savedPlayback.queue : []
  );
  const [currentIndex, setCurrentIndex] = useState(() =>
    typeof savedPlayback?.currentIndex === 'number' ? savedPlayback.currentIndex : 0
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionSec, setPositionSec] = useState(() =>
    typeof savedPlayback?.positionSec === 'number' && savedPlayback.positionSec > 0
      ? savedPlayback.positionSec
      : 0
  );
  const [volume, setVolumeState] = useState(() =>
    typeof savedPlayback?.volume === 'number' ? savedPlayback.volume : 0.75
  );
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(() => Boolean(savedPlayback?.shuffle));
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(
    () => savedPlayback?.repeatMode || 'off'
  );
  const [isNowPlayingModalOpen, setNowPlayingModalOpen] = useState(false);
  const [isResolvingStream, setIsResolvingStream] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const isOfflineRef = useRef(isOffline);
  const [activeMatch, setActiveMatch] = useState<TrackMatchRecord | null>(null);
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<Track | null>(null);
  const [streamActive, setStreamActive] = useState(false);
  const [resolvedDurationSec, setResolvedDurationSec] = useState<number | null>(null);
  const [matchRevision, setMatchRevision] = useState(0);

  // Song Radio, Jam, Sleep Timer & Notices
  const [radioSeed, setRadioSeed] = useState<Track | null>(null);
  const [jamSession, setJamSession] = useState<JamSession | null>(null);
  const [isJamModalOpen, setJamModalOpen] = useState(false);
  const [sleepEndTime, setSleepEndTime] = useState<number | null>(null);
  const [sleepNow, setSleepNow] = useState(() => Date.now());
  const [stopAfterCurrent, setStopAfterCurrent] = useState(false);
  const stopAfterCurrentRef = useRef(false);
  useEffect(() => {
    stopAfterCurrentRef.current = stopAfterCurrent;
  }, [stopAfterCurrent]);
  const [skippedTrackIds, setSkippedTrackIds] = useState<string[]>([]);
  const [cachedTrackIds, setCachedTrackIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuTrack, setMenuTrack] = useState<{ track: Track; queueOffset?: number } | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const positionSecRef = useRef(0);
  const radioSeedRef = useRef<string | null>(null);
  const radioSnapshotRef = useRef<RadioQueueSnapshot | null>(null);
  const radioRequestTokenRef = useRef(0);
  const manualRadioEditsRef = useRef(0);
  const unshuffledQueueRef = useRef<Track[] | null>(null);

  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
    }, 3000);
  }, []);

  // Library state
  const [likedTrackIds, setLikedTrackIds] = useState<string[]>(() =>
    readWebSync<string[]>('viya_liked_tracks_v1', [])
  );
  const [savedAlbumIds, setSavedAlbumIds] = useState<string[]>(() =>
    readWebSync<string[]>('viya_saved_albums_v1', [])
  );
  const [followedArtistIds, setFollowedArtistIds] = useState<string[]>(() =>
    readWebSync<string[]>('viya_followed_artists_v1', [])
  );
  const [recentlyPlayedTracks, setRecentlyPlayedTracks] = useState<Track[]>(() =>
    readWebSync<Track[]>('viya_recently_played_v1', [])
  );
  const recentlyPlayedTrackIds = useMemo(
    () => recentlyPlayedTracks.map((t) => t.id),
    [recentlyPlayedTracks]
  );
  const [listeningHistory, setListeningHistory] = useState<ListeningRecord[]>(() =>
    readWebSync<ListeningRecord[]>('viya_listening_history_v1', [])
  );
  const [moreLikeSection, setMoreLikeSection] = useState<MoreLikeRecommendation | null>(null);
  const [newReleasesForYou, setNewReleasesForYou] = useState<Album[]>([]);
  const [finishAlbums, setFinishAlbums] = useState<Album[]>([]);
  const [isRecommendationsLoading, setIsRecommendationsLoading] = useState(false);
  const [isImportModalOpen, setImportModalOpen] = useState(false);
  const [onboardingReady, setOnboardingReady] = useState(() => Platform.OS === 'web');
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() =>
    readWebSync<boolean>('viya_onboarding_completed_v1', false)
  );
  const [preferredLanguages, setPreferredLanguages] = useState<string[]>(() =>
    readWebSync<string[]>('viya_preferred_languages_v1', [])
  );
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...INITIAL_SETTINGS,
    ...readWebSync<Partial<AppSettings>>('viya_app_settings_v1', {}),
  }));

function mergeIfMissing<T extends { id: string }>(prev: T[], incoming: T[]): T[] {
  if (!incoming.length) return prev;
  const map = new Map<string, T>();
  for (const item of prev) map.set(item.id, item);
  for (const item of incoming) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function deriveAlbumsFromTracks(tracks: Track[]): Album[] {
  const map = new Map<string, Album>();
  for (const t of tracks) {
    if (!t.albumId || map.has(t.albumId)) continue;
    map.set(t.albumId, {
      id: t.albumId,
      title: t.albumTitle || t.title,
      artistId: t.artistId,
      artistName: t.artistName,
      releaseYear: t.releaseYear || 2025,
      artworkUrl: t.artworkUrl,
      accentColor: t.accentColor,
      trackIds: [],
      genre: 'Spotify',
    });
  }
  return Array.from(map.values());
}

function deriveArtistsFromTracks(tracks: Track[]): Artist[] {
  const map = new Map<string, Artist>();
  for (const t of tracks) {
    if (!t.artistId || map.has(t.artistId)) continue;
    map.set(t.artistId, {
      id: t.artistId,
      name: t.artistName,
      imageUrl: t.artworkUrl,
      monthlyListeners: 'Spotify Artist',
      verified: true,
      genres: ['Spotify'],
      bio: `${t.artistName} on Spotify.`,
      accentColor: t.accentColor,
    });
  }
  return Array.from(map.values());
}

  const registerDiscoveryResults = useCallback((results: SpotifySearchResults) => {
    setCatalogTracks((prev) => mergeById(prev, results.tracks));
    setCatalogAlbums((prev) => {
      const withExplicit = mergeById(prev, results.albums);
      return mergeIfMissing(withExplicit, deriveAlbumsFromTracks(results.tracks));
    });
    setCatalogArtists((prev) => {
      const withExplicit = mergeById(prev, results.artists);
      return mergeIfMissing(withExplicit, deriveArtistsFromTracks(results.tracks));
    });
    setCatalogPlaylists((prev) => mergeById(prev, results.playlists));
  }, []);

  // Ensure persisted recently played tracks (and their albums/artists) are available in catalog
  useEffect(() => {
    if (recentlyPlayedTracks.length > 0) {
      Promise.resolve().then(() => {
        setCatalogTracks((prev) => mergeById(prev, recentlyPlayedTracks));
        setCatalogAlbums((prev) =>
          mergeIfMissing(prev, deriveAlbumsFromTracks(recentlyPlayedTracks))
        );
        setCatalogArtists((prev) =>
          mergeIfMissing(prev, deriveArtistsFromTracks(recentlyPlayedTracks))
        );
      });
    }
  }, []);

  // Restore persisted imported playlists, tracks, and native AsyncStorage state on mount
  const userPlaybackInteractedRef = useRef(false);
  useEffect(() => {
    let active = true;
    (async () => {
      const [
        storedTracks,
        storedPlaylists,
        nativeRecent,
        nativeHistory,
        nativeOnboarding,
        nativeLangs,
        nativeSettings,
        nativePlayback,
        nativeLiked,
        nativeSavedAlbums,
        nativeFollowed,
        nativeUserPlaylists,
      ] = await Promise.all([
        readPersisted<Track[]>('viya_imported_tracks_v1'),
        readPersisted<Playlist[]>('viya_imported_playlists_v1'),
        Platform.OS !== 'web' ? readPersisted<Track[]>('viya_recently_played_v1') : Promise.resolve(null),
        Platform.OS !== 'web'
          ? readPersisted<ListeningRecord[]>('viya_listening_history_v1')
          : Promise.resolve(null),
        Platform.OS !== 'web'
          ? readPersisted<boolean>('viya_onboarding_completed_v1')
          : Promise.resolve(null),
        Platform.OS !== 'web'
          ? readPersisted<string[]>('viya_preferred_languages_v1')
          : Promise.resolve(null),
        Platform.OS !== 'web'
          ? readPersisted<Partial<AppSettings>>('viya_app_settings_v1')
          : Promise.resolve(null),
        Platform.OS !== 'web'
          ? readPersisted<{
              queue?: Track[];
              currentIndex?: number;
              positionSec?: number;
              shuffle?: boolean;
              repeatMode?: RepeatMode;
              volume?: number;
            }>('viya_playback_v1')
          : Promise.resolve(null),
        Platform.OS !== 'web' ? readPersisted<string[]>('viya_liked_tracks_v1') : Promise.resolve(null),
        Platform.OS !== 'web' ? readPersisted<string[]>('viya_saved_albums_v1') : Promise.resolve(null),
        Platform.OS !== 'web' ? readPersisted<string[]>('viya_followed_artists_v1') : Promise.resolve(null),
        Platform.OS !== 'web' ? readPersisted<Playlist[]>('viya_user_playlists_v1') : Promise.resolve(null),
      ]);
      if (!active) return;

      if (storedTracks && storedTracks.length > 0) {
        setCatalogTracks((prev) => mergeById(prev, storedTracks));
      }
      if (storedPlaylists && storedPlaylists.length > 0) {
        setCatalogPlaylists((prev) => mergeById(prev, storedPlaylists));
      }
      if (nativeUserPlaylists && nativeUserPlaylists.length > 0) {
        setUserPlaylists(nativeUserPlaylists);
        setCatalogPlaylists((prev) => mergeById(prev, nativeUserPlaylists));
      }
      if (nativeRecent && nativeRecent.length > 0) {
        setRecentlyPlayedTracks(nativeRecent);
        setCatalogTracks((prev) => mergeById(prev, nativeRecent));
      }
      if (nativeHistory && nativeHistory.length > 0) {
        setListeningHistory(nativeHistory);
      }
      if (nativeOnboarding !== null) {
        setOnboardingCompleted(Boolean(nativeOnboarding));
      }
      if (nativeLangs && nativeLangs.length > 0) {
        setPreferredLanguages(nativeLangs);
      }
      if (nativeSettings) {
        setSettings((prev) => ({ ...prev, ...nativeSettings }));
      }
      if (nativeLiked && nativeLiked.length > 0) {
        setLikedTrackIds(nativeLiked);
      }
      if (nativeSavedAlbums && nativeSavedAlbums.length > 0) {
        setSavedAlbumIds(nativeSavedAlbums);
      }
      if (nativeFollowed && nativeFollowed.length > 0) {
        setFollowedArtistIds(nativeFollowed);
      }
      if (
        nativePlayback &&
        Array.isArray(nativePlayback.queue) &&
        nativePlayback.queue.length > 0 &&
        !userPlaybackInteractedRef.current
      ) {
        setCatalogTracks((prev) => mergeById(prev, nativePlayback.queue!));
        setQueue(nativePlayback.queue);
        setCurrentIndex(
          typeof nativePlayback.currentIndex === 'number'
            ? Math.max(0, Math.min(nativePlayback.currentIndex, nativePlayback.queue.length - 1))
            : 0
        );
        if (typeof nativePlayback.positionSec === 'number' && nativePlayback.positionSec > 0) {
          setPositionSec(nativePlayback.positionSec);
          positionSecRef.current = nativePlayback.positionSec;
        }
        if (typeof nativePlayback.shuffle === 'boolean') setShuffle(nativePlayback.shuffle);
        if (nativePlayback.repeatMode) {
          setRepeatMode(nativePlayback.repeatMode === 'one' ? 'off' : nativePlayback.repeatMode);
        }
        if (typeof nativePlayback.volume === 'number') setVolumeState(nativePlayback.volume);
      }
      setOnboardingReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Initial Spotify discovery on mount — replaces placeholder catalog
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setIsCatalogLoading(true);
    });
    discoverSpotifyCatalog(preferredLanguages)
      .then((res) => {
        if (!active) return;
        isOfflineRef.current = false;
        setIsOffline(false);
        registerDiscoveryResults(res);
        if (res.tracks.length > 0) {
          setQueue((prev) => (prev.length === 0 ? res.tracks : prev));
        }
        if (res.albums.length > 0) {
          setSavedAlbumIds((prev) =>
            prev.length === 0 ? res.albums.slice(0, 3).map((a) => a.id) : prev
          );
        }
        if (res.artists.length > 0) {
          setFollowedArtistIds((prev) =>
            prev.length === 0 ? res.artists.slice(0, 3).map((a) => a.id) : prev
          );
        }
      })
      .catch(() => {
        if (active) {
          isOfflineRef.current = true;
          setIsOffline(true);
          notify('Offline — cached songs available on Home & Library');
        }
      })
      .finally(() => {
        if (active) setIsCatalogLoading(false);
      });

    return () => {
      active = false;
    };
  }, [registerDiscoveryResults, notify]);

  const ensurePlaylistLoaded = useCallback(
    async (playlistId: string) => {
      if (playlistId === 'playlist-liked') return;
      const pl = catalogPlaylists.find((p) => p.id === playlistId);
      if (pl && pl.trackIds.length > 0) return;
      try {
        const tracks = await fetchSpotifyPlaylistTracks(playlistId);
        if (tracks.length === 0) return;
        setCatalogTracks((prev) => mergeById(prev, tracks));
        setCatalogPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlistId ? { ...p, trackIds: tracks.map((t) => t.id) } : p
          )
        );
      } catch {
        // ignore fetch error
      }
    },
    [catalogPlaylists]
  );

  const ensureAlbumLoaded = useCallback(
    async (albumId: string) => {
      let album = catalogAlbums.find((a) => a.id === albumId);
      if (!album) {
        const matchingTracks = [...catalogTracks, ...queue, ...recentlyPlayedTracks].filter(
          (t) => t.albumId === albumId
        );
        if (matchingTracks.length > 0) {
          album = deriveAlbumsFromTracks(matchingTracks)[0];
          if (album) {
            album = { ...album, trackIds: matchingTracks.map((t) => t.id) };
            setCatalogAlbums((prev) => mergeIfMissing(prev, [album!]));
          }
        }
      }
      if (!album || album.id.startsWith('album-')) return;
      if (album.trackIds.length > 1) return;
      try {
        const tracks = await fetchSpotifyAlbumTracks(album);
        if (tracks.length === 0) return;
        setCatalogTracks((prev) => mergeById(prev, tracks));
        setCatalogAlbums((prev) =>
          prev.map((a) =>
            a.id === albumId ? { ...a, trackIds: tracks.map((t) => t.id) } : a
          )
        );
      } catch {
        // ignore fetch error
      }
    },
    [catalogAlbums, catalogTracks, queue, recentlyPlayedTracks]
  );

  const ensureArtistLoaded = useCallback(
    async (artistId: string) => {
      const artist = catalogArtists.find((a) => a.id === artistId);
      if (!artist) return;
      const existing = catalogTracks.filter((t) => t.artistId === artistId);
      if (existing.length >= 3) return;
      try {
        const details = await fetchSpotifyArtistDetails(artist);
        if (details.tracks.length > 0) {
          setCatalogTracks((prev) => mergeById(prev, details.tracks));
        }
        if (details.albums.length > 0) {
          setCatalogAlbums((prev) => mergeById(prev, details.albums));
        }
        if (details.bio || details.listeners) {
          setCatalogArtists((prev) =>
            prev.map((a) =>
              a.id === artistId
                ? {
                    ...a,
                    bio: details.bio || a.bio,
                    monthlyListeners: details.listeners || a.monthlyListeners,
                  }
                : a
            )
          );
        }
      } catch {
        // ignore fetch error
      }
    },
    [catalogArtists, catalogTracks]
  );

  const currentTrack = queue[currentIndex] || catalogTracks[0] || FALLBACK_TRACK;
  const activeDurationSec = resolvedDurationSec ?? currentTrack.durationSec;
  const baseVolume = isMuted ? 0 : settings.normalizeVolume ? Math.min(1, volume * 0.88) : volume;
  const effectiveVolume = baseVolume;
  const crossfadeTriggeredForKeyRef = useRef<string | null>(null);
  const prewarmUpcomingRef = useRef<(() => void) | null>(null);

  const recordRecentlyPlayed = useCallback(
    (trackOrId: Track | string) => {
      const track =
        typeof trackOrId === 'string'
          ? catalogTracks.find((t) => t.id === trackOrId) || queue.find((t) => t.id === trackOrId)
          : trackOrId;
      if (!track || track.id === 'loading-track') return;

      setRecentlyPlayedTracks((prev) => {
        const next = [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 30);
        writePersisted('viya_recently_played_v1', next);
        return next;
      });

      const now = Date.now();
      const twoWeeksAgo = now - 14 * 24 * 60 * 60 * 1000;
      setListeningHistory((prev) => {
        const existing = prev.find((r) => r.trackId === track.id);
        const next = existing
          ? prev.map((r) =>
              r.trackId === track.id
                ? {
                    ...r,
                    plays: r.plays + 1,
                    recentPlays: (r.lastPlayedAt >= twoWeeksAgo ? r.recentPlays : 0) + 1,
                    lastPlayedAt: now,
                  }
                : r
            )
          : [
              {
                trackId: track.id,
                title: track.title,
                artistId: track.artistId,
                artistName: track.artistName,
                albumId: track.albumId,
                albumTitle: track.albumTitle,
                plays: 1,
                recentPlays: 1,
                lastPlayedAt: now,
              },
              ...prev,
            ].slice(0, 200);
        writePersisted('viya_listening_history_v1', next);
        return next;
      });
    },
    [catalogTracks, queue]
  );

  const clearRecentlyPlayed = useCallback(() => {
    setRecentlyPlayedTracks([]);
    removePersisted('viya_recently_played_v1');
    notify('Cleared recently played');
  }, [notify]);

  const lastAutoRecordedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isPlaying || currentTrack.id === 'loading-track') return;
    if (lastAutoRecordedIdRef.current === currentTrack.id) return;
    lastAutoRecordedIdRef.current = currentTrack.id;
    recordRecentlyPlayed(currentTrack);
  }, [isPlaying, currentTrack, recordRecentlyPlayed]);

  // Refresh Meld-powered Spotify recommendations when catalog or taste signals change
  useEffect(() => {
    if (isCatalogLoading) return;
    if (catalogArtists.length === 0 && listeningHistory.length === 0) return;

    let active = true;
    const timer = setTimeout(() => {
      setIsRecommendationsLoading(true);
      generateMeldHomeRecommendations({
        listeningHistory,
        followedArtistIds,
        likedTrackIds,
        catalogArtists,
        catalogTracks,
      })
        .then((res) => {
          if (!active) return;
          if (res.mixTracks.length > 0) {
            setCatalogTracks((prev) => mergeById(prev, res.mixTracks));
          }
          if (res.discoveredArtists.length > 0) {
            setCatalogArtists((prev) => mergeById(prev, res.discoveredArtists));
          }
          if (res.newReleases.length > 0 || res.finishAlbums.length > 0) {
            setCatalogAlbums((prev) => mergeById(prev, [...res.newReleases, ...res.finishAlbums]));
          }
          if (res.dailyMixes.length > 0) {
            setCatalogPlaylists((prev) => {
              const nonDaily = prev.filter((p) => !p.id.startsWith('daily-mix-'));
              return mergeById(nonDaily, res.dailyMixes);
            });
          }
          setMoreLikeSection(res.moreLike);
          setNewReleasesForYou(res.newReleases);
          setFinishAlbums(res.finishAlbums);
        })
        .catch(() => {
          // keep existing recommendations on error
        })
        .finally(() => {
          if (active) setIsRecommendationsLoading(false);
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    isCatalogLoading,
    listeningHistory.length,
    followedArtistIds.length,
    likedTrackIds.length,
    catalogArtists.length,
  ]);

  const nextTrackRef = useRef<(options?: { reason?: 'ended' | 'manual' }) => void>(() => {});
  const prevTrackRef = useRef<() => void>(() => {});
  const activeYoutubeIdRef = useRef<string | null>(null);
  const fallbackStreamsRef = useRef<ResolvedAudioCandidate[]>([]);
  const triedYoutubeFallbackRef = useRef(false);
  const currentTrackRef = useRef<Track>(FALLBACK_TRACK);
  const loadedTrackKeyRef = useRef<string | null>(null);
  const activeEngineRef = useRef<'stream' | 'yt' | null>(null);
  const nativePlayingSyncRef = useRef<boolean | null>(null);
  const preloadedNextMapRef = useRef<Map<string, {
    trackId: string;
    audioQuality: AppSettings['audioQuality'];
    audioFormat: AppSettings['audioFormat'];
    url: string;
    headers?: Record<string, string>;
    fallbacks: ResolvedAudioCandidate[];
    match: TrackMatchRecord | null;
    cachedAt: number;
  }>>(new Map());
  const consecutiveErrorSkipsRef = useRef(0);
  const lastEndedAtRef = useRef(0);
  const prewarmGenRef = useRef(0);
  const queueRef = useRef<Track[]>(queue);
  const currentIndexRef = useRef<number>(currentIndex);
  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  const settingsRef = useRef<AppSettings>(settings);
  const effectiveVolumeRef = useRef(effectiveVolume);
  const isPlayingRef = useRef(isPlaying);
  const shuffleRef = useRef(shuffle);
  useEffect(() => {
    currentTrackRef.current = currentTrack;
    positionSecRef.current = positionSec;
    queueRef.current = queue;
    currentIndexRef.current = currentIndex;
    repeatModeRef.current = repeatMode;
    settingsRef.current = settings;
    effectiveVolumeRef.current = effectiveVolume;
    isPlayingRef.current = isPlaying;
    shuffleRef.current = shuffle;
  }, [currentTrack, positionSec, queue, currentIndex, repeatMode, settings, effectiveVolume, isPlaying, shuffle]);
  const [jamClientId] = useState(() => `viya-${Math.random().toString(36).slice(2, 10)}`);
  const jamClientIdRef = useRef(jamClientId);
  const jamPeersRef = useRef<Set<string>>(new Set());
  const jamLastTimeRef = useRef<number | 'all'>('all');
  const jamLocalPausedRef = useRef(false);
  const jamLastRemotePlayingRef = useRef<boolean | null>(null);
  const jamSeqRef = useRef(0);
  const jamReplayGuardRef = useRef<JamReplayGuard>(createJamReplayGuard());
  const nextJamSeq = () => {
    jamSeqRef.current += 1;
    return jamSeqRef.current;
  };

  // Track online/offline state on web
  useEffect(() => {
    isOfflineRef.current = isOffline;
  }, [isOffline]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleOnline = () => {
      isOfflineRef.current = false;
      setIsOffline(false);
    };
    const handleOffline = () => {
      isOfflineRef.current = true;
      setIsOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Configure native background audio mode and request Android notification permission on launch
  useEffect(() => {
    void streamPlayer.ensureNativeAudioReady();
    void getCachedTrackIds().then((ids) => {
      if (ids.length > 0) setCachedTrackIds(ids);
    });
  }, []);

  // Wire real HTML5 / native expo-audio stream player + YouTube IFrame fallback callbacks
  useEffect(() => {
    streamPlayer.setCallbacks({
      onTimeUpdate: (sec) => {
        if (sec > 1) {
          consecutiveErrorSkipsRef.current = 0;
        }
        setPositionSec(sec);
      },
      onDuration: (dur) => {
        setResolvedDurationSec(dur);
      },
      onEnded: () => {
        const now = Date.now();
        if (now - lastEndedAtRef.current < 800) return;
        lastEndedAtRef.current = now;
        if (stopAfterCurrentRef.current) {
          stopAfterCurrentRef.current = false;
          setStopAfterCurrent(false);
          setIsPlaying(false);
          streamPlayer.pause();
          ytIframePlayer.pause();
          return;
        }
        nextTrackRef.current({ reason: 'ended' });
      },
      onNext: () => {
        if (stopAfterCurrentRef.current) {
          stopAfterCurrentRef.current = false;
          setStopAfterCurrent(false);
          setIsPlaying(false);
          streamPlayer.pause();
          ytIframePlayer.pause();
          return;
        }
        nextTrackRef.current({ reason: 'manual' });
      },
      onPrevious: () => {
        prevTrackRef.current();
      },
      onPlayingChange: (playing) => {
        if (playing) {
          consecutiveErrorSkipsRef.current = 0;
        }
        nativePlayingSyncRef.current = playing;
        setIsPlaying(playing);
      },
      onBufferingChange: (buffering) => {
        setIsBuffering(buffering);
      },
      onError: (errMsg) => {
        const trackSnap = currentTrackRef.current;
        const resumeAt = positionSecRef.current;
        setIsBuffering(false);

        // 1. Try next buffered stream candidate (ANDROID_VR / IOS HLS / IOS adaptive)
        const nextCandidate = fallbackStreamsRef.current.shift();
        if (nextCandidate) {
          streamPlayer.loadAndPlay(
            nextCandidate.url,
            effectiveVolumeRef.current,
            {
              title: trackSnap.title,
              artist: trackSnap.artistName,
              albumTitle: trackSnap.albumTitle,
              artworkUrl: trackSnap.artworkUrl || undefined,
            },
            resumeAt,
            nextCandidate.headers
          );
          return;
        }

        // 2. Try Saavn as fallback if YouTube stream failed (unless Opus is forced)
        if (!triedYoutubeFallbackRef.current) {
          triedYoutubeFallbackRef.current = true;
          void (async () => {
            try {
              if ((settingsRef.current.audioFormat || 'auto') !== 'opus') {
                const saavnUrl = await fetchSaavnStreamForTrack(
                  trackSnap,
                  settingsRef.current.audioQuality
                );
                if (currentTrackRef.current.id !== trackSnap.id) return;
                if (saavnUrl) {
                  streamPlayer.loadAndPlay(
                    saavnUrl,
                    effectiveVolumeRef.current,
                    {
                      title: trackSnap.title,
                      artist: trackSnap.artistName,
                      albumTitle: trackSnap.albumTitle,
                      artworkUrl: trackSnap.artworkUrl || undefined,
                    },
                    resumeAt
                  );
                  return;
                }
              }
            } catch {
              // fall through
            }
            activeEngineRef.current = null;
            setStreamActive(false);
            if (isOfflineRef.current) {
              setIsPlaying(false);
              notify('No internet — play a cached song');
            } else if (isPlayingRef.current && consecutiveErrorSkipsRef.current < 3) {
              consecutiveErrorSkipsRef.current += 1;
              notify('Skipping unavailable track…');
              nextTrackRef.current();
            } else {
              setIsPlaying(false);
              notify(errMsg ? `Playback error: ${errMsg}` : 'Audio stream unavailable on this track');
            }
          })();
          return;
        }

        // 3. On Web, fall back to YouTube IFrame Player
        const vid = activeYoutubeIdRef.current;
        streamPlayer.clear();
        if (Platform.OS === 'web' && vid) {
          activeEngineRef.current = 'yt';
          ytIframePlayer.loadAndPlay(vid, effectiveVolumeRef.current, resumeAt).then((ok) => {
            if (!ok) setStreamActive(false);
          });
        } else {
          activeEngineRef.current = null;
          setStreamActive(false);
          if (isPlayingRef.current && consecutiveErrorSkipsRef.current < 3) {
            consecutiveErrorSkipsRef.current += 1;
            notify('Skipping unavailable track…');
            nextTrackRef.current();
          } else {
            setIsPlaying(false);
            notify(errMsg ? `Playback error: ${errMsg}` : 'Audio stream unavailable on this track');
          }
        }
      },
    });

    ytIframePlayer.setCallbacks({
      onTimeUpdate: (sec) => {
        if (sec === 0 && positionSecRef.current > 2) return;
        if (sec > 1) {
          consecutiveErrorSkipsRef.current = 0;
        }
        setPositionSec(sec);
      },
      onDuration: (dur) => {
        setResolvedDurationSec(dur);
      },
      onEnded: () => {
        const now = Date.now();
        if (now - lastEndedAtRef.current < 800) return;
        lastEndedAtRef.current = now;
        if (stopAfterCurrentRef.current) {
          stopAfterCurrentRef.current = false;
          setStopAfterCurrent(false);
          setIsPlaying(false);
          ytIframePlayer.pause();
          return;
        }
        nextTrackRef.current({ reason: 'ended' });
      },
      onError: () => {
        setStreamActive(false);
        if (isPlayingRef.current && consecutiveErrorSkipsRef.current < 3) {
          consecutiveErrorSkipsRef.current += 1;
          notify('Skipping unavailable track…');
          nextTrackRef.current({ reason: 'ended' });
        } else {
          setIsPlaying(false);
          notify('Audio stream unavailable on this track');
        }
      },
    });
  }, []);

  // Reset loaded track state only when the actual track, version, or audio quality changes
  useEffect(() => {
    const key = `${currentTrack.id}:${matchRevision}:${settings.audioQuality}:${settings.audioFormat || 'auto'}`;
    if (loadedTrackKeyRef.current && loadedTrackKeyRef.current !== key) {
      loadedTrackKeyRef.current = null;
      activeEngineRef.current = null;
      setResolvedDurationSec(null);
      setStreamActive(false);
      ytIframePlayer.stop();
      streamPlayer.stopForTransition();
    }
  }, [currentTrack.id, matchRevision, settings.audioQuality, settings.audioFormat]);

  // Play / Pause / Load current track without resetting position on pause-resume
  useEffect(() => {
    if (currentTrack.id === FALLBACK_TRACK.id) return;

    const syncedFromNative = nativePlayingSyncRef.current === isPlaying;
    nativePlayingSyncRef.current = null;

    if (!isPlaying) {
      if (!syncedFromNative) {
        streamPlayer.pause();
        ytIframePlayer.pause();
      }
      return;
    }

    const key = `${currentTrack.id}:${matchRevision}:${settings.audioQuality}:${settings.audioFormat || 'auto'}`;
    if (loadedTrackKeyRef.current === key && activeEngineRef.current) {
      if (!syncedFromNative) {
        if (activeEngineRef.current === 'stream') {
          streamPlayer.play();
        } else {
          ytIframePlayer.play();
        }
      }
      prewarmUpcomingRef.current?.();
      return;
    }

    let cancelled = false;
    fallbackStreamsRef.current = [];
    triedYoutubeFallbackRef.current = false;
    setIsResolvingStream(true);
    setStreamActive(false);
    ytIframePlayer.stop();
    streamPlayer.stopForTransition();

    const currentAudioFormat = settings.audioFormat || 'auto';
    const prewarmGen = ++prewarmGenRef.current;
    const prewarmTracks = (upcomingList: Track[]) => {
      const immediateNextId = queueRef.current[currentIndexRef.current + 1]?.id;
      const shouldPrebufferDeck =
        settings.gaplessPlayback !== false || settings.crossfadeSeconds > 0;
      for (const upcoming of upcomingList) {
        if (!upcoming || upcoming.id === FALLBACK_TRACK.id) continue;
        const existing = preloadedNextMapRef.current.get(upcoming.id);
        if (
          existing &&
          existing.audioQuality === settings.audioQuality &&
          existing.audioFormat === currentAudioFormat &&
          Date.now() - existing.cachedAt < 15 * 60_000
        ) {
          if (shouldPrebufferDeck && upcoming.id === immediateNextId) {
            streamPlayer.preloadNext(existing.url, existing.headers);
          }
          continue;
        }
        void (async () => {
          try {
            const upcomingMatch = await resolveTrackToYouTube(upcoming);
            if (prewarmGenRef.current !== prewarmGen) return;
            if (upcomingMatch) {
              const upcomingCandidates = await fetchYouTubeAudioCandidates(
                upcomingMatch.youtubeId,
                settings.audioQuality,
                currentAudioFormat
              );
              if (prewarmGenRef.current !== prewarmGen) return;
              if (upcomingCandidates[0]) {
                if (preloadedNextMapRef.current.size >= 5) {
                  const oldest = preloadedNextMapRef.current.keys().next().value;
                  if (oldest !== undefined) preloadedNextMapRef.current.delete(oldest);
                }
                preloadedNextMapRef.current.set(upcoming.id, {
                  trackId: upcoming.id,
                  audioQuality: settings.audioQuality,
                  audioFormat: currentAudioFormat,
                  url: upcomingCandidates[0].url,
                  headers: upcomingCandidates[0].headers,
                  fallbacks: upcomingCandidates.slice(1),
                  match: upcomingMatch,
                  cachedAt: Date.now(),
                });
                if (shouldPrebufferDeck && upcoming.id === immediateNextId) {
                  streamPlayer.preloadNext(
                    upcomingCandidates[0].url,
                    upcomingCandidates[0].headers
                  );
                }
                return;
              }
            }
            if (currentAudioFormat !== 'opus') {
              const saavnUrl = await fetchSaavnStreamForTrack(upcoming, settings.audioQuality);
              if (prewarmGenRef.current !== prewarmGen) return;
              if (saavnUrl) {
                if (preloadedNextMapRef.current.size >= 5) {
                  const oldest = preloadedNextMapRef.current.keys().next().value;
                  if (oldest !== undefined) preloadedNextMapRef.current.delete(oldest);
                }
                preloadedNextMapRef.current.set(upcoming.id, {
                  trackId: upcoming.id,
                  audioQuality: settings.audioQuality,
                  audioFormat: currentAudioFormat,
                  url: saavnUrl,
                  fallbacks: [],
                  match: null,
                  cachedAt: Date.now(),
                });
                if (shouldPrebufferDeck && upcoming.id === immediateNextId) {
                  streamPlayer.preloadNext(saavnUrl);
                }
              }
            }
          } catch {
            // Best-effort pre-resolution
          }
        })();
      }
    };
    const prewarmNextTrack = (upcoming: Track | undefined) => {
      prewarmTracks([upcoming, queue[currentIndex + 2]].filter((t): t is Track => Boolean(t)));
    };
    prewarmUpcomingRef.current = () => {
      const idx = currentIndexRef.current;
      const q = queueRef.current;
      prewarmTracks([q[idx + 1], q[idx + 2]].filter((t): t is Track => Boolean(t)));
    };

    // Fast synchronous path if next track was already pre-resolved and not expired
    const preloaded = preloadedNextMapRef.current.get(currentTrack.id);
    if (
      preloaded &&
      preloaded.audioQuality === settings.audioQuality &&
      preloaded.audioFormat === currentAudioFormat &&
      Date.now() - preloaded.cachedAt < 15 * 60_000
    ) {
      preloadedNextMapRef.current.delete(currentTrack.id);
      const resumeAt = positionSecRef.current;
      fallbackStreamsRef.current = preloaded.fallbacks;
      if (preloaded.match) {
        setActiveMatch(preloaded.match);
        activeYoutubeIdRef.current = preloaded.match.youtubeId;
      }
      if (
        streamPlayer.loadAndPlay(
          preloaded.url,
          effectiveVolume,
          {
            title: currentTrack.title,
            artist: currentTrack.artistName,
            albumTitle: currentTrack.albumTitle,
            artworkUrl: currentTrack.artworkUrl || undefined,
          },
          resumeAt,
          preloaded.headers
        )
      ) {
        loadedTrackKeyRef.current = key;
        activeEngineRef.current = 'stream';
        setStreamActive(true);
        setIsResolvingStream(false);
        prewarmNextTrack(queue[currentIndex + 1]);
        return;
      }
    }

    (async () => {
      try {
        const resumeAt = positionSecRef.current;

        // 0. Check local disk / warm stream cache first for instant playback
        const cachedStream = await getCachedTrackStream(
          currentTrack,
          settings.audioQuality,
          currentAudioFormat
        );
        if (cancelled) return;
        if (
          cachedStream &&
          streamPlayer.loadAndPlay(
            cachedStream.url,
            effectiveVolume,
            {
              title: currentTrack.title,
              artist: currentTrack.artistName,
              albumTitle: currentTrack.albumTitle,
              artworkUrl: currentTrack.artworkUrl || undefined,
            },
            resumeAt,
            cachedStream.headers
          )
        ) {
          loadedTrackKeyRef.current = key;
          activeEngineRef.current = 'stream';
          setStreamActive(true);
          setIsResolvingStream(false);
          prewarmNextTrack(queue[currentIndex + 1]);
          return;
        }

        // 0.5 Direct Podcast Episode MP3/M4A stream
        if (currentTrack.id.startsWith('pod-ep-')) {
          const podUrl = getPodcastEpisodeStreamUrl(currentTrack.id);
          if (
            podUrl &&
            streamPlayer.loadAndPlay(
              podUrl,
              effectiveVolume,
              {
                title: currentTrack.title,
                artist: currentTrack.artistName,
                albumTitle: currentTrack.albumTitle,
                artworkUrl: currentTrack.artworkUrl || undefined,
              },
              resumeAt
            )
          ) {
            loadedTrackKeyRef.current = key;
            activeEngineRef.current = 'stream';
            setStreamActive(true);
            setIsResolvingStream(false);
            prewarmNextTrack(queue[currentIndex + 1]);
            return;
          }
        }

        // 1. Try Monochrome lossless FLAC when Lossless is selected (native Android/iOS)
        if (settings.audioQuality === 'lossless' && currentAudioFormat !== 'opus') {
          const monoUrl = await fetchMonochromeFlacStream(currentTrack);
          if (cancelled) return;
          if (
            monoUrl &&
            streamPlayer.loadAndPlay(
              monoUrl,
              effectiveVolume,
              {
                title: currentTrack.title,
                artist: currentTrack.artistName,
                albumTitle: currentTrack.albumTitle,
                artworkUrl: currentTrack.artworkUrl || undefined,
              },
              resumeAt
            )
          ) {
            isOfflineRef.current = false;
            setIsOffline(false);
            rememberTrackStream(currentTrack, settings.audioQuality, currentAudioFormat, monoUrl);
            setCachedTrackIds((prev) =>
              prev.includes(currentTrack.id) ? prev : [currentTrack.id, ...prev].slice(0, 50)
            );
            loadedTrackKeyRef.current = key;
            activeEngineRef.current = 'stream';
            setStreamActive(true);
            setIsResolvingStream(false);
            prewarmNextTrack(queue[currentIndex + 1]);
            return;
          }
        }

        // 2. Primary source: YouTube Music (NewPipe / InnerTube / SABR)
        const match = await resolveTrackToYouTube(currentTrack);
        if (cancelled) return;
        setActiveMatch(match);
        activeYoutubeIdRef.current = match?.youtubeId ?? null;

        if (match) {
          if (match.confidence === 'low') {
            notify(`Matched "${match.youtubeTitle}"`);
          }
          const candidates = await fetchYouTubeAudioCandidates(
            match.youtubeId,
            settings.audioQuality,
            currentAudioFormat
          );
          if (cancelled) return;

          const firstCandidate = candidates[0];
          fallbackStreamsRef.current = candidates.slice(1);

          if (
            firstCandidate &&
            streamPlayer.loadAndPlay(
              firstCandidate.url,
              effectiveVolume,
              {
                title: currentTrack.title,
                artist: currentTrack.artistName,
                albumTitle: currentTrack.albumTitle,
                artworkUrl: currentTrack.artworkUrl || undefined,
              },
              resumeAt,
              firstCandidate.headers
            )
          ) {
            isOfflineRef.current = false;
            setIsOffline(false);
            rememberTrackStream(
              currentTrack,
              settings.audioQuality,
              currentAudioFormat,
              firstCandidate.url,
              firstCandidate.headers
            );
            setCachedTrackIds((prev) =>
              prev.includes(currentTrack.id) ? prev : [currentTrack.id, ...prev].slice(0, 50)
            );
            loadedTrackKeyRef.current = key;
            activeEngineRef.current = 'stream';
            setStreamActive(true);
            setIsResolvingStream(false);
            prewarmNextTrack(queue[currentIndex + 1]);
            return;
          }
        }

        // 3. Fallback: JioSaavn AAC stream
        triedYoutubeFallbackRef.current = true;
        if (currentAudioFormat !== 'opus') {
          const saavnUrl = await fetchSaavnStreamForTrack(currentTrack, settings.audioQuality);
          if (cancelled) return;
          if (
            saavnUrl &&
            streamPlayer.loadAndPlay(
              saavnUrl,
              effectiveVolume,
              {
                title: currentTrack.title,
                artist: currentTrack.artistName,
                albumTitle: currentTrack.albumTitle,
                artworkUrl: currentTrack.artworkUrl || undefined,
              },
              resumeAt
            )
          ) {
            isOfflineRef.current = false;
            setIsOffline(false);
            rememberTrackStream(currentTrack, settings.audioQuality, currentAudioFormat, saavnUrl);
            setCachedTrackIds((prev) =>
              prev.includes(currentTrack.id) ? prev : [currentTrack.id, ...prev].slice(0, 50)
            );
            loadedTrackKeyRef.current = key;
            activeEngineRef.current = 'stream';
            setStreamActive(true);
            setIsResolvingStream(false);
            prewarmNextTrack(queue[currentIndex + 1]);
            return;
          }
        }

        // 4. Web fallback: YouTube IFrame Player
        if (match) {
          const ytOk = await ytIframePlayer.loadAndPlay(
            match.youtubeId,
            effectiveVolume,
            resumeAt
          );
          if (!cancelled && ytOk) {
            loadedTrackKeyRef.current = key;
            activeEngineRef.current = 'yt';
            setStreamActive(true);
            setIsResolvingStream(false);
            return;
          }
        }

        if (!cancelled) {
          setStreamActive(false);
          setIsResolvingStream(false);
          if (isOfflineRef.current) {
            setIsPlaying(false);
            notify('No internet — play a cached song');
          } else if (isPlayingRef.current && consecutiveErrorSkipsRef.current < 3) {
            consecutiveErrorSkipsRef.current += 1;
            notify('Skipping unavailable track…');
            nextTrackRef.current();
          } else {
            setIsPlaying(false);
            notify('Could not load audio stream for this track');
          }
        }
      } catch {
        if (!cancelled) {
          setStreamActive(false);
          setIsResolvingStream(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPlaying, currentTrack.id, matchRevision, settings.audioQuality, settings.audioFormat]);

  // Sync volume changes without re-resolving the stream
  useEffect(() => {
    streamPlayer.setVolume(effectiveVolume);
    ytIframePlayer.setVolume(effectiveVolume);
  }, [effectiveVolume]);

  // Dual-deck Crossfade: overlap outgoing track fade-out with incoming track fade-in
  useEffect(() => {
    if (
      !isPlaying ||
      settings.crossfadeSeconds <= 0 ||
      activeDurationSec <= settings.crossfadeSeconds + 2 ||
      repeatMode === 'one' ||
      stopAfterCurrent ||
      activeEngineRef.current !== 'stream'
    ) {
      return;
    }
    const remaining = activeDurationSec - positionSec;
    if (remaining > settings.crossfadeSeconds || remaining <= 0.25) return;

    const currentKey = `${currentTrack.id}:${matchRevision}:${settings.audioQuality}:${settings.audioFormat || 'auto'}`;
    if (crossfadeTriggeredForKeyRef.current === currentKey) return;

    const nextIdx =
      currentIndex + 1 < queue.length
        ? currentIndex + 1
        : repeatMode === 'all' && queue.length > 1
          ? 0
          : -1;
    if (nextIdx < 0) return;

    const upcoming = queue[nextIdx];
    if (!upcoming || upcoming.id === FALLBACK_TRACK.id) return;

    const currentAudioFormat = settings.audioFormat || 'auto';
    const preloaded = preloadedNextMapRef.current.get(upcoming.id);
    if (
      !preloaded ||
      preloaded.audioQuality !== settings.audioQuality ||
      preloaded.audioFormat !== currentAudioFormat ||
      Date.now() - preloaded.cachedAt >= 15 * 60_000
    ) {
      return;
    }

    crossfadeTriggeredForKeyRef.current = currentKey;
    preloadedNextMapRef.current.delete(upcoming.id);
    fallbackStreamsRef.current = preloaded.fallbacks;
    if (preloaded.match) {
      setActiveMatch(preloaded.match);
      activeYoutubeIdRef.current = preloaded.match.youtubeId;
    }

    const nextKey = `${upcoming.id}:${matchRevision}:${settings.audioQuality}:${currentAudioFormat}`;
    loadedTrackKeyRef.current = nextKey;
    activeEngineRef.current = 'stream';
    setStreamActive(true);
    setIsResolvingStream(false);

    streamPlayer.crossfadeToNext(
      preloaded.url,
      effectiveVolume,
      settings.crossfadeSeconds,
      {
        title: upcoming.title,
        artist: upcoming.artistName,
        albumTitle: upcoming.albumTitle,
        artworkUrl: upcoming.artworkUrl || undefined,
      },
      preloaded.headers
    );

    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    positionSecRef.current = 0;
    setPositionSec(0);
    setResolvedDurationSec(null);
    recordRecentlyPlayed(upcoming);

    const afterNext = queue[nextIdx + 1];
    if (afterNext) {
      const afterCached = preloadedNextMapRef.current.get(afterNext.id);
      if (afterCached) {
        streamPlayer.preloadNext(afterCached.url, afterCached.headers);
      }
    }
  }, [
    isPlaying,
    positionSec,
    activeDurationSec,
    settings.crossfadeSeconds,
    settings.audioQuality,
    settings.audioFormat,
    repeatMode,
    stopAfterCurrent,
    currentTrack.id,
    currentIndex,
    queue,
    matchRevision,
    effectiveVolume,
    recordRecentlyPlayed,
  ]);

  useEffect(() => {
    streamPlayer.setEqPreset(settings.eqPreset || 'flat', settings.customEqGains);
  }, [settings.eqPreset, settings.customEqGains]);

  useEffect(() => {
    streamPlayer.setSpatialSurround(Boolean(settings.spatialAudio));
  }, [settings.spatialAudio]);

  const sponsorSegmentsRef = useRef<SkipSegment[]>([]);
  const skippedSegmentIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    sponsorSegmentsRef.current = [];
    skippedSegmentIdsRef.current.clear();
    if (settings.skipNonMusicSegments === false || !activeMatch?.youtubeId) return;
    let active = true;
    void fetchSponsorBlockSegments(activeMatch.youtubeId).then((segs) => {
      if (active) sponsorSegmentsRef.current = segs;
    });
    return () => {
      active = false;
    };
  }, [activeMatch?.youtubeId, settings.skipNonMusicSegments]);

  useEffect(() => {
    if (!isPlaying || currentTrack.id === FALLBACK_TRACK.id) return;

    if (settings.skipNonMusicSegments !== false && sponsorSegmentsRef.current.length > 0) {
      for (const seg of sponsorSegmentsRef.current) {
        if (
          positionSec >= seg.startSec &&
          positionSec < seg.endSec - 0.5 &&
          !skippedSegmentIdsRef.current.has(seg.uuid)
        ) {
          skippedSegmentIdsRef.current.add(seg.uuid);
          streamPlayer.seek(seg.endSec);
          ytIframePlayer.seek(seg.endSec);
          setPositionSec(Math.floor(seg.endSec));
          notify('Skipped non-music segment');
          break;
        }
      }
    }
  }, [
    isPlaying,
    positionSec,
    currentTrack,
    settings.skipNonMusicSegments,
    notify,
  ]);

  useEffect(() => {
    return () => {
      streamPlayer.clear();
      ytIframePlayer.stop();
    };
  }, []);

  const refillInFlightRef = useRef(false);
  const [isLoadingMoreQueue, setIsLoadingMoreQueue] = useState(false);

  const refillEndlessQueue = useCallback(
    async (seedTrack: Track) => {
      if (refillInFlightRef.current || seedTrack.id === FALLBACK_TRACK.id) return;
      refillInFlightRef.current = true;
      setIsLoadingMoreQueue(true);
      try {
        const { queue: relatedQueue, discoveredArtists } = await buildMeldSongRadioQueue(
          seedTrack,
          catalogTracks
        );
        if (discoveredArtists.length > 0) {
          setCatalogArtists((prev) => mergeById(prev, discoveredArtists));
        }
        const pool = relatedQueue.length > 1 ? relatedQueue : catalogTracks;
        if (pool.length > 0) {
          setCatalogTracks((prev) => mergeById(prev, pool));
          setQueue((prev) => {
            const recentIds = new Set(prev.slice(-20).map((t) => t.id));
            recentIds.add(seedTrack.id);
            const fresh = pool.filter((t) => !recentIds.has(t.id));
            const fallbackPool = pool.filter((t) => t.id !== seedTrack.id);
            const toAppend = (fresh.length > 0 ? fresh : fallbackPool).slice(0, 12);
            if (toAppend.length === 0) return prev;
            const nextQ = [...prev, ...toAppend];
            queueRef.current = nextQ;
            return nextQ;
          });
        }
      } catch {
        setQueue((prev) => {
          const recentIds = new Set(prev.slice(-20).map((t) => t.id));
          const fresh = catalogTracks.filter((t) => !recentIds.has(t.id));
          const toAppend = (fresh.length > 0 ? fresh : catalogTracks).slice(0, 10);
          return toAppend.length > 0 ? [...prev, ...toAppend] : prev;
        });
      } finally {
        refillInFlightRef.current = false;
        setIsLoadingMoreQueue(false);
      }
    },
    [catalogTracks]
  );

  const loadMoreQueue = useCallback(async () => {
    const tailTrack = queue[queue.length - 1] || currentTrack;
    await refillEndlessQueue(tailTrack);
  }, [queue, currentTrack, refillEndlessQueue]);

  // Persist playback state cleanly without serializing on every 1s tick
  useEffect(() => {
    if (queue.length === 0 || currentTrack.id === FALLBACK_TRACK.id) return;
    const persistNow = () => {
      savePlaybackState({
        queue: queueRef.current,
        currentIndex: currentIndexRef.current,
        positionSec: positionSecRef.current,
        shuffle: shuffleRef.current,
        repeatMode: repeatModeRef.current,
        volume,
      });
    };
    persistNow();

    const interval = isPlaying ? setInterval(persistNow, 5000) : null;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('beforeunload', persistNow);
      return () => {
        if (interval) clearInterval(interval);
        window.removeEventListener('beforeunload', persistNow);
      };
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        persistNow();
      }
    });
    return () => {
      if (interval) clearInterval(interval);
      sub.remove();
    };
  }, [queue, currentIndex, currentTrack.id, isPlaying, shuffle, repeatMode, volume]);

  // Keep queue endlessly stocked when <= 2 tracks remain ahead
  useEffect(() => {
    if (currentTrack.id === FALLBACK_TRACK.id || queue.length === 0) return;
    const remaining = queue.length - 1 - currentIndex;
    if (remaining <= 2) {
      const t = setTimeout(() => {
        refillEndlessQueue(currentTrack);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [queue.length, currentIndex, currentTrack, refillEndlessQueue]);

  const advanceTrack = useCallback(
    (reason: 'ended' | 'manual' = 'manual') => {
      const activeQueue = queueRef.current;
      const activeIndex = currentIndexRef.current;
      const activeTrack = activeQueue[activeIndex] || currentTrackRef.current;

      if (
        reason === 'manual' &&
        activeTrack &&
        activeTrack.id !== FALLBACK_TRACK.id &&
        positionSecRef.current > 2 &&
        activeTrack.durationSec > 10 &&
        positionSecRef.current < activeTrack.durationSec * 0.4
      ) {
        setSkippedTrackIds((prev) =>
          [activeTrack.id, ...prev.filter((id) => id !== activeTrack.id)].slice(0, 50)
        );
      }

      const effectiveRepeat =
        reason === 'manual' && repeatModeRef.current === 'one' ? 'all' : repeatModeRef.current;

      const decision = computeNextQueueState({
        queue: activeQueue,
        currentIndex: activeIndex,
        repeatMode: effectiveRepeat,
        shuffle: shuffleRef.current,
      });

      if (decision.action === 'empty') {
        setIsPlaying(false);
        return;
      }

      if (decision.action === 'repeat_one') {
        positionSecRef.current = 0;
        setPositionSec(0);
        setIsPlaying(true);
        const meta = activeTrack
          ? {
              title: activeTrack.title,
              artist: activeTrack.artistName,
              albumTitle: activeTrack.albumTitle,
              artworkUrl: activeTrack.artworkUrl || undefined,
            }
          : undefined;
        if (activeEngineRef.current === 'yt') {
          ytIframePlayer.restart();
        } else {
          streamPlayer.restart(meta);
        }
        return;
      }

      if (decision.action === 'advance') {
        currentIndexRef.current = decision.nextIndex;
        setCurrentIndex(decision.nextIndex);
        positionSecRef.current = 0;
        setPositionSec(0);
        setIsPlaying(true);
        return;
      }

      if (decision.action === 'wrap') {
        if (decision.nextQueue !== activeQueue) {
          queueRef.current = decision.nextQueue;
          setQueue(decision.nextQueue);
        }
        currentIndexRef.current = 0;
        setCurrentIndex(0);
        positionSecRef.current = 0;
        setPositionSec(0);
        setIsPlaying(true);
        return;
      }

      // Endless queue: append fresh tracks when reaching the end instead of stopping
      const recentIds = new Set(activeQueue.slice(-12).map((t) => t.id));
      const fresh = catalogTracks.filter((t) => !recentIds.has(t.id));
      const nextBatch = (
        fresh.length > 0 ? fresh : catalogTracks.filter((t) => t.id !== activeTrack?.id)
      ).slice(0, 8);
      if (nextBatch.length > 0) {
        const nextQ = [...activeQueue, ...nextBatch];
        const nextIdx = activeIndex + 1;
        queueRef.current = nextQ;
        currentIndexRef.current = nextIdx;
        setQueue(nextQ);
        setCurrentIndex(nextIdx);
        positionSecRef.current = 0;
        setPositionSec(0);
        setIsPlaying(true);
        refillEndlessQueue(nextBatch[0]);
      } else if (activeQueue.length > 1) {
        currentIndexRef.current = 0;
        setCurrentIndex(0);
        positionSecRef.current = 0;
        setPositionSec(0);
        setIsPlaying(true);
      } else {
        if (activeTrack && activeTrack.id !== FALLBACK_TRACK.id) {
          void refillEndlessQueue(activeTrack);
        }
        setIsPlaying(false);
      }
    },
    [catalogTracks, refillEndlessQueue]
  );

  const nextTrack = useCallback(() => advanceTrack('manual'), [advanceTrack]);

  useEffect(() => {
    nextTrackRef.current = (opts) => advanceTrack(opts?.reason ?? 'manual');
  }, [advanceTrack]);

  useEffect(() => {
    if (!isPlaying || streamActive) return;
    const interval = setInterval(() => {
      setPositionSec((prev) => {
        if (prev + 1 >= activeDurationSec) {
          nextTrackRef.current();
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, streamActive, activeDurationSec]);

  useEffect(() => {
    if (!sleepEndTime) return;
    Promise.resolve().then(() => setSleepNow(Date.now()));
    const timer = setInterval(() => {
      const now = Date.now();
      setSleepNow(now);
      if (now >= sleepEndTime) {
        setIsPlaying(false);
        setSleepEndTime(null);
        notify('Sleep timer ended');
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [sleepEndTime, notify]);

  const sleepRemainingMin = useMemo(() => {
    if (!sleepEndTime) return null;
    const diff = sleepEndTime - sleepNow;
    return diff > 0 ? Math.max(1, Math.ceil(diff / 60000)) : null;
  }, [sleepEndTime, sleepNow]);

  const setSleepTimer = useCallback(
    (minutes: number | null) => {
      if (!minutes) {
        setSleepEndTime(null);
        notify('Sleep timer off');
        return;
      }
      setSleepEndTime(Date.now() + minutes * 60_000);
      setSleepNow(Date.now());
      notify(`Sleep timer set for ${minutes} min`);
    },
    [notify]
  );

  const prevTrack = useCallback(() => {
    const decision = computePrevTransition({
      queueLength: queueRef.current.length,
      currentIndex: currentIndexRef.current,
      positionSec: positionSecRef.current,
    });
    if (decision.action === 'restart') {
      positionSecRef.current = 0;
      setPositionSec(0);
      const track = currentTrackRef.current;
      const meta =
        track && track.id !== FALLBACK_TRACK.id
          ? {
              title: track.title,
              artist: track.artistName,
              albumTitle: track.albumTitle,
              artworkUrl: track.artworkUrl || undefined,
            }
          : undefined;
      if (activeEngineRef.current === 'yt') {
        ytIframePlayer.restart();
      } else {
        streamPlayer.restart(meta);
      }
      return;
    }
    currentIndexRef.current = decision.nextIndex;
    setCurrentIndex(decision.nextIndex);
    positionSecRef.current = 0;
    setPositionSec(0);
    setIsPlaying(true);
  }, []);
  useEffect(() => {
    prevTrackRef.current = prevTrack;
  }, [prevTrack]);

  const playTrack = useCallback(
    (track: Track, collectionTracks?: Track[], options?: { keepRadio?: boolean }) => {
      userPlaybackInteractedRef.current = true;
      if (!settings.showExplicit && track.explicit) {
        notify('Explicit content is disabled in Settings');
        return;
      }
      streamPlayer.unlock();
      if (!options?.keepRadio) {
        radioRequestTokenRef.current += 1;
        radioSeedRef.current = null;
        radioSnapshotRef.current = null;
        manualRadioEditsRef.current = 0;
        setRadioSeed(null);
      }
      setCatalogTracks((prev) => mergeById(prev, [track]));
      const filteredCollection = collectionTracks
        ? settings.showExplicit
          ? collectionTracks
          : collectionTracks.filter((t) => !t.explicit)
        : undefined;
      if (filteredCollection && filteredCollection.length > 0) {
        const idx = filteredCollection.findIndex((t) => t.id === track.id);
        const startIdx = idx >= 0 ? idx : 0;
        unshuffledQueueRef.current = [...filteredCollection];
        const finalQueue = shuffleRef.current
          ? shuffleQueueTail(filteredCollection, startIdx)
          : filteredCollection;
        queueRef.current = finalQueue;
        currentIndexRef.current = startIdx;
        setQueue(finalQueue);
        setCurrentIndex(startIdx);
      } else {
        const existingIdx = queueRef.current.findIndex((t) => t.id === track.id);
        if (existingIdx >= 0) {
          currentIndexRef.current = existingIdx;
          setCurrentIndex(existingIdx);
        } else {
          const nextQ = [track, ...queueRef.current];
          unshuffledQueueRef.current = null;
          queueRef.current = nextQ;
          currentIndexRef.current = 0;
          setQueue(nextQ);
          setCurrentIndex(0);
        }
      }
      setPositionSec(0);
      setIsPlaying(true);
      lastAutoRecordedIdRef.current = track.id;
      recordRecentlyPlayed(track);
    },
    [queue, recordRecentlyPlayed, settings.showExplicit, notify]
  );

  const playCollection = useCallback(
    (trackIds: string[], startIndex = 0) => {
      userPlaybackInteractedRef.current = true;
      streamPlayer.unlock();
      radioRequestTokenRef.current += 1;
      radioSeedRef.current = null;
      radioSnapshotRef.current = null;
      manualRadioEditsRef.current = 0;
      setRadioSeed(null);
      const tracks = trackIds
        .map((id) => catalogTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
        .filter((t) => settings.showExplicit || !t.explicit);
      if (tracks.length === 0) {
        if (!settings.showExplicit) notify('Explicit content is disabled in Settings');
        return;
      }
      const safeIndex = Math.max(0, Math.min(startIndex, tracks.length - 1));
      unshuffledQueueRef.current = [...tracks];
      const finalQueue = shuffleRef.current ? shuffleQueueTail(tracks, safeIndex) : tracks;
      queueRef.current = finalQueue;
      currentIndexRef.current = safeIndex;
      setQueue(finalQueue);
      setCurrentIndex(safeIndex);
      setPositionSec(0);
      setIsPlaying(true);
      lastAutoRecordedIdRef.current = tracks[safeIndex].id;
      recordRecentlyPlayed(tracks[safeIndex]);
    },
    [catalogTracks, recordRecentlyPlayed, settings.showExplicit, notify]
  );

  const startSongRadio = useCallback(
    (track: Track) => {
      userPlaybackInteractedRef.current = true;
      if (!radioSnapshotRef.current && queueRef.current.length > 0 && currentTrackRef.current.id !== FALLBACK_TRACK.id) {
        radioSnapshotRef.current = createRadioSnapshot({
          queue: queueRef.current,
          currentIndex: currentIndexRef.current,
          positionSec: positionSecRef.current,
          shuffle: shuffleRef.current,
          repeatMode: repeatModeRef.current,
        });
      }
      const reqToken = ++radioRequestTokenRef.current;
      manualRadioEditsRef.current = 0;

      setShuffle(false);
      shuffleRef.current = false;
      const pool = catalogTracks.length > 0 ? catalogTracks : queueRef.current;
      const rankedFallback = rankAndDiversifyRadioTracks({
        seedTrack: track,
        candidates: deduplicateTracksByIdentity(pool, track),
        listeningHistory,
        likedTrackIds,
        skippedTrackIds,
        recentlyPlayedIds: recentlyPlayedTracks.map((t) => t.id),
        rngSeed: Date.now(),
      });
      const initialQueue = [track, ...rankedFallback];
      radioSeedRef.current = track.id;
      setRadioSeed(track);
      queueRef.current = initialQueue;
      currentIndexRef.current = 0;
      setQueue(initialQueue);
      setCurrentIndex(0);
      positionSecRef.current = 0;
      setPositionSec(0);
      setIsPlaying(true);
      lastAutoRecordedIdRef.current = track.id;
      recordRecentlyPlayed(track);
      notify(`Playing ${track.title} radio`);

      // Enrich radio queue using Meld's related artists & top tracks
      buildMeldSongRadioQueue(track, pool, {
        listeningHistory,
        likedTrackIds,
        skippedTrackIds,
        recentlyPlayedIds: recentlyPlayedTracks.map((t) => t.id),
      })
        .then(({ queue: meldQueue, discoveredArtists }) => {
          if (radioRequestTokenRef.current !== reqToken || radioSeedRef.current !== track.id || meldQueue.length <= 1) {
            return;
          }
          setCatalogTracks((prev) => mergeById(prev, meldQueue));
          if (discoveredArtists.length > 0) {
            setCatalogArtists((prev) => mergeById(prev, discoveredArtists));
          }
          setQueue((prev) => {
            const merged = mergeRadioRecommendations({
              currentQueue: prev,
              currentIndex: currentIndexRef.current,
              seedTrackId: track.id,
              recommendedQueue: meldQueue,
              manualUpcomingCount: manualRadioEditsRef.current,
            });
            queueRef.current = merged;
            return merged;
          });
        })
        .catch(() => {
          // keep initial radio queue on error
        });
    },
    [catalogTracks, listeningHistory, likedTrackIds, skippedTrackIds, recentlyPlayedTracks, recordRecentlyPlayed, notify]
  );

  const stopRadio = useCallback(() => {
    radioRequestTokenRef.current += 1;
    radioSeedRef.current = null;
    manualRadioEditsRef.current = 0;
    setRadioSeed(null);
    const snapshot = radioSnapshotRef.current;
    radioSnapshotRef.current = null;
    if (snapshot && snapshot.queue.length > 0) {
      queueRef.current = snapshot.queue;
      currentIndexRef.current = snapshot.currentIndex;
      positionSecRef.current = snapshot.positionSec;
      shuffleRef.current = snapshot.shuffle;
      repeatModeRef.current = snapshot.repeatMode;
      setQueue(snapshot.queue);
      setCurrentIndex(snapshot.currentIndex);
      setPositionSec(snapshot.positionSec);
      setShuffle(snapshot.shuffle);
      setRepeatMode(snapshot.repeatMode);
      notify('Radio stopped — restored previous queue');
      return;
    }
    notify('Radio stopped');
  }, [notify]);

  const toggleSongRadio = useCallback(
    (track: Track) => {
      if (radioSeed && radioSeed.id === track.id) {
        stopRadio();
      } else {
        startSongRadio(track);
      }
    },
    [radioSeed, startSongRadio, stopRadio]
  );

  const startAudioJam = useCallback(() => {
    const code = generateJamRoomCode();
    jamPeersRef.current.clear();
    jamLastTimeRef.current = Math.floor(Date.now() / 1000);
    jamReplayGuardRef.current = createJamReplayGuard();
    jamReplayGuardRef.current.authorizedHostId = jamClientIdRef.current;
    setJamSession({ code, role: 'host', peersCount: 1 });
    notify(`Jam started (${code})`);
    if (currentTrackRef.current.id !== FALLBACK_TRACK.id) {
      void publishJamMessage(
        code,
        {
          type: 'state',
          senderId: jamClientIdRef.current,
          role: 'host',
          track: currentTrackRef.current,
          isPlaying: isPlayingRef.current,
          positionSec: positionSecRef.current,
          updatedAtMs: Date.now(),
        },
        nextJamSeq()
      );
    }
  }, [notify]);

  const joinAudioJam = useCallback(
    (rawCode: string) => {
      const normalized = normalizeJamCode(rawCode);
      if (!isValidJamCode(normalized)) return false;
      jamPeersRef.current.clear();
      jamLastTimeRef.current = 'all';
      jamLocalPausedRef.current = false;
      jamLastRemotePlayingRef.current = null;
      jamReplayGuardRef.current = createJamReplayGuard();
      setJamSession({ code: normalized, role: 'listener', peersCount: 2 });
      notify(`Joined Jam ${normalized}`);
      void publishJamMessage(
        normalized,
        {
          type: 'hello',
          senderId: jamClientIdRef.current,
          role: 'listener',
        },
        nextJamSeq()
      );
      return true;
    },
    [notify]
  );

  const leaveAudioJam = useCallback(() => {
    const activeJam = jamSession;
    if (activeJam) {
      void publishJamMessage(
        activeJam.code,
        {
          type: 'leave',
          senderId: jamClientIdRef.current,
          role: activeJam.role,
        },
        nextJamSeq()
      );
    }
    setJamSession(null);
    jamPeersRef.current.clear();
    jamReplayGuardRef.current = createJamReplayGuard();
    notify('Left Jam');
  }, [jamSession, notify]);

  const togglePlayPause = useCallback(() => {
    streamPlayer.unlock();
    const next = !isPlayingRef.current;
    if (jamSession?.role === 'listener') {
      jamLocalPausedRef.current = !next;
    }
    setIsPlaying(next);
  }, [jamSession?.role]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(activeDurationSec, Math.floor(seconds)));
      positionSecRef.current = clamped;
      setPositionSec(clamped);
      streamPlayer.seek(clamped);
      ytIframePlayer.seek(clamped);
      if (jamSession?.role === 'host' && currentTrackRef.current.id !== FALLBACK_TRACK.id) {
        void publishJamMessage(
          jamSession.code,
          {
            type: 'state',
            senderId: jamClientIdRef.current,
            role: 'host',
            track: currentTrackRef.current,
            isPlaying: isPlayingRef.current,
            positionSec: clamped,
            updatedAtMs: Date.now(),
          },
          nextJamSeq()
        );
      }
    },
    [activeDurationSec, jamSession]
  );

  // Real-time Jam sync: single-flight polling with AbortController, monotonic cursor & backoff
  useEffect(() => {
    if (!jamSession) return;
    let active = true;
    const abortController = new AbortController();
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let errorStreak = 0;

    if (jamSession.role === 'host') {
      if (currentTrack.id !== FALLBACK_TRACK.id) {
        void publishJamMessage(
          jamSession.code,
          {
            type: 'state',
            senderId: jamClientIdRef.current,
            role: 'host',
            track: currentTrack,
            isPlaying,
            positionSec: positionSecRef.current,
            updatedAtMs: Date.now(),
          },
          nextJamSeq(),
          abortController.signal
        );
      }

      const scheduleHostPoll = (delayMs: number) => {
        if (!active) return;
        pollTimer = setTimeout(async () => {
          if (!active || inFlight) return;
          inFlight = true;
          try {
            const { messages, nextSince, ok } = await pollJamMessages(
              jamSession.code,
              jamLastTimeRef.current,
              jamReplayGuardRef.current,
              abortController.signal
            );
            if (!active) return;
            if (typeof jamLastTimeRef.current !== 'number' || nextSince > jamLastTimeRef.current) {
              jamLastTimeRef.current = nextSince;
            }
            errorStreak = ok ? 0 : Math.min(errorStreak + 1, 4);

            let shouldBroadcast = false;
            let peersChanged = false;
            for (const msg of messages) {
              if (msg.senderId === jamClientIdRef.current) continue;
              if (msg.type === 'hello') {
                if (!jamPeersRef.current.has(msg.senderId)) {
                  jamPeersRef.current.add(msg.senderId);
                  peersChanged = true;
                }
                shouldBroadcast = true;
              } else if (msg.type === 'leave') {
                if (jamPeersRef.current.delete(msg.senderId)) {
                  peersChanged = true;
                }
              }
            }
            if (peersChanged) {
              const count = 1 + jamPeersRef.current.size;
              setJamSession((prev) => (prev ? { ...prev, peersCount: count } : prev));
            }
            if (shouldBroadcast && currentTrackRef.current.id !== FALLBACK_TRACK.id) {
              void publishJamMessage(
                jamSession.code,
                {
                  type: 'state',
                  senderId: jamClientIdRef.current,
                  role: 'host',
                  track: currentTrackRef.current,
                  isPlaying: isPlayingRef.current,
                  positionSec: positionSecRef.current,
                  updatedAtMs: Date.now(),
                },
                nextJamSeq(),
                abortController.signal
              );
            }
          } finally {
            inFlight = false;
            const nextDelay = errorStreak > 0 ? Math.min(5000, 900 * 2 ** errorStreak) : 900;
            scheduleHostPoll(nextDelay);
          }
        }, delayMs);
      };

      scheduleHostPoll(900);

      const heartbeatTimer = setInterval(() => {
        if (!active || !isPlayingRef.current || currentTrackRef.current.id === FALLBACK_TRACK.id) return;
        void publishJamMessage(
          jamSession.code,
          {
            type: 'state',
            senderId: jamClientIdRef.current,
            role: 'host',
            track: currentTrackRef.current,
            isPlaying: true,
            positionSec: positionSecRef.current,
            updatedAtMs: Date.now(),
          },
          nextJamSeq(),
          abortController.signal
        );
      }, 4000);

      return () => {
        active = false;
        abortController.abort();
        if (pollTimer) clearTimeout(pollTimer);
        clearInterval(heartbeatTimer);
      };
    }

    // Listener role: single-flight poll with backoff & latency compensation
    const scheduleListenerPoll = (delayMs: number) => {
      if (!active) return;
      pollTimer = setTimeout(async () => {
        if (!active || inFlight) return;
        inFlight = true;
        try {
          const { messages, nextSince, ok } = await pollJamMessages(
            jamSession.code,
            jamLastTimeRef.current,
            jamReplayGuardRef.current,
            abortController.signal
          );
          if (!active) return;
          if (typeof jamLastTimeRef.current !== 'number' || nextSince > jamLastTimeRef.current) {
            jamLastTimeRef.current = nextSince;
          }
          errorStreak = ok ? 0 : Math.min(errorStreak + 1, 4);

          let latestState: Extract<JamMessage, { type: 'state' }> | null = null;
          for (const msg of messages) {
            if (msg.senderId !== jamClientIdRef.current && msg.type === 'state') {
              latestState = msg;
            }
          }
          if (latestState && latestState.track) {
            const driftSec = latestState.isPlaying
              ? Math.max(0, (Date.now() - latestState.updatedAtMs) / 1000) + 0.35
              : 0;
            const targetPos = Math.max(0, Math.floor(latestState.positionSec + driftSec));

            if (latestState.track.id !== currentTrackRef.current.id) {
              userPlaybackInteractedRef.current = true;
              jamLocalPausedRef.current = false;
              jamLastRemotePlayingRef.current = latestState.isPlaying;
              positionSecRef.current = targetPos;
              setPositionSec(targetPos);
              setQueue([latestState.track]);
              setCurrentIndex(0);
              setIsPlaying(latestState.isPlaying);
            } else {
              const remotePlayingChanged =
                jamLastRemotePlayingRef.current !== null &&
                latestState.isPlaying !== jamLastRemotePlayingRef.current;
              jamLastRemotePlayingRef.current = latestState.isPlaying;

              if (remotePlayingChanged) {
                jamLocalPausedRef.current = false;
                setIsPlaying(latestState.isPlaying);
              } else if (!jamLocalPausedRef.current && latestState.isPlaying !== isPlayingRef.current) {
                setIsPlaying(latestState.isPlaying);
              }

              if (
                !jamLocalPausedRef.current &&
                latestState.isPlaying &&
                Math.abs(positionSecRef.current - targetPos) > 1.2
              ) {
                positionSecRef.current = targetPos;
                setPositionSec(targetPos);
                streamPlayer.seek(targetPos);
                ytIframePlayer.seek(targetPos);
              }
            }
          }
        } finally {
          inFlight = false;
          const nextDelay = errorStreak > 0 ? Math.min(5000, 650 * 2 ** errorStreak) : 650;
          scheduleListenerPoll(nextDelay);
        }
      }, delayMs);
    };

    scheduleListenerPoll(300);

    return () => {
      active = false;
      abortController.abort();
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [jamSession?.code, jamSession?.role, currentTrack.id, isPlaying]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
    streamPlayer.setVolume(clamped);
    ytIframePlayer.setVolume(clamped);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const smartShuffleTokenRef = useRef(0);

  const toggleShuffle = useCallback(() => {
    const next = !shuffleRef.current;
    shuffleRef.current = next;
    setShuffle(next);
    const token = ++smartShuffleTokenRef.current;
    if (next) {
      unshuffledQueueRef.current = [...queueRef.current];
      const shuffled = shuffleQueueTail(queueRef.current, currentIndexRef.current);
      queueRef.current = shuffled;
      setQueue(shuffled);
      const isSmart = Boolean(settingsRef.current.smartShuffle);
      notify(isSmart ? 'Smart Shuffle on' : 'Shuffle on');

      if (isSmart && currentTrackRef.current.id !== FALLBACK_TRACK.id) {
        const seed = currentTrackRef.current;
        void buildMeldSongRadioQueue(seed, catalogTracks, {
          listeningHistory,
          likedTrackIds,
          skippedTrackIds,
          recentlyPlayedIds: recentlyPlayedTracks.map((t) => t.id),
        })
          .then(({ queue: smartTracks, discoveredArtists }) => {
            if (smartShuffleTokenRef.current !== token || !shuffleRef.current) return;
            if (discoveredArtists.length > 0) {
              setCatalogArtists((prev) => mergeById(prev, discoveredArtists));
            }
            const existingIds = new Set(queueRef.current.map((t) => t.id));
            const fresh = smartTracks.filter((t) => t.id !== seed.id && !existingIds.has(t.id)).slice(0, 5);
            if (fresh.length === 0) return;
            setCatalogTracks((prev) => mergeById(prev, fresh));
            const cur = [...queueRef.current];
            const idx = currentIndexRef.current;
            const head = cur.slice(0, idx + 1);
            const tail = cur.slice(idx + 1);
            const blended: Track[] = [];
            let fIdx = 0;
            for (let i = 0; i < tail.length; i += 1) {
              blended.push(tail[i]);
              if (i % 2 === 0 && fIdx < fresh.length) {
                blended.push(fresh[fIdx++]);
              }
            }
            while (fIdx < fresh.length) blended.push(fresh[fIdx++]);
            const nextQueue = [...head, ...blended];
            queueRef.current = nextQueue;
            setQueue(nextQueue);
          })
          .catch(() => {});
      }
    } else {
      const orig = unshuffledQueueRef.current;
      unshuffledQueueRef.current = null;
      if (orig && orig.length > 0) {
        const restored = unshuffleQueueTail(orig, queueRef.current, currentIndexRef.current);
        queueRef.current = restored;
        setQueue(restored);
      }
      notify('Shuffle off');
    }
  }, [notify, catalogTracks, listeningHistory, likedTrackIds, skippedTrackIds, recentlyPlayedTracks]);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const playNext = useCallback(
    (track: Track) => {
      setCatalogTracks((prev) => mergeById(prev, [track]));
      if (radioSeedRef.current) {
        manualRadioEditsRef.current += 1;
      }
      setQueue((prev) => {
        const nextQ = insertTrackNext(prev, currentIndexRef.current, track);
        queueRef.current = nextQ;
        return nextQ;
      });
      notify(`Playing "${track.title}" next`);
    },
    [notify]
  );

  const addToQueue = useCallback(
    (track: Track) => {
      setCatalogTracks((prev) => mergeById(prev, [track]));
      if (radioSeedRef.current) {
        manualRadioEditsRef.current += 1;
      }
      setQueue((prev) => {
        const nextQ = appendTrackToQueue(prev, track);
        queueRef.current = nextQ;
        return nextQ;
      });
      notify('Added to queue');
    },
    [notify]
  );

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => {
      const res = removeTrackAtOrById(prev, currentIndexRef.current, trackId);
      queueRef.current = res.queue;
      if (res.currentIndex !== currentIndexRef.current) {
        currentIndexRef.current = res.currentIndex;
        setCurrentIndex(res.currentIndex);
      }
      return res.queue;
    });
  }, []);

  const removeQueueItemAt = useCallback((upcomingOffset: number) => {
    setQueue((prev) => {
      const nextQ = removeUpcomingAtOffset(prev, currentIndexRef.current, upcomingOffset);
      queueRef.current = nextQ;
      return nextQ;
    });
  }, []);

  const reorderQueue = useCallback((fromOffset: number, toOffset: number) => {
    setQueue((prev) => {
      const nextQ = reorderUpcomingQueue(prev, currentIndexRef.current, fromOffset, toOffset);
      queueRef.current = nextQ;
      return nextQ;
    });
  }, []);

  const clearUpNext = useCallback(() => {
    setQueue((prev) => {
      const nextQ = clearUpcomingQueue(prev, currentIndexRef.current);
      queueRef.current = nextQ;
      return nextQ;
    });
  }, []);

  const toggleLikeTrack = useCallback((trackId: string) => {
    setLikedTrackIds((prev) => {
      const next = prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [trackId, ...prev];
      writePersisted('viya_liked_tracks_v1', next);
      return next;
    });
  }, []);

  const persistUserPlaylists = useCallback((next: Playlist[]) => {
    writePersisted('viya_user_playlists_v1', next);
  }, []);

  const createUserPlaylist = useCallback(
    (rawName: string, initialTrack?: Track): Playlist => {
      const title = rawName.trim() || `My Playlist #${userPlaylists.length + 1}`;
      const newPlaylist: Playlist = {
        id: `user-pl-${Date.now()}`,
        title,
        description: 'Created by you',
        creator: 'You',
        artworkUrl: initialTrack?.artworkUrl || '',
        accentColor: initialTrack?.accentColor || '#2E6F5E',
        trackIds: initialTrack ? [initialTrack.id] : [],
        savesCount: '1',
        category: 'user',
      };
      if (initialTrack) {
        setCatalogTracks((prev) => mergeById(prev, [initialTrack]));
      }
      setUserPlaylists((prev) => {
        const next = [newPlaylist, ...prev];
        persistUserPlaylists(next);
        return next;
      });
      setCatalogPlaylists((prev) => [prev[0], newPlaylist, ...prev.slice(1)]);
      notify(
        initialTrack
          ? `Added "${initialTrack.title}" to "${title}"`
          : `Created playlist "${title}"`
      );
      return newPlaylist;
    },
    [userPlaylists.length, persistUserPlaylists, notify]
  );

  const toggleTrackInPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      setCatalogTracks((prev) => mergeById(prev, [track]));
      if (playlistId === 'playlist-liked') {
        const already = likedTrackIds.includes(track.id);
        toggleLikeTrack(track.id);
        notify(already ? 'Removed from Liked Songs' : 'Added to Liked Songs');
        return;
      }

      let added = true;
      let targetTitle = 'playlist';
      setUserPlaylists((prev) => {
        const next = prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          targetTitle = pl.title;
          const exists = pl.trackIds.includes(track.id);
          added = !exists;
          return {
            ...pl,
            artworkUrl: pl.artworkUrl || track.artworkUrl,
            trackIds: exists
              ? pl.trackIds.filter((id) => id !== track.id)
              : [...pl.trackIds, track.id],
          };
        });
        persistUserPlaylists(next);
        return next;
      });

      setCatalogPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          targetTitle = pl.title;
          const exists = pl.trackIds.includes(track.id);
          return {
            ...pl,
            artworkUrl: pl.artworkUrl || track.artworkUrl,
            trackIds: exists
              ? pl.trackIds.filter((id) => id !== track.id)
              : [...pl.trackIds, track.id],
          };
        })
      );
      notify(added ? `Added to "${targetTitle}"` : `Removed from "${targetTitle}"`);
    },
    [likedTrackIds, toggleLikeTrack, persistUserPlaylists, notify]
  );

  const isTrackLiked = useCallback(
    (trackId: string) => likedTrackIds.includes(trackId),
    [likedTrackIds]
  );

  const toggleSaveAlbum = useCallback((albumId: string) => {
    setSavedAlbumIds((prev) => {
      const next = prev.includes(albumId) ? prev.filter((id) => id !== albumId) : [albumId, ...prev];
      writePersisted('viya_saved_albums_v1', next);
      return next;
    });
  }, []);

  const toggleFollowArtist = useCallback((artistId: string) => {
    setFollowedArtistIds((prev) => {
      const next = prev.includes(artistId) ? prev.filter((id) => id !== artistId) : [artistId, ...prev];
      writePersisted('viya_followed_artists_v1', next);
      return next;
    });
  }, []);

  const addImportedPlaylist = useCallback(
    (playlist: Playlist, tracks: Track[]) => {
      setCatalogTracks((prev) => mergeById(prev, tracks));
      setCatalogAlbums((prev) => mergeIfMissing(prev, deriveAlbumsFromTracks(tracks)));
      setCatalogArtists((prev) => mergeIfMissing(prev, deriveArtistsFromTracks(tracks)));
      setCatalogPlaylists((prev) => mergeById(prev, [playlist]));
      void Promise.all([
        readPersisted<Playlist[]>('viya_imported_playlists_v1'),
        readPersisted<Track[]>('viya_imported_tracks_v1'),
      ]).then(([existingPlaylists, existingTracks]) => {
        writePersisted(
          'viya_imported_playlists_v1',
          mergeById(existingPlaylists || [], [playlist])
        );
        writePersisted('viya_imported_tracks_v1', mergeById(existingTracks || [], tracks));
      });
      notify(`Imported "${playlist.title}"`);
      navigate({ name: 'playlist', id: playlist.id });
    },
    [notify, navigate]
  );

  const completeOnboarding = useCallback(
    (languages: string[], artists: Artist[]) => {
      setOnboardingCompleted(true);
      setPreferredLanguages(languages);
      writePersisted('viya_onboarding_completed_v1', true);
      writePersisted('viya_preferred_languages_v1', languages);
      if (artists.length > 0) {
        setCatalogArtists((prev) => mergeById(prev, artists));
        setFollowedArtistIds(artists.map((a) => a.id));
      }
      if (languages.length > 0) {
        discoverSpotifyCatalog(languages)
          .then((res) => {
            registerDiscoveryResults(res);
          })
          .catch(() => {});
      }
      notify('Recommendations updated');
    },
    [registerDiscoveryResults, notify]
  );

  const skipOnboarding = useCallback(() => {
    setOnboardingCompleted(true);
    writePersisted('viya_onboarding_completed_v1', true);
  }, []);

  const reopenOnboarding = useCallback(() => {
    setOnboardingCompleted(false);
    writePersisted('viya_onboarding_completed_v1', false);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writePersisted('viya_app_settings_v1', next);
      return next;
    });
  }, []);

  const toggleStopAfterCurrent = useCallback(() => {
    const next = !stopAfterCurrentRef.current;
    stopAfterCurrentRef.current = next;
    setStopAfterCurrent(next);
    notify(next ? 'Will stop after current track' : 'Stop after current track off');
  }, [notify]);

  const enablePlaylistCollaboration = useCallback(
    (playlistId: string): string | null => {
      let generatedCode: string | null = null;
      setUserPlaylists((prev) => {
        const next = prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const code = pl.inviteCode || randomToken(8);
          generatedCode = code;
          const contributors = pl.contributors?.length ? pl.contributors : ['You'];
          const log = pl.activityLog || [];
          return {
            ...pl,
            isCollaborative: true,
            inviteCode: code,
            contributors,
            activityLog: [
              {
                id: `act-${Date.now()}`,
                actor: 'You',
                action: 'collab-enabled' as const,
                at: Date.now(),
              },
              ...log,
            ].slice(0, 30),
          };
        });
        persistUserPlaylists(next);
        return next;
      });
      if (generatedCode) {
        notify(`Collaboration enabled (${generatedCode})`);
      }
      return generatedCode;
    },
    [persistUserPlaylists, notify]
  );

  const reorderPlaylistTracks = useCallback(
    (playlistId: string, fromIdx: number, toIdx: number) => {
      setUserPlaylists((prev) => {
        const next = prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (
            fromIdx < 0 ||
            toIdx < 0 ||
            fromIdx >= pl.trackIds.length ||
            toIdx >= pl.trackIds.length ||
            fromIdx === toIdx
          ) {
            return pl;
          }
          const ids = [...pl.trackIds];
          const [moved] = ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, moved);
          const movedTrack = catalogTracks.find((t) => t.id === moved);
          return {
            ...pl,
            trackIds: ids,
            activityLog: [
              {
                id: `act-${Date.now()}`,
                actor: 'You',
                action: 'reordered' as const,
                trackTitle: movedTrack?.title,
                at: Date.now(),
              },
              ...(pl.activityLog || []),
            ].slice(0, 30),
          };
        });
        persistUserPlaylists(next);
        return next;
      });
    },
    [catalogTracks, persistUserPlaylists]
  );

  const createAiPlaylist = useCallback(
    (title: string, tracks: Track[]): Playlist => {
      const cleanTitle = title.trim() || 'AI Mix';
      const newPlaylist: Playlist = {
        id: `ai-pl-${Date.now()}`,
        title: cleanTitle,
        description: 'Generated by Viya AI Music Assistant',
        creator: 'Viya AI',
        artworkUrl: tracks[0]?.artworkUrl || '',
        accentColor: tracks[0]?.accentColor || '#5B4B8A',
        trackIds: tracks.map((t) => t.id),
        savesCount: '1',
        category: 'user',
      };
      if (tracks.length > 0) {
        setCatalogTracks((prev) => mergeById(prev, tracks));
      }
      setUserPlaylists((prev) => {
        const next = [newPlaylist, ...prev];
        persistUserPlaylists(next);
        return next;
      });
      setCatalogPlaylists((prev) => [prev[0], newPlaylist, ...prev.slice(1)]);
      notify(`Saved "${cleanTitle}" (${tracks.length} tracks)`);
      return newPlaylist;
    },
    [persistUserPlaylists, notify]
  );

  const clearCachedSongs = useCallback(async () => {
    await clearSongCache();
    setCachedTrackIds([]);
    notify('Song cache cleared');
  }, [notify]);

  const systemColorScheme = useColorScheme();
  const resolvedColorMode: 'dark' | 'light' =
    settings.colorMode === 'light'
      ? 'light'
      : settings.colorMode === 'dark'
        ? 'dark'
        : systemColorScheme === 'light'
          ? 'light'
          : 'dark';

  const themeColors = useMemo(
    () => getThemeColors(settings.theme || 'amoled', resolvedColorMode),
    [settings.theme, resolvedColorMode]
  );

  useEffect(() => {
    Object.assign(COLORS, themeColors);
  }, [themeColors]);

  const wrappedStats = useMemo(
    () => computeViyaWrapped(listeningHistory, catalogTracks, catalogArtists),
    [listeningHistory, catalogTracks, catalogArtists]
  );

  const smartPlaylists = useMemo(
    () =>
      buildSmartPlaylists({
        catalogTracks,
        catalogArtists,
        recentTracks: recentlyPlayedTracks,
        listeningHistory,
        likedTrackIds,
        followedArtistIds,
      }),
    [catalogTracks, catalogArtists, recentlyPlayedTracks, listeningHistory, likedTrackIds, followedArtistIds]
  );

  const upNext = useMemo(() => queue.slice(currentIndex + 1), [queue, currentIndex]);

  const getTrackById = useCallback(
    (id: string) => catalogTracks.find((t) => t.id === id),
    [catalogTracks]
  );
  const getAlbumById = useCallback(
    (id: string) => {
      const found = catalogAlbums.find((a) => a.id === id);
      if (found) return found;
      const matchingTracks = [...catalogTracks, ...queue, ...recentlyPlayedTracks].filter(
        (t) => t.albumId === id
      );
      if (matchingTracks.length === 0) return undefined;
      const derived = deriveAlbumsFromTracks(matchingTracks)[0];
      return derived ? { ...derived, trackIds: matchingTracks.map((t) => t.id) } : undefined;
    },
    [catalogAlbums, catalogTracks, queue, recentlyPlayedTracks]
  );
  const getArtistById = useCallback(
    (id: string) => catalogArtists.find((a) => a.id === id),
    [catalogArtists]
  );
  const getPlaylistById = useCallback(
    (id: string) => {
      const found = catalogPlaylists.find((p) => p.id === id);
      if (!found) return undefined;
      if (found.id === 'playlist-liked') {
        return { ...found, trackIds: likedTrackIds };
      }
      return found;
    },
    [catalogPlaylists, likedTrackIds]
  );

  const value: PlayerContextValue = {
    route,
    navigate,
    goBack,
    goForward,
    canGoBack: historyIndex > 0,
    canGoForward: historyIndex < history.length - 1,
    catalogTracks,
    catalogAlbums,
    catalogArtists,
    catalogPlaylists,
    isCatalogLoading,
    registerDiscoveryResults,
    ensurePlaylistLoaded,
    ensureAlbumLoaded,
    ensureArtistLoaded,
    currentTrack,
    isPlaying,
    positionSec,
    durationSec: activeDurationSec,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    queue,
    upNext,
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    isResolvingStream,
    isBuffering,
    isOffline,
    activeMatch,
    moreLikeSection,
    newReleasesForYou,
    finishAlbums,
    isRecommendationsLoading,
    radioSeed,
    startSongRadio,
    toggleSongRadio,
    stopRadio,
    jamSession,
    isJamModalOpen,
    setJamModalOpen,
    startAudioJam,
    joinAudioJam,
    leaveAudioJam,
    sleepEndTime,
    sleepRemainingMin,
    setSleepTimer,
    stopAfterCurrent,
    toggleStopAfterCurrent,
    skippedTrackIds,
    wrappedStats,
    smartPlaylists,
    enablePlaylistCollaboration,
    reorderPlaylistTracks,
    createAiPlaylist,
    notice,
    notify,
    menuTrack,
    setMenuTrack,
    playTrack,
    playCollection,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    playNext,
    addToQueue,
    removeFromQueue,
    removeQueueItemAt,
    reorderQueue,
    clearUpNext,
    loadMoreQueue,
    isLoadingMoreQueue,
    likedTrackIds,
    toggleLikeTrack,
    playlistPickerTrack,
    setPlaylistPickerTrack,
    createUserPlaylist,
    toggleTrackInPlaylist,
    isTrackLiked,
    savedAlbumIds,
    toggleSaveAlbum,
    followedArtistIds,
    toggleFollowArtist,
    recentlyPlayedTrackIds,
    recentlyPlayedTracks,
    clearRecentlyPlayed,
    cachedTrackIds,
    clearCachedSongs,
    isImportModalOpen,
    setImportModalOpen,
    addImportedPlaylist,
    onboardingReady,
    onboardingCompleted,
    preferredLanguages,
    completeOnboarding,
    skipOnboarding,
    reopenOnboarding,
    settings,
    updateSettings,
    themeColors,
    resolvedColorMode,
    getTrackById,
    getAlbumById,
    getArtistById,
    getPlaylistById,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
