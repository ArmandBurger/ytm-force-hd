import { browser } from 'wxt/browser';
import { PlayerBarDropdown, findMountTarget } from '../components/player-bar-dropdown';
import {
  BRIDGE_SOURCE,
  type BridgeToMainMessage,
  type PlayerSnapshot,
  isBridgeToIsolatedMessage,
} from '../lib/bridge';
import { DEFAULT_PREFERRED_PLAYBACK_MODE, type PreferredPlaybackMode } from '../lib/playback-mode';
import { DEFAULT_TARGET_QUALITY, type TargetQuality } from '../lib/quality';
import {
  getPreferredPlaybackMode,
  getTargetQuality,
  setPreferredPlaybackMode,
  setTargetQuality,
  watchPreferredPlaybackMode,
  watchTargetQuality,
} from '../lib/storage';

function postToMain(message: BridgeToMainMessage): void {
  window.postMessage(message, window.location.origin);
}

export default defineContentScript({
  matches: ['https://music.youtube.com/*'],
  runAt: 'document_idle',
  async main() {
    let currentTarget: TargetQuality = await getTargetQuality();
    let currentPlaybackMode: PreferredPlaybackMode = await getPreferredPlaybackMode();
    let latestSnapshot: PlayerSnapshot = {
      connected: false,
      videoId: null,
      activeQuality: null,
      availableQualities: [],
      targetQuality: currentTarget,
      manualOverrideActive: false,
      preferredPlaybackMode: currentPlaybackMode,
      avPlaybackMode: null,
      canSwitchAvMode: false,
      avManualOverrideActive: false,
    };

    const pushTargetToMain = (target: TargetQuality, forceApply: boolean) => {
      postToMain({
        source: BRIDGE_SOURCE,
        direction: 'to-main',
        type: 'SET_TARGET',
        target,
        forceApply,
      });
    };

    const pushPlaybackModeToMain = (mode: PreferredPlaybackMode, forceApply: boolean) => {
      postToMain({
        source: BRIDGE_SOURCE,
        direction: 'to-main',
        type: 'SET_PLAYBACK_MODE',
        mode,
        forceApply,
      });
    };

    const dropdown = new PlayerBarDropdown(latestSnapshot, {
      onSelectTarget: (nextTarget) => {
        currentTarget = nextTarget;
        latestSnapshot = {
          ...latestSnapshot,
          targetQuality: nextTarget,
          manualOverrideActive: false,
        };
        dropdown.update(latestSnapshot);
        void setTargetQuality(nextTarget);
        pushTargetToMain(nextTarget, true);
      },
      onSelectPlaybackMode: (nextMode) => {
        currentPlaybackMode = nextMode;
        latestSnapshot = {
          ...latestSnapshot,
          preferredPlaybackMode: nextMode,
          avManualOverrideActive: false,
        };
        dropdown.update(latestSnapshot);
        void setPreferredPlaybackMode(nextMode);
        pushPlaybackModeToMain(nextMode, true);
      },
    });

    const ensureMounted = () => {
      const target = findMountTarget();
      if (!target) {
        return;
      }

      dropdown.setMountMode(target.mode);

      if (dropdown.host.parentElement === target.container) {
        return;
      }

      if (target.insertBefore && target.insertBefore.parentElement === target.container) {
        target.container.insertBefore(dropdown.host, target.insertBefore);
      } else {
        target.container.append(dropdown.host);
      }
    };

    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      if (!isBridgeToIsolatedMessage(event.data)) {
        return;
      }

      if (event.data.type === 'MAIN_READY') {
        pushTargetToMain(currentTarget, true);
        pushPlaybackModeToMain(currentPlaybackMode, false);
        postToMain({
          source: BRIDGE_SOURCE,
          direction: 'to-main',
          type: 'REQUEST_STATE',
        });
      } else if (event.data.type === 'PLAYER_STATE') {
        latestSnapshot = {
          ...event.data.state,
          targetQuality: currentTarget,
          preferredPlaybackMode: currentPlaybackMode,
        };
        dropdown.update(latestSnapshot);
        ensureMounted();
      }
    });

    watchTargetQuality((nextTarget) => {
      if (nextTarget === currentTarget) {
        return;
      }
      currentTarget = nextTarget;
      latestSnapshot = {
        ...latestSnapshot,
        targetQuality: nextTarget,
        manualOverrideActive: false,
      };
      dropdown.update(latestSnapshot);
      pushTargetToMain(nextTarget, true);
    });

    watchPreferredPlaybackMode((nextMode) => {
      if (nextMode === currentPlaybackMode) {
        return;
      }
      currentPlaybackMode = nextMode;
      latestSnapshot = {
        ...latestSnapshot,
        preferredPlaybackMode: nextMode,
        avManualOverrideActive: false,
      };
      dropdown.update(latestSnapshot);
      pushPlaybackModeToMain(nextMode, true);
    });

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (
        typeof message === 'object' &&
        message !== null &&
        (message as { type?: unknown }).type === 'YTM_FORCE_HD_GET_TAB_STATE'
      ) {
        postToMain({
          source: BRIDGE_SOURCE,
          direction: 'to-main',
          type: 'REQUEST_STATE',
        });
        return Promise.resolve({
          ...latestSnapshot,
          targetQuality: currentTarget ?? DEFAULT_TARGET_QUALITY,
          preferredPlaybackMode: currentPlaybackMode ?? DEFAULT_PREFERRED_PLAYBACK_MODE,
        } satisfies PlayerSnapshot);
      }
      return undefined;
    });

    let mountTimer: number | null = null;
    const scheduleEnsureMounted = () => {
      if (mountTimer !== null) {
        return;
      }
      mountTimer = window.setTimeout(() => {
        mountTimer = null;
        ensureMounted();
      }, 150);
    };

    const mountObserver = new MutationObserver(() => {
      scheduleEnsureMounted();
    });
    if (document.body) {
      mountObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class', 'player-ui-state'],
      });
    }

    window.addEventListener('resize', scheduleEnsureMounted, { passive: true });
    document.addEventListener('fullscreenchange', ensureMounted);
    window.setInterval(ensureMounted, 1500);

    ensureMounted();
    pushTargetToMain(currentTarget, true);
    pushPlaybackModeToMain(currentPlaybackMode, false);
    postToMain({
      source: BRIDGE_SOURCE,
      direction: 'to-main',
      type: 'REQUEST_STATE',
    });
  },
});
