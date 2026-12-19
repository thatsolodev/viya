import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeNextQueueState,
  computePrevIndex,
  insertTrackNext,
  removeTrackAtOrById,
  shuffleQueueTail,
} from '../src/context/queueUtils.ts';
import { loadPlaybackState, savePlaybackState } from '../src/context/playerPersistence.ts';
import { bestCandidate } from '../src/services/trackMatcher.ts';
import {
  createJamReplayGuard,
  generateJamRoomCode,
  isValidJamCode,
  pollJamMessages,
  signJamMessage,
  validateAndVerifyJamMessage,
} from '../src/services/jamService.ts';
import { parseMusicIntent, validateAiTracks } from '../src/services/aiAssistantService.ts';
import { computeViyaWrapped, formatWrappedShareText } from '../src/services/wrappedService.ts';
import { buildSmartPlaylists } from '../src/services/smartPlaylistService.ts';
import { closeProxyServer, startProxyServer } from '../scripts/spotifyProxy.mjs';

const mkTrack = (id, title = `Song ${id}`, artistName = 'Artist A', durationSec = 200) => ({
  id,
  title,
  artistId: `artist-${artistName}`,
  artistName,
  albumId: 'album-1',
  albumTitle: 'Album 1',
  durationSec,
  artworkUrl: 'https://example.com/art.jpg',
  accentColor: '#3B6E8C',
  explicit: false,
  plays: '100',
  releaseYear: 2024,
  synthRootHz: 220,
  synthChord: [220, 261.63, 329.63],
});

test('1. Queue operations: insertTrackNext, removeTrackAtOrById, shuffleQueueTail', () => {
  const q = [mkTrack('1'), mkTrack('2'), mkTrack('3'), mkTrack('4')];
  const inserted = insertTrackNext(q, 0, mkTrack('99'));
  assert.deepEqual(inserted.map((t) => t.id), ['1', '99', '2', '3', '4']);

  const removed = removeTrackAtOrById(inserted, 1, '2');
  assert.deepEqual(removed.queue.map((t) => t.id), ['1', '99', '3', '4']);
  assert.equal(removed.currentIndex, 1);

  const shuffled = shuffleQueueTail(q, 0, () => 0.25);
  assert.equal(shuffled[0].id, '1');
  assert.equal(shuffled.length, 4);
});

test('2 & 3. Track switching and playback state transitions', () => {
  const q = [mkTrack('1'), mkTrack('2')];
  assert.equal(
    computeNextQueueState({ queue: q, currentIndex: 0, repeatMode: 'one', shuffle: false }).action,
    'repeat_one'
  );
  const adv = computeNextQueueState({ queue: q, currentIndex: 0, repeatMode: 'off', shuffle: false });
  assert.equal(adv.action, 'advance');
  assert.equal(adv.nextIndex, 1);

  const wrap = computeNextQueueState({ queue: q, currentIndex: 1, repeatMode: 'all', shuffle: false });
  assert.equal(wrap.action, 'wrap');
  assert.equal(wrap.nextIndex, 0);

  assert.equal(computePrevIndex(0, 3), 2);
  assert.equal(computePrevIndex(2, 3), 1);
});

test('4. End-of-track refill decision when queue ends with repeat off', () => {
  const q = [mkTrack('1')];
  const end = computeNextQueueState({ queue: q, currentIndex: 0, repeatMode: 'off', shuffle: false });
  assert.equal(end.action, 'refill');
});

test('5. Provider matching scores exact title & artist highest', () => {
  const match = bestCandidate(
    { title: 'Kesariya', artists: ['Arijit Singh'], durationMs: 268000 },
    [
      { id: 'bad', title: 'Kesariya Lofi Remix Slowed', artists: ['Random'], durationMs: 180000 },
      { id: 'good', title: 'Kesariya', artists: ['Arijit Singh', 'Pritam'], durationMs: 268500 },
    ]
  );
  assert.ok(match);
  assert.equal(match.candidate.id, 'good');
  assert.equal(match.confidence, 'high');
});

test('6. Jam message validation: HMAC, role auth, replay & malformed payload rejection', () => {
  const code = generateJamRoomCode();
  assert.equal(isValidJamCode(code), true);
  assert.equal(isValidJamCode('1234'), false);

  const guard = createJamReplayGuard();
  const track = mkTrack('t1', 'Blinding Lights', 'The Weeknd');
  const signed = signJamMessage(
    code,
    {
      type: 'state',
      senderId: 'host-1',
      role: 'host',
      track,
      isPlaying: true,
      positionSec: 42,
      updatedAtMs: Date.now(),
    },
    1
  );

  // Valid host message passes
  const verified = validateAndVerifyJamMessage(signed, code, guard);
  assert.ok(verified);
  assert.equal(verified.type, 'state');

  // Replay of exact same seq/nonce is rejected
  assert.equal(validateAndVerifyJamMessage(signed, code, guard), null);

  // Tampered signature is rejected
  const tampered = { ...signed, seq: 2, positionSec: 99 };
  assert.equal(validateAndVerifyJamMessage(tampered, code, guard), null);

  // Listener attempting to send state is rejected
  const listenerState = signJamMessage(
    code,
    {
      type: 'state',
      senderId: 'listener-1',
      role: 'listener',
      track,
      isPlaying: false,
      positionSec: 0,
      updatedAtMs: Date.now(),
    },
    1
  );
  assert.equal(validateAndVerifyJamMessage(listenerState, code, guard), null);

  // Malformed track object is rejected safely
  assert.equal(validateAndVerifyJamMessage({ ...signed, seq: 3, track: { bad: true } }, code, guard), null);
});

test('7. Jam polling handles NDJSON, verifies signatures, and updates monotonic cursor', async () => {
  const code = generateJamRoomCode();
  const guard = createJamReplayGuard();
  const msg = signJamMessage(
    code,
    {
      type: 'state',
      senderId: 'host-poll',
      role: 'host',
      track: mkTrack('p1', 'Starboy', 'The Weeknd'),
      isPlaying: true,
      positionSec: 12,
      updatedAtMs: Date.now(),
    },
    1
  );

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async text() {
      return [
        JSON.stringify({ id: 'env-1', time: 1700000100, event: 'message', message: JSON.stringify(msg) }),
        JSON.stringify({ id: 'env-2', time: 1700000105, event: 'message', message: '{"bad":"payload"}' }),
      ].join('\n');
    },
  });

  try {
    const res = await pollJamMessages(code, 1700000000, guard);
    assert.equal(res.ok, true);
    assert.equal(res.messages.length, 1);
    assert.equal(res.messages[0].type, 'state');
    assert.equal(res.nextSince, 1700000105);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('8. Streaming proxy rejects disallowed hosts & validates AI endpoint', async () => {
  const port = await startProxyServer(0);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/stream?url=${encodeURIComponent('https://evil.example.com/a.mp3')}`);
    assert.equal(res.status, 403);

    const aiRes = await fetch(`http://127.0.0.1:${port}/api/ai-music`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'late night drive' }),
    });
    assert.equal(aiRes.status, 200);
    const aiJson = await aiRes.json();
    assert.equal(aiJson.fallback, true);
  } finally {
    await closeProxyServer();
  }
});

test('9. Playback persistence round-trip preserves queue and settings', async () => {
  const q = [mkTrack('a'), mkTrack('b')];
  savePlaybackState({
    queue: q,
    currentIndex: 1,
    positionSec: 55,
    shuffle: true,
    repeatMode: 'all',
    volume: 80,
  });
  const loaded = await loadPlaybackState();
  assert.ok(loaded);
  assert.equal(loaded.queue[loaded.currentIndex].id, 'b');
  assert.equal(loaded.positionSec, 55);
  assert.equal(loaded.shuffle, true);
});

test('10. AI recommendation validation, Viya Wrapped & Smart Playlists', () => {
  const intent = parseMusicIntent('Play something for a late-night drive');
  assert.ok(intent.queries.length > 0);
  assert.equal(intent.playlistTitle, 'Late-Night Drive');

  const t1 = mkTrack('1', 'Nightcall', 'Kavinsky');
  const t2 = mkTrack('2', 'Skipped Song', 'Other');
  const validated = validateAiTracks([t1, t1, t2], new Set(['2']), new Set(['1']));
  assert.deepEqual(validated.map((t) => t.id), ['1']);

  const wrapped = computeViyaWrapped(
    [
      {
        trackId: '1',
        title: 'Nightcall',
        artistId: 'artist-Kavinsky',
        artistName: 'Kavinsky',
        albumId: 'a1',
        albumTitle: 'OutRun',
        plays: 4,
        lastPlayedAt: Date.now(),
        recentPlays: 4,
      },
    ],
    [t1, t2],
    []
  );
  assert.equal(wrapped.totalPlays, 4);
  assert.equal(wrapped.topTracks[0].track.id, '1');
  assert.ok(formatWrappedShareText(wrapped).includes('Nightcall'));

  const smart = buildSmartPlaylists({
    catalogTracks: [t1, t2],
    catalogArtists: [],
    recentTracks: [t1],
    listeningHistory: [
      {
        trackId: '1',
        title: 'Nightcall',
        artistId: 'artist-Kavinsky',
        artistName: 'Kavinsky',
        albumId: 'a1',
        albumTitle: 'OutRun',
        plays: 4,
        lastPlayedAt: Date.now(),
        recentPlays: 4,
      },
    ],
    likedTrackIds: ['1'],
    followedArtistIds: [],
  });
  assert.equal(smart.length, 7);
  assert.equal(smart.find((p) => p.id === 'smart-never-played')?.tracks[0].id, '2');
});
