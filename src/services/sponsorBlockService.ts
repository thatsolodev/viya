import { BoundedMap, fetchWithTimeout } from '../utils/network';

export interface SkipSegment {
  startSec: number;
  endSec: number;
  category: string;
  uuid: string;
}

const segmentCache = new BoundedMap<string, SkipSegment[]>(150);

/**
 * Fetches SponsorBlock non-music / sponsor segments for a YouTube video ID.
 * Uses the public SponsorBlock API without requiring an API key.
 */
export async function fetchSponsorBlockSegments(youtubeId: string): Promise<SkipSegment[]> {
  const cleanId = youtubeId.trim();
  if (!cleanId) return [];
  if (segmentCache.has(cleanId)) {
    return segmentCache.get(cleanId) ?? [];
  }

  try {
    const categories = encodeURIComponent(
      JSON.stringify(['music_offtopic', 'sponsor', 'selfpromo', 'interaction'])
    );
    const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(cleanId)}&categories=${categories}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 4_500);
    if (!res.ok) {
      segmentCache.set(cleanId, []);
      return [];
    }
    const raw = await res.json();
    const list: SkipSegment[] = Array.isArray(raw)
      ? raw
          .filter(
            (item) =>
              Array.isArray(item?.segment) &&
              item.segment.length === 2 &&
              Number.isFinite(item.segment[0]) &&
              Number.isFinite(item.segment[1]) &&
              item.segment[1] > item.segment[0] + 0.5
          )
          .map((item) => ({
            startSec: Number(item.segment[0]),
            endSec: Number(item.segment[1]),
            category: String(item.category || 'music_offtopic'),
            uuid: String(item.UUID || `${item.segment[0]}-${item.segment[1]}`),
          }))
      : [];
    segmentCache.set(cleanId, list);
    return list;
  } catch {
    segmentCache.set(cleanId, []);
    return [];
  }
}
