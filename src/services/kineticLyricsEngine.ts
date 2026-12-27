import { LyricLine } from '../types/music';

export interface TimedWord {
  line: number;
  word: string;
  start: number;
  end: number;
}

export type KineticThemeId = 'classic' | 'pop-grid' | 'focus-zoom';

export const POP_GRID_PALETTE = {
  light: {
    background: '#F7F7F7',
    gridLine: 'rgba(120, 124, 132, 0.24)',
    words: ['#161616', '#C8143C', '#A87900', '#161616', '#1F3A9E'],
  },
  dark: {
    background: '#08080A',
    gridLine: 'rgba(255, 255, 255, 0.12)',
    words: ['#FFFFFF', '#FF3358', '#F2C811', '#FFFFFF', '#5B8CFF'],
  },
} as const;

export const FOCUS_ZOOM_PALETTE = {
  light: {
    background: '#FFFFFF',
    vignette: 'rgba(203, 213, 225, 0.45)',
    vignetteNativeBorder: 'rgba(148, 163, 184, 0.16)',
    teal: '#1F7A99',
    grey: '#7C828D',
    black: '#111315',
    editorBg: 'rgba(255, 255, 255, 0.94)',
  },
  dark: {
    background: '#08080A',
    vignette: 'rgba(255, 255, 255, 0.08)',
    vignetteNativeBorder: 'rgba(255, 255, 255, 0.07)',
    teal: '#2BB3D6',
    grey: '#6B7280',
    black: '#FFFFFF',
    editorBg: 'rgba(18, 18, 22, 0.94)',
  },
  handleBlue: '#2563EB',
  axisRed: '#EF4444',
  axisGreen: '#22C55E',
  arcYellow: '#EAB308',
} as const;

/**
 * Deterministic 32-bit FNV-1a hash -> Mulberry32 PRNG seeded by song ID.
 */
export function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Validates and normalizes word-level timed lyrics JSON:
 * [{ "line": 0, "word": "...", "start": 1.20, "end": 1.55 }]
 */
export function parseWordTimedJson(input: unknown): TimedWord[] {
  if (!Array.isArray(input)) return [];
  const out: TimedWord[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const word = typeof rec.word === 'string' ? rec.word.trim() : '';
    const line = typeof rec.line === 'number' && Number.isFinite(rec.line) ? rec.line : 0;
    const start = typeof rec.start === 'number' && Number.isFinite(rec.start) ? rec.start : -1;
    const end = typeof rec.end === 'number' && Number.isFinite(rec.end) ? rec.end : -1;
    if (word && start >= 0 && end > start) {
      out.push({ line, word, start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Splits line-level LRC ({ timeSec, text }[]) into word-level TimedWord[],
 * allocating each line's duration across its words proportional to character length.
 */
export function lrcLinesToTimedWords(
  lines: LyricLine[],
  trackDurationSec = 0
): TimedWord[] {
  const valid = lines.filter((l) => l.timeSec >= 0 && l.text.trim().length > 0);
  if (!valid.length) return [];

  const result: TimedWord[] = [];
  for (let lineIdx = 0; lineIdx < valid.length; lineIdx++) {
    const current = valid[lineIdx];
    const next = valid[lineIdx + 1];
    const lineStart = current.timeSec;
    const fallbackEnd =
      trackDurationSec > lineStart + 1.5
        ? Math.min(trackDurationSec, lineStart + 5.5)
        : lineStart + 4.0;
    const lineEnd = next
      ? Math.max(lineStart + 0.6, Math.min(next.timeSec, lineStart + 8.0))
      : fallbackEnd;
    const lineDur = Math.max(0.5, lineEnd - lineStart);

    const rawWords = current.text.trim().split(/\s+/).filter(Boolean);
    if (!rawWords.length) continue;

    // Weight each word by its character length (+1 base weight so short words stay readable)
    const weights = rawWords.map((w) => Math.max(2, w.length + 1));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);

    let cursor = lineStart;
    for (let wi = 0; wi < rawWords.length; wi++) {
      const slice = (weights[wi] / totalWeight) * lineDur;
      const start = cursor;
      const end = wi === rawWords.length - 1 ? lineEnd : cursor + slice;
      result.push({
        line: lineIdx,
        word: rawWords[wi],
        start: Number(start.toFixed(3)),
        end: Number(Math.max(start + 0.12, end).toFixed(3)),
      });
      cursor = end;
    }
  }
  return result;
}

export interface PopGridWordNode extends TimedWord {
  index: number;
  pageIndex: number;
  displayText: string;
  color: string;
  fontSize: number;
  rotationDeg: number;
  staggerY: number;
}

export interface PopGridLineRow {
  lineNumber: number;
  words: PopGridWordNode[];
}

export interface PopGridPage {
  pageIndex: number;
  startTime: number;
  endTime: number;
  lines: PopGridLineRow[];
  nodes: PopGridWordNode[];
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Rough rendered width of a bold word. Capitals are wider than lowercase. */
function estimateWordWidth(text: string, fontSize: number): number {
  const isUpper = text === text.toUpperCase();
  return Math.max(2, text.length) * fontSize * (isUpper ? 0.72 : 0.62);
}

/** Rough height of a whole page once rows wrap. */
function estimatePageHeight(lines: PopGridLineRow[], usableW: number): number {
  let total = 0;
  for (const row of lines) {
    let rows = 1;
    let x = 0;
    let tallest = 0;
    for (const n of row.words) {
      const gap = n.fontSize * 0.3;
      const w = estimateWordWidth(n.displayText, n.fontSize);
      if (x > 0 && x + gap + w > usableW) {
        rows++;
        x = w;
      } else {
        x += (x > 0 ? gap : 0) + w;
      }
      tallest = Math.max(tallest, n.fontSize);
    }
    total += rows * tallest * 1.3;
  }
  return total;
}

/**
 * Builds seeded Pop Grid collage pages (2-3 lines per page), sized to the viewport.
 * Pass the size of the lyrics container and rebuild when it changes.
 */
export function buildPopGridPages(
  words: TimedWord[],
  songId: string,
  viewportW: number,
  viewportH: number,
  isDark = false
): PopGridPage[] {
  if (!words.length) return [];
  const rng = createSeededRng(`${songId}:pop-grid`);

  // Smaller side padding on phones, roomier on large screens
  const padding = clamp(Math.round(viewportW * 0.06), 16, 96);
  const usableW = Math.max(160, viewportW - padding * 2);
  const usableH = Math.max(160, viewportH - padding * 2);

  // 1.0 on a typical phone, grows up to 2.6x on tablets and desktops
  const screenScale = clamp(Math.min(usableW / 340, usableH / 420), 0.75, 2.6);

  // Group into pages of 2-3 lines (always 2 on short screens, e.g. landscape phones)
  const extraLine = rng() > 0.55 ? 1 : 0;
  const linesPerPage = usableH < 360 ? 2 : 2 + extraLine;
  const pageBuckets = new Map<number, TimedWord[]>();
  const minLine = words[0].line;

  for (const w of words) {
    const pageIndex = Math.floor(Math.max(0, w.line - minLine) / linesPerPage);
    const list = pageBuckets.get(pageIndex) || [];
    list.push(w);
    pageBuckets.set(pageIndex, list);
  }

  const paletteCycle = isDark ? POP_GRID_PALETTE.dark.words : POP_GRID_PALETTE.light.words;

  const pages: PopGridPage[] = [];
  let globalIdx = 0;

  for (const [pageIndex, pageWords] of Array.from(pageBuckets.entries()).sort(
    (a, b) => a[0] - b[0]
  )) {
    const lineMap = new Map<number, PopGridWordNode[]>();
    const nodes: PopGridWordNode[] = [];
    const densityScale = pageWords.length > 10 ? 0.76 : pageWords.length > 7 ? 0.88 : 1.0;

    for (let i = 0; i < pageWords.length; i++) {
      const w = pageWords[i];
      const roll = rng();
      const displayText =
        roll < 0.45
          ? w.word.toUpperCase()
          : roll < 0.72
            ? w.word.toLowerCase()
            : w.word;

      const baseSize = (26 + rng() * 18) * densityScale * screenScale;
      // Largest size at which this single word still fits the width
      const maxSizeForLen = (usableW * 0.9) / estimateWordWidth(displayText, 1);
      const fontSize = Math.floor(Math.max(10, Math.min(baseSize, maxSizeForLen)));

      const staggerY = Math.round((rng() - 0.5) * 8 * screenScale);
      // Gentler tilt on narrow screens so words don't collide
      const maxTilt = usableW < 400 ? 5 : 7;
      const rotationDeg = Number(((rng() - 0.5) * maxTilt).toFixed(1));
      const color = paletteCycle[Math.floor(rng() * paletteCycle.length)];

      const node: PopGridWordNode = {
        ...w,
        index: globalIdx++,
        pageIndex,
        displayText,
        color,
        fontSize,
        rotationDeg,
        staggerY,
      };
      nodes.push(node);

      const row = lineMap.get(w.line) || [];
      row.push(node);
      lineMap.set(w.line, row);
    }

    const lines: PopGridLineRow[] = Array.from(lineMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([lineNumber, rowWords]) => ({ lineNumber, words: rowWords }));

    // Shrink the whole page if wrapped rows would overflow vertically
    for (let pass = 0; pass < 8 && estimatePageHeight(lines, usableW) > usableH; pass++) {
      for (const n of nodes) {
        n.fontSize = Math.max(10, Math.floor(n.fontSize * 0.9));
      }
    }

    pages.push({
      pageIndex,
      startTime: pageWords[0].start,
      endTime: pageWords[pageWords.length - 1].end,
      lines,
      nodes,
    });
  }

  return pages;
}

export interface FocusZoomLine {
  lineNumber: number;
  words: Array<
    TimedWord & {
      index: number;
      isEditorCutout: boolean;
    }
  >;
  startTime: number;
  endTime: number;
}

/**
 * Font size for one Focus Zoom line. Call from the renderer with the container size.
 */
export function getFocusZoomFontSize(
  line: FocusZoomLine,
  viewportW: number,
  viewportH: number
): number {
  const usableW = Math.max(160, viewportW * 0.86);
  const base = clamp(Math.min(viewportW * 0.095, viewportH * 0.09), 22, 96);
  const longest = Math.max(1, ...line.words.map((w) => w.word.length));
  const fitLongest = usableW / (Math.max(2, longest) * 0.68);
  return Math.floor(Math.max(12, Math.min(base, fitLongest)));
}

export function buildFocusZoomLines(words: TimedWord[], songId: string): FocusZoomLine[] {
  if (!words.length) return [];
  const rng = createSeededRng(`${songId}:focus-zoom`);
  const lineMap = new Map<number, FocusZoomLine>();

  let globalIdx = 0;
  let lastCutoutIdx = -10;

  for (const w of words) {
    const dur = w.end - w.start;
    // Long-held word (>= 0.85s) occasionally triggers the design-editor selection box cutout
    const eligible = dur >= 0.85 && w.word.length >= 3 && globalIdx - lastCutoutIdx >= 6;
    const isEditorCutout = eligible && rng() > 0.35;
    if (isEditorCutout) {
      lastCutoutIdx = globalIdx;
    }

    const existing = lineMap.get(w.line);
    const entry = { ...w, index: globalIdx++, isEditorCutout };
    if (existing) {
      existing.words.push(entry);
      existing.endTime = Math.max(existing.endTime, w.end);
    } else {
      lineMap.set(w.line, {
        lineNumber: w.line,
        words: [entry],
        startTime: w.start,
        endTime: w.end,
      });
    }
  }

  return Array.from(lineMap.values()).sort((a, b) => a.lineNumber - b.lineNumber);
}

/**
 * Built-in demo timed lyrics with varied word timings (including long-held words)
 * so users can preview both Pop Grid and Focus Zoom at any time.
 */
export const DEMO_TIMED_WORDS: TimedWord[] = [
  { line: 0, word: 'Neon', start: 0.0, end: 0.45 },
  { line: 0, word: 'lights', start: 0.45, end: 0.95 },
  { line: 0, word: 'collide', start: 0.95, end: 1.95 },
  { line: 1, word: 'in', start: 1.95, end: 2.2 },
  { line: 1, word: 'the', start: 2.2, end: 2.45 },
  { line: 1, word: 'midnight', start: 2.45, end: 3.15 },
  { line: 1, word: 'air', start: 3.15, end: 4.1 },
  { line: 2, word: 'Every', start: 4.1, end: 4.55 },
  { line: 2, word: 'beat', start: 4.55, end: 5.05 },
  { line: 2, word: 'echoes', start: 5.05, end: 5.65 },
  { line: 2, word: 'forever', start: 5.65, end: 6.9 },
  { line: 3, word: 'Hold', start: 6.9, end: 7.35 },
  { line: 3, word: 'the', start: 7.35, end: 7.6 },
  { line: 3, word: 'signal', start: 7.6, end: 8.2 },
  { line: 3, word: 'steady', start: 8.2, end: 9.2 },
  { line: 4, word: 'Weightless', start: 9.2, end: 10.35 },
  { line: 4, word: 'in', start: 10.35, end: 10.6 },
  { line: 4, word: 'the', start: 10.6, end: 10.85 },
  { line: 4, word: 'afterglow', start: 10.85, end: 12.1 },
];
