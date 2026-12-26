import type { RepeatMode, Track } from '../types/music';

export interface RadioQueueSnapshot {
  queue: Track[];
  currentIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
}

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

export function unshuffleQueueTail(
  originalQueue: Track[],
  currentQueue: Track[],
  currentIndex: number
): Track[] {
  if (currentQueue.length <= currentIndex + 1 || originalQueue.length === 0) {
    return currentQueue;
  }
  const head = currentQueue.slice(0, currentIndex + 1);
  const headIds = new Set(head.map((t) => t.id));
  const remainingSet = new Set(currentQueue.slice(currentIndex + 1).map((t) => t.id));

  const restored: Track[] = [];
  const usedIds = new Set<string>();
  for (const t of originalQueue) {
    if (!headIds.has(t.id) && remainingSet.has(t.id) && !usedIds.has(t.id)) {
      restored.push(t);
      usedIds.add(t.id);
    }
  }
  for (const t of currentQueue.slice(currentIndex + 1)) {
    if (!usedIds.has(t.id)) {
      restored.push(t);
      usedIds.add(t.id);
    }
  }
  return [...head, ...restored];
}

export function insertTrackNext(queue: Track[], currentIndex: number, track: Track): Track[] {
  if (queue.length === 0) return [track];
  const safeIndex = Math.max(0, Math.min(currentIndex, queue.length - 1));
  const insertAt = Math.min(queue.length, safeIndex + 1);
  return [...queue.slice(0, insertAt), track, ...queue.slice(insertAt)];
}

export function appendTrackToQueue(queue: Track[], track: Track): Track[] {
  return [...queue, track];
}

export function removeUpcomingAtOffset(
  queue: Track[],
  currentIndex: number,
  upcomingOffset: number
): Track[] {
  const targetIdx = currentIndex + 1 + upcomingOffset;
  if (upcomingOffset < 0 || targetIdx <= currentIndex || targetIdx >= queue.length) {
    return queue;
  }
  return [...queue.slice(0, targetIdx), ...queue.slice(targetIdx + 1)];
}

export function reorderUpcomingQueue(
  queue: Track[],
  currentIndex: number,
  fromOffset: number,
  toOffset: number
): Track[] {
  const start = currentIndex + 1;
  const fromIdx = start + fromOffset;
  const toIdx = start + toOffset;
  if (
    fromOffset < 0 ||
    toOffset < 0 ||
    fromIdx < start ||
    toIdx < start ||
    fromIdx >= queue.length ||
    toIdx >= queue.length ||
    fromIdx === toIdx
  ) {
    return queue;
  }
  const copy = [...queue];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function clearUpcomingQueue(queue: Track[], currentIndex: number): Track[] {
  if (queue.length === 0) return queue;
  const safeEnd = Math.min(queue.length, Math.max(1, currentIndex + 1));
  return queue.slice(0, safeEnd);
}

export function removeTrackAtOrById(
  queue: Track[],
  currentIndex: number,
  trackId: string
): { queue: Track[]; currentIndex: number } {
  const upcomingIdx = queue.findIndex((t, i) => i > currentIndex && t.id === trackId);
  const idx =
    upcomingIdx !== -1
      ? upcomingIdx
      : queue.findIndex((t, i) => i !== currentIndex && t.id === trackId);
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
}): { action: 'empty' | 'repeat_one' | 'advance' | 'wrap' | 'refill'; nextIndex: number; nextQueue: Track[] } {
  const { queue, currentIndex, repeatMode, shuffle, rng = Math.random } = params;
  if (queue.length === 0) {
    return { action: 'empty', nextIndex: 0, nextQueue: queue };
  }
  const safeIndex = Math.max(0, Math.min(currentIndex, queue.length - 1));
  if (repeatMode === 'one') {
    return { action: 'repeat_one', nextIndex: safeIndex, nextQueue: queue };
  }
  if (safeIndex + 1 < queue.length) {
    return { action: 'advance', nextIndex: safeIndex + 1, nextQueue: queue };
  }
  if (repeatMode === 'all') {
    const nextQueue = shuffle && queue.length > 1 ? shuffleArray(queue, rng) : queue;
    return { action: 'wrap', nextIndex: 0, nextQueue };
  }
  return { action: 'refill', nextIndex: safeIndex, nextQueue: queue };
}

export function computePrevIndex(currentIndex: number, queueLength: number): number {
  if (queueLength <= 0) return 0;
  if (currentIndex > 0) return currentIndex - 1;
  return queueLength - 1;
}

export function computePrevTransition(params: {
  queueLength: number;
  currentIndex: number;
  positionSec: number;
  restartThresholdSec?: number;
}): { action: 'restart' | 'previous'; nextIndex: number } {
  const { queueLength, currentIndex, positionSec, restartThresholdSec = 3 } = params;
  if (queueLength <= 0) {
    return { action: 'restart', nextIndex: 0 };
  }
  if (positionSec > restartThresholdSec) {
    return { action: 'restart', nextIndex: Math.max(0, Math.min(currentIndex, queueLength - 1)) };
  }
  return { action: 'previous', nextIndex: computePrevIndex(currentIndex, queueLength) };
}

export function createRadioSnapshot(params: {
  queue: Track[];
  currentIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
}): RadioQueueSnapshot {
  return {
    queue: [...params.queue],
    currentIndex: Math.max(0, Math.min(params.currentIndex, Math.max(0, params.queue.length - 1))),
    positionSec: Math.max(0, params.positionSec),
    shuffle: params.shuffle,
    repeatMode: params.repeatMode,
  };
}

/**
 * Merges async radio recommendations without clobbering the currently playing track
 * or any tracks the user manually queued via Play Next / Add to Queue.
 */
export function mergeRadioRecommendations(params: {
  currentQueue: Track[];
  currentIndex: number;
  seedTrackId: string;
  recommendedQueue: Track[];
  manualUpcomingCount?: number;
}): Track[] {
  const { currentQueue, currentIndex, seedTrackId, recommendedQueue, manualUpcomingCount = 0 } = params;
  if (recommendedQueue.length <= 1 || currentQueue.length === 0) return currentQueue;
  const safeIndex = Math.max(0, Math.min(currentIndex, currentQueue.length - 1));
  const preservedHeadCount = Math.min(currentQueue.length, safeIndex + 1 + Math.max(0, manualUpcomingCount));
  const head = currentQueue.slice(0, preservedHeadCount);
  const headIds = new Set(head.map((t) => t.id));
  headIds.add(seedTrackId);
  const extra = recommendedQueue.filter((t) => !headIds.has(t.id));
  return [...head, ...extra];
}
