import type { Track } from '../types/music';
import { constantTimeEqual, hmacSha256Hex, randomToken, sha256Hex } from '../utils/crypto';
import { fetchWithTimeout } from '../utils/network';

const NTFY_BASE = 'https://ntfy.sh';
const MAX_CLOCK_SKEW_MS = 90_000;
const MAX_SEEN_NONCES = 500;
const MAX_SEEN_ENVELOPE_IDS = 500;

export type JamRole = 'host' | 'listener';

export type JamStatePayload = {
  v: 2;
  type: 'state';
  senderId: string;
  role: 'host';
  seq: number;
  nonce: string;
  sentAtMs: number;
  sig: string;
  track: Track;
  isPlaying: boolean;
  positionSec: number;
  updatedAtMs: number;
};

export type JamControlSignal = {
  v: 2;
  type: 'hello' | 'leave';
  senderId: string;
  role: JamRole;
  seq: number;
  nonce: string;
  sentAtMs: number;
  sig: string;
};

export type JamMessage = JamStatePayload | JamControlSignal;

export type UnsignedJamMessage =
  | Omit<JamStatePayload, 'v' | 'seq' | 'nonce' | 'sentAtMs' | 'sig'>
  | Omit<JamControlSignal, 'v' | 'seq' | 'nonce' | 'sentAtMs' | 'sig'>;

export interface JamReplayGuard {
  lastSeqBySender: Map<string, number>;
  seenNonces: Set<string>;
  authorizedHostId: string | null;
}

export function createJamReplayGuard(): JamReplayGuard {
  return {
    lastSeqBySender: new Map(),
    seenNonces: new Set(),
    authorizedHostId: null,
  };
}

export function generateJamRoomCode(): string {
  return randomToken(10);
}

export function normalizeJamCode(rawCode: string): string {
  return rawCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export function isValidJamCode(code: string): boolean {
  const clean = normalizeJamCode(code);
  return clean.length >= 8 && clean.length <= 32;
}

function topicForCode(code: string): string {
  const clean = normalizeJamCode(code);
  const digest = sha256Hex(`viya-jam-topic:${clean}`).slice(0, 20);
  return `viya-jam-${digest}`;
}

function deriveRoomSecret(code: string): string {
  const clean = normalizeJamCode(code);
  return sha256Hex(`viya-jam-hmac:${clean}`);
}

function buildCanonicalPayload(
  msg: Omit<JamStatePayload, 'sig'> | Omit<JamControlSignal, 'sig'>
): string {
  if (msg.type === 'state') {
    return [
      msg.v,
      msg.type,
      msg.senderId,
      msg.role,
      msg.seq,
      msg.nonce,
      msg.sentAtMs,
      msg.track.id,
      msg.isPlaying ? '1' : '0',
      msg.positionSec,
      msg.updatedAtMs,
    ].join('|');
  }
  return [msg.v, msg.type, msg.senderId, msg.role, msg.seq, msg.nonce, msg.sentAtMs].join('|');
}

function sanitizeTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== 'string' || !t.id.trim() || t.id.length > 128) return null;
  if (typeof t.title !== 'string' || !t.title.trim() || t.title.length > 240) return null;
  if (typeof t.artistName !== 'string' || !t.artistName.trim() || t.artistName.length > 240) return null;

  const durationSec =
    typeof t.durationSec === 'number' && Number.isFinite(t.durationSec) && t.durationSec > 0 && t.durationSec <= 86400
      ? Math.round(t.durationSec)
      : 180;

  const artworkUrl =
    typeof t.artworkUrl === 'string' &&
    (t.artworkUrl === '' || /^https?:\/\//i.test(t.artworkUrl))
      ? t.artworkUrl
      : '';

  return {
    id: t.id.trim(),
    title: t.title.trim(),
    artistId: typeof t.artistId === 'string' && t.artistId.trim() ? t.artistId.trim().slice(0, 128) : 'unknown',
    artistName: t.artistName.trim(),
    albumId: typeof t.albumId === 'string' && t.albumId.trim() ? t.albumId.trim().slice(0, 128) : 'unknown',
    albumTitle: typeof t.albumTitle === 'string' && t.albumTitle.trim() ? t.albumTitle.trim().slice(0, 240) : 'Single',
    durationSec,
    artworkUrl,
    accentColor:
      typeof t.accentColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(t.accentColor)
        ? t.accentColor
        : '#3B6E8C',
    explicit: Boolean(t.explicit),
    plays: typeof t.plays === 'string' ? t.plays.slice(0, 32) : '0',
    releaseYear:
      typeof t.releaseYear === 'number' && Number.isFinite(t.releaseYear) ? Math.round(t.releaseYear) : 2025,
    synthRootHz:
      typeof t.synthRootHz === 'number' && Number.isFinite(t.synthRootHz) && t.synthRootHz > 0
        ? t.synthRootHz
        : 220,
    synthChord: Array.isArray(t.synthChord)
      ? t.synthChord.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 6)
      : [220, 261.63, 329.63, 392],
  };
}

export function signJamMessage(
  code: string,
  payload: UnsignedJamMessage,
  seq: number
): JamMessage {
  const sentAtMs = Date.now();
  const nonce = randomToken(12, 'abcdefghijklmnopqrstuvwxyz0123456789');
  const base = {
    ...payload,
    v: 2 as const,
    seq,
    nonce,
    sentAtMs,
  };
  const sig = hmacSha256Hex(deriveRoomSecret(code), buildCanonicalPayload(base));
  return { ...base, sig } as JamMessage;
}

export function validateAndVerifyJamMessage(
  raw: unknown,
  code: string,
  guard: JamReplayGuard,
  nowMs = Date.now()
): JamMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (obj.v !== 2) return null;
  if (obj.type !== 'state' && obj.type !== 'hello' && obj.type !== 'leave') return null;
  if (typeof obj.senderId !== 'string' || !obj.senderId.trim() || obj.senderId.length > 64) return null;
  if (obj.role !== 'host' && obj.role !== 'listener') return null;
  if (typeof obj.seq !== 'number' || !Number.isInteger(obj.seq) || obj.seq < 1) return null;
  if (typeof obj.nonce !== 'string' || obj.nonce.length < 8 || obj.nonce.length > 64) return null;
  if (typeof obj.sentAtMs !== 'number' || !Number.isFinite(obj.sentAtMs)) return null;
  if (typeof obj.sig !== 'string' || !/^[0-9a-f]{64}$/i.test(obj.sig)) return null;

  // Replay window check
  if (Math.abs(nowMs - obj.sentAtMs) > MAX_CLOCK_SKEW_MS) return null;
  if (guard.seenNonces.has(obj.nonce)) return null;

  const prevSeq = guard.lastSeqBySender.get(obj.senderId) ?? 0;
  if (obj.seq <= prevSeq) return null;

  // Role & host authorization: only the room host may publish state
  if (obj.type === 'state') {
    if (obj.role !== 'host') return null;
    if (guard.authorizedHostId && guard.authorizedHostId !== obj.senderId) return null;
  }

  let verifiedMsg: JamMessage;
  if (obj.type === 'state') {
    const cleanTrack = sanitizeTrack(obj.track);
    if (!cleanTrack) return null;
    if (typeof obj.isPlaying !== 'boolean') return null;
    if (typeof obj.positionSec !== 'number' || !Number.isFinite(obj.positionSec) || obj.positionSec < 0) {
      return null;
    }
    if (typeof obj.updatedAtMs !== 'number' || !Number.isFinite(obj.updatedAtMs)) return null;

    const candidate: Omit<JamStatePayload, 'sig'> = {
      v: 2,
      type: 'state',
      senderId: obj.senderId,
      role: 'host',
      seq: obj.seq,
      nonce: obj.nonce,
      sentAtMs: obj.sentAtMs,
      track: cleanTrack,
      isPlaying: obj.isPlaying,
      positionSec: Math.round(obj.positionSec),
      updatedAtMs: obj.updatedAtMs,
    };
    const expectedSig = hmacSha256Hex(deriveRoomSecret(code), buildCanonicalPayload(candidate));
    if (!constantTimeEqual(obj.sig.toLowerCase(), expectedSig)) return null;
    verifiedMsg = { ...candidate, sig: obj.sig };
    if (!guard.authorizedHostId) {
      guard.authorizedHostId = obj.senderId;
    }
  } else {
    const candidate: Omit<JamControlSignal, 'sig'> = {
      v: 2,
      type: obj.type,
      senderId: obj.senderId,
      role: obj.role,
      seq: obj.seq,
      nonce: obj.nonce,
      sentAtMs: obj.sentAtMs,
    };
    const expectedSig = hmacSha256Hex(deriveRoomSecret(code), buildCanonicalPayload(candidate));
    if (!constantTimeEqual(obj.sig.toLowerCase(), expectedSig)) return null;
    verifiedMsg = { ...candidate, sig: obj.sig };
  }

  // Record nonce and monotonic sequence only after full cryptographic verification
  if (guard.seenNonces.size >= MAX_SEEN_NONCES) {
    const oldest = guard.seenNonces.values().next().value;
    if (oldest !== undefined) guard.seenNonces.delete(oldest);
  }
  guard.seenNonces.add(obj.nonce);
  guard.lastSeqBySender.set(obj.senderId, obj.seq);

  return verifiedMsg;
}

const seenEnvelopeIds = new Set<string>();

function rememberEnvelopeId(id: string): boolean {
  if (seenEnvelopeIds.has(id)) return false;
  if (seenEnvelopeIds.size >= MAX_SEEN_ENVELOPE_IDS) {
    const first = seenEnvelopeIds.values().next().value;
    if (first !== undefined) seenEnvelopeIds.delete(first);
  }
  seenEnvelopeIds.add(id);
  return true;
}

export async function publishJamMessage(
  code: string,
  payload: UnsignedJamMessage,
  seq: number,
  signal?: AbortSignal
): Promise<void> {
  if (!isValidJamCode(code)) return;
  const topic = topicForCode(code);
  const signed = signJamMessage(code, payload, seq);
  try {
    await fetchWithTimeout(
      `${NTFY_BASE}/${topic}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signed),
        signal,
      },
      3500
    );
  } catch {
    // Best-effort network sync
  }
}

export async function pollJamMessages(
  code: string,
  sinceSec: number | 'all',
  guard: JamReplayGuard,
  signal?: AbortSignal
): Promise<{ messages: JamMessage[]; nextSince: number; ok: boolean }> {
  if (!isValidJamCode(code)) {
    return { messages: [], nextSince: typeof sinceSec === 'number' ? sinceSec : 0, ok: false };
  }
  const topic = topicForCode(code);
  const sinceParam = sinceSec === 'all' ? '2m' : String(sinceSec);
  const fallbackNext = typeof sinceSec === 'number' ? sinceSec : Math.floor(Date.now() / 1000);

  try {
    const res = await fetchWithTimeout(
      `${NTFY_BASE}/${topic}/json?poll=1&since=${sinceParam}`,
      { method: 'GET', signal },
      4000
    );
    if (!res.ok) {
      return { messages: [], nextSince: fallbackNext, ok: false };
    }
    const text = await res.text();
    if (!text.trim()) {
      return { messages: [], nextSince: fallbackNext, ok: true };
    }

    const messages: JamMessage[] = [];
    let maxTime = fallbackNext;
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const envelope = JSON.parse(trimmed) as {
          id?: string;
          event?: string;
          time?: number;
          message?: string;
        };
        if (typeof envelope.time === 'number' && envelope.time > maxTime) {
          maxTime = envelope.time;
        }
        if (envelope.id && !rememberEnvelopeId(envelope.id)) {
          continue;
        }
        if (envelope.event === 'message' && typeof envelope.message === 'string') {
          const parsedRaw: unknown = JSON.parse(envelope.message);
          const verified = validateAndVerifyJamMessage(parsedRaw, code, guard);
          if (verified) {
            messages.push(verified);
          }
        }
      } catch {
        // Ignore malformed NDJSON lines or invalid payloads
      }
    }

    return { messages, nextSince: maxTime, ok: true };
  } catch {
    return { messages: [], nextSince: fallbackNext, ok: false };
  }
}
