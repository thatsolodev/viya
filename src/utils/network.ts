import { Platform } from 'react-native';

const DEFAULT_PROXY_URL = 'http://127.0.0.1:8787';
const DEFAULT_TIMEOUT_MS = 12_000;

export function getProxyBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_PROXY_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '8081' &&
    window.location.port !== '8082' &&
    window.location.port !== '19006'
  ) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return DEFAULT_PROXY_URL;
}

export function getInnerTubeBase(): string {
  return Platform.OS === 'web'
    ? `${getProxyBaseUrl()}/api/innertube`
    : 'https://music.youtube.com/youtubei/v1';
}

export async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export class BoundedMap<K, V> extends Map<K, V> {
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    super();
    this.maxEntries = maxEntries;
  }

  override set(key: K, value: V): this {
    if (this.has(key)) {
      this.delete(key);
    } else if (this.size >= this.maxEntries) {
      const oldest = this.keys().next().value;
      if (oldest !== undefined) {
        this.delete(oldest);
      }
    }
    return super.set(key, value);
  }
}
