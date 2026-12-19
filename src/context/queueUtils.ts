import type { RepeatMode, Track } from '../types/music';

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function shuffleQueueTail(queue: Track[], currentIndex: number, rng: () => number = Math.random): Track[] {
  if (queue.length <= currentIndex + 2) return queue;
  const head = queue.slice(0, currentIndex + 1);
  const tail = shuffleArray(queue.slice(currentIndex + 1), rng);
  return [...head, ...tail];
}

export function insertTrackNext(queue: Track[], currentIndex: number, track: Track): Track[] {
  if (queue.length === 0) return [track];
  const insertAt = Math.min(queue.length, Math.max(0, currentIndex + 1));
  return [...queue.slice(0, insertAt), track, ...queue.slice(insertAt)];
}

export function removeTrackAtOrById(
  queue: Track[],
  currentIndex: number,
  trackId: string
): { queue: Track[]; currentIndex: number } {
  const idx = queue.findIndex((t, i) => i !== currentIndex && t.id === trackId);
  if (idx === -1) return { queue, currentIndex };
  const nextQueue = [...queue.slice(0, idx), ...queue.slice(idx + 1)];
  const nextIndex = idx < currentIndex ? Math.max(0, currentIndex - 1) : currentIndex;
  return { queue: nextQueue, currentIndex: nextIndex };
}

export function computeNextQueueState(params: {
  queue: Track[];
  currentIndex: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  rng?: () => number;
}): { action: 'repeat_one' | 'advance' | 'wrap' | 'refill'; nextIndex: number; nextQueue: Track[] } {
  const { queue, currentIndex, repeatMode, shuffle, rng = Math.random } = params;
  if (repeatMode === 'one') {
    return { action: 'repeat_one', nextIndex: currentIndex, nextQueue: queue };
  }
  if (currentIndex + 1 < queue.length) {
    return { action: 'advance', nextIndex: currentIndex + 1, nextQueue: queue };
  }
  if (repeatMode === 'all') {
    const nextQueue = shuffle && queue.length > 1 ? shuffleArray(queue, rng) : queue;
    return { action: 'wrap', nextIndex: 0, nextQueue };
  }
  return { action: 'refill', nextIndex: currentIndex, nextQueue: queue };
}

export function computePrevIndex(currentIndex: number, queueLength: number): number {
  if (currentIndex > 0) return currentIndex - 1;
  return queueLength > 0 ? queueLength - 1 : 0;
}
