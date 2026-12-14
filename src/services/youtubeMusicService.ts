import { Platform } from 'react-native';
import {
  extractNewPipeStreams,
  mintPoToken,
  MintedPoToken,
  registerSabrProxy,
  registerStreamProxy,
} from '../../modules/viya-potoken';
import { AudioFormatOption, AudioQualityOption, Track } from '../types/music';
import { BoundedMap, fetchWithTimeout, getInnerTubeBase, getProxyBaseUrl } from '../utils/network';
import {
  CandidateKind,
  MatchCandidate,
  MatchConfidence,
  MatchQuery,
  ScoredCandidate,
  bestCandidate,
  rankCandidates,
} from './trackMatcher';

const FILTER_SONG = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D';

const WEB_YT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';
const IOS_YT_USER_AGENT =
  'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)';
const VR_YT_USER_AGENT =
  'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
const ANDROID_YT_USER_AGENT =
  'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
const VISIONOS_YT_USER_AGENT =
  'com.google.ios.youtube/0.1 (RealityDevice14,1; U; CPU OS 1_3 like Mac OS X; en_US)';

function ytNativeHeaders(userAgent: string, origin = 'https://music.youtube.com'): Record<string, string> {
  if (Platform.OS === 'web') return {};
  return {
    Origin: origin,
    Referer: `${origin}/`,
    'User-Agent': userAgent,
  };
}

const WEB_REMIX_CLIENT = {
  clientName: 'WEB_REMIX',
  clientVersion: '1.20260401.03.00',
  hl: 'en',
  gl: 'US',
};

const WEB_CLIENT = {
  clientName: 'WEB',
  clientVersion: '2.20260401.01.00',
  hl: 'en',
  gl: 'US',
};

const ANDROID_CLIENT = {
  clientName: 'ANDROID',
  clientVersion: '20.10.38',
  androidSdkVersion: 34,
  hl: 'en',
  gl: 'US',
};

const MWEB_CLIENT = {
  clientName: 'MWEB',
  clientVersion: '2.20260401.01.00',
  hl: 'en',
  gl: 'US',
};

const VISIONOS_0_1_CLIENT = {
  clientName: 'IOS',
  clientVersion: '0.1',
  deviceMake: 'Apple',
  deviceModel: 'RealityDevice14,1',
  osName: 'visionOS',
  osVersion: '1.3.21O771',
  hl: 'en',
  gl: 'US',
};

const IOS_CLIENT = {
  clientName: 'IOS',
  clientVersion: '20.10.4',
  deviceMake: 'Apple',
  deviceModel: 'iPhone16,2',
  osName: 'iPhone',
  osVersion: '18.3.2.22D82',
  hl: 'en',
  gl: 'US',
};

const ANDROID_VR_CLIENT = {
  clientName: 'ANDROID_VR',
  clientVersion: '1.61.48',
  deviceMake: 'Oculus',
  deviceModel: 'Quest 3',
  osName: 'Android',
  osVersion: '12L',
  androidSdkVersion: 32,
  hl: 'en',
  gl: 'US',
};

function proxifyStreamUrl(url: string): string {
  if (!url) return '';
  if (Platform.OS === 'web') {
    return `${getProxyBaseUrl()}/api/stream?url=${encodeURIComponent(url)}`;
  }
  return url;
}

function parseDurationTextMs(text: string): number | undefined {
  const trimmed = (text || '').trim();
  if (!/^\d{1,2}(?:[:.,]\d{2}){1,2}$/.test(trimmed)) return undefined;
  const parts = trimmed.split(/[:.,]/).map(Number);
  if (parts.some((v) => !Number.isFinite(v))) return undefined;
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return undefined;
}

function isMetadataText(text: string): boolean {
  const value = (text || '').trim();
  const lower = value.toLowerCase().replace(/\u00a0/g, ' ');
  if (!value) return true;
  if (parseDurationTextMs(value) !== undefined) return true;
  if (/^(?:19|20)\d{2}$/.test(value)) return true;
  if (['song', 'video', 'single', 'album', 'episode', 'playlist', 'podcast'].includes(lower)) {
    return true;
  }
  if (lower.includes('monthly audience')) return true;
  if (/^\d[\d.,]*[kmb]?\s*(?:views?|plays?|likes?|subscribers?)$/.test(lower)) return true;
  return false;
}

function extractShelfItems(payload: any): any[] {
  const out: any[] = [];
  const tabs = payload?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  for (const tab of tabs) {
    const sections = tab?.tabRenderer?.content?.sectionListRenderer?.contents || [];
    for (const section of sections) {
      const shelf = section?.musicShelfRenderer;
      if (shelf?.contents) {
        out.push(...shelf.contents);
      }
    }
  }
  return out;
}

function parseRendererToCandidate(item: any, defaultKind: CandidateKind): MatchCandidate | null {
  const renderer = item?.musicResponsiveListItemRenderer;
  if (!renderer) return null;

  const videoId =
    renderer?.playlistItemData?.videoId ||
    renderer?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
      ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    renderer?.navigationEndpoint?.watchEndpoint?.videoId;
  if (!videoId) return null;

  const flexCols = renderer?.flexColumns || [];
  const titleRuns =
    flexCols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const title = titleRuns.map((r: any) => r?.text || '').join('').trim();
  if (!title) return null;

  const subRuns =
    flexCols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const artists: string[] = [];
  let durationMs: number | undefined;
  let album: string | undefined;
  let kind: CandidateKind = defaultKind;

  for (const run of subRuns) {
    const txt = (run?.text || '').trim();
    if (!txt || txt === '•' || txt === '·' || txt === '&' || txt === ',') continue;
    const lower = txt.toLowerCase();
    if (lower === 'video') {
      kind = 'video';
      continue;
    }
    if (lower === 'song') {
      kind = 'song';
      continue;
    }
    const dur = parseDurationTextMs(txt);
    if (dur !== undefined) {
      durationMs = dur;
      continue;
    }
    const browseId = run?.navigationEndpoint?.browseEndpoint?.browseId || '';
    if (browseId.startsWith('MPREb_')) {
      album = txt;
      continue;
    }
    if (!isMetadataText(txt)) {
      artists.push(txt);
    }
  }

  const thumbs =
    renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const artworkUrl = thumbs[thumbs.length - 1]?.url;

  return {
    id: videoId,
    title,
    artists: artists.length ? artists : ['Unknown artist'],
    album,
    durationMs,
    kind,
    artworkUrl,
  };
}

let cachedVisitorData: string | null = null;
let cachedSts: number | null = null;

async function ensureSignatureTimestamp(): Promise<number> {
  if (cachedSts) return cachedSts;
  try {
    const iframeRes = await fetchWithTimeout('https://www.youtube.com/iframe_api', {}, 6000);
    if (iframeRes.ok) {
      const iframeText = await iframeRes.text();
      const playerId = iframeText.match(/https:\\\/\\\/www\.youtube\.com\\\/s\\\/player\\\/([a-zA-Z0-9_-]+)\\\//)?.[1];
      if (playerId) {
        const jsRes = await fetchWithTimeout(
          `https://www.youtube.com/s/player/${playerId}/player_ias.vflset/en_US/base.js`,
          {},
          8000
        );
        if (jsRes.ok) {
          const js = await jsRes.text();
          const sts = Number(js.match(/signatureTimestamp:(\d+)/)?.[1]);
          if (Number.isFinite(sts) && sts > 0) {
            cachedSts = sts;
            return sts;
          }
        }
      }
    }
  } catch {
    // Fallback below
  }
  return 20795;
}

async function ensureVisitorData(): Promise<string> {
  if (cachedVisitorData) return cachedVisitorData;
  try {
    const res = await fetchWithTimeout(`${getInnerTubeBase()}/visitor_id?prettyPrint=false`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...ytNativeHeaders(WEB_YT_USER_AGENT),
      },
      body: JSON.stringify({
        context: { client: WEB_REMIX_CLIENT },
      }),
    });
    if (res.ok) {
      const json = await res.json();
      const vd = json?.responseContext?.visitorData;
      if (typeof vd === 'string' && vd.length > 0) {
        cachedVisitorData = vd;
        return vd;
      }
    }
  } catch {
    // Fallback below
  }
  return '';
}

function appendPoTokenToUrl(url: string, streamingPoToken: string): string {
  if (!streamingPoToken || /[?&]pot=/.test(url)) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}pot=${encodeURIComponent(streamingPoToken)}`;
}

export async function searchYouTubeMusic(
  query: string,
  songsOnly: boolean
): Promise<MatchCandidate[]> {
  const res = await fetchWithTimeout(`${getInnerTubeBase()}/search?prettyPrint=false`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...ytNativeHeaders(WEB_YT_USER_AGENT),
    },
    body: JSON.stringify({
      context: { client: WEB_REMIX_CLIENT },
      query,
      ...(songsOnly ? { params: FILTER_SONG } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`InnerTube search failed (${res.status})`);
  }
  const json = await res.json();
  const vd = json?.responseContext?.visitorData;
  if (typeof vd === 'string' && vd.length > 0) {
    cachedVisitorData = vd;
  }
  const items = extractShelfItems(json);
  const out: MatchCandidate[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const parsed = parseRendererToCandidate(item, songsOnly ? 'song' : 'video');
    if (parsed && !seen.has(parsed.id)) {
      seen.add(parsed.id);
      out.push(parsed);
    }
  }
  return out;
}

export interface TrackMatchRecord {
  spotifyId: string;
  youtubeId: string;
  youtubeTitle: string;
  youtubeArtist: string;
  confidence: MatchConfidence;
  isManualOverride: boolean;
}

const matchCache = new BoundedMap<string, TrackMatchRecord>(250);
const inFlightResolutions = new Map<string, Promise<TrackMatchRecord | null>>();

// Concurrency semaphore (max 3 concurrent YouTube searches, matching SpotifyTrackResolver.kt)
let activeSearches = 0;
const searchWaiters: Array<() => void> = [];

async function withSearchPermit<T>(fn: () => Promise<T>): Promise<T> {
  if (activeSearches >= 3) {
    await new Promise<void>((resolve) => searchWaiters.push(resolve));
  }
  activeSearches += 1;
  try {
    return await fn();
  } finally {
    activeSearches -= 1;
    const next = searchWaiters.shift();
    if (next) next();
  }
}

function trackToQuery(track: Track): MatchQuery {
  return {
    title: track.title,
    artists: track.artistName.split(',').map((s) => s.trim()).filter(Boolean),
    album: track.albumTitle,
    durationMs: track.durationSec * 1000,
    explicit: track.explicit,
  };
}

export function getCachedMatch(spotifyId: string): TrackMatchRecord | undefined {
  return matchCache.get(spotifyId);
}

export function chooseYouTubeVersion(
  spotifyId: string,
  candidate: MatchCandidate
): TrackMatchRecord {
  const record: TrackMatchRecord = {
    spotifyId,
    youtubeId: candidate.id,
    youtubeTitle: candidate.title,
    youtubeArtist: candidate.artists.join(', '),
    confidence: 'high',
    isManualOverride: true,
  };
  matchCache.set(spotifyId, record);
  return record;
}

export function clearManualYouTubeVersion(spotifyId: string): void {
  const existing = matchCache.get(spotifyId);
  if (existing?.isManualOverride) {
    matchCache.delete(spotifyId);
  }
}

export async function getYouTubeCandidates(track: Track): Promise<ScoredCandidate[]> {
  const q = trackToQuery(track);
  const searchStr = `${track.title} ${track.artistName}`.trim();
  const [songResults, generalResults] = await Promise.all([
    withSearchPermit(() => searchYouTubeMusic(searchStr, true)).catch(() => []),
    withSearchPermit(() => searchYouTubeMusic(searchStr, false)).catch(() => []),
  ]);

  const combined = new Map<string, MatchCandidate>();
  for (const c of [...songResults, ...generalResults]) {
    if (!combined.has(c.id)) combined.set(c.id, c);
  }
  return rankCandidates(q, Array.from(combined.values())).slice(0, 15);
}

export async function resolveTrackToYouTube(track: Track): Promise<TrackMatchRecord | null> {
  const cached = matchCache.get(track.id);
  if (cached) return cached;

  const existingFlight = inFlightResolutions.get(track.id);
  if (existingFlight) return existingFlight;

  const work = (async (): Promise<TrackMatchRecord | null> => {
    const query = trackToQuery(track);
    const searchStr = `${track.title} ${track.artistName}`.trim();

    // Step 1: Songs-only search (matches Meld's SearchPlan)
    const songCandidates = await withSearchPermit(() =>
      searchYouTubeMusic(searchStr, true)
    ).catch(() => []);
    let best = bestCandidate(query, songCandidates);

    // Step 2: General search fallback if no high/low match found in Songs
    if (!best) {
      const generalCandidates = await withSearchPermit(() =>
        searchYouTubeMusic(searchStr, false)
      ).catch(() => []);
      const all = [...songCandidates, ...generalCandidates];
      best = bestCandidate(query, all);
      // Fallback: if strict threshold rejected all, still play the top-ranked candidate as low confidence
      if (!best && all.length > 0) {
        const ranked = rankCandidates(query, all);
        if (ranked[0]) {
          best = { ...ranked[0], confidence: 'low' };
        }
      }
    }

    if (!best) return null;

    const record: TrackMatchRecord = {
      spotifyId: track.id,
      youtubeId: best.candidate.id,
      youtubeTitle: best.candidate.title,
      youtubeArtist: best.candidate.artists.join(', '),
      confidence: best.confidence,
      isManualOverride: false,
    };
    matchCache.set(track.id, record);
    return record;
  })().finally(() => {
    inFlightResolutions.delete(track.id);
  });

  inFlightResolutions.set(track.id, work);
  return work;
}

const streamCache = new BoundedMap<string, { url: string; expiresAt: number }>(150);

function getTargetBitrateBps(quality: AudioQualityOption): number {
  switch (quality) {
    case 'low':
      return 48_000;
    case 'normal':
      return 96_000;
    case 'medium':
      return 128_000;
    case 'high':
      return 256_000;
    case 'lossless':
      return Number.MAX_SAFE_INTEGER;
  }
}

function matchesAudioFormat(mimeType: string, format: AudioFormatOption): boolean {
  if (format === 'auto') return true;
  const lower = mimeType.toLowerCase();
  if (format === 'opus') return lower.includes('opus') || lower.includes('webm');
  return lower.includes('mp4') || lower.includes('aac') || lower.includes('m4a');
}

function inferItagBitrateBps(itag?: number): number {
  switch (itag) {
    case 774:
    case 141:
      return 256_000;
    case 251:
      return 160_000;
    case 140:
      return 128_000;
    case 250:
      return 70_000;
    case 249:
      return 50_000;
    case 139:
      return 48_000;
    default:
      return 0;
  }
}

function normalizeBitrateBps(rawBitrate?: number, itag?: number): number {
  const n = Number(rawBitrate) || 0;
  if (n > 0) {
    return n < 1000 ? n * 1000 : n;
  }
  return inferItagBitrateBps(itag);
}

function rankFormatsByQuality<T extends { bitrate?: number; mimeType?: string; itag?: number; isHls?: boolean }>(
  items: T[],
  quality: AudioQualityOption,
  audioFormat: AudioFormatOption
): T[] {
  const target = getTargetBitrateBps(quality);
  return [...items].sort((a, b) => {
    const aHls = a.isHls ? 1 : 0;
    const bHls = b.isHls ? 1 : 0;
    if (aHls !== bHls) return aHls - bHls;

    const aFmt = matchesAudioFormat(String(a.mimeType || ''), audioFormat) ? 1 : 0;
    const bFmt = matchesAudioFormat(String(b.mimeType || ''), audioFormat) ? 1 : 0;
    if (aFmt !== bFmt) return bFmt - aFmt;

    const aBitrate = normalizeBitrateBps(a.bitrate, a.itag);
    const bBitrate = normalizeBitrateBps(b.bitrate, b.itag);
    if (quality === 'lossless') return bBitrate - aBitrate;

    // Prefer streams at or below target bitrate (highest first), then closest above target
    const aWithin = aBitrate > 0 && aBitrate <= target ? 1 : 0;
    const bWithin = bBitrate > 0 && bBitrate <= target ? 1 : 0;
    if (aWithin !== bWithin) return bWithin - aWithin;
    if (aWithin && bWithin) return bBitrate - aBitrate;
    return Math.abs(aBitrate - target) - Math.abs(bBitrate - target);
  });
}

function pickBestAudioFormat(
  streamingData: any,
  quality: AudioQualityOption = 'high',
  audioFormat: AudioFormatOption = 'auto'
): string | null {
  const formats = [
    ...(streamingData?.adaptiveFormats || []),
    ...(streamingData?.formats || []),
  ];
  const audioOnly = rankFormatsByQuality(
    formats.filter((f: any) => f?.url && String(f?.mimeType || '').startsWith('audio/')),
    quality,
    audioFormat
  );

  if (audioOnly[0]?.url) return audioOnly[0].url;
  const anyPlayable = formats.find((f: any) => Boolean(f?.url));
  return anyPlayable?.url || null;
}

export interface ResolvedAudioCandidate {
  url: string;
  headers?: Record<string, string>;
}

const streamCandidatesCache = new BoundedMap<
  string,
  { candidates: ResolvedAudioCandidate[]; expiresAt: number }
>(150);

function pickSabrAudioFormat(streamingData: any): {
  itag: number;
  lastModified: number;
  xtags: string;
  mimeType: string;
} | null {
  const formats: any[] = Array.isArray(streamingData?.adaptiveFormats) ? streamingData.adaptiveFormats : [];
  const audio = formats.filter((f) => typeof f?.mimeType === 'string' && f.mimeType.startsWith('audio/'));
  if (!audio.length) return null;
  const preferredItags = [140, 141, 139, 251, 250, 249];
  let chosen = null;
  for (const itag of preferredItags) {
    chosen = audio.find((f) => Number(f?.itag) === itag);
    if (chosen) break;
  }
  if (!chosen) chosen = audio[0];
  if (!chosen?.itag) return null;
  return {
    itag: Number(chosen.itag),
    lastModified: Number(chosen.lastModified || 0),
    xtags: typeof chosen.xtags === 'string' ? chosen.xtags : '',
    mimeType: String(chosen.mimeType).split(';')[0].trim(),
  };
}

async function toPlaybackCandidates(
  candidates: ResolvedAudioCandidate[]
): Promise<ResolvedAudioCandidate[]> {
  if (Platform.OS !== 'android') {
    return candidates.map((c) => ({
      url: proxifyStreamUrl(c.url),
      headers: c.headers,
    }));
  }
  return Promise.all(
    candidates.map(async (c) => {
      const isHlsOrLocalOrDirect =
        c.url.includes('.m3u8') ||
        c.url.includes('/hls_playlist/') ||
        c.url.startsWith('http://127.0.0.1:') ||
        c.headers?.['X-Viya-Direct'] === '1';
      if (isHlsOrLocalOrDirect) {
        const cleanHeaders = c.headers ? { ...c.headers } : undefined;
        if (cleanHeaders) delete cleanHeaders['X-Viya-Direct'];
        return { url: c.url, headers: cleanHeaders };
      }
      const proxiedUrl = await registerStreamProxy(c.url, c.headers);
      return { url: proxiedUrl, headers: c.headers };
    })
  );
}

export async function fetchYouTubeAudioCandidates(
  videoId: string,
  quality: AudioQualityOption = 'high',
  audioFormat: AudioFormatOption = 'auto'
): Promise<ResolvedAudioCandidate[]> {
  const cacheKey = `${videoId}:${quality}:${audioFormat}`;
  const cached = streamCandidatesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return toPlaybackCandidates(cached.candidates);
  }

  const candidates: ResolvedAudioCandidate[] = [];
  const seen = new Set<string>();

  if (Platform.OS === 'android') {
    const newPipeStreams = rankFormatsByQuality(
      await extractNewPipeStreams(videoId),
      quality,
      audioFormat
    );
    console.log(`[YTPlayer] newPipe vid=${videoId} count=${newPipeStreams.length}`);
    for (const s of newPipeStreams) {
      if (s?.url && !seen.has(s.url)) {
        seen.add(s.url);
        candidates.push({
          url: s.url,
          headers: {
            'User-Agent': WEB_YT_USER_AGENT,
            'X-Viya-Direct': '1',
          },
        });
      }
    }
    if (candidates.length > 0) {
      streamCandidatesCache.set(cacheKey, {
        candidates,
        expiresAt: Date.now() + 1000 * 60 * 30,
      });
      return toPlaybackCandidates(candidates);
    }
  }

  let mintedPoToken: MintedPoToken | null = null;
  if (Platform.OS === 'android') {
    try {
      const visitorData = await ensureVisitorData();
      mintedPoToken = await mintPoToken(videoId, visitorData);
      if (mintedPoToken?.visitorData) {
        cachedVisitorData = mintedPoToken.visitorData;
      }
    } catch {
      mintedPoToken = null;
    }
  }

  // Native ANDROID client returns direct non-ciphered audio URLs (`c=ANDROID`);
  // Web BotGuard poTokens belong only to Web clients (MWEB / WEB_REMIX).
  const clients =
    Platform.OS === 'web'
      ? [IOS_CLIENT, ANDROID_VR_CLIENT]
      : mintedPoToken
        ? [WEB_CLIENT, MWEB_CLIENT, WEB_REMIX_CLIENT, ANDROID_CLIENT, ANDROID_VR_CLIENT, VISIONOS_0_1_CLIENT, IOS_CLIENT]
        : [ANDROID_CLIENT, ANDROID_VR_CLIENT, VISIONOS_0_1_CLIENT, IOS_CLIENT];

  const sts = mintedPoToken ? await ensureSignatureTimestamp() : 20795;

  if (Platform.OS === 'android') {
    console.log(
      `[YTPlayer] vid=${videoId} poToken=${mintedPoToken ? 'ok' : 'null'} sts=${sts}`
    );
  }

  let addedSabr = false;
  for (const client of clients) {
    try {
      const isWebClient =
        client.clientName === 'WEB' || client.clientName === 'MWEB' || client.clientName === 'WEB_REMIX';
      const usePoToken = isWebClient && Boolean(mintedPoToken);
      const origin =
        client.clientName === 'WEB_REMIX'
          ? 'https://music.youtube.com'
          : client.clientName === 'MWEB'
            ? 'https://m.youtube.com'
            : 'https://www.youtube.com';
      const ua = isWebClient
        ? mintedPoToken?.userAgent || WEB_YT_USER_AGENT
        : client.clientName === 'ANDROID'
          ? ANDROID_YT_USER_AGENT
          : client.clientName === 'IOS'
            ? client.clientVersion === '0.1'
              ? VISIONOS_YT_USER_AGENT
              : IOS_YT_USER_AGENT
            : VR_YT_USER_AGENT;
      const visitorHeader = usePoToken ? mintedPoToken?.visitorData || cachedVisitorData : cachedVisitorData;
      const res = await fetchWithTimeout(`${getInnerTubeBase()}/player?prettyPrint=false`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...ytNativeHeaders(ua, isWebClient ? origin : 'https://music.youtube.com'),
          ...(visitorHeader ? { 'X-Goog-Visitor-Id': visitorHeader } : {}),
        },
        body: JSON.stringify({
          context: {
            client: {
              ...client,
              ...(visitorHeader ? { visitorData: visitorHeader } : {}),
            },
          },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
          ...(isWebClient
            ? {
                playbackContext: {
                  contentPlaybackContext: {
                    signatureTimestamp: sts,
                  },
                },
              }
            : {}),
          ...(usePoToken && mintedPoToken?.playerRequestToken
            ? {
                serviceIntegrityDimensions: {
                  poToken: mintedPoToken.playerRequestToken,
                },
              }
            : {}),
        }),
      });
      if (!res.ok) {
        if (Platform.OS === 'android') {
          console.log(`[YTPlayer] client=${client.clientName} http=${res.status}`);
        }
        continue;
      }
      const json = await res.json();
      const rawUrl = pickBestAudioFormat(json?.streamingData, quality, audioFormat);
      const sabrUrl: string | undefined = json?.streamingData?.serverAbrStreamingUrl;
      const ucfgB64: string | undefined =
        json?.playerConfig?.mediaCommonConfig?.mediaUstreamerRequestConfig?.videoPlaybackUstreamerConfig;
      if (Platform.OS === 'android') {
        const hasCipher = Array.isArray(json?.streamingData?.adaptiveFormats)
          ? json.streamingData.adaptiveFormats.some((f: any) => Boolean(f?.signatureCipher || f?.cipher))
          : false;
        console.log(
          `[YTPlayer] client=${client.clientName} status=${json?.playabilityStatus?.status ?? 'none'} reason="${json?.playabilityStatus?.reason ?? ''}" url=${Boolean(rawUrl)} sabr=${Boolean(sabrUrl)} cipher=${hasCipher} hls=${Boolean(json?.streamingData?.hlsManifestUrl)}`
        );
      }
      if (
        Platform.OS === 'android' &&
        !addedSabr &&
        usePoToken &&
        mintedPoToken?.streamingDataToken &&
        sabrUrl &&
        ucfgB64
      ) {
        const sabrFmt = pickSabrAudioFormat(json?.streamingData);
        if (sabrFmt) {
          const sabrProxyUrl = await registerSabrProxy({
            sabrUrl,
            ustreamerConfigB64: ucfgB64,
            poToken: mintedPoToken.streamingDataToken,
            itag: sabrFmt.itag,
            lastModified: sabrFmt.lastModified,
            xtags: sabrFmt.xtags,
            mimeType: sabrFmt.mimeType,
            userAgent: ua,
          });
          if (sabrProxyUrl) {
            addedSabr = true;
            candidates.push({ url: sabrProxyUrl, headers: { 'User-Agent': ua } });
            console.log(`[YTPlayer] registered SABR itag=${sabrFmt.itag} client=${client.clientName}`);
          }
        }
      }
      if (rawUrl) {
        const finalUrl =
          usePoToken && mintedPoToken?.streamingDataToken
            ? appendPoTokenToUrl(rawUrl, mintedPoToken.streamingDataToken)
            : rawUrl;
        if (!seen.has(finalUrl)) {
          seen.add(finalUrl);
          candidates.push({ url: finalUrl, headers: { 'User-Agent': ua } });
        }
      }
      const hlsUrl = json?.streamingData?.hlsManifestUrl;
      if (typeof hlsUrl === 'string' && hlsUrl) {
        const finalHlsUrl =
          usePoToken && mintedPoToken?.streamingDataToken
            ? appendPoTokenToUrl(hlsUrl, mintedPoToken.streamingDataToken)
            : hlsUrl;
        if (!seen.has(finalHlsUrl)) {
          seen.add(finalHlsUrl);
          candidates.push({ url: finalHlsUrl, headers: { 'User-Agent': ua } });
        }
      }
    } catch {
      // try next client
    }
  }

  if (candidates.length > 0) {
    streamCandidatesCache.set(cacheKey, {
      candidates,
      expiresAt: Date.now() + 1000 * 60 * 30,
    });
  }

  return toPlaybackCandidates(candidates);
}

export async function fetchYouTubeAudioStream(
  videoId: string,
  quality: AudioQualityOption = 'high',
  audioFormat: AudioFormatOption = 'auto'
): Promise<string | null> {
  const list = await fetchYouTubeAudioCandidates(videoId, quality, audioFormat);
  return list[0]?.url || null;
}
