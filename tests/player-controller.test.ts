import { describe, expect, it, vi } from 'vitest';
import type { PlayerSnapshot } from '../src/lib/bridge';
import { PlayerController, type YouTubePlayerLike } from '../src/lib/player-controller';

class MockYouTubePlayer implements YouTubePlayerLike {
  videoId = 'vid-1';
  availableQualities: string[] = ['hd1080', 'hd720', 'large', 'medium', 'tiny', 'auto'];
  playbackQuality = 'medium';
  playerState = 1;

  readonly rangeCalls: Array<[string, string | undefined]> = [];
  readonly qualityCalls: string[] = [];
  private readonly listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  getAvailableQualityLevels = () => [...this.availableQualities];
  getPlaybackQuality = () => this.playbackQuality;
  getVideoData = () => ({ video_id: this.videoId });
  getPlayerState = () => this.playerState;

  setPlaybackQualityRange = (min: string, max?: string) => {
    this.rangeCalls.push([min, max]);
    if (min !== 'auto' && min !== 'default') {
      this.playbackQuality = min;
    }
  };

  setPlaybackQuality = (quality: string) => {
    this.qualityCalls.push(quality);
    if (quality !== 'default' && quality !== 'auto') {
      this.playbackQuality = quality;
    }
  };

  addEventListener = (event: string, listener: (...args: unknown[]) => void) => {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
  };

  removeEventListener = (event: string, listener: (...args: unknown[]) => void) => {
    this.listeners.get(event)?.delete(listener);
  };

  emit(event: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(event) ?? []) {
      listener(...args);
    }
  }
}

describe('PlayerController', () => {
  it('enforces target quality on attach and falls back to highest available <= target', () => {
    const player = new MockYouTubePlayer();
    player.availableQualities = ['large', 'medium', 'tiny', 'auto'];
    player.playbackQuality = 'tiny';

    const snapshots: PlayerSnapshot[] = [];
    const controller = new PlayerController({
      initialTarget: 'hd1080',
      onSnapshot: (s) => snapshots.push(s),
    });

    controller.attach(player);

    expect(player.rangeCalls).toEqual([['large', 'large']]);
    expect(player.playbackQuality).toBe('large');
    expect(snapshots.at(-1)?.activeQuality).toBe('large');
    expect(snapshots.at(-1)?.manualOverrideActive).toBe(false);
  });

  it('respects a native gear-menu override for the current video and re-enforces on the next video', () => {
    let clock = 1000;
    const player = new MockYouTubePlayer();
    const controller = new PlayerController({
      initialTarget: 'hd1080',
      now: () => clock,
      programmaticGraceMs: 1500,
    });

    controller.attach(player);
    expect(player.rangeCalls).toEqual([['hd1080', 'hd1080']]);

    // Simulate player settling at 1080p, then user manually selects 360p in native gear menu.
    clock += 5000;
    player.playbackQuality = 'medium';
    player.emit('onPlaybackQualityChange', 'medium');

    // Extension must NOT fight the native override on vid-1.
    expect(player.rangeCalls).toHaveLength(1);
    expect(controller.getSnapshot().manualOverrideActive).toBe(true);
    expect(controller.getSnapshot().activeQuality).toBe('medium');

    // Even subsequent state changes on vid-1 respect the override.
    player.emit('onStateChange', 1);
    expect(player.rangeCalls).toHaveLength(1);

    // Next video starts -> override clears and 1080p is enforced again.
    player.videoId = 'vid-2';
    player.playbackQuality = 'medium';
    player.emit('onStateChange', 1);

    expect(player.rangeCalls).toEqual([
      ['hd1080', 'hd1080'],
      ['hd1080', 'hd1080'],
    ]);
    expect(controller.getSnapshot().manualOverrideActive).toBe(false);
    expect(controller.getSnapshot().activeQuality).toBe('hd1080');
  });

  it('clears a native manual override immediately when target is changed via extension dropdown', () => {
    const player = new MockYouTubePlayer();
    const controller = new PlayerController({ initialTarget: 'hd1080' });

    controller.attach(player);
    controller.markNativeManualOverride();
    player.playbackQuality = 'medium';

    expect(controller.getSnapshot().manualOverrideActive).toBe(true);

    // User picks 720p in extension dropdown -> overrides immediately & persists going forward.
    controller.setTargetQuality('hd720', true);

    expect(player.rangeCalls.at(-1)).toEqual(['hd720', 'hd720']);
    expect(controller.getSnapshot().manualOverrideActive).toBe(false);
    expect(controller.getSnapshot().activeQuality).toBe('hd720');
  });

  it('applies target quality when switching from Song (audio) mode to Video mode on the same track', () => {
    const player = new MockYouTubePlayer();
    player.availableQualities = [];
    player.playbackQuality = 'unknown';

    const controller = new PlayerController({ initialTarget: 'hd1080' });
    controller.attach(player);
    expect(player.rangeCalls).toHaveLength(0);

    // User switches to Video mode on the same videoId.
    player.availableQualities = ['hd1080', 'hd720', 'large'];
    player.playbackQuality = 'large';
    player.emit('onStateChange', 1);

    expect(player.rangeCalls).toEqual([['hd1080', 'hd1080']]);
  });

  it('does not override quality while an ad is showing, then enforces once the ad finishes', () => {
    let adShowing = true;
    const player = new MockYouTubePlayer();
    player.playbackQuality = 'medium';

    const controller = new PlayerController({
      initialTarget: 'hd1080',
      isAdPlaying: () => adShowing,
    });

    controller.attach(player);
    expect(player.rangeCalls).toHaveLength(0);

    adShowing = false;
    player.emit('onStateChange', 1);
    expect(player.rangeCalls).toEqual([['hd1080', 'hd1080']]);
  });

  it('resets player to auto when target is switched to auto and stops enforcing', () => {
    const player = new MockYouTubePlayer();
    const onSnapshot = vi.fn();
    const controller = new PlayerController({
      initialTarget: 'hd1080',
      onSnapshot,
    });

    controller.attach(player);
    controller.setTargetQuality('auto', true);

    expect(player.rangeCalls.at(-1)).toEqual(['auto', 'auto']);
    expect(player.qualityCalls.at(-1)).toBe('default');

    // New video starts in auto mode -> no forced quality range calls.
    const callCount = player.rangeCalls.length;
    player.videoId = 'vid-3';
    player.playbackQuality = 'large';
    player.emit('onStateChange', 1);

    expect(player.rangeCalls).toHaveLength(callCount);
  });
});
