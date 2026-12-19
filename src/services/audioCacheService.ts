import { Platform } from 'react-native';
import { cacheTrackAudio, clearNativeAudioCache, getCachedTrackUrl } from '../../modules/viya-potoken';
import type { AudioFormatOption, AudioQualityOption, Track } from '../types/music';
import { readPersisted, writePersisted } from '../utils/storage';

const STREAM_URL_CACHE_KEY = 'viya_stream_url_cache_v1';
const STREAM_URL_TTL_MS = 2 * 60 * 60_000;
const MAX_URL_CACHE_ENTRIES = 60;

interface CachedStreamEntry {
  key: string;
  url: string;
  headers?: Record<string, string>;
  cachedAt: number;
}

const memoryStreamCache = new Map<string, CachedStreamEntry>();
let hydrated = false;

export function buildTrackCacheKey(
  track: Pick<Track, 'id'>,
  quality: AudioQualityOption,
  format: AudioFormatOption = 'auto'
): string {
  return `${track.id}:${quality}:${format}`;
}

async function ensureHydrated(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  const saved = await readPersisted<CachedStreamEntry[]>(STREAM_URL_CACHE_KEY);
  if (!Array.isArray(saved)) return;
  const now = Date.now();
  for (const item of saved) {
    if (item?.key && item?.url && now - item.cachedAt < STREAM_URL_TTL_MS) {
      memoryStreamCache.set(item.key, item);
    }
  }
}

function persistUrlCache(): void {
  const entries = Array.from(memoryStreamCache.values()).slice(-MAX_URL_CACHE_ENTRIES);
  writePersisted(STREAM_URL_CACHE_KEY, entries);
}

export async function getCachedTrackStream(
  track: Pick<Track, 'id'>,
  quality: AudioQualityOption,
  format: AudioFormatOption = 'auto'
): Promise<{ url: string; headers?: Record<string, string>; fromDisk: boolean } | null> {
  const key = buildTrackCacheKey(track, quality, format);

  if (Platform.OS === 'android') {
    const diskUrl = await getCachedTrackUrl(key);
    if (diskUrl) {
      return { url: diskUrl, fromDisk: true };
    }
  }

  await ensureHydrated();
  const entry = memoryStreamCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt >= STREAM_URL_TTL_MS) {
    memoryStreamCache.delete(key);
    return null;
  }
  return { url: entry.url, headers: entry.headers, fromDisk: false };
}

export function rememberTrackStream(
  track: Pick<Track, 'id'>,
  quality: AudioQualityOption,
  format: AudioFormatOption,
  url: string,
  headers?: Record<string, string>
): void {
  if (!url) return;
  const key = buildTrackCacheKey(track, quality, format);

  if (!url.includes('127.0.0.1') && !url.includes('/sabr')) {
    if (memoryStreamCache.size >= MAX_URL_CACHE_ENTRIES) {
      const oldest = memoryStreamCache.keys().next().value;
      if (oldest !== undefined) memoryStreamCache.delete(oldest);
    }
    memoryStreamCache.set(key, { key, url, headers, cachedAt: Date.now() });
    persistUrlCache();
  }

  if (Platform.OS === 'android' && !url.includes('/sabr') && !url.includes('.m3u8')) {
    void cacheTrackAudio(key, url, headers || {});
  }
}

export async function clearSongCache(): Promise<void> {
  memoryStreamCache.clear();
  writePersisted(STREAM_URL_CACHE_KEY, []);
  await clearNativeAudioCache();
}
