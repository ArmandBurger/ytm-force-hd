import { browser } from 'wxt/browser';
import { DEFAULT_TARGET_QUALITY } from '../lib/quality';
import { TARGET_QUALITY_STORAGE_KEY } from '../lib/storage';

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async () => {
    const existing = await browser.storage.local.get(TARGET_QUALITY_STORAGE_KEY);
    if (existing[TARGET_QUALITY_STORAGE_KEY] === undefined) {
      await browser.storage.local.set({
        [TARGET_QUALITY_STORAGE_KEY]: DEFAULT_TARGET_QUALITY,
      });
    }
  });
});
