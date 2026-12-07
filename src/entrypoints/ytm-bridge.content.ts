import { AvModeController, type AvToggleState } from '../lib/av-mode-controller';
import {
  BRIDGE_SOURCE,
  type BridgeToIsolatedMessage,
  type PlayerSnapshot,
  isBridgeToMainMessage,
} from '../lib/bridge';
import { isAvPlaybackMode } from '../lib/playback-mode';
import { PlayerController, type YouTubePlayerLike } from '../lib/player-controller';

const PLAYER_SELECTOR = '#movie_player';
const YT_PLAYER_STATE_PLAYING = 1;

function findYouTubePlayer(): (HTMLElement & YouTubePlayerLike) | null {
  const el = document.querySelector<HTMLElement & YouTubePlayerLike>(PLAYER_SELECTOR);
  if (!el || typeof el.getAvailableQualityLevels !== 'function') {
    return null;
  }
  return el;
}

function isAdCurrentlyShowing(): boolean {
  const el = document.querySelector<HTMLElement>(PLAYER_SELECTOR);
  if (!el) {
    return false;
  }
  return el.classList.contains('ad-showing') || el.classList.contains('ad-interrupting');
}

function isPlayerCurrentlyPlaying(player: YouTubePlayerLike | null): boolean {
  if (player && typeof player.getPlayerState === 'function') {
    try {
      return player.getPlayerState() === YT_PLAYER_STATE_PLAYING;
    } catch {
      // Fall through to video element check.
    }
  }
  const video = document.querySelector<HTMLVideoElement>(
    '#movie_player video, video.html5-main-video',
  );
  return Boolean(video && !video.paused && !video.ended && video.readyState >= 2);
}

function findAvToggle(): HTMLElement | null {
  return document.querySelector<HTMLElement>('ytmusic-av-toggle');
}

function findButtonInToggle(toggle: HTMLElement, selector: string): HTMLElement | null {
  return (
    toggle.querySelector<HTMLElement>(selector) ??
    toggle.shadowRoot?.querySelector<HTMLElement>(selector) ??
    null
  );
}

function isButtonClickable(button: HTMLElement | null): boolean {
  if (!button) {
    return false;
  }
  return !button.hasAttribute('disabled') && button.getAttribute('aria-disabled') !== 'true';
}

function readAvToggleDom(): {
  toggle: AvToggleState;
  videoBtn: HTMLElement | null;
  songBtn: HTMLElement | null;
} {
  const el = findAvToggle();
  if (!el) {
    return {
      toggle: {
        playbackMode: null,
        toggleDisabled: true,
        canSwitchToVideo: false,
        canSwitchToSong: false,
      },
      videoBtn: null,
      songBtn: null,
    };
  }

  const rawMode = el.getAttribute('playback-mode');
  const playbackMode = isAvPlaybackMode(rawMode) ? rawMode : null;
  const toggleDisabled =
    el.hasAttribute('toggle-disabled') || el.getAttribute('aria-disabled') === 'true';
  const videoBtn = findButtonInToggle(el, '.video-button');
  const songBtn = findButtonInToggle(el, '.song-button');

  return {
    toggle: {
      playbackMode,
      toggleDisabled,
      canSwitchToVideo:
        !toggleDisabled && playbackMode === 'ATV_PREFERRED' && isButtonClickable(videoBtn),
      canSwitchToSong:
        !toggleDisabled && playbackMode === 'OMV_PREFERRED' && isButtonClickable(songBtn),
    },
    videoBtn,
    songBtn,
  };
}

function postToIsolated(message: BridgeToIsolatedMessage): void {
  window.postMessage(message, window.location.origin);
}

function isNativeQualityMenuClick(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  const menuItem = target.closest('.ytp-quality-menu .ytp-menuitem, .ytp-panel-menu .ytp-menuitem');
  if (!menuItem) {
    return false;
  }
  if (menuItem.closest('.ytp-quality-menu')) {
    return true;
  }
  const text = menuItem.textContent?.trim() ?? '';
  return /\b(144|240|360|480|720|1080|1440|2160|4320)p\b/i.test(text) || /^auto\b/i.test(text);
}

function detectUserAvClick(event: MouseEvent): 'video' | 'song' | null {
  if (!event.isTrusted) {
    return null;
  }
  const path = event.composedPath();
  let insideAvToggle = false;
  let clickedButton: 'video' | 'song' | null = null;

  for (const node of path) {
    if (!(node instanceof Element)) {
      continue;
    }
    if (node.classList.contains('video-button')) {
      clickedButton = 'video';
    } else if (node.classList.contains('song-button')) {
      clickedButton = 'song';
    }
    if (node.tagName === 'YTMUSIC-AV-TOGGLE') {
      insideAvToggle = true;
      break;
    }
  }

  return insideAvToggle ? clickedButton : null;
}

function isUserTrackSkipClick(event: MouseEvent): boolean {
  if (!event.isTrusted) {
    return false;
  }
  for (const node of event.composedPath()) {
    if (!(node instanceof Element)) {
      continue;
    }
    if (
      node.classList.contains('next-button') ||
      node.classList.contains('previous-button') ||
      node.closest?.('ytmusic-player-bar .next-button, ytmusic-player-bar .previous-button')
    ) {
      return true;
    }
  }
  return false;
}

export default defineContentScript({
  matches: ['https://music.youtube.com/*'],
  runAt: 'document_idle',
  world: 'MAIN',
  main() {
    const avController = new AvModeController();
    let avSettleTimer: number | null = null;
    let observedAvToggle: HTMLElement | null = null;
    let currentPlayer: (HTMLElement & YouTubePlayerLike) | null = null;

    const buildMergedSnapshot = (base: PlayerSnapshot): PlayerSnapshot => ({
      ...base,
      ...avController.getSnapshot(base.videoId),
    });

    const emitCurrentState = () => {
      postToIsolated({
        source: BRIDGE_SOURCE,
        direction: 'to-isolated',
        type: 'PLAYER_STATE',
        state: buildMergedSnapshot(controller.getSnapshot()),
      });
    };

    const scheduleAvSettleCheck = (delayMs: number) => {
      if (avSettleTimer !== null) {
        window.clearTimeout(avSettleTimer);
      }
      avSettleTimer = window.setTimeout(() => {
        avSettleTimer = null;
        evaluateAvMode();
      }, delayMs);
    };

    const evaluateAvMode = () => {
      const player = currentPlayer ?? findYouTubePlayer();
      const base = controller.getSnapshot();
      const isPlaying = isPlayerCurrentlyPlaying(player);
      const isAd = isAdCurrentlyShowing();
      const { toggle, videoBtn, songBtn } = readAvToggleDom();

      const switched = avController.evaluate({
        videoId: base.videoId,
        isPlaying,
        isAdPlaying: isAd,
        toggle,
        clickVideo: () => {
          if (!videoBtn) {
            return false;
          }
          videoBtn.click();
          return true;
        },
        clickSong: () => {
          if (!songBtn) {
            return false;
          }
          songBtn.click();
          return true;
        },
      });

      if (!switched && isPlaying && !isAd && base.videoId) {
        const remaining = avController.getRemainingSettleMs(base.videoId);
        if (remaining > 0) {
          scheduleAvSettleCheck(remaining + 30);
        }
      }

      emitCurrentState();
    };

    const controller = new PlayerController({
      isAdPlaying: isAdCurrentlyShowing,
      onSnapshot(state) {
        // Keep AV toggle state fresh alongside every player state transition.
        const player = currentPlayer ?? findYouTubePlayer();
        const isPlaying = isPlayerCurrentlyPlaying(player);
        const isAd = isAdCurrentlyShowing();
        const { toggle, videoBtn, songBtn } = readAvToggleDom();

        const switched = avController.evaluate({
          videoId: state.videoId,
          isPlaying,
          isAdPlaying: isAd,
          toggle,
          clickVideo: () => {
            if (!videoBtn) {
              return false;
            }
            videoBtn.click();
            return true;
          },
          clickSong: () => {
            if (!songBtn) {
              return false;
            }
            songBtn.click();
            return true;
          },
        });

        if (!switched && isPlaying && !isAd && state.videoId) {
          const remaining = avController.getRemainingSettleMs(state.videoId);
          if (remaining > 0) {
            scheduleAvSettleCheck(remaining + 30);
          }
        }

        postToIsolated({
          source: BRIDGE_SOURCE,
          direction: 'to-isolated',
          type: 'PLAYER_STATE',
          state: buildMergedSnapshot(state),
        });
      },
    });

    const avToggleObserver = new MutationObserver(() => {
      evaluateAvMode();
    });

    const bindAvToggleObserver = () => {
      const toggleEl = findAvToggle();
      if (toggleEl === observedAvToggle) {
        return;
      }
      avToggleObserver.disconnect();
      observedAvToggle = toggleEl;
      if (observedAvToggle) {
        avToggleObserver.observe(observedAvToggle, {
          attributes: true,
          attributeFilter: ['playback-mode', 'toggle-disabled', 'aria-disabled'],
        });
      }
    };

    let attachedVideo: HTMLVideoElement | null = null;
    const onVideoSignal = () => {
      controller.syncAndEnforce();
      evaluateAvMode();
    };

    const bindVideoElement = () => {
      const video = document.querySelector<HTMLVideoElement>(
        '#movie_player video, video.html5-main-video',
      );
      if (video === attachedVideo) {
        return;
      }
      if (attachedVideo) {
        attachedVideo.removeEventListener('loadedmetadata', onVideoSignal);
        attachedVideo.removeEventListener('playing', onVideoSignal);
      }
      attachedVideo = video;
      if (attachedVideo) {
        attachedVideo.addEventListener('loadedmetadata', onVideoSignal);
        attachedVideo.addEventListener('playing', onVideoSignal);
      }
    };

    const tryAttach = () => {
      const player = findYouTubePlayer();
      if (player) {
        currentPlayer = player;
        controller.attach(player);
        bindVideoElement();
      }
      bindAvToggleObserver();
    };

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      if (!isBridgeToMainMessage(event.data)) {
        return;
      }

      if (event.data.type === 'SET_TARGET') {
        tryAttach();
        controller.setTargetQuality(event.data.target, event.data.forceApply);
      } else if (event.data.type === 'SET_PLAYBACK_MODE') {
        tryAttach();
        avController.setPreferredMode(event.data.mode, event.data.forceApply);
        evaluateAvMode();
      } else if (event.data.type === 'REQUEST_STATE') {
        tryAttach();
        evaluateAvMode();
      }
    });

    document.addEventListener(
      'click',
      (event) => {
        if (isNativeQualityMenuClick(event.target)) {
          controller.markNativeManualOverride();
          return;
        }
        const avClick = detectUserAvClick(event);
        if (avClick) {
          const snapshot = controller.getSnapshot();
          avController.onUserToggleClick(avClick, snapshot.videoId);
          emitCurrentState();
          return;
        }
        if (isUserTrackSkipClick(event)) {
          avController.onTrackSkip();
        }
      },
      true,
    );

    const observer = new MutationObserver(() => {
      tryAttach();
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    }

    window.addEventListener('yt-navigate-finish', () => {
      tryAttach();
      controller.syncAndEnforce();
      evaluateAvMode();
    });

    window.setInterval(() => {
      const player = findYouTubePlayer();
      if (player) {
        currentPlayer = player;
        controller.attach(player);
        bindVideoElement();
      }
      bindAvToggleObserver();
      evaluateAvMode();
    }, 2500);

    tryAttach();
    postToIsolated({
      source: BRIDGE_SOURCE,
      direction: 'to-isolated',
      type: 'MAIN_READY',
    });
  },
});
