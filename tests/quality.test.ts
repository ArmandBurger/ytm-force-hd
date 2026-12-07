import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TARGET_QUALITY,
  formatPillDisplay,
  formatQualityLabel,
  formatQualityShort,
  normalizeAvailableQualities,
  resolveTargetQuality,
} from '../src/lib/quality';

describe('quality resolution', () => {
  it('defaults to 1080p', () => {
    expect(DEFAULT_TARGET_QUALITY).toBe('hd1080');
  });

  it('selects highest available quality up to configured target (480p when max is 1080p)', () => {
    expect(resolveTargetQuality(['tiny', 'medium', 'large'], 'hd1080')).toBe('large');
  });

  it('selects exact target quality when available and ignores higher streams', () => {
    expect(
      resolveTargetQuality(['hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'auto'], 'hd1080'),
    ).toBe('hd1080');
  });

  it('falls back to lowest available quality when all available streams exceed target', () => {
    expect(resolveTargetQuality(['hd1080', 'hd720', 'large'], 'tiny')).toBe('large');
  });

  it('picks the absolute highest available quality when target is max', () => {
    expect(resolveTargetQuality(['medium', 'hd720', 'hd2160', 'hd1080'], 'max')).toBe('hd2160');
    expect(resolveTargetQuality(['hd1080', 'highres'], 'max')).toBe('highres');
  });

  it('returns null when target is auto', () => {
    expect(resolveTargetQuality(['hd1080', 'hd720'], 'auto')).toBeNull();
  });

  it('returns null when no video quality levels are available (audio mode)', () => {
    expect(resolveTargetQuality([], 'hd1080')).toBeNull();
    expect(resolveTargetQuality(['auto', 'unknown'], 'hd1080')).toBeNull();
  });

  it('normalizes and deduplicates unsorted quality arrays in descending order', () => {
    expect(
      normalizeAvailableQualities(['small', 'hd1080', 'auto', 'large', 'hd1080', 'tiny']),
    ).toEqual(['hd1080', 'large', 'small', 'tiny']);
  });
});

describe('quality display formatting', () => {
  it('formats short and full labels cleanly', () => {
    expect(formatQualityShort('hd2160')).toBe('4K');
    expect(formatQualityLabel('hd2160')).toBe('2160p (4K)');
    expect(formatQualityShort('hd1080')).toBe('1080p');
    expect(formatQualityShort('auto')).toBe('Auto');
    expect(formatQualityShort('max')).toBe('Max');
  });

  it('shows active quality in pill and cap in tooltip when capped below target', () => {
    const display = formatPillDisplay({
      target: 'hd1080',
      activeQuality: 'large',
      availableQualities: ['large', 'medium', 'tiny'],
      manualOverrideActive: false,
    });

    expect(display.pillText).toBe('480p');
    expect(display.tooltip).toBe('480p / max 1080p (highest available)');
    expect(display.isActiveVideo).toBe(true);
    expect(display.isHd).toBe(false);
  });

  it('shows target quality in pill when in audio-only mode', () => {
    const display = formatPillDisplay({
      target: 'hd1080',
      activeQuality: null,
      availableQualities: [],
      manualOverrideActive: false,
    });

    expect(display.pillText).toBe('1080p');
    expect(display.tooltip).toContain('max 1080p');
    expect(display.isActiveVideo).toBe(false);
  });

  it('indicates manual native override in tooltip', () => {
    const display = formatPillDisplay({
      target: 'hd1080',
      activeQuality: 'medium',
      availableQualities: ['hd1080', 'hd720', 'medium'],
      manualOverrideActive: true,
    });

    expect(display.pillText).toBe('360p');
    expect(display.tooltip).toContain('manual override');
    expect(display.tooltip).toContain('max 1080p');
  });
});
