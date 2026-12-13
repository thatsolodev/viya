export type MatchConfidence = 'high' | 'low' | 'none';
export type CandidateKind = 'song' | 'video';

export interface MatchQuery {
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  explicit?: boolean;
}

export interface MatchCandidate {
  id: string;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  kind: CandidateKind;
  artworkUrl?: string;
  explicit?: boolean;
}

export interface ScoredCandidate {
  candidate: MatchCandidate;
  total: number;
  confidence: MatchConfidence;
}

const TITLE_WEIGHT = 0.45;
const ARTIST_WEIGHT = 0.3;
const DURATION_WEIGHT = 0.2;
const ALBUM_WEIGHT = 0.05;

const MIN_TITLE = 0.65;
const MIN_TITLE_HIGH = 0.8;
const MIN_ARTIST = 0.5;
const DURATION_HIGH_LIMIT_MS = 15_000;
const DURATION_REJECT_LIMIT_MS = 45_000;
const DURATION_SCALE_MS = 12_000;

const EXTRAS_MISMATCH = 0.1;
const UNKNOWN_DURATION = 0.5;
const VIDEO_PENALTY = 0.05;
const EXPLICIT_PENALTY = 0.05;

export const ACCEPT_THRESHOLD = 0.8;
export const LOW_CONFIDENCE_THRESHOLD = 0.65;

const VERSION_MARKERS = [
  'live',
  'remix',
  'acoustic',
  'cover',
  'karaoke',
  'instrumental',
  'sped up',
  'slowed',
  'demo',
  'unplugged',
  'extended',
] as const;

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTitle(raw: string): {
  primary: string;
  extras: string;
  featured: string[];
  markers: Set<string>;
} {
  const featured: string[] = [];
  const featRegex = /(?:\(|\[|\s)(?:feat\.?|ft\.?|with)\s+([^)\]]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = featRegex.exec(raw)) !== null) {
    m[1]
      .split(/,|&|\band\b/i)
      .map((s) => normalizeText(s))
      .filter(Boolean)
      .forEach((a) => featured.push(a));
  }

  const strippedNoise = raw
    .replace(/\((?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video)|lyrics?|visualizer|hd|4k)\)/gi, '')
    .replace(/\[(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video)|lyrics?|visualizer|hd|4k)\]/gi, '');

  const bracketMatches: string[] = [];
  const withoutBrackets = strippedNoise.replace(/[([]([^)\]]+)[)\]]/g, (_, inner) => {
    const clean = normalizeText(inner);
    if (clean && !/^(?:feat|ft|with)\b/.test(clean)) {
      bracketMatches.push(clean);
    }
    return ' ';
  });

  const primary = normalizeText(
    withoutBrackets.replace(/(?:\bfeat\.?|\bft\.?)\s+.*$/i, '')
  );
  const extras = bracketMatches.join(' ');

  const fullNorm = normalizeText(raw);
  const markers = new Set<string>();
  for (const marker of VERSION_MARKERS) {
    if (new RegExp(`\\b${marker}\\b`, 'i').test(fullNorm)) {
      markers.add(marker);
    }
  }

  return { primary, extras, featured, markers };
}

function splitArtists(raw: string): string[] {
  return raw
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)
    .map((s) => normalizeText(s))
    .filter(Boolean);
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return Math.max(0.75, ratio);
  }
  const tokensA = new Set(a.split(' ').filter(Boolean));
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (!tokensA.size || !tokensB.size) return 0;
  let overlap = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) overlap += 1;
  });
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

function artistSimilarity(wanted: string[], actual: string[]): number {
  if (!wanted.length || !actual.length) return 0;
  let bestSum = 0;
  for (const w of wanted) {
    let best = 0;
    for (const a of actual) {
      best = Math.max(best, similarity(w, a));
    }
    bestSum += best;
  }
  return bestSum / wanted.length;
}

export function scoreCandidate(query: MatchQuery, candidate: MatchCandidate): ScoredCandidate {
  const qTitle = parseTitle(query.title);
  const qArtists = Array.from(
    new Set([...query.artists.flatMap(splitArtists), ...qTitle.featured])
  );
  const qAlbum = query.album ? parseTitle(query.album).primary : '';

  const cTitle = parseTitle(candidate.title);
  const cArtists = Array.from(
    new Set([...candidate.artists.flatMap(splitArtists), ...cTitle.featured])
  );

  const qFull = qTitle.extras ? `${qTitle.primary} ${qTitle.extras}` : qTitle.primary;
  const cFull = cTitle.extras ? `${cTitle.primary} ${cTitle.extras}` : cTitle.primary;

  const titleScore = Math.max(
    similarity(qFull, cFull),
    similarity(qTitle.primary, cTitle.primary) -
      (qTitle.extras === cTitle.extras ? 0 : EXTRAS_MISMATCH)
  );

  const artistScore = qArtists.length > 0 ? artistSimilarity(qArtists, cArtists) : null;

  const deltaMs =
    query.durationMs && query.durationMs > 0 && candidate.durationMs && candidate.durationMs > 0
      ? Math.abs(query.durationMs - candidate.durationMs)
      : null;

  const durationScore =
    deltaMs !== null
      ? Math.exp(-Math.pow(deltaMs / DURATION_SCALE_MS, 2))
      : null;

  const cAlbum = candidate.album ? parseTitle(candidate.album).primary : '';
  const albumScore = qAlbum && cAlbum ? similarity(qAlbum, cAlbum) : null;

  // One-sided version marker penalty
  let markerPenalty = 0;
  qTitle.markers.forEach((m) => {
    if (!cTitle.markers.has(m)) markerPenalty += 0.12;
  });
  cTitle.markers.forEach((m) => {
    if (!qTitle.markers.has(m)) markerPenalty += 0.12;
  });

  const signals: Array<[number, number]> = [
    [TITLE_WEIGHT, titleScore],
    [DURATION_WEIGHT, durationScore ?? UNKNOWN_DURATION],
  ];
  if (artistScore !== null) signals.push([ARTIST_WEIGHT, artistScore]);
  if (albumScore !== null) signals.push([ALBUM_WEIGHT, albumScore]);

  const weightSum = signals.reduce((acc, [w]) => acc + w, 0);
  const weighted = signals.reduce((acc, [w, s]) => acc + w * s, 0) / weightSum;

  const explicitMismatch =
    query.explicit !== undefined &&
    candidate.explicit !== undefined &&
    query.explicit !== candidate.explicit;

  const penalty =
    markerPenalty +
    (candidate.kind === 'video' ? VIDEO_PENALTY : 0) +
    (explicitMismatch ? EXPLICIT_PENALTY : 0);

  const total = Math.max(0, Math.min(1, weighted - penalty));

  const rejected =
    titleScore < MIN_TITLE ||
    (artistScore !== null && artistScore < MIN_ARTIST) ||
    (deltaMs !== null && deltaMs > DURATION_REJECT_LIMIT_MS) ||
    total < LOW_CONFIDENCE_THRESHOLD;

  const verified =
    titleScore >= MIN_TITLE_HIGH &&
    artistScore !== null &&
    deltaMs !== null &&
    deltaMs <= DURATION_HIGH_LIMIT_MS;

  const confidence: MatchConfidence = rejected
    ? 'none'
    : verified && total >= ACCEPT_THRESHOLD
      ? 'high'
      : 'low';

  return { candidate, total, confidence };
}

export function rankCandidates(
  query: MatchQuery,
  candidates: MatchCandidate[]
): ScoredCandidate[] {
  const rankOrder: Record<MatchConfidence, number> = { high: 0, low: 1, none: 2 };
  return candidates
    .map((c) => scoreCandidate(query, c))
    .sort((a, b) => {
      const confDiff = rankOrder[a.confidence] - rankOrder[b.confidence];
      if (confDiff !== 0) return confDiff;
      return b.total - a.total;
    });
}

export function bestCandidate(
  query: MatchQuery,
  candidates: MatchCandidate[]
): ScoredCandidate | null {
  const ranked = rankCandidates(query, candidates);
  const first = ranked[0];
  if (!first || first.confidence === 'none') return null;
  return first;
}
