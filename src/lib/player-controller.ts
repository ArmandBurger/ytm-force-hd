import type { PlayerSnapshot } from './bridge';
import { DEFAULT_PREFERRED_PLAYBACK_MODE } from './playback-mode';
import {
  DEFAULT_TARGET_QUALITY,
  type TargetQuality,
  type YouTubeQualityLevel,
  isYouTubeQualityLevel,
  normalizeAvailableQualities,
  resolveTargetQuality,
} from './quality';

export interface YouTubePlayerLike {
  getAvailableQualityLevels?: () => string[];
  getPlaybackQuality?: () => string;
  setPlaybackQualityRange?: (minQuality: string, maxQuality?: string) => void;
  setPlaybackQuality?: (quality: string) => void;
  getVideoData?: () => { video_id?: string } | null | undefined;
  getPlayerState?: () => number;
  addEventListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeEventListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface PlayerControllerOptions {
  initialTarget?: TargetQuality;
  now?: () => number;
  isAdPlaying?: () => boolean;
  programmaticGraceMs?: number;
  onSnapshot?: (snapshot: PlayerSnapshot) => void;
}

const DEFAULT_PROGRAMMATIC_GRACE_MS = 1800;

export class PlayerController {
  private player: YouTubePlayerLike | null = null;
  private targetQuality: TargetQuality;
  private currentVideoId: string | null = null;
  private manualOverrideVideoId: string | null = null;
  private settledVideoId: string | null = null;
  private settledQuality: YouTubeQualityLevel | null = null;
  private programmaticGraceUntil = 0;

  private readonly now: () => number;
  private readonly isAdPlaying: () => boolean;
  private readonly programmaticGraceMs: number;
  private readonly onSnapshot?: (snapshot: PlayerSnapshot) => void;

  private readonly handleStateChange = () => {
    this.syncAndEnforce();
  };

  private readonly handleQualityChange = (newQualityRaw: unknown) => {
    this.onPlaybackQualityChanged(typeof newQualityRaw === 'string' ? newQualityRaw : undefined);
  };

  constructor(options: PlayerControllerOptions = {}) {
    this.targetQuality = options.initialTarget ?? DEFAULT_TARGET_QUALITY;
    this.now = options.now ?? (() => Date.now());
    this.isAdPlaying = options.isAdPlaying ?? (() => false);
    this.programmaticGraceMs = options.programmaticGraceMs ?? DEFAULT_PROGRAMMATIC_GRACE_MS;
    this.onSnapshot = options.onSnapshot;
  }

  attach(player: YouTubePlayerLike): void {
    if (this.player === player) {
      this.syncAndEnforce();
      return;
    }

    this.detach();
    this.player = player;
    this.player.addEventListener?.('onStateChange', this.handleStateChange);
    this.player.addEventListener?.('onPlaybackQualityChange', this.handleQualityChange);
    this.syncAndEnforce();
  }

  detach(): void {
    if (!this.player) {
      return;
    }
    this.player.removeEventListener?.('onStateChange', this.handleStateChange);
    this.player.removeEventListener?.('onPlaybackQualityChange', this.handleQualityChange);
    this.player = null;
  }

  setTargetQuality(target: TargetQuality, forceApply = true): void {
    this.targetQuality = target;

    if (forceApply) {
      this.manualOverrideVideoId = null;
      this.settledVideoId = null;
      this.settledQuality = null;
      this.programmaticGraceUntil = 0;

      if (target === 'auto' && this.player && !this.isAdPlaying()) {
        try {
          this.player.setPlaybackQualityRange?.('auto', 'auto');
          this.player.setPlaybackQuality?.('default');
        } catch {
          // Ignore player API rejections during idle or audio-only states.
        }
      }
    }

    this.syncAndEnforce();
  }

  /**
   * Called when a user clicks inside YouTube Music's native quality gear menu.
   * Respects the manual override for the current video only.
   */
  markNativeManualOverride(): void {
    this.syncVideoIdentity();
    if (this.currentVideoId) {
      this.manualOverrideVideoId = this.currentVideoId;
    }
    this.emitSnapshot();
  }

  syncAndEnforce(): void {
    if (!this.player || this.isAdPlaying()) {
      this.emitSnapshot();
      return;
    }

    this.syncVideoIdentity();

    const available = this.readAvailableQualities();
    const active = this.readActiveQuality();

    if (available.length === 0) {
      // Audio/Song mode or manifest not yet ready; do not settle yet so switching to Video applies immediately.
      this.emitSnapshot();
      return;
    }

    if (this.targetQuality === 'auto') {
      this.emitSnapshot();
      return;
    }

    if (this.isCurrentVideoManuallyOverridden()) {
      this.emitSnapshot();
      return;
    }

    const desired = resolveTargetQuality(available, this.targetQuality);
    if (!desired) {
      this.emitSnapshot();
      return;
    }

    if (active === desired) {
      this.settledVideoId = this.currentVideoId;
      this.settledQuality = desired;
      this.emitSnapshot();
      return;
    }

    // Apply desired quality via YouTube player API.
    this.applyQuality(desired);
    this.emitSnapshot();
  }

  onPlaybackQualityChanged(newQualityRaw?: string): void {
    if (!this.player || this.isAdPlaying()) {
      this.emitSnapshot();
      return;
    }

    const videoChanged = this.syncVideoIdentity();
    if (videoChanged) {
      this.syncAndEnforce();
      return;
    }

    const reported = isYouTubeQualityLevel(newQualityRaw)
      ? newQualityRaw
      : this.readActiveQuality();

    if (this.targetQuality === 'auto') {
      this.emitSnapshot();
      return;
    }

    const available = this.readAvailableQualities();
    const desired = resolveTargetQuality(available, this.targetQuality);

    if (!desired) {
      this.emitSnapshot();
      return;
    }

    if (reported === desired) {
      this.settledVideoId = this.currentVideoId;
      this.settledQuality = desired;
      this.emitSnapshot();
      return;
    }

    const withinGraceWindow = this.now() <= this.programmaticGraceUntil;
    const wasAlreadySettled =
      this.currentVideoId !== null &&
      this.settledVideoId === this.currentVideoId &&
      this.settledQuality === desired;

    if (wasAlreadySettled && !withinGraceWindow && reported !== null) {
      // The video had already reached the target quality, and later switched to a different
      // resolution outside our grace window -> treat as a native gear menu manual override.
      this.manualOverrideVideoId = this.currentVideoId;
      this.emitSnapshot();
      return;
    }

    if (!this.isCurrentVideoManuallyOverridden() && !withinGraceWindow) {
      this.applyQuality(desired);
    }

    this.emitSnapshot();
  }

  getSnapshot(): PlayerSnapshot {
    const availableQualities = this.player ? this.readAvailableQualities() : [];
    const activeQuality = this.player ? this.readActiveQuality() : null;
    const videoId = this.player ? this.readVideoId() : null;

    return {
      connected: this.player !== null,
      videoId,
      activeQuality,
      availableQualities,
      targetQuality: this.targetQuality,
      manualOverrideActive: this.isCurrentVideoManuallyOverridden(),
      preferredPlaybackMode: DEFAULT_PREFERRED_PLAYBACK_MODE,
      avPlaybackMode: null,
      canSwitchAvMode: false,
      avManualOverrideActive: false,
    };
  }

  private applyQuality(desired: YouTubeQualityLevel): void {
    if (!this.player) {
      return;
    }
    this.programmaticGraceUntil = this.now() + this.programmaticGraceMs;

    try {
      this.player.setPlaybackQualityRange?.(desired, desired);
      this.player.setPlaybackQuality?.(desired);
    } catch {
      // Ignore transient YouTube player exceptions.
    }

    if (this.readActiveQuality() === desired) {
      this.settledVideoId = this.currentVideoId;
      this.settledQuality = desired;
    }
  }

  private syncVideoIdentity(): boolean {
    const videoId = this.readVideoId();
    if (videoId === this.currentVideoId) {
      return false;
    }

    this.currentVideoId = videoId;
    this.manualOverrideVideoId = null;
    this.settledVideoId = null;
    this.settledQuality = null;
    this.programmaticGraceUntil = 0;
    return true;
  }

  private isCurrentVideoManuallyOverridden(): boolean {
    return (
      this.currentVideoId !== null &&
      this.manualOverrideVideoId !== null &&
      this.manualOverrideVideoId === this.currentVideoId
    );
  }

  private readVideoId(): string | null {
    try {
      const id = this.player?.getVideoData?.()?.video_id;
      return typeof id === 'string' && id.length > 0 ? id : null;
    } catch {
      return null;
    }
  }

  private readAvailableQualities(): YouTubeQualityLevel[] {
    try {
      const levels = this.player?.getAvailableQualityLevels?.();
      return Array.isArray(levels) ? normalizeAvailableQualities(levels) : [];
    } catch {
      return [];
    }
  }

  private readActiveQuality(): YouTubeQualityLevel | null {
    try {
      const quality = this.player?.getPlaybackQuality?.();
      return isYouTubeQualityLevel(quality) ? quality : null;
    } catch {
      return null;
    }
  }

  private emitSnapshot(): void {
    this.onSnapshot?.(this.getSnapshot());
  }
}
