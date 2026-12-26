import type { ListeningRecord, Track } from '../types/music';

export type SongVersionTag =
  | 'original'
  | 'remix'
  | 'live'
  | 'acoustic'
  | 'instrumental'
  | 'lofi'
  | 'slowed'
  | 'cover';

export function extractVersionTag(title: string): SongVersionTag {
  const lower = title.toLowerCase();
  if (/\b(remix|rework|flip|club mix|dj mix|vip mix)\b/.test(lower)) return 'remix';
  if (/\b(live|unplugged at|concert|tour version)\b/.test(lower)) return 'live';
  if (/\b(acoustic|stripped|piano version)\b/.test(lower)) return 'acoustic';
  if (/\b(instrumental|karaoke|backing track)\b/.test(lower)) return 'instrumental';
  if (/\b(lofi|lo-fi)\b/.test(lower)) return 'lofi';
  if (/\b(slowed|reverb|sped up|nightcore)\b/.test(lower)) return 'slowed';
  if (/\b(cover)\b/.test(lower)) return 'cover';
  return 'original';
}

export function normalizeSongTitleCore(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s*[\(\[](?:feat\.?|ft\.?|with|prod\.?|from\s+[^\)\]]*|soundtrack|motion picture|remix|live|acoustic|instrumental|lofi|lo-fi|slowed|reverb|sped up|remaster(?:ed)?|version|edit|radio edit|deluxe|bonus)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*-\s*(?:remaster(?:ed)?(?:\s*\d{4})?|remix|live|acoustic|instrumental|radio edit|single version|mono|stereo).*$/i, '')
    .replace(/\b(?:feat\.?|ft\.?)\s+[^-–—]+$/i, '')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

export function normalizePrimaryArtist(artistName: string): string {
  return artistName
    .split(/[,&]|feat\.?|ft\./i)[0]
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

export function areSameSongIdentity(a: Track, b: Track): boolean {
  if (a.id === b.id) return true;
  const tagA = extractVersionTag(a.title);
  const tagB = extractVersionTag(b.title);
  if (tagA !== tagB) return false;

  const coreA = normalizeSongTitleCore(a.title);
  const coreB = normalizeSongTitleCore(b.title);
  if (!coreA || !coreB || coreA !== coreB) return false;

  const artistA = normalizePrimaryArtist(a.artistName);
  const artistB = normalizePrimaryArtist(b.artistName);
  if (artistA && artistB && artistA === artistB) {
    return Math.abs((a.durationSec || 0) - (b.durationSec || 0)) <= 20 || !a.durationSec || !b.durationSec;
  }

  // Same core title, same version, very close duration & same album
  if (
    a.albumTitle &&
    b.albumTitle &&
    a.albumTitle.toLowerCase().trim() === b.albumTitle.toLowerCase().trim() &&
    Math.abs((a.durationSec || 0) - (b.durationSec || 0)) <= 12
  ) {
    return true;
  }

  return false;
}

export function deduplicateTracksByIdentity(tracks: Track[], seedTrack?: Track): Track[] {
  const result: Track[] = [];
  if (seedTrack) {
    result.push(seedTrack);
  }
  for (const track of tracks) {
    if (result.some((existing) => areSameSongIdentity(existing, track))) {
      continue;
    }
    result.push(track);
  }
  return seedTrack ? result.slice(1) : result;
}

function deterministicScoreJitter(id: string, seed: number): number {
  let h = (seed ^ 2166136261) >>> 0;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export interface RadioRankingParams {
  seedTrack: Track;
  candidates: Track[];
  relatedArtistIds?: Set<string>;
  listeningHistory?: ListeningRecord[];
  likedTrackIds?: string[];
  skippedTrackIds?: string[];
  recentlyPlayedIds?: string[];
  rngSeed?: number;
}

export function rankAndDiversifyRadioTracks(params: RadioRankingParams): Track[] {
  const {
    seedTrack,
    candidates,
    relatedArtistIds = new Set<string>(),
    listeningHistory = [],
    likedTrackIds = [],
    skippedTrackIds = [],
    recentlyPlayedIds = [],
    rngSeed = 1337,
  } = params;

  const uniqueCandidates = deduplicateTracksByIdentity(candidates, seedTrack);
  const historyMap = new Map<string, ListeningRecord>();
  for (const rec of listeningHistory) {
    historyMap.set(rec.trackId, rec);
  }
  const likedSet = new Set(likedTrackIds);
  const skippedSet = new Set(skippedTrackIds);
  const recentSet = new Set(recentlyPlayedIds);
  const seedPrimaryArtist = normalizePrimaryArtist(seedTrack.artistName);
  const seedTag = extractVersionTag(seedTrack.title);

  const scored = uniqueCandidates.map((track) => {
    let score = 0;
    const primaryArtist = normalizePrimaryArtist(track.artistName);

    if (track.artistId === seedTrack.artistId || (seedPrimaryArtist && primaryArtist === seedPrimaryArtist)) {
      score += 3.5;
    } else if (relatedArtistIds.has(track.artistId)) {
      score += 4.2;
    }

    score += computeTrackCosineSimilarity(seedTrack, track) * 3.0;

    const rec = historyMap.get(track.id);
    if (rec) {
      score += Math.min(3.5, Math.log1p(rec.plays) * 1.1 + (rec.recentPlays > 0 ? 0.8 : 0));
    }
    if (likedSet.has(track.id)) {
      score += 2.8;
    }
    if (
      track.releaseYear > 0 &&
      seedTrack.releaseYear > 0 &&
      Math.abs(track.releaseYear - seedTrack.releaseYear) <= 5
    ) {
      score += 1.2;
    }
    if (extractVersionTag(track.title) === seedTag) {
      score += 0.6;
    }
    if (recentSet.has(track.id)) {
      score -= 3.0;
    }
    if (skippedSet.has(track.id)) {
      score -= 8.0;
    }

    score += deterministicScoreJitter(track.id, rngSeed) * 1.4;
    return { track, score, artistKey: primaryArtist || track.artistId };
  });

  scored.sort((a, b) => b.score - a.score);

  // Enforce artist diversity: avoid consecutive same-artist tracks & cap per-artist frequency
  const remaining = [...scored];
  const ordered: Track[] = [];
  const artistCounts = new Map<string, number>();
  let lastArtist = seedPrimaryArtist || seedTrack.artistId;

  while (remaining.length > 0) {
    let pickIdx = remaining.findIndex((item) => {
      const count = artistCounts.get(item.artistKey) ?? 0;
      const cap = item.artistKey === (seedPrimaryArtist || seedTrack.artistId) ? 3 : 2;
      return item.artistKey !== lastArtist && count < cap;
    });
    if (pickIdx === -1) {
      pickIdx = remaining.findIndex((item) => item.artistKey !== lastArtist);
    }
    if (pickIdx === -1) {
      pickIdx = 0;
    }
    const [picked] = remaining.splice(pickIdx, 1);
    ordered.push(picked.track);
    artistCounts.set(picked.artistKey, (artistCounts.get(picked.artistKey) ?? 0) + 1);
    lastArtist = picked.artistKey;
  }

  return ordered;
}


interface TrackFeatureVector {
  num: number[];
  tokens: Map<string, number>;
}

function buildTrackFeatureVector(track: Track): TrackFeatureVector {
  const numericPlays = Number(String(track.plays || '0').replace(/[^0-9]/g, '')) || 0;
  const num = [
    Math.min(1.5, Math.max(0, (track.durationSec || 180) / 360)),
    track.releaseYear > 1950 ? Math.min(1.2, Math.max(0, (track.releaseYear - 1970) / 60)) : 0.75,
    Math.min(1.2, Math.log10(numericPlays + 1) / 9),
    track.explicit ? 0.5 : 0,
    Math.min(1.2, (track.synthRootHz || 220) / 500),
  ];

  const tokens = new Map<string, number>();
  const addToken = (tok: string, weight: number) => {
    if (!tok || tok.length < 2) return;
    tokens.set(tok, (tokens.get(tok) ?? 0) + weight);
  };

  addToken(`ver:${extractVersionTag(track.title)}`, 1.4);
  const artistNorm = normalizePrimaryArtist(track.artistName);
  if (artistNorm) addToken(`art:${artistNorm}`, 1.8);
  for (const w of normalizeSongTitleCore(track.title).split(' ')) {
    addToken(`t:${w}`, 0.7);
  }
  if (track.albumTitle) {
    for (const w of track.albumTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')) {
      addToken(`al:${w}`, 0.5);
    }
  }
  return { num, tokens };
}

function cosineSimVectors(a: TrackFeatureVector, b: TrackFeatureVector): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.num.length; i += 1) {
    dot += a.num[i] * b.num[i];
    normA += a.num[i] * a.num[i];
    normB += b.num[i] * b.num[i];
  }

  for (const [k, va] of a.tokens) {
    normA += va * va;
    const vb = b.tokens.get(k);
    if (vb) dot += va * vb;
  }
  for (const vb of b.tokens.values()) {
    normB += vb * vb;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function computeTrackCosineSimilarity(a: Track, b: Track): number {
  return cosineSimVectors(buildTrackFeatureVector(a), buildTrackFeatureVector(b));
}

export function recommendTracksByCosineSimilarity(params: {
  candidates: Track[];
  seedTracks: Track[];
  excludeIds?: Set<string>;
  skippedIds?: Set<string>;
  limit?: number;
}): Track[] {
  const {
    candidates,
    seedTracks,
    excludeIds = new Set<string>(),
    skippedIds = new Set<string>(),
    limit = 14,
  } = params;

  const unique = deduplicateTracksByIdentity(candidates).filter((t) => !excludeIds.has(t.id));
  if (unique.length === 0) return [];
  if (seedTracks.length === 0) return unique.slice(0, limit);

  // Build centroid taste vector from seed tracks (Content-Based Cosine Similarity)
  const seedVecs = seedTracks.slice(0, 12).map(buildTrackFeatureVector);
  const centroid: TrackFeatureVector = {
    num: [0, 0, 0, 0, 0],
    tokens: new Map<string, number>(),
  };
  for (const v of seedVecs) {
    for (let i = 0; i < centroid.num.length; i += 1) {
      centroid.num[i] += v.num[i] / seedVecs.length;
    }
    for (const [k, val] of v.tokens) {
      centroid.tokens.set(k, (centroid.tokens.get(k) ?? 0) + val / seedVecs.length);
    }
  }

  const scored = unique.map((track) => {
    const sim = cosineSimVectors(centroid, buildTrackFeatureVector(track));
    const penalty = skippedIds.has(track.id) ? -0.6 : 0;
    return {
      track,
      score: sim + penalty,
      artistKey: normalizePrimaryArtist(track.artistName) || track.artistId,
    };
  });
  scored.sort((a, b) => b.score - a.score);

  const out: Track[] = [];
  const remaining = [...scored];
  let lastArtist = '';
  while (remaining.length > 0 && out.length < limit) {
    let idx = remaining.findIndex((item) => item.artistKey !== lastArtist);
    if (idx === -1) idx = 0;
    const [picked] = remaining.splice(idx, 1);
    out.push(picked.track);
    lastArtist = picked.artistKey;
  }
  return out;
}
