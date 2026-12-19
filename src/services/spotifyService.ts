import { Platform } from 'react-native';
import type { Album, Artist, ArtistOverview, Playlist, Track } from '../types/music';
import { BoundedMap, fetchWithTimeout, getProxyBaseUrl } from '../utils/network';

const NUANCE_GIST_URL = 'https://api.github.com/gists/22ed9c6ba463899e933427f7de1f0eef';
const REMOTE_HASH_REGISTRY_URL =
  'https://francescograzioso.github.io/Meld/spotify-gql-hashes-v2.json';

// Bundled fallback hashes from Meld's SpotifyHashRegistry.kt & meldSpotifySearch.js
const BUNDLED_HASHES: Record<string, string[]> = {
  searchDesktop: [
    'dd4baf2c2759133c5422531bda654eadd8363589991778e0496abb8b9d9a40bc',
    'eef7cc54888d91bdd6802623477873caa3948ae173a0c34fd86827b267e94c03',
    '4801118d4a100f756e833d33984436a3899cff359c532f8fd3aaf174b60b3b49',
  ],
  fetchPlaylist: [
    '346811f856fb0b7e4f6c59f8ebea78dd081c6e2fb01b77c954b26259d5fc6763',
    'bb67e0af06e8d6f52b531f97468ee4acd44cd0f82b988e15c2ea47b1148efc77',
  ],
  getAlbum: [
    '0b6ce3511e1b02e4a40fa95440f992acbe85080eb308af9194322d708fc1914f',
    '11c9cad9cb24c4f9e25ef9456f68621cfd6006a90f679e729c1d2f2fd70dfe16',
  ],
  queryArtistOverview: [
    'eafb1620d783ece118e72fbfede2b0064483e029d3c1aafafa1c2de0e25a89e7',
    '9f8134ef565e78621f1e1793555bd6633c5ac144ae0f89604ed3ae3f80b3c8e6',
  ],
};

const ACCENT_PALETTE = [
  '#3B6E8C',
  '#8C4A3B',
  '#5B4B8A',
  '#2E6F5E',
  '#7A5C38',
  '#7A3548',
  '#3A7D5C',
  '#4A5D8C',
];

const SYNTH_CHORDS: number[][] = [
  [220, 261.63, 329.63, 392],
  [196, 246.94, 293.66, 369.99],
  [261.63, 311.13, 392, 466.16],
  [207.65, 246.94, 311.13, 392],
  [233.08, 277.18, 349.23, 415.3],
  [174.61, 207.65, 261.63, 311.13],
];

const TOKEN_REFRESH_BUFFER_MS = 60_000;

const SPOTIFY_NATIVE_HEADERS: Record<string, string> =
  Platform.OS !== 'web'
    ? {
        Origin: 'https://open.spotify.com',
        Referer: 'https://open.spotify.com/',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      }
    : {};

let cachedNuance: { s: string; v: number } | null = null;
let cachedToken: { accessToken: string; expiresAt: number } | null = null;
let tokenPromise: Promise<string> | null = null;
let remoteHashes: Record<string, string[]> | null = null;

function getOpenBase(): string {
  return Platform.OS === 'web' ? `${getProxyBaseUrl()}/api/spotify-open` : 'https://open.spotify.com';
}

function getGqlUrl(): string {
  return Platform.OS === 'web'
    ? `${getProxyBaseUrl()}/api/spotify-gql`
    : 'https://api-partner.spotify.com/pathfinder/v2/query';
}

// Pure-JS Base32 decoder + SHA-1 + HMAC-SHA1 for cross-platform React Native (Hermes + Web)
function base32Decode(input: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = String(input || '').toUpperCase().replace(/=/g, '');
  const out: number[] = [];
  let buffer = 0;
  let bitsLeft = 0;
  for (const ch of cleaned) {
    const val = alphabet.indexOf(ch);
    if (val < 0) continue;
    buffer = (buffer << 5) | val;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bitsLeft -= 8;
      out.push((buffer >> bitsLeft) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function sha1(bytes: Uint8Array): Uint8Array {
  const ml = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 4, ml >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(ml / 0x100000000), false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j += 1) {
      w[j] = view.getUint32(i + j * 4, false);
    }
    for (let j = 16; j < 80; j += 1) {
      const n = w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16];
      w[j] = (n << 1) | (n >>> 31);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let j = 0; j < 80; j += 1) {
      let f = 0;
      let k = 0;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[j]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

function hmacSha1(key: Uint8Array, message: Uint8Array): Uint8Array {
  const k = key.length > 64 ? sha1(key) : key;
  const oKeyPad = new Uint8Array(64);
  const iKeyPad = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    const b = i < k.length ? k[i] : 0;
    oKeyPad[i] = b ^ 0x5c;
    iKeyPad[i] = b ^ 0x36;
  }
  const inner = new Uint8Array(64 + message.length);
  inner.set(iKeyPad);
  inner.set(message, 64);
  const innerHash = sha1(inner);

  const outer = new Uint8Array(64 + 20);
  outer.set(oKeyPad);
  outer.set(innerHash, 64);
  return sha1(outer);
}

function generateTotp(secret: string, serverTimeSec: number): string {
  const keyBytes = base32Decode(secret);
  const timeStep = Math.floor(serverTimeSec / 30);
  const timeBytes = new Uint8Array(8);
  const view = new DataView(timeBytes.buffer);
  view.setUint32(4, timeStep >>> 0, false);
  view.setUint32(0, Math.floor(timeStep / 0x100000000), false);

  const hash = hmacSha1(keyBytes, timeBytes);
  const offset = hash[hash.length - 1] & 0x0f;
  const code =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

async function ensureRemoteHashes(): Promise<void> {
  if (remoteHashes) return;
  try {
    const res = await fetchWithTimeout(REMOTE_HASH_REGISTRY_URL);
    if (!res.ok) return;
    const json = await res.json();
    const ops = json?.operations;
    if (!ops || typeof ops !== 'object') return;
    const parsed: Record<string, string[]> = {};
    for (const [op, entry] of Object.entries(ops)) {
      const e = entry as { hash?: string; previous?: string };
      const list = [e?.hash, e?.previous].filter((v): v is string => Boolean(v));
      if (list.length) parsed[op] = list;
    }
    remoteHashes = parsed;
  } catch {
    // Use bundled hashes
  }
}

function getHashCandidates(operation: string): string[] {
  const remote = remoteHashes?.[operation] || [];
  const bundled = BUNDLED_HASHES[operation] || [];
  return Array.from(new Set([...remote, ...bundled]));
}

async function fetchNuance(): Promise<{ s: string; v: number }> {
  if (cachedNuance) return cachedNuance;
  const res = await fetchWithTimeout(NUANCE_GIST_URL);
  if (!res.ok) throw new Error(`Nuance fetch failed (${res.status})`);
  const gist = await res.json();
  const firstFile = Object.values(gist?.files || {})[0] as { content?: string } | undefined;
  const content = firstFile?.content;
  if (!content) throw new Error('Nuance gist empty');
  const list = JSON.parse(content) as Array<{ s: string; v: number }>;
  const latest = list.slice().sort((a, b) => Number(b.v) - Number(a.v))[0];
  if (!latest?.s) throw new Error('No valid nuance');
  cachedNuance = { s: latest.s, v: Number(latest.v) };
  return cachedNuance;
}

async function requestWebPlayerToken(): Promise<string> {
  const [nuance, timeRes] = await Promise.all([
    fetchNuance(),
    fetchWithTimeout(`${getOpenBase()}/api/server-time`, { headers: SPOTIFY_NATIVE_HEADERS }),
  ]);
  if (!timeRes.ok) throw new Error(`Server time failed (${timeRes.status})`);
  const timeJson = await timeRes.json();
  const serverTime = Number(timeJson?.serverTime);
  const totp = generateTotp(nuance.s, serverTime);

  const params = new URLSearchParams({
    reason: 'transport',
    productType: 'web-player',
    totp,
    totpServer: totp,
    totpVer: String(nuance.v),
  });
  const tokenRes = await fetchWithTimeout(`${getOpenBase()}/api/token?${params.toString()}`, {
    headers: SPOTIFY_NATIVE_HEADERS,
  });
  if (!tokenRes.ok) throw new Error(`Token failed (${tokenRes.status})`);
  const tokenJson = await tokenRes.json();
  if (!tokenJson?.accessToken) throw new Error('No accessToken in response');
  const expiresAt = Number(tokenJson.accessTokenExpirationTimestampMs) || Date.now() + 25 * 60_000;
  cachedToken = { accessToken: tokenJson.accessToken, expiresAt };
  return cachedToken.accessToken;
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) cachedToken = null;
  if (cachedToken && cachedToken.expiresAt > Date.now() + TOKEN_REFRESH_BUFFER_MS) {
    return cachedToken.accessToken;
  }
  if (!tokenPromise) {
    tokenPromise = requestWebPlayerToken().finally(() => {
      tokenPromise = null;
    });
  }
  return tokenPromise;
}

async function postGql(operationName: string, variables: Record<string, unknown>): Promise<any> {
  await ensureRemoteHashes();
  const candidates = getHashCandidates(operationName);
  let token = await getAccessToken();

  for (let i = 0; i < candidates.length; i += 1) {
    const sha256Hash = candidates[i];
    const exec = async (tk: string) =>
      fetchWithTimeout(getGqlUrl(), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tk}`,
          'Content-Type': 'application/json; charset=UTF-8',
          ...(Platform.OS !== 'web'
            ? { 'app-platform': 'WebPlayer', ...SPOTIFY_NATIVE_HEADERS }
            : {}),
        },
        body: JSON.stringify({
          variables,
          operationName,
          extensions: {
            persistedQuery: { version: 1, sha256Hash },
          },
        }),
      });

    let res = await exec(token);
    if (res.status === 401) {
      token = await getAccessToken(true);
      res = await exec(token);
    }
    if (!res.ok) continue;
    const json = await res.json();
    if (json?.errors?.length && !json?.data) {
      // Try next candidate hash if PersistedQueryNotFound
      continue;
    }
    return json;
  }
  throw new Error(`Spotify GQL ${operationName} failed`);
}

function pickBestImage(sources: Array<{ url?: string; width?: number }> | undefined): string {
  if (!Array.isArray(sources) || !sources.length) return '';
  const sorted = sources
    .filter((s) => Boolean(s?.url))
    .slice()
    .sort((a, b) => (Number(b.width) || 0) - (Number(a.width) || 0));
  return sorted[0]?.url || '';
}

function colorForIndex(idx: number): string {
  return ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
}

function chordForIndex(idx: number): number[] {
  return SYNTH_CHORDS[idx % SYNTH_CHORDS.length];
}

function extractIdFromUri(uri?: string): string {
  if (!uri) return '';
  return uri.includes(':') ? uri.split(':').pop() || '' : uri;
}

function parseTrackNode(data: any, uriOverride: string, index: number): Track | null {
  const id = extractIdFromUri(uriOverride || data?.uri || data?._uri);
  if (!id || !data?.name) return null;

  const artistsArr = (data.artists?.items || [])
    .map((a: any) => ({
      id: extractIdFromUri(a?.uri),
      name: a?.profile?.name || '',
    }))
    .filter((a: { id: string; name: string }) => Boolean(a.name));

  const primaryArtist = artistsArr[0] || { id: `artist-${id}`, name: 'Unknown artist' };
  const albumData = data.albumOfTrack || {};
  const albumId = extractIdFromUri(albumData.uri) || `album-${id}`;
  const durationMs =
    Number(data?.duration?.totalMilliseconds) ||
    Number(data?.durationMs) ||
    Number(data?.duration_ms) ||
    200_000;

  return {
    id,
    title: data.name,
    artistId: primaryArtist.id || `artist-${id}`,
    artistName: artistsArr.map((a: { name: string }) => a.name).join(', ') || 'Unknown artist',
    albumId,
    albumTitle: albumData.name || 'Single',
    durationSec: Math.max(30, Math.round(durationMs / 1000)),
    artworkUrl: pickBestImage(albumData.coverArt?.sources),
    accentColor: colorForIndex(index),
    explicit: data?.contentRating?.label === 'EXPLICIT',
    plays: `${(12 + (index % 70))},${100 + ((index * 37) % 899)},000`,
    releaseYear: 2025,
    synthRootHz: chordForIndex(index)[0],
    synthChord: chordForIndex(index),
  };
}

export interface SpotifySearchResults {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
}

export async function searchSpotify(query: string, limit = 20): Promise<SpotifySearchResults> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { tracks: [], albums: [], artists: [], playlists: [] };
  }

  const payload = await postGql('searchDesktop', {
    searchTerm: trimmed,
    offset: 0,
    limit,
    numberOfTopResults: 5,
    includeAudiobooks: false,
    includeArtistHasConcertsField: false,
    includePreReleases: false,
    includeLocalConcertsField: false,
    includeAuthors: false,
  });

  const searchV2 = payload?.data?.searchV2 || {};

  // Tracks
  const tracks: Track[] = [];
  const seenTracks = new Set<string>();
  for (const el of searchV2.tracksV2?.items || []) {
    const wrapper = el?.item;
    const data = wrapper?.data;
    if (!data || data.__typename !== 'Track') continue;
    const parsed = parseTrackNode(data, wrapper?._uri || wrapper?.uri || data.uri, tracks.length);
    if (!parsed || seenTracks.has(parsed.id)) continue;
    seenTracks.add(parsed.id);
    tracks.push(parsed);
  }

  // Albums
  const albums: Album[] = [];
  const seenAlbums = new Set<string>();
  for (const el of searchV2.albumsV2?.items || []) {
    const data = el?.data;
    if (!data || data.__typename !== 'Album') continue;
    const id = extractIdFromUri(data.uri);
    if (!id || seenAlbums.has(id)) continue;
    seenAlbums.add(id);
    const firstArtist = data.artists?.items?.[0];
    albums.push({
      id,
      title: data.name || 'Untitled album',
      artistId: extractIdFromUri(firstArtist?.uri) || `artist-${id}`,
      artistName:
        (data.artists?.items || [])
          .map((a: any) => a?.profile?.name)
          .filter(Boolean)
          .join(', ') || 'Various Artists',
      releaseYear: Number(data.date?.year) || 2024,
      artworkUrl: pickBestImage(data.coverArt?.sources),
      accentColor: colorForIndex(albums.length + 1),
      trackIds: [],
      genre: 'Spotify',
    });
  }

  // Artists
  const artists: Artist[] = [];
  const seenArtists = new Set<string>();
  for (const el of searchV2.artists?.items || []) {
    const data = el?.data;
    if (!data || data.__typename !== 'Artist') continue;
    const id = extractIdFromUri(data.uri);
    if (!id || seenArtists.has(id)) continue;
    seenArtists.add(id);
    artists.push({
      id,
      name: data.profile?.name || 'Artist',
      imageUrl: pickBestImage(data.visuals?.avatarImage?.sources),
      monthlyListeners: 'Spotify Artist',
      verified: true,
      genres: ['Spotify'],
      bio: `${data.profile?.name || 'Artist'} on Spotify.`,
      accentColor: colorForIndex(artists.length + 2),
    });
  }

  // Playlists
  const playlists: Playlist[] = [];
  const seenPlaylists = new Set<string>();
  for (const el of searchV2.playlists?.items || []) {
    const data = el?.data;
    if (!data || data.__typename !== 'Playlist') continue;
    const id = extractIdFromUri(data.uri);
    if (!id || seenPlaylists.has(id)) continue;
    seenPlaylists.add(id);
    const sources = (data.images?.items || []).flatMap((g: any) => g?.sources || []);
    const owner = data.ownerV2?.data?.name || 'Spotify';
    playlists.push({
      id,
      title: data.name || 'Playlist',
      description: data.description || `By ${owner}`,
      creator: owner,
      artworkUrl: pickBestImage(sources),
      accentColor: colorForIndex(playlists.length + 3),
      trackIds: [],
      savesCount: 'Spotify',
      category: 'editorial',
    });
  }

  return { tracks, albums, artists, playlists };
}

export async function fetchSpotifyPlaylistDetails(playlistId: string): Promise<{
  title: string;
  description: string;
  creator: string;
  artworkUrl: string;
  tracks: Track[];
}> {
  const payload = await postGql('fetchPlaylist', {
    uri: `spotify:playlist:${playlistId}`,
    offset: 0,
    limit: 50,
    enableWatchFeedEntrypoint: false,
  });
  const pv2 = payload?.data?.playlistV2;
  const items = pv2?.content?.items || [];
  const tracks: Track[] = [];
  const seen = new Set<string>();
  for (const el of items) {
    const wrapper = el?.itemV2;
    const data = wrapper?.data;
    if (!data || (data.__typename && data.__typename !== 'Track')) continue;
    const parsed = parseTrackNode(data, wrapper?._uri || wrapper?.uri || data.uri, tracks.length);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    tracks.push(parsed);
  }
  const imageSources = (pv2?.images?.items || []).flatMap((g: any) => g?.sources || []);
  return {
    title: pv2?.name || 'Imported Spotify Playlist',
    description: pv2?.description || 'Imported from Spotify',
    creator: pv2?.ownerV2?.data?.name || 'Spotify',
    artworkUrl: pickBestImage(imageSources) || tracks[0]?.artworkUrl || '',
    tracks,
  };
}

export async function fetchSpotifyPlaylistTracks(playlistId: string): Promise<Track[]> {
  const details = await fetchSpotifyPlaylistDetails(playlistId);
  return details.tracks;
}

export async function fetchSpotifyAlbumTracks(album: Album): Promise<Track[]> {
  const payload = await postGql('getAlbum', {
    uri: `spotify:album:${album.id}`,
    locale: '',
    offset: 0,
    limit: 50,
  });
  const albumUnion = payload?.data?.albumUnion;
  const items = albumUnion?.tracksV2?.items || [];
  const tracks: Track[] = [];
  for (const el of items) {
    const t = el?.track;
    if (!t?.name) continue;
    const id = extractIdFromUri(t.uri);
    if (!id) continue;
    const artistsArr = (t.artists?.items || [])
      .map((a: any) => ({
        id: extractIdFromUri(a?.uri),
        name: a?.profile?.name || '',
      }))
      .filter((a: { id: string; name: string }) => Boolean(a.name));
    const idx = tracks.length;
    tracks.push({
      id,
      title: t.name,
      artistId: artistsArr[0]?.id || album.artistId,
      artistName: artistsArr.map((a: { name: string }) => a.name).join(', ') || album.artistName,
      albumId: album.id,
      albumTitle: album.title,
      durationSec: Math.max(30, Math.round((Number(t.duration?.totalMilliseconds) || 200_000) / 1000)),
      artworkUrl: album.artworkUrl,
      accentColor: album.accentColor,
      explicit: t?.contentRating?.label === 'EXPLICIT',
      plays: `${(8 + idx * 5)},410,200`,
      releaseYear: album.releaseYear,
      synthRootHz: chordForIndex(idx)[0],
      synthChord: chordForIndex(idx),
    });
  }
  return tracks;
}

const ARTIST_OVERVIEW_CACHE_MS = 24 * 60 * 60 * 1000;
const artistOverviewCache = new BoundedMap<string, { fetchedAt: number; overview: ArtistOverview }>(100);

export async function fetchSpotifyArtistDetails(
  artist: Artist
): Promise<{ tracks: Track[]; albums: Album[]; relatedArtists: Artist[]; bio?: string; listeners?: string }> {
  const payload = await postGql('queryArtistOverview', {
    uri: `spotify:artist:${artist.id}`,
    locale: '',
    includePrerelease: false,
  });
  const artistUnion = payload?.data?.artistUnion;
  const topTracksRaw = artistUnion?.discography?.topTracks?.items || [];
  const tracks: Track[] = [];
  for (const el of topTracksRaw) {
    const t = el?.track;
    if (!t?.name) continue;
    const id = extractIdFromUri(t.uri);
    if (!id) continue;
    const albumData = t.albumOfTrack || {};
    const idx = tracks.length;
    tracks.push({
      id,
      title: t.name,
      artistId: artist.id,
      artistName: artist.name,
      albumId: extractIdFromUri(albumData.uri) || `album-${id}`,
      albumTitle: albumData.name || 'Single',
      durationSec: Math.max(30, Math.round((Number(t.duration?.totalMilliseconds) || 200_000) / 1000)),
      artworkUrl: pickBestImage(albumData.coverArt?.sources) || artist.imageUrl,
      accentColor: artist.accentColor,
      plays: Number(t.playcount) ? Number(t.playcount).toLocaleString() : '12,400,000',
      releaseYear: 2025,
      synthRootHz: chordForIndex(idx)[0],
      synthChord: chordForIndex(idx),
    });
  }

  const albumsRaw = artistUnion?.discography?.albums?.items || [];
  const albums: Album[] = [];
  const seenAlbumIds = new Set<string>();
  for (const group of albumsRaw) {
    for (const rel of group?.releases?.items || []) {
      const id = extractIdFromUri(rel?.uri);
      if (!id || !rel?.name || seenAlbumIds.has(id)) continue;
      seenAlbumIds.add(id);
      const releaseDate =
        typeof rel.date?.isoString === 'string'
          ? rel.date.isoString
          : rel.date?.year
            ? String(rel.date.year)
            : undefined;
      const albumType = typeof rel.type === 'string' ? rel.type.toLowerCase() : 'album';
      albums.push({
        id,
        title: rel.name,
        artistId: artist.id,
        artistName: artist.name,
        releaseYear: Number(rel.date?.year) || 2024,
        releaseDate,
        albumType,
        artworkUrl: pickBestImage(rel.coverArt?.sources),
        accentColor: artist.accentColor,
        trackIds: [],
        genre: albumType === 'single' ? 'Single' : 'Album',
      });
    }
  }

  const relatedRaw = artistUnion?.relatedContent?.relatedArtists?.items || [];
  const relatedArtists: Artist[] = [];
  const seenRelatedIds = new Set<string>();
  for (const rel of relatedRaw) {
    const id = extractIdFromUri(rel?.uri);
    const name = rel?.profile?.name;
    if (!id || !name || seenRelatedIds.has(id)) continue;
    seenRelatedIds.add(id);
    relatedArtists.push({
      id,
      name,
      imageUrl: pickBestImage(rel?.visuals?.avatarImage?.sources),
      monthlyListeners: 'Spotify Artist',
      verified: true,
      genres: ['Spotify'],
      bio: `${name} on Spotify.`,
      accentColor: colorForIndex(relatedArtists.length + 2),
    });
  }

  const bio = artistUnion?.profile?.biography?.text;
  const listeners = artistUnion?.stats?.monthlyListeners
    ? Number(artistUnion.stats.monthlyListeners).toLocaleString()
    : undefined;

  return { tracks, albums, relatedArtists, bio, listeners };
}

export async function fetchSpotifyArtistOverview(artist: Artist): Promise<ArtistOverview | null> {
  const cached = artistOverviewCache.get(artist.id);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < ARTIST_OVERVIEW_CACHE_MS) {
    return cached.overview;
  }
  try {
    const details = await fetchSpotifyArtistDetails(artist);
    const overview: ArtistOverview = {
      artist,
      topTracks: details.tracks,
      relatedArtists: details.relatedArtists,
      albums: details.albums,
      bio: details.bio,
      listeners: details.listeners,
    };
    artistOverviewCache.set(artist.id, { fetchedAt: now, overview });
    return overview;
  } catch {
    return null;
  }
}

export async function fetchArtistsForLanguages(languages: string[]): Promise<Artist[]> {
  const queries =
    languages.length > 0
      ? languages.slice(0, 4).map((lang) => `Top ${lang} artists`)
      : ['Top artists', 'Popular artists'];
  const responses = await Promise.allSettled(queries.map((q) => searchSpotify(q, 12)));
  const artists: Artist[] = [];
  const seen = new Set<string>();
  for (const res of responses) {
    if (res.status !== 'fulfilled') continue;
    for (const artist of res.value.artists) {
      if (!seen.has(artist.id)) {
        seen.add(artist.id);
        artists.push(artist);
      }
    }
  }
  return artists;
}

export async function discoverSpotifyCatalog(languages?: string[]): Promise<SpotifySearchResults> {
  const langSeeds = (languages || []).slice(0, 2).map((lang) => `Top ${lang} Hits`);
  const seeds =
    langSeeds.length > 0
      ? [...langSeeds, 'Late Night Vibes', 'Deep Focus']
      : ["Today's Top Hits", 'Late Night Vibes', 'Deep Focus'];
  const responses = await Promise.allSettled(seeds.map((q) => searchSpotify(q, 12)));

  const tracks: Track[] = [];
  const albums: Album[] = [];
  const artists: Artist[] = [];
  const playlists: Playlist[] = [];

  const seenT = new Set<string>();
  const seenAl = new Set<string>();
  const seenAr = new Set<string>();
  const seenPl = new Set<string>();

  for (let sIdx = 0; sIdx < responses.length; sIdx += 1) {
    const res = responses[sIdx];
    if (res.status !== 'fulfilled') continue;
    for (const t of res.value.tracks) {
      if (!seenT.has(t.id)) {
        seenT.add(t.id);
        tracks.push(t);
      }
    }
    for (const al of res.value.albums) {
      if (!seenAl.has(al.id)) {
        seenAl.add(al.id);
        albums.push(al);
      }
    }
    for (const ar of res.value.artists) {
      if (!seenAr.has(ar.id)) {
        seenAr.add(ar.id);
        artists.push(ar);
      }
    }
    for (const pl of res.value.playlists) {
      if (!seenPl.has(pl.id)) {
        seenPl.add(pl.id);
        playlists.push({
          ...pl,
          category: sIdx === 0 ? 'made-for-you' : 'editorial',
        });
      }
    }
  }

  return { tracks, albums, artists, playlists };
}
