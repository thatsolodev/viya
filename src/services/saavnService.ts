import { Platform } from 'react-native';
import { AudioQualityOption, Track } from '../types/music';
import { decryptSaavnUrl } from '../utils/desEcb';
import { fetchWithTimeout, getProxyBaseUrl } from '../utils/network';
import { MatchCandidate, bestCandidate } from './trackMatcher';

const JIOSAAVN_DIRECT_API = 'https://www.jiosaavn.com/api.php';
const SAAVN_API_BASE = 'https://saavn.sumit.co/api';

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function pickSaavnQualityUrl(
  downloadUrl: Array<{ quality?: string; url?: string }> | undefined,
  quality: AudioQualityOption
): string | null {
  if (!Array.isArray(downloadUrl) || downloadUrl.length === 0) return null;
  const preferredOrder =
    quality === 'low'
      ? ['48kbps', '96kbps', '160kbps', '320kbps']
      : quality === 'normal'
        ? ['96kbps', '48kbps', '160kbps', '320kbps']
        : quality === 'medium'
          ? ['160kbps', '96kbps', '320kbps']
          : quality === 'lossless'
            ? ['320kbps']
            : ['320kbps', '160kbps', '96kbps'];

  for (const q of preferredOrder) {
    const found = downloadUrl.find((d) => d?.quality === q && d?.url);
    if (found?.url) return found.url;
  }
  if (quality === 'lossless') return null;
  return downloadUrl[downloadUrl.length - 1]?.url || null;
}

function cleanSaavnTitle(title: string): string {
  return title
    .replace(/\s*\((?:from|feat\.?|ft\.?|with|official|audio|video|remix|version).*?\)/gi, '')
    .replace(/\s*\[.*?\]/g, '')
    .trim();
}

function buildQualityUrlsFromEncrypted(encryptedUrl: string, is320Kbps: boolean): Array<{ quality: string; url: string }> {
  const baseUrl = decryptSaavnUrl(encryptedUrl).replace(/^http:\/\//i, 'https://');
  if (!baseUrl.startsWith('https://')) return [];
  const urls: Array<{ quality: string; url: string }> = [
    { quality: '96kbps', url: baseUrl },
    { quality: '160kbps', url: baseUrl.replace('_96.mp4', '_160.mp4') },
  ];
  if (is320Kbps) {
    urls.push({ quality: '320kbps', url: baseUrl.replace('_96.mp4', '_320.mp4') });
  }
  return urls;
}

async function queryDirectJioSaavn(
  query: string
): Promise<Array<MatchCandidate & { downloadUrl?: any[] }>> {
  const qs = `?__call=search.getResults&p=1&n=10&q=${encodeURIComponent(query)}&_format=json&_marker=0&api_version=4&ctx=web6dot0`;
  const url =
    Platform.OS === 'web'
      ? `${getProxyBaseUrl()}/api/saavn${qs}`
      : `${JIOSAAVN_DIRECT_API}${qs}`;
  const res = await fetchWithTimeout(
    url,
    Platform.OS === 'web'
      ? {}
      : {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36',
            Accept: 'application/json, text/plain, */*',
          },
        },
    8000
  );
  if (!res.ok) {
    console.log(`[Saavn] direct http=${res.status} q="${query}"`);
    return [];
  }
  const json = await res.json();
  const results: any[] = json?.results || [];
  console.log(`[Saavn] direct q="${query}" results=${results.length}`);
  if (!results.length) return [];

  const out: Array<MatchCandidate & { downloadUrl?: any[] }> = [];
  for (const s of results) {
    const encrypted = s?.more_info?.encrypted_media_url;
    if (!s?.id || !s?.title || typeof encrypted !== 'string' || !encrypted) continue;
    const downloadUrl = buildQualityUrlsFromEncrypted(encrypted, s?.more_info?.['320kbps'] === 'true');
    if (!downloadUrl.length) continue;

    const primaryArtists = Array.isArray(s?.more_info?.artistMap?.primary_artists)
      ? s.more_info.artistMap.primary_artists.map((a: any) => a?.name).filter(Boolean)
      : [];
    const singers = typeof s?.more_info?.singers === 'string'
      ? s.more_info.singers.split(',').map((n: string) => n.trim()).filter(Boolean)
      : [];
    const artists = primaryArtists.length > 0 ? primaryArtists : singers;

    out.push({
      id: String(s.id),
      title: decodeHtmlEntities(String(s.title)),
      artists,
      album: s?.more_info?.album ? decodeHtmlEntities(String(s.more_info.album)) : undefined,
      durationMs: Number(s?.more_info?.duration) ? Number(s.more_info.duration) * 1000 : undefined,
      kind: 'song',
      artworkUrl: typeof s?.image === 'string' ? s.image.replace('150x150', '500x500') : '',
      downloadUrl,
    });
  }
  return out;
}

async function querySaavnCandidates(
  query: string
): Promise<Array<MatchCandidate & { downloadUrl?: any[] }>> {
  try {
    const direct = await queryDirectJioSaavn(query);
    if (direct.length > 0) return direct;
  } catch {
    // Fall back to mirror below
  }

  const res = await fetchWithTimeout(
    `${SAAVN_API_BASE}/search/songs?limit=10&query=${encodeURIComponent(query)}`,
    {},
    8000
  );
  if (!res.ok) return [];
  const json = await res.json();
  const results: any[] = json?.data?.results || [];
  if (!results.length) return [];

  return results
    .filter((s) => s?.id && s?.name && Array.isArray(s?.downloadUrl) && s.downloadUrl.length > 0)
    .map((s) => {
      const artists = Array.isArray(s?.artists?.primary)
        ? s.artists.primary.map((a: any) => a?.name).filter(Boolean)
        : [];
      const imgs = Array.isArray(s?.image) ? s.image : [];
      const artworkUrl = imgs[imgs.length - 1]?.url || '';
      return {
        id: String(s.id),
        title: decodeHtmlEntities(String(s.name)),
        artists,
        album: s?.album?.name ? decodeHtmlEntities(String(s.album.name)) : undefined,
        durationMs: Number(s?.duration) ? Number(s.duration) * 1000 : undefined,
        kind: 'song' as const,
        artworkUrl,
        downloadUrl: s.downloadUrl,
      };
    });
}

/**
 * Searches JioSaavn for an official audio stream matching a Spotify track,
 * using trackMatcher to reject covers, karaoke, nightcore, and remixes.
 */
export async function fetchSaavnStreamForTrack(
  track: Track,
  quality: AudioQualityOption = 'high'
): Promise<string | null> {
  const cleanTitle = cleanSaavnTitle(track.title) || track.title;
  const primaryArtist = track.artistName.split(',')[0].trim();
  const queries = Array.from(
    new Set([`${cleanTitle} ${primaryArtist}`.trim(), cleanTitle.trim()].filter(Boolean))
  );

  const matchQuery = {
    title: track.title,
    artists: track.artistName
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean),
    album: track.albumTitle,
    durationMs: track.durationSec * 1000,
    explicit: track.explicit,
  };

  try {
    for (const q of queries) {
      const candidates = await querySaavnCandidates(q);
      if (!candidates.length) continue;

      const best = bestCandidate(matchQuery, candidates);
      if (!best || (best.confidence !== 'high' && !(best.confidence === 'low' && best.total >= 0.72))) {
        console.log(`[Saavn] skip q="${q}" count=${candidates.length} conf=${best?.confidence ?? 'none'} score=${best?.total?.toFixed(2) ?? '0'}`);
        continue;
      }

      const matched = candidates.find((c) => c.id === best.candidate.id);
      if (!matched) continue;

      const url = pickSaavnQualityUrl(matched.downloadUrl, quality);
      console.log(`[Saavn] match q="${q}" title="${matched.title}" conf=${best.confidence} score=${best.total.toFixed(2)} url=${Boolean(url)}`);
      if (url) {
        return Platform.OS === 'web'
          ? `${getProxyBaseUrl()}/api/stream?url=${encodeURIComponent(url)}`
          : url;
      }
    }
    return null;
  } catch {
    return null;
  }
}
