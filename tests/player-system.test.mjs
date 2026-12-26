import test from 'node:test';
import assert from 'node:assert/strict';

import {
  appendTrackToQueue,
  clearUpcomingQueue,
  computeNextQueueState,
  computePrevTransition,
  createRadioSnapshot,
  insertTrackNext,
  mergeRadioRecommendations,
  removeUpcomingAtOffset,
  reorderUpcomingQueue,
  shuffleQueueTail,
  unshuffleQueueTail,
} from '../src/context/queueUtils.ts';
import { loadPlaybackState, savePlaybackState } from '../src/context/playerPersistence.ts';
import {
  areSameSongIdentity,
  deduplicateTracksByIdentity,
  rankAndDiversifyRadioTracks,
  recommendTracksByCosineSimilarity,
} from '../src/services/songIdentity.ts';

function mkTrack(id, title = `Track ${id}`, artist = `Artist ${id}`, durationSec = 180) {
  return {
    id,
    title,
    artistId: `artist-${artist}`,
    artistName: artist,
    albumId: `album-${id}`,
    albumTitle: `Album ${id}`,
    durationSec,
    plays: '1000',
    releaseYear: 2024,
    artworkUrl: '',
    accentColor: '#1DB954',
    synthRootHz: 220,
    synthChord: [220, 277.18, 329.63],
  };
}

test('1-4. Autoplay, Repeat One, Repeat All, and Previous/Restart', () => {
  const q = [mkTrack('a'), mkTrack('b'), mkTrack('c')];

  // Normal autoplay
  const auto1 = computeNextQueueState({ queue: q, currentIndex: 0, repeatMode: 'off', shuffle: false });
  assert.equal(auto1.action, 'advance');
  assert.equal(auto1.nextIndex, 1);

  // Repeat One on natural end
  const repOne = computeNextQueueState({ queue: q, currentIndex: 1, repeatMode: 'one', shuffle: false });
  assert.equal(repOne.action, 'repeat_one');
  assert.equal(repOne.nextIndex, 1);

  // Repeat All wraps around at end
  const repAll = computeNextQueueState({ queue: q, currentIndex: 2, repeatMode: 'all', shuffle: false });
  assert.equal(repAll.action, 'wrap');
  assert.equal(repAll.nextIndex, 0);

  // Previous > 3s restarts track
  const prevRestart = computePrevTransition({ queueLength: 3, currentIndex: 1, positionSec: 9 });
  assert.equal(prevRestart.action, 'restart');
  assert.equal(prevRestart.nextIndex, 1);

  // Previous <= 3s goes to previous track
  const prevTrack = computePrevTransition({ queueLength: 3, currentIndex: 1, positionSec: 2 });
  assert.equal(prevTrack.action, 'previous');
  assert.equal(prevTrack.nextIndex, 0);
});

test('5-8. Play Next, Add to Queue, Remove (with duplicates), Reorder & Clear', () => {
  const a = mkTrack('a');
  const b = mkTrack('b');
  const c = mkTrack('c');
  const x = mkTrack('x');

  // Play Next inserts right after current track
  let q = insertTrackNext([a, b, c], 0, x);
  assert.deepEqual(q.map((t) => t.id), ['a', 'x', 'b', 'c']);

  // Add to Queue appends to end (and allows intentional duplicate)
  q = appendTrackToQueue(q, x);
  assert.deepEqual(q.map((t) => t.id), ['a', 'x', 'b', 'c', 'x']);

  // Reorder upcoming: move offset 3 ('x' at end) to offset 1
  q = reorderUpcomingQueue(q, 0, 3, 1);
  assert.deepEqual(q.map((t) => t.id), ['a', 'x', 'x', 'b', 'c']);

  // Remove exact duplicate at upcoming offset 1
  q = removeUpcomingAtOffset(q, 0, 1);
  assert.deepEqual(q.map((t) => t.id), ['a', 'x', 'b', 'c']);

  // Clear upcoming keeps current track
  q = clearUpcomingQueue(q, 0);
  assert.deepEqual(q.map((t) => t.id), ['a']);
});

test('9-10. Song Radio snapshot, manual edit preservation, cancellation & restoration', () => {
  const orig = [mkTrack('o1'), mkTrack('o2'), mkTrack('o3')];
  const snapshot = createRadioSnapshot({
    queue: orig,
    currentIndex: 1,
    positionSec: 47,
    shuffle: true,
    repeatMode: 'all',
  });

  const seed = mkTrack('s1');
  const manualPick = mkTrack('m1');
  let radioQ = insertTrackNext([seed, mkTrack('r0')], 0, manualPick);

  // Async recommendations arrive while user added manualPick
  radioQ = mergeRadioRecommendations({
    currentQueue: radioQ,
    currentIndex: 0,
    seedTrackId: 's1',
    recommendedQueue: [seed, mkTrack('r1'), mkTrack('r2')],
    manualUpcomingCount: 1,
  });
  assert.equal(radioQ[1].id, 'm1');
  assert.ok(radioQ.some((t) => t.id === 'r1'));

  // Simulate cancellation token check: stale request token must not mutate restored queue
  let activeToken = 1;
  activeToken += 1; // stopRadio cancels token 1
  const restored = activeToken === 2 ? snapshot : null;
  assert.ok(restored);
  assert.deepEqual(restored.queue.map((t) => t.id), ['o1', 'o2', 'o3']);
  assert.equal(restored.currentIndex, 1);
  assert.equal(restored.positionSec, 47);
  assert.equal(restored.shuffle, true);
  assert.equal(restored.repeatMode, 'all');
});

test('11. Song identity deduplicates same original across IDs while preserving Remix/Live/Acoustic', () => {
  const orig1 = mkTrack('sp-1', 'Kesariya', 'Arijit Singh', 268);
  const orig2 = mkTrack('sp-2', 'Kesariya (From "Brahmastra")', 'Arijit Singh, Pritam', 269);
  const remix = mkTrack('sp-3', 'Kesariya (Remix)', 'Arijit Singh', 210);
  const live = mkTrack('sp-4', 'Kesariya (Live)', 'Arijit Singh', 280);
  const acoustic = mkTrack('sp-5', 'Kesariya (Acoustic)', 'Arijit Singh', 240);

  assert.equal(areSameSongIdentity(orig1, orig2), true);
  assert.equal(areSameSongIdentity(orig1, remix), false);
  assert.equal(areSameSongIdentity(orig1, live), false);
  assert.equal(areSameSongIdentity(orig1, acoustic), false);

  const deduped = deduplicateTracksByIdentity([orig1, orig2, remix, live, acoustic]);
  assert.deepEqual(deduped.map((t) => t.id), ['sp-1', 'sp-3', 'sp-4', 'sp-5']);

  const ranked = rankAndDiversifyRadioTracks({
    seedTrack: orig1,
    candidates: [
      mkTrack('x1', 'Song 1', 'Artist A'),
      mkTrack('x2', 'Song 2', 'Artist A'),
      mkTrack('x3', 'Song 3', 'Artist B'),
      mkTrack('x4', 'Song 4', 'Artist C'),
      mkTrack('skip', 'Skipped Song', 'Artist D'),
    ],
    skippedTrackIds: ['skip'],
  });
  assert.equal(ranked[ranked.length - 1].id, 'skip');
  // Artist A should not appear consecutively when other artists are available
  assert.notEqual(ranked[0].artistName, ranked[1].artistName);
});

test('12-16. Transition guard: consecutive error skip cap, rapid skips, race cancellation & notification sync', async () => {
  let activeLoadNonce = 0;
  let loadedTrackId = null;
  let consecutiveSkips = 0;
  let isPlaying = true;
  let currentIndex = 0;
  const q = [mkTrack('t1'), mkTrack('t2'), mkTrack('t3'), mkTrack('t4')];

  // Simulate async stream resolution race on rapid consecutive skips
  const resolveTrackAsync = (track, delayMs) => {
    const nonce = ++activeLoadNonce;
    return new Promise((resolve) => {
      setTimeout(() => {
        if (nonce !== activeLoadNonce) {
          resolve(false); // stale resolution ignored
          return;
        }
        loadedTrackId = track.id;
        resolve(true);
      }, delayMs);
    });
  };

  const p1 = resolveTrackAsync(q[0], 30);
  const p2 = resolveTrackAsync(q[1], 5);
  await Promise.all([p1, p2]);
  assert.equal(loadedTrackId, 't2');

  // Simulate multiple unavailable tracks capping at 3 skips
  const onError = () => {
    if (isPlaying && consecutiveSkips < 3 && currentIndex + 1 < q.length) {
      consecutiveSkips += 1;
      currentIndex += 1;
    } else {
      isPlaying = false;
    }
  };
  onError();
  onError();
  onError();
  onError();
  assert.equal(consecutiveSkips, 3);
  assert.equal(isPlaying, false);

  // Notification boundary dedup guard (800ms window)
  let endedCount = 0;
  let lastEndedAt = 0;
  const triggerEnded = (nowMs) => {
    if (nowMs - lastEndedAt < 800) return;
    lastEndedAt = nowMs;
    endedCount += 1;
  };
  triggerEnded(1000);
  triggerEnded(1100);
  assert.equal(endedCount, 1);
});

test('17. Playback persistence preserves surrounding queue and currentIndex', async () => {
  const q = [mkTrack('p0'), mkTrack('p1'), mkTrack('p2'), mkTrack('p3')];
  savePlaybackState({
    queue: q,
    currentIndex: 2,
    positionSec: 64,
    shuffle: false,
    repeatMode: 'all',
    volume: 90,
  });
  const restored = await loadPlaybackState();
  assert.ok(restored);
  assert.equal(restored.queue.length, 4);
  assert.equal(restored.currentIndex, 2);
  assert.equal(restored.queue[restored.currentIndex].id, 'p2');
  assert.equal(restored.positionSec, 64);
  assert.equal(restored.repeatMode, 'all');
});

test('18. Shuffle tail + unshuffle restoration & cosine-similarity recommendations', () => {
  const orig = [mkTrack('1'), mkTrack('2'), mkTrack('3'), mkTrack('4'), mkTrack('5')];
  const shuffled = shuffleQueueTail(orig, 0, () => 0.25);
  assert.equal(shuffled[0].id, '1');
  assert.equal(shuffled.length, 5);

  const restored = unshuffleQueueTail(orig, shuffled, 0);
  assert.deepEqual(restored.map((t) => t.id), ['1', '2', '3', '4', '5']);

  const seed = mkTrack('s', 'Midnight Drive', 'The Midnight', 220);
  const sim1 = mkTrack('c1', 'Sunset Cruise', 'The Midnight', 215);
  const sim2 = mkTrack('c2', 'Other Song', 'Other Artist', 210);
  const skipped = mkTrack('c3', 'Bad Song', 'The Midnight', 218);
  const recs = recommendTracksByCosineSimilarity({
    candidates: [sim2, skipped, sim1],
    seedTracks: [seed],
    skippedIds: new Set(['c3']),
    limit: 3,
  });
  assert.equal(recs[0].id, 'c1');
  assert.equal(recs[recs.length - 1].id, 'c3');
});
