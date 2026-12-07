import { BRIDGE_SOURCE, type BridgeToIsolatedMessage, isBridgeToMainMessage } from '../lib/bridge';
import { PlayerController, type YouTubePlayerLike } from '../lib/player-controller';

const PLAYER_SELECTOR = '#movie_player';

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

export default defineContentScript({
  matches: ['https://music.youtube.com/*'],
  runAt: 'document_idle',
  world: 'MAIN',
  main() {
    const controller = new PlayerController({
      isAdPlaying: isAdCurrentlyShowing,
      onSnapshot(state) {
        postToIsolated({
          source: BRIDGE_SOURCE,
          direction: 'to-isolated',
          type: 'PLAYER_STATE',
          state,
        });
      },
    });

    let attachedVideo: HTMLVideoElement | null = null;
    const onVideoSignal = () => {
      controller.syncAndEnforce();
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
        controller.attach(player);
        bindVideoElement();
      }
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
      } else if (event.data.type === 'REQUEST_STATE') {
        tryAttach();
        postToIsolated({
          source: BRIDGE_SOURCE,
          direction: 'to-isolated',
          type: 'PLAYER_STATE',
          state: controller.getSnapshot(),
        });
      }
    });

    document.addEventListener(
      'click',
      (event) => {
        if (isNativeQualityMenuClick(event.target)) {
          controller.markNativeManualOverride();
        }
      },
      true,
    );

    // Watch for YouTube Music SPA initialization, player recreation, and Song <-> Video switches.
    const observer = new MutationObserver(() => {
      tryAttach();
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    }

    // Also detect SPA navigation events fired by YouTube/YTM.
    window.addEventListener('yt-navigate-finish', () => {
      tryAttach();
      controller.syncAndEnforce();
    });

    // Periodic safety check catches Song <-> Video mode toggles that update player state
    // without mutating #movie_player's subtree or firing onStateChange.
    window.setInterval(() => {
      const player = findYouTubePlayer();
      if (player) {
        controller.attach(player);
        bindVideoElement();
      }
    }, 2500);

    tryAttach();
    postToIsolated({
      source: BRIDGE_SOURCE,
      direction: 'to-isolated',
      type: 'MAIN_READY',
    });
  },
});
