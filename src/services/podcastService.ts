import type { Track } from '../types/music';
import { fetchWithTimeout } from '../utils/network';

export interface PodcastSearchResult {
  episodes: Track[];
  shows: {
    id: string;
    title: string;
    author: string;
    artworkUrl: string;
    feedUrl?: string;
  }[];
}

const podcastStreamUrlMap = new Map<string, string>();

export function getPodcastEpisodeStreamUrl(trackId: string): string | null {
  return podcastStreamUrlMap.get(trackId) ?? null;
}

/**
 * Searches podcast shows and playable episodes via the public iTunes Search API
 * and maps episodes into Viya's standard Track format so they play in the main queue.
 */
export async function searchPodcasts(query: string, limit = 8): Promise<PodcastSearchResult> {
  const clean = query.trim();
  if (!clean) return { episodes: [], shows: [] };

  try {
    const [epRes, showRes] = await Promise.all([
      fetchWithTimeout(
        `https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=${limit}&term=${encodeURIComponent(clean)}`,
        {},
        7_000
      ).catch(() => null),
      fetchWithTimeout(
        `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=6&term=${encodeURIComponent(clean)}`,
        {},
        7_000
      ).catch(() => null),
    ]);

    const episodes: Track[] = [];
    if (epRes && epRes.ok) {
      const epJson = await epRes.json();
      const raw = Array.isArray(epJson?.results) ? epJson.results : [];
      for (const item of raw) {
        const epUrl = typeof item?.episodeUrl === 'string' ? item.episodeUrl : '';
        const epId = item?.trackId ? `pod-ep-${item.trackId}` : '';
        if (!epId || !epUrl || !item?.trackName) continue;
        podcastStreamUrlMap.set(epId, epUrl);
        const durationSec = Number.isFinite(item.trackTimeMillis)
          ? Math.max(30, Math.round(Number(item.trackTimeMillis) / 1000))
          : 1800;
        episodes.push({
          id: epId,
          title: String(item.trackName),
          artistId: `pod-show-${item.collectionId || 'unknown'}`,
          artistName: String(item.collectionName || item.artistName || 'Podcast'),
          albumId: `pod-show-${item.collectionId || 'unknown'}`,
          albumTitle: String(item.collectionName || 'Podcast'),
          durationSec,
          artworkUrl: String(item.artworkUrl600 || item.artworkUrl160 || ''),
          accentColor: '#1DB954',
          releaseYear: new Date(item.releaseDate || Date.now()).getFullYear() || 2025,
          synthRootHz: 220,
          synthChord: [220, 277.18, 329.63],
          plays: 'Podcast',
        });
      }
    }

    const shows: PodcastSearchResult['shows'] = [];
    if (showRes && showRes.ok) {
      const showJson = await showRes.json();
      const raw = Array.isArray(showJson?.results) ? showJson.results : [];
      for (const item of raw) {
        if (!item?.collectionId || !item?.collectionName) continue;
        shows.push({
          id: `pod-show-${item.collectionId}`,
          title: String(item.collectionName),
          author: String(item.artistName || 'Podcast'),
          artworkUrl: String(item.artworkUrl600 || item.artworkUrl100 || ''),
          feedUrl: typeof item.feedUrl === 'string' ? item.feedUrl : undefined,
        });
      }
    }

    return { episodes, shows };
  } catch {
    return { episodes: [], shows: [] };
  }
}
