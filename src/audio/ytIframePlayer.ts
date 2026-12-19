import { Platform } from 'react-native';

export interface YtIframeCallbacks {
  onTimeUpdate: (positionSec: number) => void;
  onDuration: (durationSec: number) => void;
  onEnded: () => void;
  onError: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (el: HTMLElement, opts: Record<string, unknown>) => any;
      PlayerState?: { ENDED: number; PLAYING: number; PAUSED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<NonNullable<Window['YT']>> | null = null;

function loadYouTubeIframeApi(): Promise<NonNullable<Window['YT']>> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return Promise.reject(new Error('Browser required'));
  }
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') previousReady();
      if (window.YT?.Player) resolve(window.YT);
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Could not load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

class YtIframeFallbackPlayer {
  private player: any = null;
  private ready = false;
  private active = false;
  private pendingVideoId: string | null = null;
  private pendingStartSec = 0;
  private targetVolume = 75;
  private callbacks: YtIframeCallbacks | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private seekHoldUntil = 0;

  public setCallbacks(cb: YtIframeCallbacks) {
    this.callbacks = cb;
  }

  private startPolling() {
    this.stopPolling();
    this.pollTimer = setInterval(() => {
      if (!this.active || !this.ready || !this.player) return;
      if (Date.now() < this.seekHoldUntil) return;
      try {
        const state = this.player.getPlayerState?.();
        if (state !== 1) return; // Only emit time updates while actively PLAYING
        const cur = this.player.getCurrentTime?.();
        const dur = this.player.getDuration?.();
        if (this.pendingStartSec > 2 && Number.isFinite(cur) && cur < this.pendingStartSec - 2) {
          this.player.seekTo?.(this.pendingStartSec, true);
          return;
        }
        this.pendingStartSec = 0;
        if (Number.isFinite(cur)) this.callbacks?.onTimeUpdate(Math.floor(cur));
        if (Number.isFinite(dur) && dur > 0) this.callbacks?.onDuration(Math.round(dur));
      } catch {
        // ignore
      }
    }, 500);
  }

  private stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async ensurePlayer(): Promise<boolean> {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
    if (this.player && this.ready) return true;

    const YT = await loadYouTubeIframeApi();
    if (this.player) return this.ready;

    let host = document.getElementById('viya-yt-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'viya-yt-host';
      host.style.cssText =
        'position:fixed;left:-9999px;top:-9999px;width:200px;height:200px;opacity:0;pointer-events:none;';
      const inner = document.createElement('div');
      host.appendChild(inner);
      document.body.appendChild(host);
    }

    const mountEl = host.firstElementChild as HTMLElement;
    await new Promise<void>((resolve) => {
      this.player = new YT.Player(mountEl, {
        width: '200',
        height: '200',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: () => {
            this.ready = true;
            try {
              this.player.setVolume?.(this.targetVolume);
            } catch {
              // ignore
            }
            resolve();
          },
          onStateChange: (event: { data: number }) => {
            if (!this.active) return;
            if (event.data === 0) {
              this.callbacks?.onEnded();
            } else if (event.data === 1) {
              if (this.pendingStartSec > 2) {
                const cur = this.player.getCurrentTime?.();
                if (Number.isFinite(cur) && cur < this.pendingStartSec - 2) {
                  this.player.seekTo?.(this.pendingStartSec, true);
                } else {
                  this.pendingStartSec = 0;
                }
              }
              const dur = this.player.getDuration?.();
              if (Number.isFinite(dur) && dur > 0) {
                this.callbacks?.onDuration(Math.round(dur));
              }
            }
          },
          onError: () => {
            if (this.active) this.callbacks?.onError();
          },
        },
      });
    });

    return true;
  }

  public async loadAndPlay(
    videoId: string,
    volume01: number,
    startSeconds = 0
  ): Promise<boolean> {
    if (Platform.OS !== 'web') return false;
    this.active = true;
    this.pendingVideoId = videoId;
    this.pendingStartSec = Math.max(0, Math.floor(startSeconds));
    this.targetVolume = Math.round(Math.max(0, Math.min(1, volume01)) * 100);
    if (this.pendingStartSec > 0) {
      this.seekHoldUntil = Date.now() + 2500;
    }

    try {
      const ok = await this.ensurePlayer();
      if (!ok || !this.player || !this.active) return false;
      this.player.setVolume?.(this.targetVolume);
      this.player.loadVideoById?.({ videoId, startSeconds: this.pendingStartSec });
      this.player.playVideo?.();
      this.startPolling();
      return true;
    } catch {
      return false;
    }
  }

  public play() {
    this.active = true;
    if (this.player && this.ready) {
      try {
        this.player.playVideo?.();
        this.startPolling();
      } catch {
        // ignore
      }
    }
  }

  public pause() {
    this.stopPolling();
    if (this.player && this.ready) {
      try {
        this.player.pauseVideo?.();
      } catch {
        // ignore
      }
    }
  }

  public stop() {
    this.active = false;
    this.stopPolling();
    if (this.player && this.ready) {
      try {
        this.player.stopVideo?.();
      } catch {
        // ignore
      }
    }
  }

  public seek(seconds: number) {
    if (this.active && this.player && this.ready) {
      this.seekHoldUntil = Date.now() + 700;
      try {
        this.player.seekTo?.(seconds, true);
      } catch {
        // ignore
      }
    }
  }

  public restart() {
    this.seek(0);
    this.play();
  }

  public setVolume(volume01: number) {
    this.targetVolume = Math.round(Math.max(0, Math.min(1, volume01)) * 100);
    if (this.player && this.ready) {
      try {
        this.player.setVolume?.(this.targetVolume);
      } catch {
        // ignore
      }
    }
  }
}

export const ytIframePlayer = new YtIframeFallbackPlayer();
