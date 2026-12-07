import { browser } from 'wxt/browser';
import { DEFAULT_PREFERRED_PLAYBACK_MODE } from '../lib/playback-mode';
import { DEFAULT_TARGET_QUALITY } from '../lib/quality';
import { PREFERRED_PLAYBACK_MODE_STORAGE_KEY, TARGET_QUALITY_STORAGE_KEY } from '../lib/storage';

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async () => {
    const existing = await browser.storage.local.get([
      TARGET_QUALITY_STORAGE_KEY,
      PREFERRED_PLAYBACK_MODE_STORAGE_KEY,
    ]);
    const updates: Record<string, string> = {};
    if (existing[TARGET_QUALITY_STORAGE_KEY] === undefined) {
      updates[TARGET_QUALITY_STORAGE_KEY] = DEFAULT_TARGET_QUALITY;
    }
    if (existing[PREFERRED_PLAYBACK_MODE_STORAGE_KEY] === undefined) {
      updates[PREFERRED_PLAYBACK_MODE_STORAGE_KEY] = DEFAULT_PREFERRED_PLAYBACK_MODE;
    }
    if (Object.keys(updates).length > 0) {
      await browser.storage.local.set(updates);
    }
  });
});
