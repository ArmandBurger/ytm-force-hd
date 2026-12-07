import type { AvPlaybackMode, PreferredPlaybackMode } from './playback-mode';
import type { TargetQuality, YouTubeQualityLevel } from './quality';

export const BRIDGE_SOURCE = 'ytm-force-hd-bridge';

export interface PlayerSnapshot {
  connected: boolean;
  videoId: string | null;
  activeQuality: YouTubeQualityLevel | null;
  availableQualities: YouTubeQualityLevel[];
  targetQuality: TargetQuality;
  manualOverrideActive: boolean;
  preferredPlaybackMode: PreferredPlaybackMode;
  avPlaybackMode: AvPlaybackMode | null;
  canSwitchAvMode: boolean;
  avManualOverrideActive: boolean;
}

export type BridgeToMainMessage =
  | {
      source: typeof BRIDGE_SOURCE;
      direction: 'to-main';
      type: 'SET_TARGET';
      target: TargetQuality;
      forceApply: boolean;
    }
  | {
      source: typeof BRIDGE_SOURCE;
      direction: 'to-main';
      type: 'SET_PLAYBACK_MODE';
      mode: PreferredPlaybackMode;
      forceApply: boolean;
    }
  | {
      source: typeof BRIDGE_SOURCE;
      direction: 'to-main';
      type: 'REQUEST_STATE';
    };

export type BridgeToIsolatedMessage =
  | {
      source: typeof BRIDGE_SOURCE;
      direction: 'to-isolated';
      type: 'MAIN_READY';
    }
  | {
      source: typeof BRIDGE_SOURCE;
      direction: 'to-isolated';
      type: 'PLAYER_STATE';
      state: PlayerSnapshot;
    };

export interface GetTabStateMessage {
  type: 'YTM_FORCE_HD_GET_TAB_STATE';
}

export function isBridgeToMainMessage(data: unknown): data is BridgeToMainMessage {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const msg = data as Record<string, unknown>;
  return (
    msg.source === BRIDGE_SOURCE &&
    msg.direction === 'to-main' &&
    (msg.type === 'SET_TARGET' || msg.type === 'SET_PLAYBACK_MODE' || msg.type === 'REQUEST_STATE')
  );
}

export function isBridgeToIsolatedMessage(data: unknown): data is BridgeToIsolatedMessage {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const msg = data as Record<string, unknown>;
  return (
    msg.source === BRIDGE_SOURCE &&
    msg.direction === 'to-isolated' &&
    (msg.type === 'MAIN_READY' || msg.type === 'PLAYER_STATE')
  );
}
