import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  PREFERRED_PLAYBACK_MODE_STORAGE_KEY,
  TARGET_QUALITY_STORAGE_KEY,
  getPreferredPlaybackMode,
  getTargetQuality,
  setPreferredPlaybackMode,
  setTargetQuality,
  watchPreferredPlaybackMode,
  watchTargetQuality,
} from '../src/lib/storage';

describe('local target quality storage', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('defaults to hd1080 when nothing is stored', async () => {
    expect(await getTargetQuality()).toBe('hd1080');
  });

  it('persists and retrieves target quality in browser.storage.local', async () => {
    await setTargetQuality('hd2160');

    expect(await getTargetQuality()).toBe('hd2160');
    const raw = await fakeBrowser.storage.local.get(TARGET_QUALITY_STORAGE_KEY);
    expect(raw[TARGET_QUALITY_STORAGE_KEY]).toBe('hd2160');
  });

  it('falls back to hd1080 if storage holds an unrecognized value', async () => {
    await fakeBrowser.storage.local.set({ [TARGET_QUALITY_STORAGE_KEY]: 'invalid-value' });
    expect(await getTargetQuality()).toBe('hd1080');
  });

  it('notifies watchers on local changes and stops after unsubscribe', async () => {
    const listener = vi.fn();
    const unsubscribe = watchTargetQuality(listener);

    await setTargetQuality('hd720');
    expect(listener).toHaveBeenCalledWith('hd720');

    unsubscribe();
    await setTargetQuality('large');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('local preferred playback mode storage', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('defaults to video when nothing is stored', async () => {
    expect(await getPreferredPlaybackMode()).toBe('video');
  });

  it('persists, validates, and watches preferred playback mode in storage.local', async () => {
    const listener = vi.fn();
    const unsubscribe = watchPreferredPlaybackMode(listener);

    await setPreferredPlaybackMode('off');
    expect(await getPreferredPlaybackMode()).toBe('off');
    expect(listener).toHaveBeenCalledWith('off');

    const raw = await fakeBrowser.storage.local.get(PREFERRED_PLAYBACK_MODE_STORAGE_KEY);
    expect(raw[PREFERRED_PLAYBACK_MODE_STORAGE_KEY]).toBe('off');

    unsubscribe();
    await setPreferredPlaybackMode('song');
    expect(listener).toHaveBeenCalledTimes(1);

    await fakeBrowser.storage.local.set({ [PREFERRED_PLAYBACK_MODE_STORAGE_KEY]: 'bogus' });
    expect(await getPreferredPlaybackMode()).toBe('video');
  });
});
