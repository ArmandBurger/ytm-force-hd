import { describe, expect, it, vi } from 'vitest';
import {
  type AvEvaluationContext,
  AvModeController,
  type AvToggleState,
} from '../src/lib/av-mode-controller';

function makeToggle(overrides: Partial<AvToggleState> = {}): AvToggleState {
  return {
    playbackMode: 'ATV_PREFERRED',
    toggleDisabled: false,
    canSwitchToVideo: true,
    canSwitchToSong: false,
    ...overrides,
  };
}

describe('AvModeController', () => {
  it('waits until playback actually starts and settles before switching to Video', () => {
    let clock = 1000;
    const clickVideo = vi.fn(() => true);
    const clickSong = vi.fn(() => true);
    const controller = new AvModeController({
      initialMode: 'video',
      now: () => clock,
      settleDelayMs: 300,
    });

    const evalWith = (overrides: Partial<AvEvaluationContext>) =>
      controller.evaluate({
        videoId: 'track-b-atv',
        isPlaying: false,
        isAdPlaying: false,
        toggle: makeToggle(),
        clickVideo,
        clickSong,
        ...overrides,
      });

    // Buffering / paused -> must NOT switch.
    expect(evalWith({ isPlaying: false })).toBe(false);
    clock += 1000;
    expect(evalWith({ isPlaying: false })).toBe(false);
    expect(clickVideo).not.toHaveBeenCalled();

    // Playback just started -> waits for settle delay.
    expect(evalWith({ isPlaying: true })).toBe(false);
    expect(clickVideo).not.toHaveBeenCalled();

    // After settle delay while still playing -> switches to Video once!
    clock += 350;
    expect(evalWith({ isPlaying: true })).toBe(true);
    expect(clickVideo).toHaveBeenCalledTimes(1);

    // Does not spam-click if evaluated again on the same videoId.
    clock += 500;
    expect(evalWith({ isPlaying: true })).toBe(false);
    expect(clickVideo).toHaveBeenCalledTimes(1);
  });

  it('recovers to Video after a song-only track leaves YTM stuck on Song', () => {
    let clock = 1000;
    const clickVideo = vi.fn(() => true);
    const clickSong = vi.fn(() => true);
    const controller = new AvModeController({
      initialMode: 'video',
      now: () => clock,
      settleDelayMs: 300,
    });

    // Track 1: no video exists (ATV_ONLY, toggle disabled).
    controller.evaluate({
      videoId: 'track-1-atv-only',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({
        playbackMode: 'ATV_ONLY',
        toggleDisabled: true,
        canSwitchToVideo: false,
      }),
      clickVideo,
      clickSong,
    });
    clock += 500;
    controller.evaluate({
      videoId: 'track-1-atv-only',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({
        playbackMode: 'ATV_ONLY',
        toggleDisabled: true,
        canSwitchToVideo: false,
      }),
      clickVideo,
      clickSong,
    });
    expect(clickVideo).not.toHaveBeenCalled();

    // Track 2: has a video, but YTM kept Song selected (ATV_PREFERRED).
    controller.evaluate({
      videoId: 'track-2-atv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
      clickVideo,
      clickSong,
    });
    clock += 350;
    const switched = controller.evaluate({
      videoId: 'track-2-atv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
      clickVideo,
      clickSong,
    });

    expect(switched).toBe(true);
    expect(clickVideo).toHaveBeenCalledTimes(1);
  });

  it('stays on Song when user manually switches to Song, then switches back to Video on the next track', () => {
    let clock = 1000;
    const clickVideo = vi.fn(() => true);
    const clickSong = vi.fn(() => true);
    const controller = new AvModeController({
      initialMode: 'video',
      now: () => clock,
      settleDelayMs: 300,
    });

    // Track A starts in Song mode -> auto-switched to Video.
    controller.evaluate({
      videoId: 'track-a-atv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
      clickVideo,
      clickSong,
    });
    clock += 350;
    expect(
      controller.evaluate({
        videoId: 'track-a-atv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
        clickVideo,
        clickSong,
      }),
    ).toBe(true);

    // YTM completes switch to Track A's OMV videoId.
    clock += 200;
    controller.evaluate({
      videoId: 'track-a-omv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({
        playbackMode: 'OMV_PREFERRED',
        canSwitchToVideo: false,
        canSwitchToSong: true,
      }),
      clickVideo,
      clickSong,
    });

    // User manually clicks "Song" on Track A.
    clock += 1000;
    controller.onUserToggleClick('song', 'track-a-omv');

    // YTM switches videoId from track-a-omv -> track-a-atv (ATV_PREFERRED).
    clock += 250;
    expect(
      controller.evaluate({
        videoId: 'track-a-atv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
        clickVideo,
        clickSong,
      }),
    ).toBe(false);

    // Remains on Song for the entire rest of Track A.
    clock += 5000;
    expect(
      controller.evaluate({
        videoId: 'track-a-atv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
        clickVideo,
        clickSong,
      }),
    ).toBe(false);
    expect(clickVideo).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot('track-a-atv').avManualOverrideActive).toBe(true);

    // Next track (Track B) starts playing -> automatically switches back to Video!
    controller.evaluate({
      videoId: 'track-b-atv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
      clickVideo,
      clickSong,
    });
    clock += 350;
    expect(
      controller.evaluate({
        videoId: 'track-b-atv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
        clickVideo,
        clickSong,
      }),
    ).toBe(true);
    expect(clickVideo).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot('track-b-atv').avManualOverrideActive).toBe(false);
  });

  it('respects manual Song switch even when Track A started directly in Video mode', () => {
    let clock = 1000;
    const clickVideo = vi.fn(() => true);
    const clickSong = vi.fn(() => true);
    const controller = new AvModeController({
      initialMode: 'video',
      now: () => clock,
      settleDelayMs: 300,
    });

    // Track A started directly on OMV (we never saw track-a-atv beforehand).
    controller.evaluate({
      videoId: 'track-a-omv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({
        playbackMode: 'OMV_PREFERRED',
        canSwitchToVideo: false,
        canSwitchToSong: true,
      }),
      clickVideo,
      clickSong,
    });

    // User clicks Song -> YTM swaps videoId to track-a-atv.
    clock += 2000;
    controller.onUserToggleClick('song', 'track-a-omv');
    clock += 300;
    controller.evaluate({
      videoId: 'track-a-atv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
      clickVideo,
      clickSong,
    });

    clock += 10000;
    expect(
      controller.evaluate({
        videoId: 'track-a-atv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
        clickVideo,
        clickSong,
      }),
    ).toBe(false);
    expect(clickVideo).not.toHaveBeenCalled();

    // Next track (Track B) switches back to Video.
    controller.evaluate({
      videoId: 'track-b-atv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
      clickVideo,
      clickSong,
    });
    clock += 350;
    expect(
      controller.evaluate({
        videoId: 'track-b-atv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle({ playbackMode: 'ATV_PREFERRED', canSwitchToVideo: true }),
        clickVideo,
        clickSong,
      }),
    ).toBe(true);
    expect(clickVideo).toHaveBeenCalledTimes(1);
  });

  it('does not auto-switch when preferredMode is off or during ads', () => {
    let clock = 1000;
    const clickVideo = vi.fn(() => true);
    const clickSong = vi.fn(() => true);
    const controller = new AvModeController({
      initialMode: 'off',
      now: () => clock,
      settleDelayMs: 300,
    });

    controller.evaluate({
      videoId: 'track-1',
      isPlaying: true,
      isAdPlaying: false,
      toggle: makeToggle(),
      clickVideo,
      clickSong,
    });
    clock += 500;
    expect(
      controller.evaluate({
        videoId: 'track-1',
        isPlaying: true,
        isAdPlaying: false,
        toggle: makeToggle(),
        clickVideo,
        clickSong,
      }),
    ).toBe(false);
    expect(clickVideo).not.toHaveBeenCalled();

    // Switch to Video mode while ad is playing -> does nothing during ad.
    controller.setPreferredMode('video', true);
    expect(
      controller.evaluate({
        videoId: 'ad-1',
        isPlaying: true,
        isAdPlaying: true,
        toggle: makeToggle(),
        clickVideo,
        clickSong,
      }),
    ).toBe(false);
    expect(clickVideo).not.toHaveBeenCalled();
  });

  it('supports Song mode symmetrically and clears pending override on explicit track skip', () => {
    let clock = 1000;
    const clickVideo = vi.fn(() => true);
    const clickSong = vi.fn(() => true);
    const controller = new AvModeController({
      initialMode: 'song',
      now: () => clock,
      settleDelayMs: 300,
    });

    const videoToggle = makeToggle({
      playbackMode: 'OMV_PREFERRED',
      canSwitchToVideo: false,
      canSwitchToSong: true,
    });

    controller.evaluate({
      videoId: 'track-1-omv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: videoToggle,
      clickVideo,
      clickSong,
    });
    clock += 350;
    expect(
      controller.evaluate({
        videoId: 'track-1-omv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: videoToggle,
        clickVideo,
        clickSong,
      }),
    ).toBe(true);
    expect(clickSong).toHaveBeenCalledTimes(1);

    // User clicks Video on Track 1, then immediately hits Next -> Track 2 should still switch to Song.
    controller.onUserToggleClick('video', 'track-1-atv');
    controller.onTrackSkip();

    controller.evaluate({
      videoId: 'track-2-omv',
      isPlaying: true,
      isAdPlaying: false,
      toggle: videoToggle,
      clickVideo,
      clickSong,
    });
    clock += 350;
    expect(
      controller.evaluate({
        videoId: 'track-2-omv',
        isPlaying: true,
        isAdPlaying: false,
        toggle: videoToggle,
        clickVideo,
        clickSong,
      }),
    ).toBe(true);
    expect(clickSong).toHaveBeenCalledTimes(2);
  });
});
