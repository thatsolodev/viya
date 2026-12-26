import { Platform } from 'react-native';
import type { Track } from '../types/music';
import { fetchWithTimeout } from '../utils/network';
import { bestCandidate, MatchCandidate } from './trackMatcher';

const MONOCHROME_BASE = 'https://tracks.monochrome.st';
const missCache = new Map<string, number>();
const MISS_TTL_MS = 10 * 60_000;

interface MonochromeSearchTrack {
  id?: string;
  trackId?: string;
  title?: string;
  artistNames?: string[];
  albumTitle?: string;
  releaseTitle?: string;
  duration?: number;
  playable?: boolean;
}

export async function fetchMonochromeFlacStream(track: Track): Promise<string | null> {
  // Monochrome is direct FLAC HTTP stream; on Web CORS may block, so prefer on native Android/iOS
  if (Platform.OS === 'web') return null;

  const key = `${track.id}`;
  const missedAt = missCache.get(key);
  if (missedAt && Date.now() - missedAt < MISS_TTL_MS) {
    return null;
  }

  try {
    const primaryArtist = track.artistName.split(',')[0].trim();
    const q = `${primaryArtist} ${track.title}`.trim();
    const res = await fetchWithTimeout(
      `${MONOCHROME_BASE}/search/tracks?q=${encodeURIComponent(q)}&limit=8`,
      { headers: { Accept: 'application/json' } },
      8_000
    );
    if (!res.ok) return null;

    const data = (await res.json()) as { tracks?: MonochromeSearchTrack[] };
    const rawTracks = Array.isArray(data?.tracks) ? data.tracks : [];
    const candidates: MatchCandidate[] = [];
    const idByCandidate = new Map<string, string>();

    for (const item of rawTracks) {
      if (item.playable === false) continue;
      const trackId = item.trackId || item.id;
      if (!trackId || !item.title) continue;
      const durationMs =
        typeof item.duration === 'number'
          ? item.duration > 10_000
            ? Math.round(item.duration)
            : Math.round(item.duration * 1000)
          : undefined;
      candidates.push({
        id: trackId,
        title: item.title,
        artists: Array.isArray(item.artistNames) ? item.artistNames : [],
        album: item.albumTitle || item.releaseTitle,
        durationMs,
        kind: 'song',
      });
      idByCandidate.set(trackId, trackId);
    }

    if (candidates.length === 0) {
      missCache.set(key, Date.now());
      return null;
    }

    const best = bestCandidate(
      {
        title: track.title,
        artists: track.artistName.split(',').map((s) => s.trim()).filter(Boolean),
        album: track.albumTitle,
        durationMs: track.durationSec * 1000,
        explicit: track.explicit,
      },
      candidates
    );
    if (!best || best.confidence === 'none') {
      missCache.set(key, Date.now());
      return null;
    }

    const matchedId = idByCandidate.get(best.candidate.id);
    if (!matchedId) return null;

    const streamUrl = `${MONOCHROME_BASE}/track/${encodeURIComponent(matchedId)}`;
    const headRes = await fetchWithTimeout(
      streamUrl,
      { method: 'HEAD', headers: { Range: 'bytes=0-63' } },
      6_000
    ).catch(() => null);
    if (!headRes || (!headRes.ok && headRes.status !== 206)) {
      return null;
    }
    return streamUrl;
  } catch {
    return null;
  }
}
