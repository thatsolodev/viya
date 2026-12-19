import type { Artist, ListeningRecord, Track } from '../types/music';

export interface WrappedTopTrack {
  track: Track;
  plays: number;
}

export interface WrappedTopArtist {
  artistId: string;
  artistName: string;
  plays: number;
  imageUrl?: string;
}

export interface WrappedTrendBucket {
  label: string;
  plays: number;
}

export interface ViyaWrappedStats {
  totalPlays: number;
  totalDurationSec: number;
  uniqueTracksCount: number;
  uniqueArtistsCount: number;
  topTracks: WrappedTopTrack[];
  topArtists: WrappedTopArtist[];
  topGenres: Array<{ genre: string; plays: number }>;
  dailyTrend: WrappedTrendBucket[];
  monthlyTrend: WrappedTrendBucket[];
  recentlyDiscoveredArtists: WrappedTopArtist[];
  insights: string[];
}

export function computeViyaWrapped(
  history: ListeningRecord[],
  tracks: Track[],
  artists: Artist[],
  nowMs = Date.now()
): ViyaWrappedStats {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const artistMap = new Map(artists.map((a) => [a.id, a]));

  const trackCounts = new Map<string, number>();
  const artistCounts = new Map<string, { artistName: string; plays: number }>();
  const artistFirstHeard = new Map<string, number>();
  const genreCounts = new Map<string, number>();
  const dailyCounts = new Map<string, number>();
  const monthlyCounts = new Map<string, number>();

  let totalPlays = 0;
  let totalDurationSec = 0;
  const fourteenDaysAgo = nowMs - 14 * 24 * 60 * 60 * 1000;

  for (const rec of history) {
    const track = trackMap.get(rec.trackId);
    const plays = Math.max(1, rec.plays || 1);
    totalPlays += plays;
    totalDurationSec += (track?.durationSec ?? 180) * plays;

    trackCounts.set(rec.trackId, (trackCounts.get(rec.trackId) ?? 0) + plays);

    const aId = rec.artistId || track?.artistId || 'unknown';
    const aName = track?.artistName.split(',')[0].trim() || artistMap.get(aId)?.name || 'Unknown Artist';
    const prevArtist = artistCounts.get(aId);
    artistCounts.set(aId, {
      artistName: prevArtist?.artistName || aName,
      plays: (prevArtist?.plays ?? 0) + plays,
    });

    const first = artistFirstHeard.get(aId);
    if (first === undefined || rec.lastPlayedAt < first) {
      artistFirstHeard.set(aId, rec.lastPlayedAt);
    }

    const artistObj = artistMap.get(aId);
    if (artistObj?.genres) {
      for (const g of artistObj.genres) {
        if (g && g !== 'Spotify') {
          genreCounts.set(g, (genreCounts.get(g) ?? 0) + plays);
        }
      }
    }

    const d = new Date(rec.lastPlayedAt);
    if (!Number.isNaN(d.getTime())) {
      const dayKey = d.toISOString().slice(0, 10);
      const monthKey = d.toISOString().slice(0, 7);
      dailyCounts.set(dayKey, (dailyCounts.get(dayKey) ?? 0) + plays);
      monthlyCounts.set(monthKey, (monthlyCounts.get(monthKey) ?? 0) + plays);
    }
  }

  const topTracks: WrappedTopTrack[] = [];
  for (const [id, plays] of [...trackCounts.entries()].sort((a, b) => b[1] - a[1])) {
    const t = trackMap.get(id);
    if (t) topTracks.push({ track: t, plays });
    if (topTracks.length >= 10) break;
  }

  const topArtists: WrappedTopArtist[] = [...artistCounts.entries()]
    .sort((a, b) => b[1].plays - a[1].plays)
    .slice(0, 8)
    .map(([artistId, info]) => ({
      artistId,
      artistName: info.artistName,
      plays: info.plays,
      imageUrl: artistMap.get(artistId)?.imageUrl,
    }));

  const topGenres = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([genre, plays]) => ({ genre, plays }));

  const dailyTrend = [...dailyCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-7)
    .map(([label, plays]) => ({ label: label.slice(5), plays }));

  const monthlyTrend = [...monthlyCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([label, plays]) => ({ label, plays }));

  const recentlyDiscoveredArtists: WrappedTopArtist[] = [...artistFirstHeard.entries()]
    .filter(([, firstAt]) => firstAt >= fourteenDaysAgo)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([artistId]) => {
      const info = artistCounts.get(artistId);
      return {
        artistId,
        artistName: info?.artistName || artistMap.get(artistId)?.name || 'Artist',
        plays: info?.plays ?? 1,
        imageUrl: artistMap.get(artistId)?.imageUrl,
      };
    });

  const insights: string[] = [];
  if (totalPlays > 0) {
    const mins = Math.round(totalDurationSec / 60);
    insights.push(`You listened for ${mins} minutes across ${trackCounts.size} unique tracks.`);
  }
  if (topArtists[0]) {
    insights.push(`Your #1 artist is ${topArtists[0].artistName} (${topArtists[0].plays} plays).`);
  }
  if (recentlyDiscoveredArtists.length > 0) {
    insights.push(
      `You discovered ${recentlyDiscoveredArtists.length} new artists in the last 14 days.`
    );
  }

  return {
    totalPlays,
    totalDurationSec,
    uniqueTracksCount: trackCounts.size,
    uniqueArtistsCount: artistCounts.size,
    topTracks,
    topArtists,
    topGenres,
    dailyTrend,
    monthlyTrend,
    recentlyDiscoveredArtists,
    insights,
  };
}

export function formatWrappedShareText(stats: ViyaWrappedStats): string {
  const mins = Math.round(stats.totalDurationSec / 60);
  const topTrack = stats.topTracks[0]
    ? `${stats.topTracks[0].track.title} — ${stats.topTracks[0].track.artistName}`
    : 'N/A';
  const topArtist = stats.topArtists[0]?.artistName || 'N/A';
  return [
    'My Viya Wrapped',
    `Total Plays: ${stats.totalPlays} (${mins} min)`,
    `Top Track: ${topTrack}`,
    `Top Artist: ${topArtist}`,
    `Unique Artists: ${stats.uniqueArtistsCount}`,
  ].join('\n');
}
