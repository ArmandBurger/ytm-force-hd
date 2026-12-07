import {
  type AvPlaybackMode,
  DEFAULT_PREFERRED_PLAYBACK_MODE,
  type PreferredPlaybackMode,
} from './playback-mode';

export interface AvToggleState {
  playbackMode: AvPlaybackMode | null;
  toggleDisabled: boolean;
  canSwitchToVideo: boolean;
  canSwitchToSong: boolean;
}

export interface AvEvaluationContext {
  videoId: string | null;
  isPlaying: boolean;
  isAdPlaying: boolean;
  toggle: AvToggleState;
  clickVideo: () => boolean;
  clickSong: () => boolean;
}

export interface AvModeSnapshot {
  preferredPlaybackMode: PreferredPlaybackMode;
  avPlaybackMode: AvPlaybackMode | null;
  canSwitchAvMode: boolean;
  avManualOverrideActive: boolean;
}

export interface AvModeControllerOptions {
  initialMode?: PreferredPlaybackMode;
  now?: () => number;
  settleDelayMs?: number;
  userSwitchBindWindowMs?: number;
}

interface PendingUserSwitch {
  chosenMode: 'video' | 'song';
  fromVideoId: string | null;
  expiresAt: number;
}

const DEFAULT_SETTLE_DELAY_MS = 300;
const DEFAULT_USER_SWITCH_BIND_WINDOW_MS = 8000;

export class AvModeController {
  private preferredMode: PreferredPlaybackMode;
  private lastAvPlaybackMode: AvPlaybackMode | null = null;
  private lastCanSwitch = false;

  // Tracks when the current videoId first entered PLAYING state so we only
  // auto-switch after playback actually starts and <ytmusic-av-toggle> settles.
  private playingVideoId: string | null = null;
  private playingStartedAt = 0;

  // Video IDs we already attempted to auto-switch (prevents repeated clicking on the same track).
  private attemptedVideoId: string | null = null;

  // Tracks a user's manual Song/Video override for the current track (covering both its
  // ATV and OMV video_ids so switching A_OMV -> A_ATV doesn't look like a new track!).
  private manualOverrideTrackIds = new Set<string>();
  private pendingUserSwitch: PendingUserSwitch | null = null;

  // Maps paired videoIds observed during our own auto-switches (e.g. A_ATV <-> A_OMV).
  private lastAutoSwitchFromId: string | null = null;
  private lastAutoSwitchTarget: 'video' | 'song' | null = null;
  private lastAutoSwitchAt = 0;
  private currentTrackPairedIds = new Set<string>();

  private readonly now: () => number;
  private readonly settleDelayMs: number;
  private readonly userSwitchBindWindowMs: number;

  constructor(options: AvModeControllerOptions = {}) {
    this.preferredMode = options.initialMode ?? DEFAULT_PREFERRED_PLAYBACK_MODE;
    this.now = options.now ?? (() => Date.now());
    this.settleDelayMs = options.settleDelayMs ?? DEFAULT_SETTLE_DELAY_MS;
    this.userSwitchBindWindowMs =
      options.userSwitchBindWindowMs ?? DEFAULT_USER_SWITCH_BIND_WINDOW_MS;
  }

  getPreferredMode(): PreferredPlaybackMode {
    return this.preferredMode;
  }

  setPreferredMode(mode: PreferredPlaybackMode, clearManualOverride = true): void {
    this.preferredMode = mode;
    if (clearManualOverride) {
      this.manualOverrideTrackIds.clear();
      this.pendingUserSwitch = null;
      this.attemptedVideoId = null;
    }
  }

  /**
   * Called when the user physically clicks YouTube Music's Song or Video toggle button.
   * Respects their choice for the current track (including the resulting ATV/OMV videoId change)
   * until the next track starts.
   */
  onUserToggleClick(chosenMode: 'video' | 'song', currentVideoId: string | null): void {
    const now = this.now();

    if (chosenMode === this.preferredMode) {
      // User explicitly switched back to the preferred mode -> clear any manual override.
      this.manualOverrideTrackIds.clear();
      this.pendingUserSwitch = null;
      return;
    }

    this.manualOverrideTrackIds.clear();
    if (currentVideoId) {
      this.manualOverrideTrackIds.add(currentVideoId);
      if (this.currentTrackPairedIds.has(currentVideoId)) {
        for (const id of this.currentTrackPairedIds) {
          this.manualOverrideTrackIds.add(id);
        }
      }
    }

    this.pendingUserSwitch = {
      chosenMode,
      fromVideoId: currentVideoId,
      expiresAt: now + this.userSwitchBindWindowMs,
    };
  }

  /**
   * Called when the user explicitly skips tracks (Next / Previous button), ensuring a
   * pending manual Song/Video bind from the old track does not leak onto the next track.
   */
  onTrackSkip(): void {
    this.pendingUserSwitch = null;
    this.manualOverrideTrackIds.clear();
    this.currentTrackPairedIds.clear();
    this.attemptedVideoId = null;
  }

  /**
   * Evaluates current player + <ytmusic-av-toggle> state and switches Song <-> Video if needed.
   * Returns true if a programmatic switch click was performed.
   */
  evaluate(ctx: AvEvaluationContext): boolean {
    const now = this.now();
    this.lastAvPlaybackMode = ctx.toggle.playbackMode;
    this.lastCanSwitch =
      !ctx.toggle.toggleDisabled && (ctx.toggle.canSwitchToVideo || ctx.toggle.canSwitchToSong);

    if (ctx.isAdPlaying || !ctx.videoId) {
      return false;
    }

    const videoId = ctx.videoId;

    // Bind paired videoId if our own auto-switch just completed (e.g. A_ATV -> A_OMV).
    if (
      this.lastAutoSwitchFromId &&
      this.lastAutoSwitchTarget &&
      videoId !== this.lastAutoSwitchFromId &&
      now - this.lastAutoSwitchAt <= this.userSwitchBindWindowMs
    ) {
      const expectedMode: AvPlaybackMode =
        this.lastAutoSwitchTarget === 'video' ? 'OMV_PREFERRED' : 'ATV_PREFERRED';
      if (ctx.toggle.playbackMode === expectedMode) {
        this.currentTrackPairedIds = new Set([this.lastAutoSwitchFromId, videoId]);
        this.lastAutoSwitchFromId = null;
        this.lastAutoSwitchTarget = null;
      }
    }

    // Bind the resulting videoId of a recent manual user click on Song/Video.
    if (this.pendingUserSwitch) {
      if (now > this.pendingUserSwitch.expiresAt) {
        this.pendingUserSwitch = null;
      } else if (videoId !== this.pendingUserSwitch.fromVideoId) {
        const expectedUserMode: AvPlaybackMode =
          this.pendingUserSwitch.chosenMode === 'song' ? 'ATV_PREFERRED' : 'OMV_PREFERRED';
        if (ctx.toggle.playbackMode === expectedUserMode) {
          this.manualOverrideTrackIds.add(videoId);
          this.currentTrackPairedIds.add(videoId);
          if (this.pendingUserSwitch.fromVideoId) {
            this.currentTrackPairedIds.add(this.pendingUserSwitch.fromVideoId);
          }
          this.pendingUserSwitch = null;
        }
      }
    }

    // If a new track started that isn't part of the manually overridden track pair, clear override.
    if (
      this.manualOverrideTrackIds.size > 0 &&
      !this.manualOverrideTrackIds.has(videoId) &&
      !this.pendingUserSwitch
    ) {
      this.manualOverrideTrackIds.clear();
      this.currentTrackPairedIds.clear();
    }

    // Track when this videoId actually starts playing.
    if (!ctx.isPlaying) {
      if (this.playingVideoId !== videoId) {
        this.playingVideoId = null;
        this.playingStartedAt = 0;
      }
      return false;
    }

    if (this.playingVideoId !== videoId) {
      this.playingVideoId = videoId;
      this.playingStartedAt = now;
      if (this.attemptedVideoId !== videoId) {
        this.attemptedVideoId = null;
      }
    }

    if (this.preferredMode === 'off') {
      return false;
    }

    // Respect user's manual Song/Video override for this track.
    if (this.manualOverrideTrackIds.has(videoId) || this.pendingUserSwitch !== null) {
      return false;
    }

    // Wait for the short post-playing settle window so <ytmusic-av-toggle> reflects the new track.
    if (now - this.playingStartedAt < this.settleDelayMs) {
      return false;
    }

    if (ctx.toggle.toggleDisabled) {
      return false;
    }

    if (this.attemptedVideoId === videoId) {
      return false;
    }

    if (
      this.preferredMode === 'video' &&
      ctx.toggle.playbackMode === 'ATV_PREFERRED' &&
      ctx.toggle.canSwitchToVideo
    ) {
      this.attemptedVideoId = videoId;
      this.lastAutoSwitchFromId = videoId;
      this.lastAutoSwitchTarget = 'video';
      this.lastAutoSwitchAt = now;
      this.currentTrackPairedIds = new Set([videoId]);
      return ctx.clickVideo();
    }

    if (
      this.preferredMode === 'song' &&
      ctx.toggle.playbackMode === 'OMV_PREFERRED' &&
      ctx.toggle.canSwitchToSong
    ) {
      this.attemptedVideoId = videoId;
      this.lastAutoSwitchFromId = videoId;
      this.lastAutoSwitchTarget = 'song';
      this.lastAutoSwitchAt = now;
      this.currentTrackPairedIds = new Set([videoId]);
      return ctx.clickSong();
    }

    return false;
  }

  getRemainingSettleMs(videoId: string | null): number {
    if (!videoId || this.playingVideoId !== videoId) {
      return this.settleDelayMs;
    }
    return Math.max(0, this.settleDelayMs - (this.now() - this.playingStartedAt));
  }

  getSnapshot(currentVideoId: string | null): AvModeSnapshot {
    const manualActive =
      this.pendingUserSwitch !== null ||
      (currentVideoId !== null && this.manualOverrideTrackIds.has(currentVideoId));

    return {
      preferredPlaybackMode: this.preferredMode,
      avPlaybackMode: this.lastAvPlaybackMode,
      canSwitchAvMode: this.lastCanSwitch,
      avManualOverrideActive: manualActive,
    };
  }
}
