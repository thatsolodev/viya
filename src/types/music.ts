export type RepeatMode = 'off' | 'all' | 'one';

export type LibraryFilter = 'all' | 'playlists' | 'albums' | 'artists' | 'cached';
export type LibrarySort = 'recent' | 'alphabetical' | 'creator';
export type LibraryViewMode = 'list' | 'grid';

export interface Artist {
  id: string;
  name: string;
  imageUrl: string;
  monthlyListeners: string;
  verified: boolean;
  genres: string[];
  bio: string;
  accentColor: string;
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  albumId: string;
  albumTitle: string;
  durationSec: number;
  artworkUrl: string;
  accentColor: string;
  explicit?: boolean;
  plays: string;
  releaseYear: number;
  synthRootHz: number;
  synthChord: number[];
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  releaseYear: number;
  releaseDate?: string;
  albumType?: string;
  artworkUrl: string;
  accentColor: string;
  trackIds: string[];
  genre: string;
}

export interface ArtistOverview {
  artist: Artist;
  topTracks: Track[];
  relatedArtists: Artist[];
  albums: Album[];
  bio?: string;
  listeners?: string;
}

export interface ListeningRecord {
  trackId: string;
  title: string;
  artistId: string;
  artistName: string;
  albumId: string;
  albumTitle: string;
  plays: number;
  lastPlayedAt: number;
  recentPlays: number;
}

export interface PlaylistActivityItem {
  id: string;
  actor: string;
  action: 'added' | 'removed' | 'reordered' | 'collab-enabled';
  trackTitle?: string;
  at: number;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  creator: string;
  artworkUrl: string;
  accentColor: string;
  trackIds: string[];
  savesCount: string;
  isPinned?: boolean;
  category: 'made-for-you' | 'editorial' | 'user';
  isCollaborative?: boolean;
  inviteCode?: string;
  contributors?: string[];
  activityLog?: PlaylistActivityItem[];
}

export type AppRoute =
  | { name: 'home' }
  | { name: 'search' }
  | { name: 'library' }
  | { name: 'playlist'; id: string }
  | { name: 'album'; id: string }
  | { name: 'artist'; id: string }
  | { name: 'queue' }
  | { name: 'lyrics' }
  | { name: 'recent' }
  | { name: 'settings' };

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface JamSession {
  code: string;
  role: 'host' | 'listener';
  peersCount: number;
}

export type AudioQualityOption = 'low' | 'normal' | 'medium' | 'high' | 'lossless';
export type AudioFormatOption = 'auto' | 'opus' | 'aac';
export type ThemeModeOption = 'system' | 'amoled' | 'light';
export type SpatialAudioPreset = 'music' | 'cinema' | 'concert' | 'vocal';

export interface SpatialAudioSettings {
  enabled: boolean;
  abBypass: boolean;
  preset: SpatialAudioPreset;
  width: number;    // 0..1
  height: number;   // 0..1
  roomSize: number; // 0..1
  bass: number;     // 0..1
}

export type EqualizerPreset =
  | 'flat'
  | 'bass-boost'
  | 'treble-boost'
  | 'vocal'
  | 'rock'
  | 'pop'
  | 'electronic'
  | 'custom';

export interface EqualizerSettings {
  enabled: boolean;
  preset: EqualizerPreset;
  preampDb: number; // -12..+12
  bandsDb: [number, number, number, number, number]; // 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz (-12..+12)
}

export interface AppSettings {
  audioQuality: AudioQualityOption;
  audioFormat: AudioFormatOption;
  themeMode: ThemeModeOption;
  crossfadeSeconds: number;
  gaplessPlayback: boolean;
  normalizeVolume: boolean;
  showExplicit: boolean;
  compactLibrary: boolean;
  hardwareAcceleration: boolean;
  spatialAudio: SpatialAudioSettings;
  equalizer: EqualizerSettings;
}
