import { Platform } from 'react-native';
import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlaylist,
} from 'expo-audio';
import { EQ_FREQUENCIES_HZ, EQ_PRESETS } from '../services/equalizerService';
import { setNativeEqualizer, setNativeSpatialSurround } from '../../modules/viya-potoken';
import type { EqPresetOption } from '../types/music';

export interface StreamPlayerCallbacks {
  onTimeUpdate: (positionSec: number) => void;
  onDuration: (durationSec: number) => void;
  onEnded: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  onError: (errorMessage?: string) => void;
  onPlayingChange?: (playing: boolean) => void;
  onBufferingChange?: (buffering: boolean) => void;
}

const IOS_YT_USER_AGENT =
  'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)';

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class StreamAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private preloadedAudio: HTMLAudioElement | null = null;
  private fadingOutAudio: HTMLAudioElement | null = null;
  private nativePlaylist: AudioPlaylist | null = null;
  private preloadedNativePlaylist: AudioPlaylist | null = null;
  private fadingOutNativePlaylist: AudioPlaylist | null = null;
  private preloadedUrl = '';
  private crossfadeTimer: ReturnType<typeof setInterval> | null = null;
  private nativeInitPromise: Promise<void> | null = null;
  private nativeLoadNonce = 0;
  private pendingNativePlay = false;
  private trackArmed = false;
  private handledTrackEnd = false;
  private notifiedDurationForCurrent = false;
  private lastNativePlaying: boolean | null = null;
  private lastNativeBuffering: boolean | null = null;
  private lastTrackTime = 0;
  private lastTrackDuration = 0;
  private lastMetadata: AudioMetadata | undefined = undefined;
  private currentUrl = '';
  private pendingResumeSec = 0;
  private unlocked = false;
  private callbacks: StreamPlayerCallbacks | null = null;
  private targetVolume = 0.75;
  private eqPreset: EqPresetOption = 'flat';
  private spatialSurroundEnabled = false;
  private eqCtx: AudioContext | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private spatialDelayNode: DelayNode | null = null;
  private spatialGainNode: GainNode | null = null;

  public setCallbacks(cb: StreamPlayerCallbacks) {
    this.callbacks = cb;
  }

  /**
   * Configures native background audio mode and requests Android 13+ notification
   * permission so media controls appear in the notification bar and lock screen.
   */
  public async ensureNativeAudioReady(): Promise<void> {
    if (Platform.OS !== 'web') {
      if (this.nativeInitPromise) return this.nativeInitPromise;

      this.nativeInitPromise = (async () => {
        try {
          await setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: 'doNotMix',
          });
        } catch {
          // Ignore audio mode errors on unsupported simulators
        }

        if (Platform.OS === 'android') {
          void requestNotificationPermissionsAsync().catch(() => {});
        }
      })();

      return this.nativeInitPromise;
    }
  }

  private handleNativeBoundary(playlist: AudioPlaylist, currentIndex: number) {
    if (!this.trackArmed || !this.currentUrl || this.handledTrackEnd) return;
    if (currentIndex === 2) {
      this.handledTrackEnd = true;
      this.trackArmed = false;
      this.pendingNativePlay = false;
      this.lastNativePlaying = false;
      playlist.pause();
      const nearNaturalEnd =
        this.lastTrackDuration > 2 && this.lastTrackTime >= this.lastTrackDuration - 1.75;
      if (nearNaturalEnd) {
        this.callbacks?.onEnded();
      } else if (this.callbacks?.onNext) {
        this.callbacks.onNext();
      } else {
        this.callbacks?.onEnded();
      }
    } else if (currentIndex === 0) {
      this.handledTrackEnd = true;
      this.trackArmed = false;
      this.pendingNativePlay = false;
      this.lastNativePlaying = false;
      playlist.pause();
      this.callbacks?.onPrevious?.();
    }
  }

  private attachNativeListeners(playlist: AudioPlaylist) {
    playlist.addListener('trackChanged', ({ currentIndex }) => {
      if (this.nativePlaylist !== playlist) return;
      this.handleNativeBoundary(playlist, currentIndex);
    });
    playlist.addListener('playlistStatusUpdate', (status) => {
      if (this.nativePlaylist !== playlist) return;
      if (status.currentIndex === 2 || status.currentIndex === 0) {
        this.handleNativeBoundary(playlist, status.currentIndex);
        return;
      }
      if (status.currentIndex !== 1 || !this.currentUrl) return;

      if (!this.trackArmed && status.isLoaded && !status.didJustFinish) {
        this.trackArmed = true;
      }

      const rawErr = (status as { error?: string | { message?: string } }).error;
      const statusErr = typeof rawErr === 'string' ? rawErr : rawErr?.message;
      if (statusErr) {
        this.pendingNativePlay = false;
        this.trackArmed = false;
        this.callbacks?.onError(statusErr);
        return;
      }
      if (Number.isFinite(status.currentTime)) {
        this.lastTrackTime = status.currentTime;
        this.callbacks?.onTimeUpdate(status.currentTime);
      }
      if (Number.isFinite(status.duration) && status.duration > 0) {
        this.lastTrackDuration = status.duration;
        this.callbacks?.onDuration(Math.round(status.duration));
        if (status.isLoaded && !this.notifiedDurationForCurrent) {
          this.notifiedDurationForCurrent = true;
          if (this.lastMetadata) {
            playlist.setActiveForLockScreen(true, this.lastMetadata, {
              showNextTrack: true,
              showPreviousTrack: true,
              showSeekBackward: false,
              showSeekForward: false,
              isLiveStream: false,
            });
          }
        }
      }
      if (status.didJustFinish && !this.handledTrackEnd) {
        this.handledTrackEnd = true;
        this.trackArmed = false;
        this.pendingNativePlay = false;
        this.lastNativePlaying = false;
        this.callbacks?.onEnded();
        return;
      }
      if (this.pendingNativePlay) {
        if (status.playing) {
          this.pendingNativePlay = false;
        } else if (status.isLoaded && !status.isBuffering) {
          playlist.play();
        }
      } else if (
        status.isLoaded &&
        !status.isBuffering &&
        this.lastNativePlaying !== null &&
        status.playing !== this.lastNativePlaying
      ) {
        this.callbacks?.onPlayingChange?.(status.playing);
      }
      const nextBuffering = Boolean(status.isBuffering || (this.pendingNativePlay && !status.playing));
      if (nextBuffering !== this.lastNativeBuffering) {
        this.lastNativeBuffering = nextBuffering;
        this.callbacks?.onBufferingChange?.(nextBuffering);
      }
      this.lastNativePlaying = status.playing;
    });
  }

  private createFreshNativePlaylist(
    sources: Array<{ uri: string; headers?: Record<string, string> }>,
    attachListeners = true
  ): AudioPlaylist | null {
    if (Platform.OS === 'web') return null;

    const playlist = createAudioPlaylist({
      sources,
      updateInterval: 250,
      loop: 'none',
    });
    playlist.volume = this.targetVolume;
    if (attachListeners) {
      this.attachNativeListeners(playlist);
    }
    return playlist;
  }

  /**
   * Unlocks the shared HTMLAudioElement synchronously inside a user click/tap
   * so async stream resolution (Spotify -> YouTube Music -> Audio) can call play().
   */
  public unlock() {
    if (Platform.OS !== 'web') {
      void this.ensureNativeAudioReady();
      return;
    }
    if (this.unlocked) return;
    const el = this.ensureAudio();
    if (!el) return;
    this.unlocked = true;
    if (!this.currentUrl) {
      el.src = SILENT_WAV_DATA_URI;
      el.volume = 0;
      el.play()
        .then(() => {
          if (!this.currentUrl) el.pause();
        })
        .catch(() => {
          this.unlocked = false;
        });
    }
  }

  private attachWebAudioListeners(el: HTMLAudioElement) {
    el.addEventListener('loadedmetadata', () => {
      if (this.audio === el && this.pendingResumeSec > 0 && this.currentUrl !== SILENT_WAV_DATA_URI) {
        const target = this.pendingResumeSec;
        this.pendingResumeSec = 0;
        if (Number.isFinite(el.duration) && target < el.duration) {
          el.currentTime = target;
        }
      }
    });
    el.addEventListener('timeupdate', () => {
      if (this.audio === el && this.pendingResumeSec <= 0 && Number.isFinite(el.currentTime)) {
        this.lastTrackTime = el.currentTime;
        this.callbacks?.onTimeUpdate(Math.floor(el.currentTime));
      }
    });
    el.addEventListener('durationchange', () => {
      if (this.audio === el && Number.isFinite(el.duration) && el.duration > 0) {
        this.lastTrackDuration = el.duration;
        this.callbacks?.onDuration(Math.round(el.duration));
      }
    });
    el.addEventListener('ended', () => {
      if (
        this.audio === el &&
        this.currentUrl &&
        this.currentUrl !== SILENT_WAV_DATA_URI &&
        !this.handledTrackEnd
      ) {
        this.handledTrackEnd = true;
        this.callbacks?.onEnded();
      }
    });
    el.addEventListener('error', () => {
      if (this.audio !== el) return;
      this.callbacks?.onBufferingChange?.(false);
      if (this.currentUrl && this.currentUrl !== SILENT_WAV_DATA_URI) {
        this.callbacks?.onError();
      }
    });
    el.addEventListener('waiting', () => {
      if (this.audio === el && this.currentUrl && this.currentUrl !== SILENT_WAV_DATA_URI) {
        this.callbacks?.onBufferingChange?.(true);
      }
    });
    el.addEventListener('playing', () => {
      if (this.audio === el) this.callbacks?.onBufferingChange?.(false);
    });
    el.addEventListener('canplay', () => {
      if (this.audio === el) this.callbacks?.onBufferingChange?.(false);
    });
    el.addEventListener('pause', () => {
      if (this.audio === el) this.callbacks?.onBufferingChange?.(false);
    });
  }

  private createWebAudioElement(url?: string): HTMLAudioElement | null {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    const el = new Audio();
    el.preload = 'auto';
    if (url) {
      const isLocalProxy =
        url.startsWith('http://127.0.0.1:') ||
        url.startsWith('http://localhost:') ||
        url.startsWith(window.location.origin);
      if (isLocalProxy) {
        el.crossOrigin = 'anonymous';
      }
      el.src = url;
      el.load();
    }
    return el;
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!this.audio) {
      const el = this.createWebAudioElement();
      if (!el) return null;
      el.volume = this.targetVolume;
      this.attachWebAudioListeners(el);
      this.audio = el;
    }
    return this.audio;
  }

  private clearFadeOut() {
    if (this.crossfadeTimer) {
      clearInterval(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    if (this.fadingOutAudio) {
      try {
        this.fadingOutAudio.pause();
        this.fadingOutAudio.removeAttribute('src');
      } catch {
        // Ignore cleanup errors
      }
      this.fadingOutAudio = null;
    }
    if (this.fadingOutNativePlaylist) {
      try {
        this.fadingOutNativePlaylist.pause();
        this.fadingOutNativePlaylist.clear();
        this.fadingOutNativePlaylist.destroy();
      } catch {
        // Ignore cleanup errors
      }
      this.fadingOutNativePlaylist = null;
    }
  }

  private clearPreloaded() {
    this.preloadedUrl = '';
    if (this.preloadedAudio) {
      try {
        this.preloadedAudio.pause();
        this.preloadedAudio.removeAttribute('src');
      } catch {
        // Ignore cleanup errors
      }
      this.preloadedAudio = null;
    }
    if (this.preloadedNativePlaylist) {
      try {
        this.preloadedNativePlaylist.pause();
        this.preloadedNativePlaylist.clear();
        this.preloadedNativePlaylist.destroy();
      } catch {
        // Ignore cleanup errors
      }
      this.preloadedNativePlaylist = null;
    }
  }

  /**
   * Pre-buffers the upcoming track in a standby deck so gapless playback and
   * crossfade start instantaneously with zero decode/network gap.
   */
  public preloadNext(url: string, headers?: Record<string, string>) {
    if (!url || url === this.currentUrl || url === this.preloadedUrl) return;
    this.clearPreloaded();
    this.preloadedUrl = url;

    if (Platform.OS !== 'web') {
      void this.ensureNativeAudioReady().then(() => {
        if (this.preloadedUrl !== url) return;
        const resolvedHeaders =
          headers || (url.includes('googlevideo.com') ? { 'User-Agent': IOS_YT_USER_AGENT } : undefined);
        const playlist = this.createFreshNativePlaylist(
          [
            { uri: SILENT_WAV_DATA_URI },
            resolvedHeaders ? { uri: url, headers: resolvedHeaders } : { uri: url },
            { uri: SILENT_WAV_DATA_URI },
          ],
          false
        );
        if (!playlist) return;
        playlist.volume = 0;
        playlist.skipTo(1);
        this.preloadedNativePlaylist = playlist;
      });
      return;
    }

    const el = this.createWebAudioElement(url);
    if (el) {
      el.volume = 0;
      this.preloadedAudio = el;
    }
  }

  /**
   * Smoothly overlaps the outgoing track (fading down to 0) with the incoming
   * track (fading up to targetVolume) over durationSec.
   */
  public crossfadeToNext(
    url: string,
    volume: number,
    durationSec: number,
    metadata?: AudioMetadata,
    headers?: Record<string, string>
  ): boolean {
    if (durationSec <= 0) {
      return this.loadAndPlay(url, volume, metadata, 0, headers);
    }
    this.clearFadeOut();
    this.targetVolume = Math.max(0, Math.min(1, volume));
    this.lastMetadata = metadata;

    if (Platform.OS !== 'web') {
      const outgoing = this.nativePlaylist;
      this.fadingOutNativePlaylist = outgoing;
      this.nativePlaylist = null;

      let incoming =
        this.preloadedUrl === url && this.preloadedNativePlaylist
          ? this.preloadedNativePlaylist
          : null;
      if (incoming) {
        this.preloadedNativePlaylist = null;
        this.preloadedUrl = '';
      } else {
        const resolvedHeaders =
          headers || (url.includes('googlevideo.com') ? { 'User-Agent': IOS_YT_USER_AGENT } : undefined);
        incoming = this.createFreshNativePlaylist(
          [
            { uri: SILENT_WAV_DATA_URI },
            resolvedHeaders ? { uri: url, headers: resolvedHeaders } : { uri: url },
            { uri: SILENT_WAV_DATA_URI },
          ],
          false
        );
        incoming?.skipTo(1);
      }
      if (!incoming) return false;

      this.currentUrl = url;
      this.lastNativePlaying = null;
      this.handledTrackEnd = false;
      this.trackArmed = false;
      this.lastTrackTime = 0;
      this.lastTrackDuration = 0;
      this.notifiedDurationForCurrent = false;
      this.nativePlaylist = incoming;
      this.attachNativeListeners(incoming);
      incoming.volume = 0;
      if (metadata) {
        incoming.setActiveForLockScreen(true, metadata, {
          showNextTrack: true,
          showPreviousTrack: true,
          showSeekBackward: false,
          showSeekForward: false,
          isLiveStream: false,
        });
      }
      this.pendingNativePlay = true;
      incoming.play();

      const startMs = Date.now();
      const totalMs = Math.max(300, durationSec * 1000);
      this.crossfadeTimer = setInterval(() => {
        const t = Math.min(1, (Date.now() - startMs) / totalMs);
        const target = this.targetVolume;
        if (this.fadingOutNativePlaylist) {
          this.fadingOutNativePlaylist.volume = Math.max(0, (1 - t) * target);
        }
        if (this.nativePlaylist === incoming) {
          incoming.volume = Math.min(target, t * target);
        }
        if (t >= 1) {
          this.clearFadeOut();
        }
      }, 50);
      return true;
    }

    const outgoing = this.audio;
    this.fadingOutAudio = outgoing;
    this.audio = null;

    let incoming =
      this.preloadedUrl === url && this.preloadedAudio ? this.preloadedAudio : null;
    if (incoming) {
      this.preloadedAudio = null;
      this.preloadedUrl = '';
    } else {
      incoming = this.createWebAudioElement(url);
    }
    if (!incoming) return false;

    this.currentUrl = url;
    this.handledTrackEnd = false;
    this.pendingResumeSec = 0;
    this.lastTrackTime = 0;
    this.lastTrackDuration = 0;
    this.audio = incoming;
    this.attachWebAudioListeners(incoming);
    incoming.volume = 0;
    incoming.play().catch(() => {});

    const startMs = Date.now();
    const totalMs = Math.max(300, durationSec * 1000);
    this.crossfadeTimer = setInterval(() => {
      const t = Math.min(1, (Date.now() - startMs) / totalMs);
      const target = this.targetVolume;
      if (this.fadingOutAudio) {
        this.fadingOutAudio.volume = Math.max(0, (1 - t) * target);
      }
      if (this.audio === incoming) {
        incoming.volume = Math.min(target, t * target);
      }
      if (t >= 1) {
        this.clearFadeOut();
      }
    }, 50);
    return true;
  }

  public loadAndPlay(
    url: string,
    volume: number,
    metadata?: AudioMetadata,
    startSeconds = 0,
    headers?: Record<string, string>
  ): boolean {
    this.clearFadeOut();
    this.targetVolume = Math.max(0, Math.min(1, volume));
    this.lastMetadata = metadata;

    if (Platform.OS !== 'web') {
      const nonce = ++this.nativeLoadNonce;
      void this.ensureNativeAudioReady().then(() => {
        if (this.nativeLoadNonce !== nonce) return;
        let playlist = this.nativePlaylist;
        if (this.currentUrl !== url || !playlist) {
          const previousPlaylist = playlist;
          this.currentUrl = url;
          this.lastNativePlaying = null;
          this.handledTrackEnd = false;
          this.trackArmed = false;
          this.lastTrackTime = 0;
          this.lastTrackDuration = 0;
          this.notifiedDurationForCurrent = false;

          if (this.preloadedUrl === url && this.preloadedNativePlaylist && startSeconds === 0) {
            playlist = this.preloadedNativePlaylist;
            this.preloadedNativePlaylist = null;
            this.preloadedUrl = '';
            this.attachNativeListeners(playlist);
          } else {
            const resolvedHeaders =
              headers || (url.includes('googlevideo.com') ? { 'User-Agent': IOS_YT_USER_AGENT } : undefined);
            playlist = this.createFreshNativePlaylist([
              { uri: SILENT_WAV_DATA_URI },
              resolvedHeaders ? { uri: url, headers: resolvedHeaders } : { uri: url },
              { uri: SILENT_WAV_DATA_URI },
            ]);
            if (!playlist) return;
            playlist.skipTo(1);
            if (startSeconds > 0) {
              void playlist.seekTo(startSeconds);
            }
          }
          this.nativePlaylist = playlist;
          playlist.volume = this.targetVolume;
          playlist.setActiveForLockScreen(true, metadata, {
            showNextTrack: true,
            showPreviousTrack: true,
            showSeekBackward: false,
            showSeekForward: false,
            isLiveStream: false,
          });
          this.pendingNativePlay = true;
          playlist.play();
          if (previousPlaylist && previousPlaylist !== playlist) {
            try {
              previousPlaylist.pause();
              previousPlaylist.clear();
              previousPlaylist.destroy();
            } catch {
              // Ignore teardown errors on previous playlist
            }
          }
          return;
        }
        this.handledTrackEnd = false;
        if (startSeconds >= 0) {
          void playlist.seekTo(startSeconds);
        }
        playlist.volume = this.targetVolume;
        playlist.setActiveForLockScreen(true, metadata, {
          showNextTrack: true,
          showPreviousTrack: true,
          showSeekBackward: false,
          showSeekForward: false,
          isLiveStream: false,
        });
        this.pendingNativePlay = true;
        playlist.play();
      });
      return true;
    }

    if (this.preloadedUrl === url && this.preloadedAudio && startSeconds === 0 && this.currentUrl !== url) {
      const oldAudio = this.audio;
      const promoted = this.preloadedAudio;
      this.preloadedAudio = null;
      this.preloadedUrl = '';
      this.currentUrl = url;
      this.handledTrackEnd = false;
      this.pendingResumeSec = 0;
      this.lastTrackTime = 0;
      this.lastTrackDuration = 0;
      this.audio = promoted;
      this.attachWebAudioListeners(promoted);
      promoted.volume = this.targetVolume;
      promoted.play().catch(() => {});
      if (oldAudio && oldAudio !== promoted) {
        try {
          oldAudio.pause();
          oldAudio.removeAttribute('src');
        } catch {
          // Ignore cleanup errors
        }
      }
      return true;
    }

    const el = this.ensureAudio();
    if (!el) return false;

    this.handledTrackEnd = false;
    this.pendingResumeSec = startSeconds > 0 ? startSeconds : 0;
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      this.lastTrackTime = 0;
      this.lastTrackDuration = 0;
      const isLocalProxy =
        url.startsWith('http://127.0.0.1:') ||
        url.startsWith('http://localhost:') ||
        (typeof window !== 'undefined' && url.startsWith(window.location.origin));
      if (isLocalProxy) {
        el.crossOrigin = 'anonymous';
      } else {
        el.removeAttribute('crossorigin');
      }
      el.src = url;
      el.load();
    } else if (startSeconds >= 0) {
      this.pendingResumeSec = 0;
      el.currentTime = startSeconds;
    }
    el.volume = this.targetVolume;
    el.play().catch(() => {});
    return true;
  }

  public restart(metadata?: AudioMetadata) {
    if (metadata) {
      this.lastMetadata = metadata;
    }
    this.handledTrackEnd = false;
    this.lastTrackTime = 0;

    if (Platform.OS !== 'web') {
      if (!this.nativePlaylist || !this.currentUrl) return;
      this.trackArmed = false;
      this.nativePlaylist.skipTo(1);
      void this.nativePlaylist.seekTo(0);
      if (this.lastMetadata) {
        this.nativePlaylist.setActiveForLockScreen(true, this.lastMetadata, {
          showNextTrack: true,
          showPreviousTrack: true,
          showSeekBackward: false,
          showSeekForward: false,
          isLiveStream: false,
        });
      }
      this.pendingNativePlay = true;
      this.nativePlaylist.play();
      return;
    }

    if (!this.audio || !this.currentUrl) return;
    this.audio.currentTime = 0;
    this.audio.play().catch(() => {});
  }

  public updateMetadata(metadata: AudioMetadata) {
    this.lastMetadata = metadata;
    if (Platform.OS !== 'web' && this.nativePlaylist) {
      this.nativePlaylist.updateLockScreenMetadata(metadata);
    }
  }

  public play() {
    if (Platform.OS !== 'web') {
      if (!this.nativePlaylist || !this.currentUrl) return;
      this.handledTrackEnd = false;
      if (this.lastMetadata) {
        this.nativePlaylist.setActiveForLockScreen(true, this.lastMetadata, {
          showNextTrack: true,
          showPreviousTrack: true,
          showSeekBackward: false,
          showSeekForward: false,
          isLiveStream: false,
        });
      }
      this.pendingNativePlay = true;
      this.nativePlaylist.play();
      return;
    }
    if (!this.audio || !this.currentUrl) return;
    this.handledTrackEnd = false;
    this.audio.play().catch(() => {});
  }

  public pause() {
    this.clearFadeOut();
    if (Platform.OS !== 'web') {
      this.nativeLoadNonce += 1;
      this.pendingNativePlay = false;
      if (this.nativePlaylist) {
        this.lastNativePlaying = false;
        this.nativePlaylist.pause();
      }
      return;
    }
    if (!this.audio) return;
    this.audio.pause();
  }

  public seek(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    if (seconds < this.lastTrackDuration - 1 || seconds === 0) {
      this.handledTrackEnd = false;
    }
    if (Platform.OS !== 'web') {
      if (this.nativePlaylist && this.currentUrl) {
        void this.nativePlaylist.seekTo(seconds);
      }
      return;
    }
    if (!this.audio || !this.currentUrl) return;
    this.audio.currentTime = seconds;
  }

  public setVolume(vol: number) {
    this.targetVolume = Math.max(0, Math.min(1, vol));
    if (Platform.OS !== 'web') {
      if (this.nativePlaylist) {
        this.nativePlaylist.volume = this.targetVolume;
      }
      return;
    }
    if (this.audio) {
      this.audio.volume = this.targetVolume;
    }
  }

  /**
   * Pauses current playback during track transitions without tearing down
   * Android's foreground media service / lockscreen notification.
   */
  public stopForTransition() {
    this.clearFadeOut();
    this.currentUrl = '';
    this.trackArmed = false;
    this.handledTrackEnd = false;
    this.lastNativePlaying = null;
    this.pendingNativePlay = false;
    this.lastTrackTime = 0;
    this.lastTrackDuration = 0;
    if (Platform.OS !== 'web') {
      this.nativeLoadNonce += 1;
      if (this.nativePlaylist) {
        try {
          this.nativePlaylist.pause();
        } catch {
          // Ignore pause errors
        }
      }
      return;
    }
    if (this.audio) {
      this.audio.pause();
    }
  }

  public clear() {
    this.clearFadeOut();
    this.clearPreloaded();
    this.currentUrl = '';
    this.trackArmed = false;
    this.handledTrackEnd = false;
    this.lastNativePlaying = null;
    this.pendingNativePlay = false;
    this.lastTrackTime = 0;
    this.lastTrackDuration = 0;
    if (Platform.OS !== 'web') {
      this.nativeLoadNonce += 1;
      if (this.nativePlaylist) {
        try {
          this.nativePlaylist.pause();
          this.nativePlaylist.clear();
          this.nativePlaylist.clearLockScreenControls();
          this.nativePlaylist.destroy();
        } catch {
          // Ignore cleanup errors
        }
        this.nativePlaylist = null;
      }
      return;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
    }
  }

  public setEqPreset(preset: EqPresetOption, customGains?: number[]) {
    this.eqPreset = preset;
    const gains =
      preset === 'custom' && Array.isArray(customGains) && customGains.length === 10
        ? customGains
        : EQ_PRESETS[preset]?.gainsDb || EQ_PRESETS.flat.gainsDb;
    if (Platform.OS === 'android') {
      void setNativeEqualizer(gains);
      return;
    }
    if (Platform.OS !== 'web' || !this.audio || typeof window === 'undefined') return;
    if (preset === 'flat' && !this.eqCtx) return;
    const isLocalProxy =
      !this.currentUrl ||
      this.currentUrl.startsWith('http://127.0.0.1:') ||
      this.currentUrl.startsWith('http://localhost:') ||
      this.currentUrl.startsWith(window.location.origin);
    if (!this.eqCtx && !isLocalProxy) return;

    try {
      if (!this.eqCtx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(this.audio);
        const filters = EQ_FREQUENCIES_HZ.map((freq, idx) => {
          const filter = ctx.createBiquadFilter();
          filter.type =
            idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES_HZ.length - 1 ? 'highshelf' : 'peaking';
          filter.frequency.value = freq;
          filter.Q.value = 1.1;
          filter.gain.value = gains[idx] ?? 0;
          return filter;
        });
        let node: AudioNode = source;
        for (const f of filters) {
          node.connect(f);
          node = f;
        }
        node.connect(ctx.destination);

        // Subtle spatial surround ambience branch (short 14ms early reflection)
        const delay = ctx.createDelay(0.1);
        delay.delayTime.value = 0.014;
        const spatialGain = ctx.createGain();
        spatialGain.gain.value = this.spatialSurroundEnabled ? 0.22 : 0;
        node.connect(delay);
        delay.connect(spatialGain);
        spatialGain.connect(ctx.destination);
        this.spatialDelayNode = delay;
        this.spatialGainNode = spatialGain;

        this.eqCtx = ctx;
        this.eqFilters = filters;
      } else {
        if (this.eqCtx.state === 'suspended') {
          void this.eqCtx.resume().catch(() => {});
        }
        this.eqFilters.forEach((f, idx) => {
          f.gain.value = gains[idx] ?? 0;
        });
      }
    } catch {
      // Ignore Web Audio CORS/autoplay restrictions cleanly
    }
  }

  public setSpatialSurround(enabled: boolean) {
    this.spatialSurroundEnabled = enabled;
    if (Platform.OS === 'android') {
      void setNativeSpatialSurround(enabled);
      return;
    }
    if (Platform.OS !== 'web') return;
    if (enabled && !this.eqCtx) {
      this.setEqPreset(this.eqPreset);
    }
    if (this.spatialGainNode && this.eqCtx) {
      try {
        this.spatialGainNode.gain.setTargetAtTime(enabled ? 0.22 : 0, this.eqCtx.currentTime, 0.04);
      } catch {
        this.spatialGainNode.gain.value = enabled ? 0.22 : 0;
      }
    }
  }
}

export const streamPlayer = new StreamAudioPlayer();
