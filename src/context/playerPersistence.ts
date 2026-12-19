import type { AppSettings, Playlist, RepeatMode, Track } from '../types/music';
import { readPersisted, writePersisted } from '../utils/storage';

export const STORAGE_KEYS = {
  PLAYBACK: 'viya_playback_v1',
  SETTINGS: 'viya_settings_v1',
  LIKED_TRACKS: 'viya_liked_tracks_v1',
  SAVED_ALBUMS: 'viya_saved_albums_v1',
  FOLLOWED_ARTISTS: 'viya_followed_artists_v1',
  RECENT_IDS: 'viya_recent_ids_v1',
  RECENT_TRACKS: 'viya_recent_tracks_v1',
  USER_PLAYLISTS: 'viya_user_playlists_v1',
  LISTENING_HISTORY: 'viya_listening_history_v1',
  PREFERRED_LANGUAGES: 'viya_preferred_languages_v1',
  ONBOARDING_DONE: 'viya_onboarding_done_v1',
} as const;

export interface PersistedPlaybackState {
  queue?: Track[];
  currentIndex?: number;
  positionSec?: number;
  shuffle?: boolean;
  repeatMode?: RepeatMode;
  volume?: number;
}

export function savePlaybackState(state: {
  queue: Track[];
  currentIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
}): void {
  const safeIndex = Math.max(0, Math.min(state.currentIndex, Math.max(0, state.queue.length - 1)));
  const start = Math.max(0, safeIndex - 10);
  const slicedQueue = state.queue.slice(start, start + 40);
  const relativeIndex = Math.max(0, Math.min(safeIndex - start, Math.max(0, slicedQueue.length - 1)));
  writePersisted(STORAGE_KEYS.PLAYBACK, {
    queue: slicedQueue,
    currentIndex: relativeIndex,
    positionSec: Math.max(0, Math.floor(state.positionSec)),
    shuffle: state.shuffle,
    repeatMode: state.repeatMode,
    volume: state.volume,
  });
}

export async function loadPlaybackState(): Promise<PersistedPlaybackState | null> {
  return readPersisted<PersistedPlaybackState>(STORAGE_KEYS.PLAYBACK);
}

export function saveSettingsState(settings: AppSettings): void {
  writePersisted(STORAGE_KEYS.SETTINGS, settings);
}

export function saveUserPlaylists(playlists: Playlist[]): void {
  writePersisted(STORAGE_KEYS.USER_PLAYLISTS, playlists);
}
