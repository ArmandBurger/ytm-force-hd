export type PreferredPlaybackMode = 'off' | 'video' | 'song';

export type AvPlaybackMode = 'ATV_PREFERRED' | 'OMV_PREFERRED' | 'ATV_ONLY' | 'OMV_ONLY';

export const DEFAULT_PREFERRED_PLAYBACK_MODE: PreferredPlaybackMode = 'video';

export interface PlaybackModeOption {
  value: PreferredPlaybackMode;
  label: string;
  description: string;
}

export const PLAYBACK_MODE_OPTIONS: readonly PlaybackModeOption[] = [
  {
    value: 'off',
    label: 'Off',
    description: 'Keep YouTube Music default Song/Video behavior',
  },
  {
    value: 'video',
    label: 'Video',
    description: 'Auto-switch new tracks to Video once playback starts',
  },
  {
    value: 'song',
    label: 'Song',
    description: 'Auto-switch new tracks to Song once playback starts',
  },
] as const;

const VALID_PREFERRED_MODES = new Set<string>(PLAYBACK_MODE_OPTIONS.map((opt) => opt.value));

const VALID_AV_MODES = new Set<string>(['ATV_PREFERRED', 'OMV_PREFERRED', 'ATV_ONLY', 'OMV_ONLY']);

export function isPreferredPlaybackMode(value: unknown): value is PreferredPlaybackMode {
  return typeof value === 'string' && VALID_PREFERRED_MODES.has(value);
}

export function isAvPlaybackMode(value: unknown): value is AvPlaybackMode {
  return typeof value === 'string' && VALID_AV_MODES.has(value);
}

export function formatAvPlaybackMode(mode: AvPlaybackMode | null): string {
  switch (mode) {
    case 'OMV_PREFERRED':
      return 'Video';
    case 'OMV_ONLY':
      return 'Video only';
    case 'ATV_PREFERRED':
      return 'Song (Video available)';
    case 'ATV_ONLY':
      return 'Song only';
    default:
      return 'Unknown';
  }
}
