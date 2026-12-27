import type { Album, Artist, ArtistOverview, ListeningRecord, Playlist, Track } from '../types/music';
import { fetchSpotifyArtistOverview, searchSpotify } from './spotifyService';
import { deduplicateTracksByIdentity, rankAndDiversifyRadioTracks } from './songIdentity';
import { readPersisted, writePersisted } from '../utils/storage';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_FACTOR = 3;
const MAX_ARTISTS = 6;
const SUBJECTS = 3;
const MIN_CARDS = 3;
const NEW_RELEASE_DAYS = 120;
const MAX_NEW_RELEASES = 15;
const MAX_DAILY_MIXES = 4;
const TRACKS_OF_A_PLAYED_ARTIST = 5;
const SUGGESTED_ARTISTS = 4;
const TRACKS_OF_A_SUGGESTED_ARTIST = 3;
const SHARED_RELATED = 2;
const SONGS_OF_A_HALF_HEARD_ALBUM = 3;
const PLAYS_OF_A_HALF_HEARD_ALBUM = 2;
const MIN_ALBUM_CARDS = 2;

export interface RankedArtistSeed {
  artist: Artist;
  weight: number;
}

export interface MoreLikeRecommendation {
  subject: Artist;
  artists: Artist[];
}

export interface HomeRecommendations {
  dailyMixes: Playlist[];
  mixTracks: Track[];
  moreLike: MoreLikeRecommendation | null;
  newReleases: Album[];
  finishAlbums: Album[];
  discoveredArtists: Artist[];
}

export function comparableName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Deterministic PRNG (Mulberry32) so daily mixes stay stable within the same day like Meld. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed | 0;
  const nextRand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

function parseReleaseMs(album: Album): number | null {
  if (album.releaseDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(album.releaseDate);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      return Date.UTC(year, month, day);
    }
  }
  if (album.releaseYear >= 1900) {
    return Date.UTC(album.releaseYear, 0, 1);
  }
  return null;
}

/**
 * Ranks the user's top artists using Meld's weighted listening history formula
 * (recent plays weighted 3x over longer-term plays), supplemented by followed
 * artists, liked tracks, and catalog artists when history is still sparse.
 */
export function rankArtistSeeds(params: {
  listeningHistory: ListeningRecord[];
  followedArtistIds: string[];
  likedTrackIds: string[];
  catalogArtists: Artist[];
  catalogTracks: Track[];
}): RankedArtistSeed[] {
  const { listeningHistory, followedArtistIds, likedTrackIds, catalogArtists, catalogTracks } = params;

  const artistById = new Map<string, Artist>();
  const artistByName = new Map<string, Artist>();
  for (const a of catalogArtists) {
    artistById.set(a.id, a);
    artistByName.set(comparableName(a.name), a);
  }

  const ensureArtist = (id: string, name: string, fallbackArt?: string, accent?: string): Artist => {
    const existing = artistById.get(id) || artistByName.get(comparableName(name));
    if (existing) return existing;
    const created: Artist = {
      id,
      name,
      imageUrl: fallbackArt || '',
      monthlyListeners: 'Spotify Artist',
      verified: true,
      genres: ['Spotify'],
      bio: `${name} on Spotify.`,
      accentColor: accent || '#1ED760',
    };
    artistById.set(id, created);
    artistByName.set(comparableName(name), created);
    return created;
  };

  const weights = new Map<string, { artist: Artist; weight: number }>();
  const addWeight = (artist: Artist, delta: number) => {
    const prev = weights.get(artist.id);
    if (prev) {
      prev.weight += delta;
    } else {
      weights.set(artist.id, { artist, weight: delta });
    }
  };

  // 1. Listening history (recent plays count 3x)
  for (const rec of listeningHistory) {
    const primaryName = rec.artistName.split(',')[0].trim() || rec.artistName;
    const track = catalogTracks.find((t) => t.id === rec.trackId);
    const artist = ensureArtist(rec.artistId, primaryName, track?.artworkUrl, track?.accentColor);
    const score = rec.plays + RECENT_FACTOR * rec.recentPlays;
    addWeight(artist, score * 10);
  }

  // 2. Followed artists
  for (const artistId of followedArtistIds) {
    const artist = artistById.get(artistId);
    if (artist) addWeight(artist, 8);
  }

  // 3. Liked tracks
  for (const trackId of likedTrackIds) {
    const track = catalogTracks.find((t) => t.id === trackId);
    if (!track) continue;
    const primaryName = track.artistName.split(',')[0].trim() || track.artistName;
    const artist = ensureArtist(track.artistId, primaryName, track.artworkUrl, track.accentColor);
    addWeight(artist, 5);
  }

  // 4. Cold-start fallback: seed from catalog artists / tracks so Home feels alive immediately
  if (weights.size < MAX_ARTISTS) {
    for (const a of catalogArtists) {
      if (weights.size >= MAX_ARTISTS) break;
      if (!weights.has(a.id)) {
        addWeight(a, 1);
      }
    }
    for (const t of catalogTracks) {
      if (weights.size >= MAX_ARTISTS) break;
      const primaryName = t.artistName.split(',')[0].trim() || t.artistName;
      const a = ensureArtist(t.artistId, primaryName, t.artworkUrl, t.accentColor);
      if (!weights.has(a.id)) {
        addWeight(a, 0.5);
      }
    }
  }

  return Array.from(weights.values())
    .sort((a, b) => b.weight - a.weight || a.artist.name.localeCompare(b.artist.name))
    .slice(0, MAX_ARTISTS);
}

/**
 * Meld's connected-component artist clustering:
 * Two artists belong together if one is in the other's relatedArtists
 * OR they share >= SHARED_RELATED (2) related artists.
 */
export function groupRelatedArtists(overviews: ArtistOverview[]): ArtistOverview[][] {
  const indexOf = new Map<string, number>();
  overviews.forEach((ov, idx) => indexOf.set(ov.artist.id, idx));

  const relatedIdsOf = new Map<string, Set<string>>();
  for (const ov of overviews) {
    relatedIdsOf.set(
      ov.artist.id,
      new Set(ov.relatedArtists.map((r) => r.id))
    );
  }

  const together = (one: ArtistOverview, other: ArtistOverview): boolean => {
    const oneRelated = relatedIdsOf.get(one.artist.id) ?? new Set<string>();
    const otherRelated = relatedIdsOf.get(other.artist.id) ?? new Set<string>();
    if (oneRelated.has(other.artist.id) || otherRelated.has(one.artist.id)) {
      return true;
    }
    let shared = 0;
    for (const id of otherRelated) {
      if (oneRelated.has(id)) {
        shared += 1;
        if (shared >= SHARED_RELATED) return true;
      }
    }
    return false;
  };

  const groups: ArtistOverview[][] = [];
  for (const artistOv of overviews) {
    const joined = groups.filter((group) => group.some((member) => together(member, artistOv)));
    if (joined.length === 0) {
      groups.push([artistOv]);
    } else {
      const first = joined[0];
      for (let i = 1; i < joined.length; i += 1) {
        const other = joined[i];
        first.push(...other);
        const idx = groups.indexOf(other);
        if (idx >= 0) groups.splice(idx, 1);
      }
      first.push(artistOv);
    }
  }

  return groups.map((group) =>
    [...group].sort((a, b) => (indexOf.get(a.artist.id) ?? 0) - (indexOf.get(b.artist.id) ?? 0))
  );
}

/**
 * Builds Meld-powered Spotify-style Daily Mixes, "More like <Artist>",
 * "New releases for you", and "Jump back in" (half-heard albums).
 */
export async function generateMeldHomeRecommendations(params: {
  listeningHistory: ListeningRecord[];
  followedArtistIds: string[];
  likedTrackIds: string[];
  catalogArtists: Artist[];
  catalogTracks: Track[];
  now?: number;
}): Promise<HomeRecommendations> {
  const now = params.now ?? Date.now();
  const today = Math.floor(now / DAY_MS);

  const seeds = rankArtistSeeds(params);
  const overviewResults = await Promise.allSettled(
    seeds.map((s) => fetchSpotifyArtistOverview(s.artist))
  );

  const overviews: ArtistOverview[] = [];
  for (const res of overviewResults) {
    if (res.status === 'fulfilled' && res.value) {
      overviews.push(res.value);
    }
  }

  const heardArtistNames = new Set(
    seeds.map((s) => comparableName(s.artist.name))
  );

  // 1. Daily Mixes (Meld groupsOf + artistMix + suggested related artists' top tracks)
  const groups = groupRelatedArtists(overviews).slice(0, MAX_DAILY_MIXES);
  const dailyMixes: Playlist[] = [];
  const mixTracks: Track[] = [];
  const seenMixTrackIds = new Set<string>();

  // Fetch top tracks for suggested related artists in parallel
  const suggestedArtistsToFetch = new Map<string, Artist>();
  const groupSuggestedIds = new Map<number, Artist[]>();

  groups.forEach((group, groupIdx) => {
    const counts = new Map<string, { artist: Artist; count: number }>();
    for (const ov of group) {
      for (const rel of ov.relatedArtists) {
        if (heardArtistNames.has(comparableName(rel.name))) continue;
        const prev = counts.get(rel.id);
        if (prev) {
          prev.count += 1;
        } else {
          counts.set(rel.id, { artist: rel, count: 1 });
        }
      }
    }
    const topSuggested = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, SUGGESTED_ARTISTS)
      .map((item) => item.artist);

    groupSuggestedIds.set(groupIdx, topSuggested);
    for (const rel of topSuggested) {
      suggestedArtistsToFetch.set(rel.id, rel);
    }
  });

  const suggestedOverviewMap = new Map<string, ArtistOverview>();
  const suggestedResults = await Promise.allSettled(
    Array.from(suggestedArtistsToFetch.values()).map((a) => fetchSpotifyArtistOverview(a))
  );
  for (const res of suggestedResults) {
    if (res.status === 'fulfilled' && res.value) {
      suggestedOverviewMap.set(res.value.artist.id, res.value);
    }
  }

  groups.forEach((group, groupIdx) => {
    const lead = group[0].artist;
    const suggested = groupSuggestedIds.get(groupIdx) ?? [];

    const ownTracks = group.flatMap((ov) => ov.topTracks.slice(0, TRACKS_OF_A_PLAYED_ARTIST));
    const relatedTracks = suggested.flatMap((rel) => {
      const ov = suggestedOverviewMap.get(rel.id);
      return ov ? ov.topTracks.slice(0, TRACKS_OF_A_SUGGESTED_ARTIST) : [];
    });

    const combinedMap = new Map<string, Track>();
    for (const t of [...ownTracks, ...relatedTracks]) {
      if (!combinedMap.has(t.id)) combinedMap.set(t.id, t);
    }

    const shuffled = seededShuffle(
      Array.from(combinedMap.values()),
      today + hashString(lead.id)
    );

    if (shuffled.length === 0) return;

    for (const t of shuffled) {
      if (!seenMixTrackIds.has(t.id)) {
        seenMixTrackIds.add(t.id);
        mixTracks.push(t);
      }
    }

    const featuredNames = [
      lead.name,
      ...group.slice(1).map((g) => g.artist.name),
      ...suggested.map((s) => s.name),
    ]
      .filter(Boolean)
      .slice(0, 3);

    dailyMixes.push({
      id: `daily-mix-${groupIdx + 1}-${lead.id}`,
      title: `Daily Mix ${groupIdx + 1}`,
      description: `${featuredNames.join(', ')} and more`,
      creator: 'Made for you',
      artworkUrl: lead.imageUrl || shuffled[0]?.artworkUrl || '',
      accentColor: lead.accentColor,
      trackIds: shuffled.map((t) => t.id),
      savesCount: 'Made for you',
      category: 'made-for-you',
    });
  });

  // Unplayed Likes / Repeat Mix (from Meld's likesMix)
  if (params.likedTrackIds.length >= 3) {
    const likedTracks = params.likedTrackIds
      .map((id) => params.catalogTracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    if (likedTracks.length >= 3) {
      const shuffledLikes = seededShuffle(likedTracks, today + 991);
      dailyMixes.push({
        id: 'daily-mix-liked',
        title: 'On Repeat',
        description: 'Your favourite tracks and hidden gems',
        creator: 'Made for you',
        artworkUrl: shuffledLikes[0]?.artworkUrl || '',
        accentColor: shuffledLikes[0]?.accentColor || '#1ED760',
        trackIds: shuffledLikes.map((t) => t.id),
        savesCount: 'Made for you',
        category: 'made-for-you',
      });
    }
  }

  // 2. "More like <Artist>" (Meld's similar(), rotating daily among top 3 subjects)
  let moreLike: MoreLikeRecommendation | null = null;
  const candidates = overviews.slice(0, SUBJECTS);
  for (let step = 0; step < candidates.length; step += 1) {
    const subject = candidates[(today + step) % candidates.length];
    const seenRel = new Set<string>();
    const related = subject.relatedArtists.filter((rel) => {
      const key = comparableName(rel.name);
      if (heardArtistNames.has(key) || seenRel.has(rel.id)) return false;
      seenRel.add(rel.id);
      return true;
    });
    if (related.length >= MIN_CARDS) {
      moreLike = { subject: subject.artist, artists: related.slice(0, 10) };
      break;
    }
  }

  // 3. "New releases for you" (Meld's newReleases())
  const sinceMs = now - NEW_RELEASE_DAYS * DAY_MS;
  const releaseEntries: Array<{ album: Album; releasedMs: number }> = [];
  const seenReleaseIds = new Set<string>();
  for (const ov of overviews) {
    for (const album of ov.albums) {
      if (seenReleaseIds.has(album.id)) continue;
      const ms = parseReleaseMs(album);
      if (ms !== null && ms >= sinceMs) {
        seenReleaseIds.add(album.id);
        releaseEntries.push({ album, releasedMs: ms });
      }
    }
  }
  releaseEntries.sort((a, b) => b.releasedMs - a.releasedMs);
  const newReleases = releaseEntries.slice(0, MAX_NEW_RELEASES).map((e) => e.album);

  // 4. "Jump back in" / Finish these albums (Meld's halfHeardAlbums())
  const albumStats = new Map<
    string,
    { albumKey: string; albumTitle: string; artistName: string; distinctTracks: Set<string>; totalPlays: number }
  >();
  for (const rec of params.listeningHistory) {
    if (!rec.albumTitle || rec.albumTitle === 'Single') continue;
    const key = `${comparableName(rec.artistName)}/${comparableName(rec.albumTitle)}`;
    const existing = albumStats.get(key);
    if (existing) {
      existing.distinctTracks.add(comparableName(rec.title));
      existing.totalPlays += rec.plays;
    } else {
      albumStats.set(key, {
        albumKey: comparableName(rec.albumTitle),
        albumTitle: rec.albumTitle,
        artistName: rec.artistName,
        distinctTracks: new Set([comparableName(rec.title)]),
        totalPlays: rec.plays,
      });
    }
  }

  const finishAlbums: Album[] = [];
  const seenFinishIds = new Set<string>();
  const halfHeardCandidates = Array.from(albumStats.values())
    .filter(
      (st) =>
        st.distinctTracks.size <= SONGS_OF_A_HALF_HEARD_ALBUM &&
        st.totalPlays >= PLAYS_OF_A_HALF_HEARD_ALBUM
    )
    .sort((a, b) => b.totalPlays - a.totalPlays);

  for (const cand of halfHeardCandidates) {
    for (const ov of overviews) {
      const match = ov.albums.find(
        (al) =>
          (al.albumType === 'album' || !al.albumType) &&
          comparableName(al.title) === cand.albumKey
      );
      if (match && !seenFinishIds.has(match.id)) {
        seenFinishIds.add(match.id);
        finishAlbums.push(match);
        break;
      }
    }
  }

  const discoveredArtists = Array.from(
    new Map(
      [
        ...(moreLike?.artists ?? []),
        ...Array.from(suggestedArtistsToFetch.values()),
      ].map((a) => [a.id, a])
    ).values()
  );

  return {
    dailyMixes,
    mixTracks,
    moreLike,
    newReleases: newReleases.length >= MIN_CARDS ? newReleases : [],
    finishAlbums: finishAlbums.length >= MIN_ALBUM_CARDS ? finishAlbums : [],
    discoveredArtists,
  };
}

/**
 * Builds a Spotify-style Song Radio queue using Meld's artist overview + related artists' top tracks.
 */
function normalizeTitleForDedup(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s*[\(\[].*?[\)\]]/g, '')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

async function fetchSpotifyRadioFallbackTracks(seedTrack: Track): Promise<Track[]> {
  const primaryArtist = seedTrack.artistName.split(',')[0].trim();
  const seedNormTitle = normalizeTitleForDedup(seedTrack.title);
  const searchedTracks: Track[] = [];
  const existingIds = new Set<string>([seedTrack.id]);
  const seenTitles = new Set<string>(seedNormTitle ? [seedNormTitle] : []);

  const addUniqueTracks = (tracks: Track[]) => {
    for (const t of tracks) {
      if (existingIds.has(t.id)) continue;
      const norm = normalizeTitleForDedup(t.title);
      if (norm && (seenTitles.has(norm) || (seedNormTitle && norm.includes(seedNormTitle)))) {
        continue;
      }
      searchedTracks.push(t);
      existingIds.add(t.id);
      if (norm) seenTitles.add(norm);
    }
  };

  try {
    if (primaryArtist) {
      const artistRes = await searchSpotify(primaryArtist, 20);
      addUniqueTracks(artistRes.tracks);
      const mixRes = await searchSpotify(`${primaryArtist} radio`, 15);
      addUniqueTracks(mixRes.tracks);
    }
  } catch {
    // Fallback to local pool in caller
  }

  return seededShuffle(searchedTracks, Date.now());
}

export interface SongRadioContext {
  listeningHistory?: ListeningRecord[];
  likedTrackIds?: string[];
  skippedTrackIds?: string[];
  recentlyPlayedIds?: string[];
}

const RADIO_HISTORY_STORAGE_KEY = 'viya_radio_history_v1';

export class RadioRecommendationHistory {
  private recentIds: string[] = [];
  private readonly maxHistory = 500;
  private hydrated = false;
  private hydratePromise: Promise<void> | null = null;

  async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    if (!this.hydratePromise) {
      this.hydratePromise = readPersisted<string[]>(RADIO_HISTORY_STORAGE_KEY)
        .then((saved) => {
          if (Array.isArray(saved) && saved.length > 0) {
            const merged = [...saved.filter((id) => typeof id === 'string'), ...this.recentIds];
            this.recentIds = Array.from(new Set(merged)).slice(-this.maxHistory);
          }
        })
        .catch(() => {})
        .finally(() => {
          this.hydrated = true;
        });
    }
    return this.hydratePromise;
  }

  remember(tracks: Track[]): void {
    const ids = Array.from(new Set(tracks.map((t) => t.id).filter(Boolean)));
    if (!ids.length) return;
    const idSet = new Set(ids);
    this.recentIds = [...this.recentIds.filter((id) => !idSet.has(id)), ...ids].slice(
      -this.maxHistory
    );
    void writePersisted(RADIO_HISTORY_STORAGE_KEY, this.recentIds);
  }

  /**
   * Meld v1.0.3 strategy: prefer tracks not recommended in the last 500 radio picks;
   * if exhausted, sort remaining candidates by least-recently-recommended first.
   */
  prioritizeFresh(candidates: Track[]): Track[] {
    if (!this.recentIds.length || candidates.length <= 1) return candidates;
    const lastIndex = new Map<string, number>();
    this.recentIds.forEach((id, idx) => lastIndex.set(id, idx));

    const fresh = candidates.filter((t) => !lastIndex.has(t.id));
    if (fresh.length >= 10) {
      return fresh;
    }
    const stale = candidates
      .filter((t) => lastIndex.has(t.id))
      .sort((a, b) => (lastIndex.get(a.id) ?? -1) - (lastIndex.get(b.id) ?? -1));
    return [...fresh, ...stale];
  }
}

export const radioRecommendationHistory = new RadioRecommendationHistory();

export async function buildMeldSongRadioQueue(
  seedTrack: Track,
  fallbackPool: Track[],
  context?: SongRadioContext
): Promise<{ queue: Track[]; discoveredArtists: Artist[] }> {
  await radioRecommendationHistory.ensureHydrated();
  const primaryArtistName = seedTrack.artistName.split(',')[0].trim() || seedTrack.artistName;
  let seedArtist: Artist = {
    id: seedTrack.artistId,
    name: primaryArtistName,
    imageUrl: seedTrack.artworkUrl,
    monthlyListeners: 'Spotify Artist',
    verified: true,
    genres: ['Spotify'],
    bio: `${seedTrack.artistName} on Spotify.`,
    accentColor: seedTrack.accentColor,
  };

  let seedOverview = await fetchSpotifyArtistOverview(seedArtist);
  if (!seedOverview && primaryArtistName) {
    try {
      const artistSearch = await searchSpotify(primaryArtistName, 5);
      const resolvedArtist = artistSearch.artists.find((a) => a.id && a.id !== seedTrack.artistId) || artistSearch.artists[0];
      if (resolvedArtist) {
        seedArtist = resolvedArtist;
        seedOverview = await fetchSpotifyArtistOverview(resolvedArtist);
      }
    } catch {
      // Ignore artist resolution failure
    }
  }

  if (!seedOverview) {
    const searchedTracks = await fetchSpotifyRadioFallbackTracks(seedTrack);
    const prioritized = radioRecommendationHistory.prioritizeFresh([
      ...searchedTracks,
      ...fallbackPool,
    ]);
    const ranked = rankAndDiversifyRadioTracks({
      seedTrack,
      candidates: prioritized,
      listeningHistory: context?.listeningHistory,
      likedTrackIds: context?.likedTrackIds,
      skippedTrackIds: context?.skippedTrackIds,
      recentlyPlayedIds: context?.recentlyPlayedIds,
      rngSeed: Date.now(),
    });
    const outQueue = [seedTrack, ...ranked].slice(0, 40);
    radioRecommendationHistory.remember(outQueue.slice(1));
    return {
      queue: outQueue,
      discoveredArtists: [],
    };
  }

  const relatedToFetch = seedOverview.relatedArtists.slice(0, 5);
  const relatedResults = await Promise.allSettled(
    relatedToFetch.map((a) => fetchSpotifyArtistOverview(a))
  );

  const relatedTracks: Track[] = [];
  for (const res of relatedResults) {
    if (res.status === 'fulfilled' && res.value) {
      relatedTracks.push(...res.value.topTracks.slice(0, 4));
    }
  }

  const seedTop = seedOverview.topTracks.filter((t) => t.id !== seedTrack.id).slice(0, 5);
  const baseCandidates = deduplicateTracksByIdentity([...relatedTracks, ...seedTop], seedTrack);
  const extraSearchTracks =
    baseCandidates.length < 8 ? await fetchSpotifyRadioFallbackTracks(seedTrack) : [];

  const relatedArtistIds = new Set(relatedToFetch.map((a) => a.id));
  const prioritized = radioRecommendationHistory.prioritizeFresh([
    ...baseCandidates,
    ...extraSearchTracks,
    ...fallbackPool,
  ]);
  const ranked = rankAndDiversifyRadioTracks({
    seedTrack,
    candidates: prioritized,
    relatedArtistIds,
    listeningHistory: context?.listeningHistory,
    likedTrackIds: context?.likedTrackIds,
    skippedTrackIds: context?.skippedTrackIds,
    recentlyPlayedIds: context?.recentlyPlayedIds,
    rngSeed: Date.now(),
  });

  const outQueue = [seedTrack, ...ranked].slice(0, 40);
  radioRecommendationHistory.remember(outQueue.slice(1));
  return {
    queue: outQueue,
    discoveredArtists: relatedToFetch,
  };
}
