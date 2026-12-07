import { browser } from 'wxt/browser';
import type { GetTabStateMessage, PlayerSnapshot } from '../../lib/bridge';
import {
  PLAYBACK_MODE_OPTIONS,
  type PreferredPlaybackMode,
  formatAvPlaybackMode,
} from '../../lib/playback-mode';
import {
  QUALITY_OPTIONS,
  type TargetQuality,
  formatQualityLabel,
  formatQualityShort,
  isTargetQuality,
} from '../../lib/quality';
import {
  getPreferredPlaybackMode,
  getTargetQuality,
  setPreferredPlaybackMode,
  setTargetQuality,
  watchPreferredPlaybackMode,
  watchTargetQuality,
} from '../../lib/storage';

const QUICK_PRESETS: readonly TargetQuality[] = [
  'max',
  'hd2160',
  'hd1080',
  'hd720',
  'large',
  'auto',
];

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required popup element: #${id}`);
  }
  return el as T;
}

const selectEl = getRequiredElement<HTMLSelectElement>('quality-select');
const statusBadgeEl = getRequiredElement<HTMLSpanElement>('status-badge');
const presetsEl = getRequiredElement<HTMLDivElement>('quick-presets');
const modeBadgeEl = getRequiredElement<HTMLSpanElement>('mode-badge');
const modeGroupEl = getRequiredElement<HTMLDivElement>('playback-mode-group');
const tabModeEl = getRequiredElement<HTMLSpanElement>('tab-mode');
const avStatusRowEl = getRequiredElement<HTMLDivElement>('av-status-row');
const avModeValEl = getRequiredElement<HTMLSpanElement>('av-mode-val');
const playbackDetailsEl = getRequiredElement<HTMLDivElement>('playback-details');
const activeQualityEl = getRequiredElement<HTMLSpanElement>('active-quality');
const availableQualitiesEl = getRequiredElement<HTMLSpanElement>('available-qualities');
const overrideNoteEl = getRequiredElement<HTMLParagraphElement>('override-note');
const avOverrideNoteEl = getRequiredElement<HTMLParagraphElement>('av-override-note');

let currentTarget: TargetQuality = 'hd1080';
let currentPlaybackMode: PreferredPlaybackMode = 'video';

function renderTargetControls(): void {
  selectEl.value = currentTarget;
  statusBadgeEl.textContent = formatQualityShort(currentTarget);
  statusBadgeEl.classList.toggle('is-auto', currentTarget === 'auto');

  for (const button of presetsEl.querySelectorAll<HTMLButtonElement>('.preset-btn')) {
    button.classList.toggle('is-active', button.dataset.quality === currentTarget);
  }
}

function renderPlaybackModeControls(): void {
  const activeOption = PLAYBACK_MODE_OPTIONS.find((opt) => opt.value === currentPlaybackMode);
  modeBadgeEl.textContent = activeOption?.label ?? 'Off';
  modeBadgeEl.classList.toggle('is-off', currentPlaybackMode === 'off');

  for (const button of modeGroupEl.querySelectorAll<HTMLButtonElement>('.mode-seg-btn')) {
    const isSelected = button.dataset.mode === currentPlaybackMode;
    button.classList.toggle('is-active', isSelected);
    button.setAttribute('aria-checked', String(isSelected));
  }
}

async function applySelection(nextTarget: TargetQuality): Promise<void> {
  currentTarget = nextTarget;
  renderTargetControls();
  await setTargetQuality(nextTarget);
  window.setTimeout(() => {
    void refreshActiveTabStatus();
  }, 180);
}

async function applyPlaybackMode(nextMode: PreferredPlaybackMode): Promise<void> {
  currentPlaybackMode = nextMode;
  renderPlaybackModeControls();
  await setPreferredPlaybackMode(nextMode);
  window.setTimeout(() => {
    void refreshActiveTabStatus();
  }, 450);
}

function populateOptions(): void {
  selectEl.replaceChildren();
  for (const option of QUALITY_OPTIONS) {
    const optEl = document.createElement('option');
    optEl.value = option.value;
    optEl.textContent = option.label;
    selectEl.appendChild(optEl);
  }

  presetsEl.replaceChildren();
  for (const preset of QUICK_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.dataset.quality = preset;
    btn.textContent = formatQualityShort(preset);
    btn.addEventListener('click', () => {
      void applySelection(preset);
    });
    presetsEl.appendChild(btn);
  }

  modeGroupEl.replaceChildren();
  for (const option of PLAYBACK_MODE_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-seg-btn';
    btn.setAttribute('role', 'radio');
    btn.dataset.mode = option.value;
    btn.title = option.description;
    btn.textContent = option.label;
    btn.addEventListener('click', () => {
      void applyPlaybackMode(option.value);
    });
    modeGroupEl.appendChild(btn);
  }
}

async function refreshActiveTabStatus(): Promise<void> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url?.startsWith('https://music.youtube.com/')) {
      tabModeEl.textContent = 'Not on YouTube Music';
      avStatusRowEl.hidden = true;
      playbackDetailsEl.hidden = true;
      avOverrideNoteEl.hidden = true;
      return;
    }

    const request: GetTabStateMessage = { type: 'YTM_FORCE_HD_GET_TAB_STATE' };
    const snapshot = (await browser.tabs.sendMessage(tab.id, request)) as
      | PlayerSnapshot
      | undefined;

    if (!snapshot || !snapshot.connected) {
      tabModeEl.textContent = 'YouTube Music (idle)';
      avStatusRowEl.hidden = true;
      playbackDetailsEl.hidden = true;
      avOverrideNoteEl.hidden = true;
      return;
    }

    const hasVideo = snapshot.availableQualities.length > 0;
    tabModeEl.textContent = hasVideo ? 'YouTube Music (Video)' : 'YouTube Music (Audio)';
    playbackDetailsEl.hidden = !hasVideo;

    if (snapshot.avPlaybackMode) {
      avStatusRowEl.hidden = false;
      avModeValEl.textContent = formatAvPlaybackMode(snapshot.avPlaybackMode);
    } else {
      avStatusRowEl.hidden = true;
    }

    avOverrideNoteEl.hidden = !snapshot.avManualOverrideActive;

    if (hasVideo) {
      activeQualityEl.textContent = formatQualityLabel(snapshot.activeQuality);
      availableQualitiesEl.textContent = snapshot.availableQualities
        .map((q) => formatQualityShort(q))
        .join(', ');
      overrideNoteEl.hidden = !snapshot.manualOverrideActive;
    }
  } catch {
    tabModeEl.textContent = 'Open YouTube Music to control';
    avStatusRowEl.hidden = true;
    playbackDetailsEl.hidden = true;
    avOverrideNoteEl.hidden = true;
  }
}

async function init(): Promise<void> {
  populateOptions();
  [currentTarget, currentPlaybackMode] = await Promise.all([
    getTargetQuality(),
    getPreferredPlaybackMode(),
  ]);
  renderTargetControls();
  renderPlaybackModeControls();

  selectEl.addEventListener('change', () => {
    if (isTargetQuality(selectEl.value)) {
      void applySelection(selectEl.value);
    }
  });

  watchTargetQuality((nextTarget) => {
    currentTarget = nextTarget;
    renderTargetControls();
    void refreshActiveTabStatus();
  });

  watchPreferredPlaybackMode((nextMode) => {
    currentPlaybackMode = nextMode;
    renderPlaybackModeControls();
    void refreshActiveTabStatus();
  });

  await refreshActiveTabStatus();
}

void init();
