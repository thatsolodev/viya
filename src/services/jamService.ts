import { Track } from '../types/music';
import { fetchWithTimeout } from '../utils/network';

const NTFY_BASE = 'https://ntfy.sh';

export type JamMessage =
  | {
      type: 'state';
      senderId: string;
      track: Track;
      isPlaying: boolean;
      positionSec: number;
      updatedAtMs: number;
    }
  | {
      type: 'hello';
      senderId: string;
    }
  | {
      type: 'leave';
      senderId: string;
    };

const seenMessageIds = new Set<string>();

function rememberMessageId(id: string): boolean {
  if (seenMessageIds.has(id)) return false;
  if (seenMessageIds.size > 400) {
    const first = seenMessageIds.values().next().value;
    if (first !== undefined) seenMessageIds.delete(first);
  }
  seenMessageIds.add(id);
  return true;
}

function topicForCode(code: string): string {
  const clean = code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `viya-jam-${clean}`;
}

export async function publishJamMessage(code: string, payload: JamMessage): Promise<void> {
  const topic = topicForCode(code);
  try {
    await fetchWithTimeout(
      `${NTFY_BASE}/${topic}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      3500
    );
  } catch {
    // Best-effort network sync
  }
}

export async function pollJamMessages(
  code: string,
  sinceSec: number | 'all'
): Promise<{ messages: JamMessage[]; nextSince: number }> {
  const topic = topicForCode(code);
  const sinceParam = sinceSec === 'all' ? '2m' : String(sinceSec);
  const fallbackNext = typeof sinceSec === 'number' ? sinceSec : Math.floor(Date.now() / 1000);

  try {
    const res = await fetchWithTimeout(
      `${NTFY_BASE}/${topic}/json?poll=1&since=${sinceParam}`,
      { method: 'GET' },
      4000
    );
    if (!res.ok) {
      return { messages: [], nextSince: fallbackNext };
    }
    const text = await res.text();
    if (!text.trim()) {
      return { messages: [], nextSince: fallbackNext };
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
        if (envelope.id && !rememberMessageId(envelope.id)) {
          continue;
        }
        if (envelope.event === 'message' && typeof envelope.message === 'string') {
          const parsed = JSON.parse(envelope.message) as JamMessage;
          if (parsed && typeof parsed.type === 'string' && typeof parsed.senderId === 'string') {
            messages.push(parsed);
          }
        }
      } catch {
        // Ignore malformed NDJSON lines
      }
    }

    return { messages, nextSince: maxTime };
  } catch {
    return { messages: [], nextSince: fallbackNext };
  }
}
