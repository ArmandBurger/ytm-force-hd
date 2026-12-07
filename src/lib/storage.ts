import { browser } from 'wxt/browser';
import {
  DEFAULT_PREFERRED_PLAYBACK_MODE,
  type PreferredPlaybackMode,
  isPreferredPlaybackMode,
} from './playback-mode';
import { DEFAULT_TARGET_QUALITY, type TargetQuality, isTargetQuality } from './quality';

export const TARGET_QUALITY_STORAGE_KEY = 'ytmForceHdTargetQuality';
export const PREFERRED_PLAYBACK_MODE_STORAGE_KEY = 'ytmForceHdPlaybackMode';

export async function getTargetQuality(): Promise<TargetQuality> {
  const result = await browser.storage.local.get(TARGET_QUALITY_STORAGE_KEY);
  const stored = result[TARGET_QUALITY_STORAGE_KEY];
  return isTargetQuality(stored) ? stored : DEFAULT_TARGET_QUALITY;
}

export async function setTargetQuality(target: TargetQuality): Promise<void> {
  await browser.storage.local.set({ [TARGET_QUALITY_STORAGE_KEY]: target });
}

export function watchTargetQuality(onChange: (target: TargetQuality) => void): () => void {
  const listener: Parameters<typeof browser.storage.onChanged.addListener>[0] = (
    changes,
    areaName,
  ) => {
    if (areaName !== 'local') {
      return;
    }
    const entry = changes[TARGET_QUALITY_STORAGE_KEY];
    if (!entry) {
      return;
    }
    const next = isTargetQuality(entry.newValue) ? entry.newValue : DEFAULT_TARGET_QUALITY;
    onChange(next);
  };

  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}

export async function getPreferredPlaybackMode(): Promise<PreferredPlaybackMode> {
  const result = await browser.storage.local.get(PREFERRED_PLAYBACK_MODE_STORAGE_KEY);
  const stored = result[PREFERRED_PLAYBACK_MODE_STORAGE_KEY];
  return isPreferredPlaybackMode(stored) ? stored : DEFAULT_PREFERRED_PLAYBACK_MODE;
}

export async function setPreferredPlaybackMode(mode: PreferredPlaybackMode): Promise<void> {
  await browser.storage.local.set({ [PREFERRED_PLAYBACK_MODE_STORAGE_KEY]: mode });
}

export function watchPreferredPlaybackMode(
  onChange: (mode: PreferredPlaybackMode) => void,
): () => void {
  const listener: Parameters<typeof browser.storage.onChanged.addListener>[0] = (
    changes,
    areaName,
  ) => {
    if (areaName !== 'local') {
      return;
    }
    const entry = changes[PREFERRED_PLAYBACK_MODE_STORAGE_KEY];
    if (!entry) {
      return;
    }
    const next = isPreferredPlaybackMode(entry.newValue)
      ? entry.newValue
      : DEFAULT_PREFERRED_PLAYBACK_MODE;
    onChange(next);
  };

  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}
