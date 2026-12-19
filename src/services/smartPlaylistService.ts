import type { Artist, ListeningRecord, Track } from '../types/music';

export interface SmartPlaylistFilter {
  artistQuery?: string;
  genreQuery?: string;
  maxDurationSec?: number;
  historyOnly?: boolean;
}

export interface SmartPlaylist {
  id: string;
  title: string;
  subtitle: string;
  tracks: Track[];
}

export function filterSmartTracks(
  tracks: Track[],
  filter: SmartPlaylistFilter | undefined,
  artists: Artist[],
  historyIds: Set<string>
): Track[] {
  if (!filter) return tracks;
  const artistMap = new Map(artists.map((a) => [a.id, a]));
  const artistQ = filter.artistQuery?.trim().toLowerCase() || '';
  const genreQ = filter.genreQuery?.trim().toLowerCase() || '';

  return tracks.filter((t) => {
    if (filter.historyOnly && !historyIds.has(t.id)) return false;
    if (filter.maxDurationSec && t.durationSec > filter.maxDurationSec) return false;
    if (artistQ && !t.artistName.toLowerCase().includes(artistQ)) return false;
    if (genreQ) {
      const a = artistMap.get(t.artistId);
      const hasGenre = a?.genres?.some((g) => g.toLowerCase().includes(genreQ));
      if (!hasGenre) return false;
    }
    return true;
  });
}

export function buildSmartPlaylists(params: {
  catalogTracks: Track[];
  catalogArtists: Artist[];
  recentTracks: Track[];
  listeningHistory: ListeningRecord[];
  likedTrackIds: string[];
  followedArtistIds: string[];
  filter?: SmartPlaylistFilter;
  nowMs?: number;
}): SmartPlaylist[] {
  const {
    catalogTracks,
    catalogArtists,
    recentTracks,
    listeningHistory,
    likedTrackIds,
    followedArtistIds,
    filter,
    nowMs = Date.now(),
  } = params;

  const trackMap = new Map(catalogTracks.map((t) => [t.id, t]));
  for (const rt of recentTracks) {
    if (!trackMap.has(rt.id)) trackMap.set(rt.id, rt);
  }
  const allTracks = [...trackMap.values()];
  const historyMap = new Map(listeningHistory.map((h) => [h.trackId, h]));
  const historyIds = new Set(historyMap.keys());
  const likedSet = new Set(likedTrackIds);
  const followedSet = new Set(followedArtistIds);
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;

  const apply = (list: Track[]) => filterSmartTracks(list, filter, catalogArtists, historyIds);

  // 1. Recently Played
  const recentlyPlayed = apply(recentTracks).slice(0, 25);

  // 2. Most Played
  const mostPlayed = apply(
    [...listeningHistory]
      .sort((a, b) => b.plays - a.plays)
      .map((h) => trackMap.get(h.trackId))
      .filter((t): t is Track => Boolean(t))
  ).slice(0, 25);

  // 3. Forgotten Favorites (liked or >= 2 plays, not played in last 7 days)
  const forgottenFavorites = apply(
    allTracks.filter((t) => {
      const h = historyMap.get(t.id);
      const wasFavorite = likedSet.has(t.id) || (h && h.plays >= 2);
      if (!wasFavorite) return false;
      return !h || h.lastPlayedAt < sevenDaysAgo;
    })
  ).slice(0, 25);

  // 4. Discover Weekly (not in listeningHistory)
  const discoverWeekly = apply(
    allTracks.filter((t) => !historyIds.has(t.id))
  ).slice(0, 25);

  // 5. New Music (sorted by releaseYear desc)
  const newMusic = apply(
    [...allTracks].sort((a, b) => (b.releaseYear || 0) - (a.releaseYear || 0))
  ).slice(0, 25);

  // 6. Favorite Artists (followed or top-played artists)
  const topArtistIds = new Set(
    [...listeningHistory]
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 10)
      .map((h) => h.artistId)
  );
  const favoriteArtists = apply(
    allTracks.filter((t) => followedSet.has(t.artistId) || topArtistIds.has(t.artistId))
  ).slice(0, 25);

  // 7. Never Played
  const neverPlayed = apply(allTracks.filter((t) => !historyIds.has(t.id))).slice(0, 25);

  return [
    {
      id: 'smart-recently-played',
      title: 'Recently Played',
      subtitle: `${recentlyPlayed.length} tracks`,
      tracks: recentlyPlayed,
    },
    {
      id: 'smart-most-played',
      title: 'Most Played',
      subtitle: `${mostPlayed.length} tracks`,
      tracks: mostPlayed,
    },
    {
      id: 'smart-forgotten-favorites',
      title: 'Forgotten Favorites',
      subtitle: `${forgottenFavorites.length} tracks`,
      tracks: forgottenFavorites,
    },
    {
      id: 'smart-discover-weekly',
      title: 'Discover Weekly',
      subtitle: `${discoverWeekly.length} fresh tracks`,
      tracks: discoverWeekly,
    },
    {
      id: 'smart-new-music',
      title: 'New Music',
      subtitle: `${newMusic.length} latest tracks`,
      tracks: newMusic,
    },
    {
      id: 'smart-favorite-artists',
      title: 'Favorite Artists',
      subtitle: `${favoriteArtists.length} tracks`,
      tracks: favoriteArtists,
    },
    {
      id: 'smart-never-played',
      title: 'Never Played',
      subtitle: `${neverPlayed.length} unplayed tracks`,
      tracks: neverPlayed,
    },
  ];
}
