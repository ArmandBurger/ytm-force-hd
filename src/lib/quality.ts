export const YOUTUBE_QUALITY_ORDER = [
  'tiny',
  'small',
  'medium',
  'large',
  'hd720',
  'hd1080',
  'hd1440',
  'hd2160',
  'highres',
] as const;

export type YouTubeQualityLevel = (typeof YOUTUBE_QUALITY_ORDER)[number];

export type SelectableQualityLevel = Exclude<YouTubeQualityLevel, 'highres'>;

export type TargetQuality = 'auto' | 'max' | SelectableQualityLevel;

export const DEFAULT_TARGET_QUALITY: TargetQuality = 'hd1080';

export interface QualityOption {
  value: TargetQuality;
  label: string;
  shortLabel: string;
  description: string;
  badge?: string;
}

export const QUALITY_OPTIONS: readonly QualityOption[] = [
  {
    value: 'max',
    label: 'Max (Highest)',
    shortLabel: 'Max',
    description: 'Always pick the highest available resolution',
  },
  {
    value: 'hd2160',
    label: '2160p',
    shortLabel: '4K',
    description: 'Up to 2160p (4K UHD)',
    badge: '4K',
  },
  {
    value: 'hd1440',
    label: '1440p',
    shortLabel: '1440p',
    description: 'Up to 1440p (QHD)',
    badge: 'HD',
  },
  {
    value: 'hd1080',
    label: '1080p',
    shortLabel: '1080p',
    description: 'Up to 1080p (Full HD)',
    badge: 'HD',
  },
  {
    value: 'hd720',
    label: '720p',
    shortLabel: '720p',
    description: 'Up to 720p (HD)',
    badge: 'HD',
  },
  {
    value: 'large',
    label: '480p',
    shortLabel: '480p',
    description: 'Up to 480p (SD)',
  },
  {
    value: 'medium',
    label: '360p',
    shortLabel: '360p',
    description: 'Up to 360p',
  },
  {
    value: 'small',
    label: '240p',
    shortLabel: '240p',
    description: 'Up to 240p',
  },
  {
    value: 'tiny',
    label: '144p',
    shortLabel: '144p',
    description: 'Up to 144p',
  },
  {
    value: 'auto',
    label: 'Auto (Off)',
    shortLabel: 'Auto',
    description: 'Let YouTube Music choose quality automatically',
  },
] as const;

const QUALITY_RANK = new Map<YouTubeQualityLevel, number>(
  YOUTUBE_QUALITY_ORDER.map((level, index) => [level, index]),
);

const QUALITY_SHORT_LABELS: Record<YouTubeQualityLevel, string> = {
  tiny: '144p',
  small: '240p',
  medium: '360p',
  large: '480p',
  hd720: '720p',
  hd1080: '1080p',
  hd1440: '1440p',
  hd2160: '4K',
  highres: '8K',
};

const QUALITY_FULL_LABELS: Record<YouTubeQualityLevel, string> = {
  tiny: '144p',
  small: '240p',
  medium: '360p',
  large: '480p',
  hd720: '720p',
  hd1080: '1080p',
  hd1440: '1440p',
  hd2160: '2160p (4K)',
  highres: '4320p (8K)',
};

const VALID_TARGETS = new Set<string>(QUALITY_OPTIONS.map((opt) => opt.value));

export function isYouTubeQualityLevel(value: unknown): value is YouTubeQualityLevel {
  return typeof value === 'string' && QUALITY_RANK.has(value as YouTubeQualityLevel);
}

export function isTargetQuality(value: unknown): value is TargetQuality {
  return typeof value === 'string' && VALID_TARGETS.has(value);
}

export function getQualityRank(level: YouTubeQualityLevel): number {
  return QUALITY_RANK.get(level) ?? -1;
}

export function normalizeAvailableQualities(raw: readonly string[]): YouTubeQualityLevel[] {
  const unique = new Set<YouTubeQualityLevel>();
  for (const item of raw) {
    if (isYouTubeQualityLevel(item)) {
      unique.add(item);
    }
  }
  return [...unique].sort((a, b) => getQualityRank(b) - getQualityRank(a));
}

/**
 * Resolves the exact YouTube quality level to select given the video's available
 * quality levels and the user's configured maximum target.
 *
 * - 'auto' -> returns null (extension does not force quality)
 * - 'max'  -> highest available quality
 * - cap    -> highest available quality <= cap; if all available levels exceed cap,
 *             falls back to the lowest available quality.
 */
export function resolveTargetQuality(
  availableRaw: readonly string[],
  target: TargetQuality,
): YouTubeQualityLevel | null {
  if (target === 'auto') {
    return null;
  }

  const sortedDesc = normalizeAvailableQualities(availableRaw);
  if (sortedDesc.length === 0) {
    return null;
  }

  if (target === 'max') {
    return sortedDesc[0] ?? null;
  }

  const targetRank = getQualityRank(target);
  for (const level of sortedDesc) {
    if (getQualityRank(level) <= targetRank) {
      return level;
    }
  }

  // Every available stream is higher than the cap; pick the lowest available stream.
  return sortedDesc[sortedDesc.length - 1] ?? null;
}

export function formatQualityShort(value: YouTubeQualityLevel | TargetQuality | null): string {
  if (!value) {
    return '—';
  }
  if (value === 'auto') {
    return 'Auto';
  }
  if (value === 'max') {
    return 'Max';
  }
  return QUALITY_SHORT_LABELS[value];
}

export function formatQualityLabel(value: YouTubeQualityLevel | TargetQuality | null): string {
  if (!value) {
    return 'Unavailable';
  }
  if (value === 'auto') {
    return 'Auto (Off)';
  }
  if (value === 'max') {
    return 'Max (Highest)';
  }
  return QUALITY_FULL_LABELS[value];
}

export interface PillDisplayInput {
  target: TargetQuality;
  activeQuality: YouTubeQualityLevel | null;
  availableQualities: readonly YouTubeQualityLevel[];
  manualOverrideActive: boolean;
}

export interface PillDisplay {
  pillText: string;
  tooltip: string;
  isHd: boolean;
  isActiveVideo: boolean;
}

export function formatPillDisplay(input: PillDisplayInput): PillDisplay {
  const { target, activeQuality, availableQualities, manualOverrideActive } = input;
  const hasVideo = availableQualities.length > 0 && activeQuality !== null;

  if (target === 'auto') {
    const activeShort = activeQuality ? formatQualityShort(activeQuality) : null;
    return {
      pillText: hasVideo && activeShort ? activeShort : 'Auto',
      tooltip:
        hasVideo && activeShort ? `${activeShort} · Auto (off)` : 'Video quality: Auto (off)',
      isHd:
        hasVideo &&
        activeQuality !== null &&
        getQualityRank(activeQuality) >= getQualityRank('hd720'),
      isActiveVideo: hasVideo,
    };
  }

  const targetShort = formatQualityShort(target);

  if (!hasVideo || !activeQuality) {
    return {
      pillText: targetShort,
      tooltip:
        target === 'max'
          ? 'Target: Max available (audio mode / no video)'
          : `Target: max ${targetShort} (audio mode / no video)`,
      isHd: target === 'max' || getQualityRank(target) >= getQualityRank('hd720'),
      isActiveVideo: false,
    };
  }

  const activeShort = formatQualityShort(activeQuality);
  const isHd = getQualityRank(activeQuality) >= getQualityRank('hd720');

  if (manualOverrideActive) {
    return {
      pillText: activeShort,
      tooltip: `${activeShort} (manual override · next video: ${
        target === 'max' ? 'Max' : `max ${targetShort}`
      })`,
      isHd,
      isActiveVideo: true,
    };
  }

  if (target === 'max') {
    return {
      pillText: activeShort,
      tooltip: `${activeShort} · Max available`,
      isHd,
      isActiveVideo: true,
    };
  }

  const tooltip =
    activeQuality === target
      ? `${activeShort} / max ${targetShort}`
      : `${activeShort} / max ${targetShort} (highest available)`;

  return {
    pillText: activeShort,
    tooltip,
    isHd,
    isActiveVideo: true,
  };
}
