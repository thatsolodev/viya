import { LyricLine } from '../types/music';
import { fetchWithTimeout } from '../utils/network';

const LYRICSPLUS_MIRRORS = [
  'https://lyricsplus.binimum.org',
  'https://lyricsplus.prjktla.workers.dev',
  'https://lyricsplus.atomix.one',
];

export interface LyricsResult {
  synced: boolean;
  lines: LyricLine[];
  source: string;
}

function cleanTitleForLookup(title = ''): string {
  return title
    .replace(/\s*\((?:feat\.|ft\.|with|official|audio|video|lyric|lyrics|remaster(?:ed)?).*?\)/gi, '')
    .replace(/\s*\[(?:feat\.|ft\.|official|audio|video|lyric|lyrics|remaster(?:ed)?).*?\]/gi, '')
    .trim();
}

function primaryArtistName(artist = ''): string {
  return artist.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || artist.trim();
}

export function parseLrc(lrcText: string): LyricLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines: LyricLine[] = [];
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fractionRaw = match[3] || '0';
      const fractionMs =
        fractionRaw.length === 1
          ? Number(fractionRaw) * 100
          : fractionRaw.length === 2
            ? Number(fractionRaw) * 10
            : Number(fractionRaw);
      timestamps.push(minutes * 60 + seconds + fractionMs / 1000);
    }
    if (!timestamps.length) continue;

    const text = rawLine.replace(tagRegex, '').trim();
    if (!text) continue;
    for (const timeSec of timestamps) {
      lines.push({ timeSec, text });
    }
  }

  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

export function parsePlainLyrics(plainText: string): LyricLine[] {
  if (!plainText || typeof plainText !== 'string') return [];
  return plainText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text) => ({ timeSec: -1, text }));
}

function normalizeLrcLibRecord(record: any): LyricsResult | null {
  if (!record) return null;
  if (record.syncedLyrics) {
    const lines = parseLrc(record.syncedLyrics);
    if (lines.length) {
      return { synced: true, lines, source: 'LRCLIB' };
    }
  }
  if (record.plainLyrics) {
    const lines = parsePlainLyrics(record.plainLyrics);
    if (lines.length) {
      return { synced: false, lines, source: 'LRCLIB' };
    }
  }
  return null;
}

async function fetchLrcLibGet(
  title: string,
  artist: string,
  album: string,
  durationSec: number
): Promise<LyricsResult | null> {
  const params = new URLSearchParams({
    track_name: title,
    artist_name: artist,
  });
  if (album && album !== 'Single' && album !== 'Unknown album') {
    params.set('album_name', album);
  }
  if (Number.isFinite(durationSec) && durationSec > 0) {
    params.set('duration', String(Math.round(durationSec)));
  }

  const res = await fetchWithTimeout(`https://lrclib.net/api/get?${params.toString()}`);
  if (!res.ok) return null;
  return normalizeLrcLibRecord(await res.json());
}

async function fetchLrcLibSearch(
  title: string,
  artist: string,
  durationSec: number
): Promise<LyricsResult | null> {
  const q = [title, artist].filter(Boolean).join(' ').trim();
  if (!q) return null;
  const res = await fetchWithTimeout(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) return null;
  const results = await res.json();
  if (!Array.isArray(results) || !results.length) return null;

  const sorted = results
    .filter((r) => r?.syncedLyrics || r?.plainLyrics)
    .sort((a, b) => {
      const aS = a.syncedLyrics ? 1 : 0;
      const bS = b.syncedLyrics ? 1 : 0;
      if (aS !== bS) return bS - aS;
      if (Number.isFinite(a.duration) && Number.isFinite(b.duration)) {
        return Math.abs(a.duration - durationSec) - Math.abs(b.duration - durationSec);
      }
      return 0;
    });

  return sorted.length ? normalizeLrcLibRecord(sorted[0]) : null;
}

async function fetchLyricsPlus(
  title: string,
  artist: string,
  durationSec: number
): Promise<LyricsResult | null> {
  const params = new URLSearchParams({ title, artist });
  if (Number.isFinite(durationSec) && durationSec > 0) {
    params.set('duration', String(Math.round(durationSec)));
  }

  for (const baseUrl of LYRICSPLUS_MIRRORS) {
    try {
      const res = await fetchWithTimeout(`${baseUrl}/v2/lyrics/get?${params.toString()}`);
      if (!res.ok) continue;
      const data = await res.json();
      const rawLines = Array.isArray(data?.lyrics) ? data.lyrics : [];
      const lines: LyricLine[] = rawLines
        .filter((l: any) => typeof l?.text === 'string' && l.text.trim())
        .map((l: any) => ({
          timeSec: Number.isFinite(l.time) ? Number(l.time) / 1000 : -1,
          text: l.text.trim(),
        }));
      if (lines.length) {
        return {
          synced: lines.some((l) => l.timeSec >= 0),
          lines,
          source: 'LYRICSPLUS',
        };
      }
    } catch {
      // try next mirror
    }
  }
  return null;
}

async function fetchUnisonLyrics(
  title: string,
  artist: string,
  album: string,
  durationSec: number
): Promise<LyricsResult | null> {
  const params = new URLSearchParams({ song: title, artist });
  if (album && album !== 'Single' && album !== 'Unknown album') {
    params.set('album', album);
  }
  if (Number.isFinite(durationSec) && durationSec > 0) {
    params.set('duration', String(Math.round(durationSec)));
  }

  const res = await fetchWithTimeout(`https://unison.boidu.dev/lyrics?${params.toString()}`, {}, 7_000);
  if (!res.ok) return null;
  const json = await res.json();
  const raw = json?.success && typeof json?.data?.lyrics === 'string' ? json.data.lyrics : '';
  if (!raw.trim()) return null;
  const syncedLines = parseLrc(raw);
  if (syncedLines.length) {
    return { synced: true, lines: syncedLines, source: 'UNISON' };
  }
  const plainLines = parsePlainLyrics(raw);
  return plainLines.length ? { synced: false, lines: plainLines, source: 'UNISON' } : null;
}

async function fetchKuGouLyrics(
  title: string,
  artist: string,
  durationSec: number
): Promise<LyricsResult | null> {
  const keyword = `${artist} - ${title}`.trim();
  const durationMs = Number.isFinite(durationSec) && durationSec > 0 ? Math.round(durationSec * 1000) : 0;
  const searchUrl = `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(
    keyword
  )}${durationMs > 0 ? `&duration=${durationMs}` : ''}`;
  const searchRes = await fetchWithTimeout(searchUrl, {}, 6_000);
  if (!searchRes.ok) return null;
  const searchJson = await searchRes.json();
  const first = Array.isArray(searchJson?.candidates) ? searchJson.candidates[0] : null;
  if (!first?.id || !first?.accesskey) return null;

  const dlUrl = `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(
    String(first.id)
  )}&accesskey=${encodeURIComponent(String(first.accesskey))}&fmt=lrc&charset=utf8`;
  const dlRes = await fetchWithTimeout(dlUrl, {}, 6_000);
  if (!dlRes.ok) return null;
  const dlJson = await dlRes.json();
  const b64 = typeof dlJson?.content === 'string' ? dlJson.content : '';
  if (!b64) return null;
  let decoded = '';
  try {
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      decoded = new TextDecoder('utf-8').decode(bytes);
    } else if (typeof Buffer !== 'undefined') {
      decoded = Buffer.from(b64, 'base64').toString('utf8');
    }
  } catch {
    decoded = '';
  }
  if (!decoded.trim()) return null;
  const syncedLines = parseLrc(decoded);
  if (syncedLines.length) {
    return { synced: true, lines: syncedLines, source: 'KUGOU' };
  }
  const plainLines = parsePlainLyrics(decoded);
  return plainLines.length ? { synced: false, lines: plainLines, source: 'KUGOU' } : null;
}

const lyricsCache = new Map<string, LyricsResult | null>();

export async function fetchLyricsFromMeldSources(
  trackId: string,
  rawTitle: string,
  rawArtist: string,
  album: string,
  durationSec: number
): Promise<LyricsResult | null> {
  if (lyricsCache.has(trackId)) {
    return lyricsCache.get(trackId) ?? null;
  }

  const title = cleanTitleForLookup(rawTitle);
  const artist = primaryArtistName(rawArtist);
  if (!title || !artist) return null;

  try {
    const exact = await fetchLrcLibGet(title, artist, album, durationSec);
    if (exact) {
      lyricsCache.set(trackId, exact);
      return exact;
    }
  } catch {
    // continue
  }

  try {
    const plus = await fetchLyricsPlus(title, artist, durationSec);
    if (plus) {
      lyricsCache.set(trackId, plus);
      return plus;
    }
  } catch {
    // continue
  }

  try {
    const unison = await fetchUnisonLyrics(title, artist, album, durationSec);
    if (unison) {
      lyricsCache.set(trackId, unison);
      return unison;
    }
  } catch {
    // continue
  }

  try {
    const kugou = await fetchKuGouLyrics(title, artist, durationSec);
    if (kugou) {
      lyricsCache.set(trackId, kugou);
      return kugou;
    }
  } catch {
    // continue
  }

  try {
    const searched = await fetchLrcLibSearch(title, artist, durationSec);
    if (searched) {
      lyricsCache.set(trackId, searched);
      return searched;
    }
  } catch {
    // continue
  }

  lyricsCache.set(trackId, null);
  return null;
}
