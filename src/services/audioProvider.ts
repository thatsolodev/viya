import { Platform } from 'react-native';
import { AudioFormatOption, AudioQualityOption, Track } from '../types/music';
import { fetchSaavnStreamForTrack } from './saavnService';
import { searchSpotify } from './spotifyService';
import { MatchCandidate, ScoredCandidate, bestCandidate } from './trackMatcher';
import {
  ResolvedAudioCandidate,
  TrackMatchRecord,
  fetchYouTubeAudioCandidates,
  resolveTrackToYouTube,
} from './youtubeMusicService';

export interface StreamResolutionOptions {
  audioQuality: AudioQualityOption;
  audioFormat: AudioFormatOption;
}

export interface ProviderStreamResult {
  provider: 'saavn' | 'youtube';
  candidates: ResolvedAudioCandidate[];
  match: TrackMatchRecord | null;
}

export interface AudioProvider {
  readonly name: string;
  isAvailable(): boolean;
  searchTracks(query: string, limit?: number): Promise<Track[]>;
  matchTrack(track: Track, candidates: MatchCandidate[]): ScoredCandidate | null;
  resolveStream(track: Track, options: StreamResolutionOptions): Promise<ProviderStreamResult | null>;
}

function trackToMatchQuery(track: Track) {
  return {
    title: track.title,
    artists: track.artistName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    album: track.albumTitle,
    durationMs: track.durationSec * 1000,
    explicit: track.explicit,
  };
}

export const saavnAudioProvider: AudioProvider = {
  name: 'saavn',
  isAvailable() {
    return true;
  },
  async searchTracks(query: string, limit = 15): Promise<Track[]> {
    const res = await searchSpotify(query, limit);
    return res.tracks;
  },
  matchTrack(track: Track, candidates: MatchCandidate[]): ScoredCandidate | null {
    return bestCandidate(trackToMatchQuery(track), candidates);
  },
  async resolveStream(
    track: Track,
    options: StreamResolutionOptions
  ): Promise<ProviderStreamResult | null> {
    if (options.audioFormat === 'opus') return null;
    try {
      const url = await fetchSaavnStreamForTrack(track, options.audioQuality);
      if (!url) return null;
      return {
        provider: 'saavn',
        candidates: [{ url }],
        match: null,
      };
    } catch {
      return null;
    }
  },
};

export const youtubeAudioProvider: AudioProvider = {
  name: 'youtube',
  isAvailable() {
    return Platform.OS === 'android' || Platform.OS === 'ios' || Platform.OS === 'web';
  },
  async searchTracks(query: string, limit = 15): Promise<Track[]> {
    const res = await searchSpotify(query, limit);
    return res.tracks;
  },
  matchTrack(track: Track, candidates: MatchCandidate[]): ScoredCandidate | null {
    return bestCandidate(trackToMatchQuery(track), candidates);
  },
  async resolveStream(
    track: Track,
    options: StreamResolutionOptions
  ): Promise<ProviderStreamResult | null> {
    try {
      const match = await resolveTrackToYouTube(track);
      if (!match) return null;
      const candidates = await fetchYouTubeAudioCandidates(
        match.youtubeId,
        options.audioQuality,
        options.audioFormat
      );
      if (!candidates.length) return null;
      return {
        provider: 'youtube',
        candidates,
        match,
      };
    } catch {
      return null;
    }
  },
};

export async function resolveBestTrackStream(
  track: Track,
  options: StreamResolutionOptions
): Promise<ProviderStreamResult | null> {
  const providers: AudioProvider[] = [youtubeAudioProvider, saavnAudioProvider];
  for (const provider of providers) {
    if (!provider.isAvailable()) continue;
    const result = await provider.resolveStream(track, options);
    if (result && result.candidates.length > 0) {
      return result;
    }
  }
  return null;
}
