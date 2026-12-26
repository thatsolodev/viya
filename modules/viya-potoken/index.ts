import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface MintedPoToken {
  playerRequestToken: string;
  streamingDataToken: string;
  visitorData: string;
  userAgent: string;
  expiresAtMs: number;
}

export interface NewPipeAudioStream {
  url: string;
  bitrate: number;
  itag: number;
  mimeType: string;
  isHls: boolean;
}

interface ViyaPoTokenNativeModule {
  mintPoToken(videoId: string, visitorData: string): Promise<MintedPoToken | null>;
  registerStreamProxy(url: string, headers: Record<string, string>): Promise<string>;
  registerSabrProxy(
    sabrUrl: string,
    ustreamerConfigB64: string,
    poToken: string,
    itag: number,
    lastModified: number,
    xtags: string,
    mimeType: string,
    userAgent: string
  ): Promise<string>;
  extractNewPipeStreams(videoId: string): Promise<NewPipeAudioStream[]>;
  getCachedTrackUrl(cacheKey: string): Promise<string | null>;
  cacheTrackAudio(
    cacheKey: string,
    url: string,
    headers: Record<string, string>
  ): Promise<string | null>;
  clearAudioCache(): Promise<boolean>;
  recognizeWithShazam(): Promise<{ title: string; artist: string } | null>;
  setNativeEqualizer(gainsDb: number[]): Promise<boolean>;
  setNativeSpatialSurround(enabled: boolean): Promise<boolean>;
  startVoiceSearch(): Promise<string | null>;
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<ViyaPoTokenNativeModule>('ViyaPoToken')
    : null;

export async function getCachedTrackUrl(cacheKey: string): Promise<string | null> {
  if (!nativeModule?.getCachedTrackUrl || !cacheKey) return null;
  try {
    return await nativeModule.getCachedTrackUrl(cacheKey);
  } catch {
    return null;
  }
}

export async function cacheTrackAudio(
  cacheKey: string,
  url: string,
  headers: Record<string, string> = {}
): Promise<string | null> {
  if (!nativeModule?.cacheTrackAudio || !cacheKey || !url) return null;
  try {
    return await nativeModule.cacheTrackAudio(cacheKey, url, headers);
  } catch {
    return null;
  }
}

export async function clearNativeAudioCache(): Promise<boolean> {
  if (!nativeModule?.clearAudioCache) return false;
  try {
    return await nativeModule.clearAudioCache();
  } catch {
    return false;
  }
}

export async function setNativeEqualizer(gainsDb: number[]): Promise<boolean> {
  if (!nativeModule?.setNativeEqualizer) return false;
  try {
    return await nativeModule.setNativeEqualizer(gainsDb);
  } catch {
    return false;
  }
}

export async function setNativeSpatialSurround(enabled: boolean): Promise<boolean> {
  if (!nativeModule?.setNativeSpatialSurround) return false;
  try {
    return await nativeModule.setNativeSpatialSurround(enabled);
  } catch {
    return false;
  }
}

export async function startNativeVoiceSearch(): Promise<string | null> {
  if (!nativeModule?.startVoiceSearch) return null;
  try {
    return await nativeModule.startVoiceSearch();
  } catch {
    return null;
  }
}

export async function recognizeWithShazam(): Promise<{ title: string; artist: string } | null> {
  if (!nativeModule?.recognizeWithShazam) return null;
  try {
    return await nativeModule.recognizeWithShazam();
  } catch {
    return null;
  }
}

export async function mintPoToken(
  videoId: string,
  visitorData: string
): Promise<MintedPoToken | null> {
  if (!nativeModule || !videoId || !visitorData) return null;
  try {
    return await nativeModule.mintPoToken(videoId, visitorData);
  } catch {
    return null;
  }
}

export async function registerStreamProxy(
  url: string,
  headers: Record<string, string> = {}
): Promise<string> {
  if (!nativeModule || !url) return url;
  try {
    return await nativeModule.registerStreamProxy(url, headers);
  } catch {
    return url;
  }
}

export async function extractNewPipeStreams(videoId: string): Promise<NewPipeAudioStream[]> {
  if (!nativeModule || !videoId) return [];
  try {
    return await nativeModule.extractNewPipeStreams(videoId);
  } catch {
    return [];
  }
}

export async function registerSabrProxy(params: {
  sabrUrl: string;
  ustreamerConfigB64: string;
  poToken: string;
  itag: number;
  lastModified: number;
  xtags: string;
  mimeType: string;
  userAgent: string;
}): Promise<string | null> {
  if (!nativeModule || !params.sabrUrl || !params.ustreamerConfigB64) return null;
  try {
    return await nativeModule.registerSabrProxy(
      params.sabrUrl,
      params.ustreamerConfigB64,
      params.poToken,
      params.itag,
      params.lastModified,
      params.xtags,
      params.mimeType,
      params.userAgent
    );
  } catch {
    return null;
  }
}
