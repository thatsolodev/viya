import { Platform } from 'react-native';
import { Playlist, Track } from '../types/music';
import { fetchSpotifyPlaylistDetails, searchSpotify } from './spotifyService';
import { fetchWithTimeout, getInnerTubeBase } from '../utils/network';

export interface ImportedPlaylistResult {
  playlist: Playlist;
  tracks: Track[];
  sourceLabel: string;
  matchedCount: number;
  totalParsed: number;
}

const MAX_IMPORT_TRACKS = 40;
const CONCURRENCY = 4;

function extractSpotifyPlaylistId(input: string): string | null {
  const urlMatch = /open\.spotify\.com\/playlist\/([a-zA-Z0-9]+)/i.exec(input);
  if (urlMatch) return urlMatch[1];
  const uriMatch = /spotify:playlist:([a-zA-Z0-9]+)/i.exec(input);
  if (uriMatch) return uriMatch[1];
  return null;
}

function extractYouTubePlaylistId(input: string): string | null {
  const listMatch = /(?:youtube\.com|music\.youtube\.com|youtu\.be).*?[?&]list=([a-zA-Z0-9_-]+)/i.exec(
    input
  );
  return listMatch ? listMatch[1] : null;
}

function collectYouTubePlaylistQueries(node: unknown, out: string[], titleHolder: { title?: string }) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectYouTubePlaylistQueries(item, out, titleHolder);
    return;
  }
  const obj = node as Record<string, any>;

  if (!titleHolder.title && obj.musicResponsiveHeaderRenderer?.title?.runs?.[0]?.text) {
    titleHolder.title = obj.musicResponsiveHeaderRenderer.title.runs[0].text;
  }
  if (!titleHolder.title && obj.playlistHeaderRenderer?.title?.simpleText) {
    titleHolder.title = obj.playlistHeaderRenderer.title.simpleText;
  }

  // YouTube Music item
  const mrlir = obj.musicResponsiveListItemRenderer;
  if (mrlir?.flexColumns) {
    const title = mrlir.flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
    const artistRuns = mrlir.flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const artist = artistRuns.map((r: any) => r?.text).filter(Boolean).join('');
    if (title) {
      out.push(artist ? `${title} ${artist.split('•')[0].trim()}` : title);
    }
    return;
  }

  // Standard YouTube playlist item
  const pvr = obj.playlistVideoRenderer;
  if (pvr?.title?.runs?.[0]?.text) {
    const title = pvr.title.runs[0].text;
    const channel = pvr.shortBylineText?.runs?.[0]?.text || '';
    out.push(channel ? `${title} ${channel}` : title);
    return;
  }

  for (const val of Object.values(obj)) {
    collectYouTubePlaylistQueries(val, out, titleHolder);
  }
}

async function fetchYouTubePlaylistQueries(listId: string): Promise<{ title: string; queries: string[] }> {
  const browseId = listId.startsWith('VL') ? listId : `VL${listId}`;
  const res = await fetchWithTimeout(`${getInnerTubeBase()}/browse?prettyPrint=false`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(Platform.OS !== 'web'
        ? {
            Origin: 'https://music.youtube.com',
            Referer: 'https://music.youtube.com/',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
          }
        : {}),
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20250310.01.00',
          hl: 'en',
          gl: 'US',
        },
      },
      browseId,
    }),
  });
  if (!res.ok) {
    throw new Error(`YouTube playlist fetch failed (${res.status})`);
  }
  const data = await res.json();
  const queries: string[] = [];
  const titleHolder: { title?: string } = {};
  collectYouTubePlaylistQueries(data, queries, titleHolder);
  return {
    title: titleHolder.title || 'Imported YouTube Playlist',
    queries: queries.slice(0, MAX_IMPORT_TRACKS),
  };
}

/**
 * Parses M3U, CSV, or plain-text tracklists ("Artist - Title", "1. Title - Artist", etc.)
 * into clean search queries.
 */
export function parseTracklistText(raw: string): string[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const queries: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith('#EXTM3U')) continue;
    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      if (commaIdx >= 0) {
        const meta = line.slice(commaIdx + 1).trim();
        if (meta) queries.push(meta);
      }
      continue;
    }
    if (line.startsWith('#') || /^https?:\/\//i.test(line)) continue;

    // Skip CSV header rows like "Track Name,Artist Name,Album Name"
    if (i === 0 && /track\s*name|song\s*title|artist\s*name/i.test(line)) continue;

    // CSV line: take first two columns if comma-separated with quotes or multiple commas
    if (line.includes(',')) {
      const cols = line
        .split(',')
        .map((c) => c.replace(/^["']|["']$/g, '').trim())
        .filter(Boolean);
      if (cols.length >= 2) {
        queries.push(`${cols[0]} ${cols[1]}`);
        continue;
      }
    }

    // Strip leading numbering like "1. " or "01) "
    const cleaned = line.replace(/^\d+[\.\)\-:\s]+/, '').trim();
    if (cleaned) queries.push(cleaned);
  }

  return queries.slice(0, MAX_IMPORT_TRACKS);
}

async function resolveQueriesToTracks(
  queries: string[],
  onProgress?: (done: number, total: number) => void
): Promise<Track[]> {
  const results: Array<Track | null> = new Array(queries.length).fill(null);
  let cursor = 0;
  let completed = 0;

  const worker = async () => {
    while (cursor < queries.length) {
      const idx = cursor;
      cursor += 1;
      try {
        const res = await searchSpotify(queries[idx], 3);
        if (res.tracks.length > 0) {
          results[idx] = res.tracks[0];
        }
      } catch {
        // skip unmatched track
      }
      completed += 1;
      onProgress?.(completed, queries.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queries.length) }, () => worker()));

  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const t of results) {
    if (t && !seen.has(t.id)) {
      seen.add(t.id);
      tracks.push(t);
    }
  }
  return tracks;
}

export async function importExternalPlaylist(params: {
  input: string;
  customTitle?: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<ImportedPlaylistResult> {
  const raw = params.input.trim();
  if (!raw) {
    throw new Error('Paste a playlist link or track list first.');
  }

  // 1. Spotify Playlist URL / URI
  const spotifyId = extractSpotifyPlaylistId(raw);
  if (spotifyId) {
    const details = await fetchSpotifyPlaylistDetails(spotifyId);
    if (details.tracks.length === 0) {
      throw new Error('No playable tracks found in that Spotify playlist.');
    }
    const title = params.customTitle?.trim() || details.title;
    const playlist: Playlist = {
      id: `imported-sp-${spotifyId}-${Date.now()}`,
      title,
      description: details.description || `Imported from Spotify (${details.tracks.length} songs)`,
      creator: 'Imported',
      artworkUrl: details.artworkUrl || details.tracks[0]?.artworkUrl || '',
      accentColor: details.tracks[0]?.accentColor || '#1ED760',
      trackIds: details.tracks.map((t) => t.id),
      savesCount: 'Imported',
      category: 'user',
    };
    return {
      playlist,
      tracks: details.tracks,
      sourceLabel: 'Spotify',
      matchedCount: details.tracks.length,
      totalParsed: details.tracks.length,
    };
  }

  // 2. YouTube / YouTube Music Playlist URL
  const ytListId = extractYouTubePlaylistId(raw);
  if (ytListId) {
    const { title: ytTitle, queries } = await fetchYouTubePlaylistQueries(ytListId);
    if (queries.length === 0) {
      throw new Error('Could not read tracks from that YouTube playlist.');
    }
    const tracks = await resolveQueriesToTracks(queries, params.onProgress);
    if (tracks.length === 0) {
      throw new Error('Could not match any tracks from that YouTube playlist.');
    }
    const title = params.customTitle?.trim() || ytTitle;
    const playlist: Playlist = {
      id: `imported-yt-${ytListId}-${Date.now()}`,
      title,
      description: `Imported from YouTube (${tracks.length} of ${queries.length} matched)`,
      creator: 'Imported',
      artworkUrl: tracks[0]?.artworkUrl || '',
      accentColor: tracks[0]?.accentColor || '#1ED760',
      trackIds: tracks.map((t) => t.id),
      savesCount: 'Imported',
      category: 'user',
    };
    return {
      playlist,
      tracks,
      sourceLabel: 'YouTube',
      matchedCount: tracks.length,
      totalParsed: queries.length,
    };
  }

  // 3. Plain text / CSV / M3U tracklist (Apple Music, SoundCloud, Tidal, etc.)
  const queries = parseTracklistText(raw);
  if (queries.length === 0) {
    throw new Error('No tracks found. Paste a Spotify/YouTube link or one song per line.');
  }
  const tracks = await resolveQueriesToTracks(queries, params.onProgress);
  if (tracks.length === 0) {
    throw new Error('Could not match any tracks from that list.');
  }
  const title = params.customTitle?.trim() || 'Imported Playlist';
  const playlist: Playlist = {
    id: `imported-list-${Date.now()}`,
    title,
    description: `Imported ${tracks.length} of ${queries.length} songs`,
    creator: 'Imported',
    artworkUrl: tracks[0]?.artworkUrl || '',
    accentColor: tracks[0]?.accentColor || '#1ED760',
    trackIds: tracks.map((t) => t.id),
    savesCount: 'Imported',
    category: 'user',
  };
  return {
    playlist,
    tracks,
    sourceLabel: 'Tracklist',
    matchedCount: tracks.length,
    totalParsed: queries.length,
  };
}
