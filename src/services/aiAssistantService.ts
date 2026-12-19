import { Platform } from 'react-native';
import type { Artist, ListeningRecord, Track } from '../types/music';
import { buildMeldSongRadioQueue } from './recommendationEngine';
import { discoverSpotifyCatalog, searchSpotify } from './spotifyService';
import { fetchWithTimeout, getProxyBaseUrl } from '../utils/network';

export interface AiMusicRequest {
  prompt: string;
  currentTrack?: Track | null;
  likedTrackIds?: string[];
  skippedTrackIds?: string[];
  listeningHistory?: ListeningRecord[];
  catalogTracks?: Track[];
  catalogArtists?: Artist[];
}

export interface AiMusicResponse {
  message: string;
  tracks: Track[];
  playlistTitle: string;
  source: 'ai-backend' | 'local-fallback';
  queriesUsed: string[];
}

export interface ParsedMusicIntent {
  queries: string[];
  playlistTitle: string;
  summary: string;
  useSimilarToCurrent: boolean;
}

const INTENT_RULES: Array<{
  pattern: RegExp;
  queries: string[];
  title: string;
  summary: string;
}> = [
  {
    pattern: /late[\s-]?night|drive|midnight|cruis/i,
    queries: ['late night drive synthwave chill', 'midnight drive indie lo-fi', 'The Weeknd chill'],
    title: 'Late-Night Drive',
    summary: 'Atmospheric, smooth tracks curated for a late-night drive.',
  },
  {
    pattern: /cod(ing|e)|focus|study|deep work|programming/i,
    queries: ['lofi beats coding focus', 'instrumental chill electronic study', 'ambient focus music'],
    title: 'Deep Focus & Coding',
    summary: 'Steady, distraction-free beats to stay in flow.',
  },
  {
    pattern: /gym|workout|energetic|hype|run|pump/i,
    queries: ['workout hype hip hop edm', 'high energy gym phonk', 'Punjabi workout hits'],
    title: 'High-Energy Gym Mix',
    summary: 'High-tempo, hard-hitting tracks to power your workout.',
  },
  {
    pattern: /hindi\s*indie|indie\s*hindi|relaxing\s*hindi|prateek|anuv/i,
    queries: ['Prateek Kuhad indie', 'Anuv Jain relaxing hindi indie', 'Indian indie acoustic chill'],
    title: 'Relaxing Hindi Indie',
    summary: 'Warm acoustic and indie Hindi songs to unwind to.',
  },
  {
    pattern: /underrated|hidden\s*gem|discover|indie/i,
    queries: ['underrated indie artists 2025', 'hidden gem indie pop', 'alternative indie discovery'],
    title: 'Underrated Gems',
    summary: 'Fresh, lesser-known tracks from independent artists.',
  },
  {
    pattern: /sad|heartbreak|rain|melancholy|emotional/i,
    queries: ['sad acoustic ballads', 'Arijit Singh soulful', 'melancholic indie'],
    title: 'Rainy Day & Soulful',
    summary: 'Emotional, stripped-back tracks for quiet moments.',
  },
];

export function parseMusicIntent(prompt: string, currentTrack?: Track | null): ParsedMusicIntent {
  const clean = prompt.trim();
  if (/similar|like this|more like|vibe like/i.test(clean) && currentTrack) {
    const artist = currentTrack.artistName.split(',')[0].trim();
    return {
      queries: [`${artist} radio`, `${artist} top tracks`],
      playlistTitle: `More Like ${currentTrack.title}`,
      summary: `Tracks with a similar sound and artist neighborhood to "${currentTrack.title}".`,
      useSimilarToCurrent: true,
    };
  }

  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(clean)) {
      return {
        queries: rule.queries,
        playlistTitle: rule.title,
        summary: rule.summary,
        useSimilarToCurrent: false,
      };
    }
  }

  // Generic natural-language query cleanup
  const stripped = clean
    .replace(/^(play|give me|find|recommend|create|make|build)\s+(a\s+|some\s+|me\s+)?/i, '')
    .replace(/\b(playlist|songs|music|tracks)\b/gi, '')
    .trim();
  const q = stripped || clean || 'top hits';
  return {
    queries: [q],
    playlistTitle: stripped ? `AI Mix: ${stripped.slice(0, 28)}` : 'AI Mix',
    summary: `Real tracks matched for "${clean}".`,
    useSimilarToCurrent: false,
  };
}

export function validateAiTracks(
  candidates: Track[],
  skippedIds: Set<string>,
  likedIds: Set<string>,
  limit = 18
): Track[] {
  const seen = new Set<string>();
  const valid: Track[] = [];
  for (const t of candidates) {
    if (!t || !t.id || !t.title || !t.artistName) continue;
    if (seen.has(t.id) || skippedIds.has(t.id)) continue;
    seen.add(t.id);
    valid.push(t);
  }
  // Boost liked tracks/artists slightly without dropping discovery
  valid.sort((a, b) => (likedIds.has(b.id) ? 1 : 0) - (likedIds.has(a.id) ? 1 : 0));
  return valid.slice(0, limit);
}

export async function askMusicAssistant(req: AiMusicRequest): Promise<AiMusicResponse> {
  const intent = parseMusicIntent(req.prompt, req.currentTrack);
  let queries = [...intent.queries];
  let message = intent.summary;
  let playlistTitle = intent.playlistTitle;
  let source: 'ai-backend' | 'local-fallback' = 'local-fallback';

  // 1. Try secure backend AI endpoint (keys live only on backend, never in frontend)
  if (Platform.OS === 'web' || process.env.EXPO_PUBLIC_PROXY_URL) {
    try {
      const res = await fetchWithTimeout(
        `${getProxyBaseUrl()}/api/ai-music`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: req.prompt,
            currentTrackTitle: req.currentTrack?.title,
            currentTrackArtist: req.currentTrack?.artistName,
          }),
        },
        6000
      );
      if (res.ok) {
        const data = (await res.json()) as {
          fallback?: boolean;
          message?: string;
          playlistTitle?: string;
          searchQueries?: string[];
        };
        if (!data.fallback && Array.isArray(data.searchQueries) && data.searchQueries.length > 0) {
          queries = data.searchQueries.filter((q) => typeof q === 'string' && q.trim()).slice(0, 4);
          if (typeof data.message === 'string' && data.message.trim()) message = data.message.trim();
          if (typeof data.playlistTitle === 'string' && data.playlistTitle.trim()) {
            playlistTitle = data.playlistTitle.trim();
          }
          source = 'ai-backend';
        }
      }
    } catch {
      // Graceful fallback to local intent engine
    }
  }

  // 2. Resolve every track against real providers (never invent IDs or URLs)
  const collected: Track[] = [];
  if (intent.useSimilarToCurrent && req.currentTrack) {
    try {
      const radio = await buildMeldSongRadioQueue(req.currentTrack, req.catalogTracks || []);
      collected.push(...radio.queue.filter((t) => t.id !== req.currentTrack?.id));
    } catch {
      // continue to search queries
    }
  }

  const searchResults = await Promise.allSettled(queries.map((q) => searchSpotify(q, 10)));
  for (const r of searchResults) {
    if (r.status === 'fulfilled') {
      collected.push(...r.value.tracks);
    }
  }

  if (collected.length === 0) {
    try {
      const discovered = await discoverSpotifyCatalog();
      collected.push(...discovered.tracks);
    } catch {
      if (req.catalogTracks) collected.push(...req.catalogTracks);
    }
  }

  const skippedSet = new Set(req.skippedTrackIds || []);
  const likedSet = new Set(req.likedTrackIds || []);
  const validated = validateAiTracks(collected, skippedSet, likedSet, 18);

  return {
    message:
      validated.length > 0
        ? message
        : 'Could not find matching tracks right now. Try another mood or artist.',
    tracks: validated,
    playlistTitle,
    source,
    queriesUsed: queries,
  };
}
