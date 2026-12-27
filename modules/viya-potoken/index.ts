import { Platform } from 'react-native';
import { requireOptionalNativeModule, requireNativeViewManager } from 'expo-modules-core';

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
  configureSpatialAudio(
    enabled: boolean,
    abBypass: boolean,
    preset: string,
    width: number,
    height: number,
    roomSize: number,
    bass: number
  ): Promise<boolean>;
  getSpatialAudioStatus(): Promise<{
    isHeadphones: boolean;
    bypassedForSpeaker: boolean;
    enabled: boolean;
    abBypass: boolean;
    preset: string;
  } | null>;
  configureEqualizer(enabled: boolean, preampDb: number, bandsDb: number[]): Promise<boolean>;
  attachAudioSession(player: unknown): Promise<number>;
  startVoiceSearch(): Promise<boolean>;
  stopVoiceSearch(): Promise<boolean>;
  addListener?(eventName: string, listener: (payload: { text?: string; message?: string }) => void): { remove: () => void };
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

export async function configureNativeSpatialAudio(params: {
  enabled: boolean;
  abBypass: boolean;
  preset: string;
  width: number;
  height: number;
  roomSize: number;
  bass: number;
}): Promise<boolean> {
  if (!nativeModule?.configureSpatialAudio) return false;
  try {
    return await nativeModule.configureSpatialAudio(
      params.enabled,
      params.abBypass,
      params.preset,
      params.width,
      params.height,
      params.roomSize,
      params.bass
    );
  } catch {
    return false;
  }
}

export async function getNativeSpatialAudioStatus() {
  if (!nativeModule?.getSpatialAudioStatus) return null;
  try {
    return await nativeModule.getSpatialAudioStatus();
  } catch {
    return null;
  }
}

export async function configureNativeEqualizer(params: {
  enabled: boolean;
  preampDb: number;
  bandsDb: number[];
}): Promise<boolean> {
  if (!nativeModule?.configureEqualizer) return false;
  try {
    return await nativeModule.configureEqualizer(
      params.enabled,
      params.preampDb,
      params.bandsDb
    );
  } catch {
    return false;
  }
}

export async function attachNativeAudioSession(player: unknown): Promise<number> {
  if (!nativeModule?.attachAudioSession || !player) return 0;
  try {
    return await nativeModule.attachAudioSession(player);
  } catch {
    return 0;
  }
}

export const ViyaCursiveNativeView =
  Platform.OS === 'android'
    ? (() => {
        try {
          return requireNativeViewManager<{
            strokeColor: string;
            accentColor: string;
            style?: object;
          }>('ViyaPoToken', 'ViyaCursiveView');
        } catch {
          return null;
        }
      })()
    : null;

export async function startNativeVoiceSearch(): Promise<boolean> {
  if (!nativeModule?.startVoiceSearch) return false;
  try {
    return await nativeModule.startVoiceSearch();
  } catch {
    return false;
  }
}

export async function stopNativeVoiceSearch(): Promise<boolean> {
  if (!nativeModule?.stopVoiceSearch) return false;
  try {
    return await nativeModule.stopVoiceSearch();
  } catch {
    return false;
  }
}

export function addNativeVoiceListener(
  eventName: 'onVoicePartial' | 'onVoiceResult' | 'onVoiceError',
  cb: (payload: { text?: string; message?: string }) => void
): { remove: () => void } {
  if (!nativeModule?.addListener) {
    return { remove: () => {} };
  }
  return nativeModule.addListener(eventName, cb);
}
