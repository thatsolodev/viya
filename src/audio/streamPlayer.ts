import { Platform } from 'react-native';
import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlaylist,
} from 'expo-audio';
import { spatialAudioEngine } from './spatialAudioEngine';
import { attachNativeAudioSession } from '../../modules/viya-potoken';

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
  private nativePlaylist: AudioPlaylist | null = null;
  private nativeInitPromise: Promise<void> | null = null;
  private nativeLoadNonce = 0;
  private pendingNativePlay = false;
  private trackArmed = false;
  private handledTrackEnd = false;
  private notifiedDurationForCurrent = false;
  private lastNativePlaying: boolean | null = null;
  private lastBuffering = false;
  private sessionAttachedForPlaylist = false;
  private lastTrackTime = 0;
  private lastTrackDuration = 0;
  private lastMetadata: AudioMetadata | undefined = undefined;
  private currentUrl = '';
  private pendingResumeSec = 0;
  private unlocked = false;
  private callbacks: StreamPlayerCallbacks | null = null;
  private targetVolume = 0.75;

  public setCallbacks(cb: StreamPlayerCallbacks) {
    this.callbacks = cb;
  }

  private setBuffering(next: boolean) {
    if (this.lastBuffering === next) return;
    this.lastBuffering = next;
    this.callbacks?.onBufferingChange?.(next);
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

  private createFreshNativePlaylist(
    sources: Array<{ uri: string; headers?: Record<string, string> }>
  ): AudioPlaylist | null {
    if (Platform.OS === 'web') return null;

    const playlist = createAudioPlaylist({
      sources,
      updateInterval: 250,
      loop: 'none',
    });
    this.sessionAttachedForPlaylist = false;
    void attachNativeAudioSession(playlist);
    playlist.volume = this.targetVolume;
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
        this.setBuffering(false);
        this.callbacks?.onError(statusErr);
        return;
      }
      const buffering = !status.isLoaded || Boolean(status.isBuffering);
      this.setBuffering(buffering);
      if (status.isLoaded && status.playing && !this.sessionAttachedForPlaylist) {
        this.sessionAttachedForPlaylist = true;
        void attachNativeAudioSession(playlist);
      }
      if (!buffering && Number.isFinite(status.currentTime)) {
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
        this.setBuffering(false);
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
      this.lastNativePlaying = status.playing;
    });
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

  private ensureAudio(): HTMLAudioElement | null {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'auto';
      el.volume = this.targetVolume;

      el.addEventListener('loadedmetadata', () => {
        if (this.audio && this.pendingResumeSec > 0 && this.currentUrl !== SILENT_WAV_DATA_URI) {
          const target = this.pendingResumeSec;
          this.pendingResumeSec = 0;
          if (Number.isFinite(this.audio.duration) && target < this.audio.duration) {
            this.audio.currentTime = target;
          }
        }
      });
      el.addEventListener('timeupdate', () => {
        if (
          this.audio &&
          this.pendingResumeSec <= 0 &&
          !this.lastBuffering &&
          Number.isFinite(this.audio.currentTime)
        ) {
          this.lastTrackTime = this.audio.currentTime;
          this.callbacks?.onTimeUpdate(Math.floor(this.audio.currentTime));
        }
      });
      el.addEventListener('waiting', () => {
        if (this.currentUrl && this.currentUrl !== SILENT_WAV_DATA_URI) {
          this.setBuffering(true);
        }
      });
      el.addEventListener('stalled', () => {
        if (this.currentUrl && this.currentUrl !== SILENT_WAV_DATA_URI && !this.audio?.paused) {
          this.setBuffering(true);
        }
      });
      el.addEventListener('playing', () => {
        this.setBuffering(false);
      });
      el.addEventListener('canplay', () => {
        this.setBuffering(false);
      });
      el.addEventListener('pause', () => {
        this.setBuffering(false);
      });
      el.addEventListener('durationchange', () => {
        if (this.audio && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
          this.lastTrackDuration = this.audio.duration;
          this.callbacks?.onDuration(Math.round(this.audio.duration));
        }
      });
      el.addEventListener('ended', () => {
        this.setBuffering(false);
        if (this.currentUrl && this.currentUrl !== SILENT_WAV_DATA_URI && !this.handledTrackEnd) {
          this.handledTrackEnd = true;
          this.callbacks?.onEnded();
        }
      });
      el.addEventListener('error', () => {
        this.setBuffering(false);
        if (this.currentUrl && this.currentUrl !== SILENT_WAV_DATA_URI) {
          this.callbacks?.onError();
        }
      });
      spatialAudioEngine.attachAudioElement(el);
      this.audio = el;
    }
    return this.audio;
  }

  public loadAndPlay(
    url: string,
    volume: number,
    metadata?: AudioMetadata,
    startSeconds = 0,
    headers?: Record<string, string>
  ): boolean {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    this.lastMetadata = metadata;

    if (Platform.OS !== 'web') {
      const nonce = ++this.nativeLoadNonce;
      this.setBuffering(true);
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
          const resolvedHeaders =
            headers || (url.includes('googlevideo.com') ? { 'User-Agent': IOS_YT_USER_AGENT } : undefined);
          playlist = this.createFreshNativePlaylist([
            { uri: SILENT_WAV_DATA_URI },
            resolvedHeaders ? { uri: url, headers: resolvedHeaders } : { uri: url },
            { uri: SILENT_WAV_DATA_URI },
          ]);
          if (!playlist) return;
          this.nativePlaylist = playlist;
          playlist.skipTo(1);
          if (startSeconds > 0) {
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

    const el = this.ensureAudio();
    if (!el) return false;

    this.handledTrackEnd = false;
    this.pendingResumeSec = startSeconds > 0 ? startSeconds : 0;
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      this.lastTrackTime = 0;
      this.lastTrackDuration = 0;
      this.setBuffering(true);
      el.src = url;
      el.load();
    } else if (startSeconds >= 0) {
      this.pendingResumeSec = 0;
      el.currentTime = startSeconds;
    }
    el.volume = this.targetVolume;
    spatialAudioEngine.resumeContextIfNeeded();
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
    spatialAudioEngine.resumeContextIfNeeded();
    this.audio.play().catch(() => {});
  }

  public pause() {
    this.setBuffering(false);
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
    this.currentUrl = '';
    this.trackArmed = false;
    this.handledTrackEnd = false;
    this.lastNativePlaying = null;
    this.pendingNativePlay = false;
    this.lastTrackTime = 0;
    this.lastTrackDuration = 0;
    this.setBuffering(false);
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
}

export const streamPlayer = new StreamAudioPlayer();
