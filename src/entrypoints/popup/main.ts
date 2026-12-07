import { browser } from 'wxt/browser';
import type { GetTabStateMessage, PlayerSnapshot } from '../../lib/bridge';
import {
  QUALITY_OPTIONS,
  type TargetQuality,
  formatQualityLabel,
  formatQualityShort,
  isTargetQuality,
} from '../../lib/quality';
import { getTargetQuality, setTargetQuality, watchTargetQuality } from '../../lib/storage';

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
const tabModeEl = getRequiredElement<HTMLSpanElement>('tab-mode');
const playbackDetailsEl = getRequiredElement<HTMLDivElement>('playback-details');
const activeQualityEl = getRequiredElement<HTMLSpanElement>('active-quality');
const availableQualitiesEl = getRequiredElement<HTMLSpanElement>('available-qualities');
const overrideNoteEl = getRequiredElement<HTMLParagraphElement>('override-note');

let currentTarget: TargetQuality = 'hd1080';

function renderTargetControls(): void {
  selectEl.value = currentTarget;
  statusBadgeEl.textContent = formatQualityShort(currentTarget);
  statusBadgeEl.classList.toggle('is-auto', currentTarget === 'auto');

  for (const button of presetsEl.querySelectorAll<HTMLButtonElement>('.preset-btn')) {
    button.classList.toggle('is-active', button.dataset.quality === currentTarget);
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
}

async function refreshActiveTabStatus(): Promise<void> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url?.startsWith('https://music.youtube.com/')) {
      tabModeEl.textContent = 'Not on YouTube Music';
      playbackDetailsEl.hidden = true;
      return;
    }

    const request: GetTabStateMessage = { type: 'YTM_FORCE_HD_GET_TAB_STATE' };
    const snapshot = (await browser.tabs.sendMessage(tab.id, request)) as
      | PlayerSnapshot
      | undefined;

    if (!snapshot || !snapshot.connected) {
      tabModeEl.textContent = 'YouTube Music (idle)';
      playbackDetailsEl.hidden = true;
      return;
    }

    const hasVideo = snapshot.availableQualities.length > 0;
    tabModeEl.textContent = hasVideo ? 'YouTube Music (Video)' : 'YouTube Music (Audio)';
    playbackDetailsEl.hidden = !hasVideo;

    if (hasVideo) {
      activeQualityEl.textContent = formatQualityLabel(snapshot.activeQuality);
      availableQualitiesEl.textContent = snapshot.availableQualities
        .map((q) => formatQualityShort(q))
        .join(', ');
      overrideNoteEl.hidden = !snapshot.manualOverrideActive;
    }
  } catch {
    tabModeEl.textContent = 'Open YouTube Music to control';
    playbackDetailsEl.hidden = true;
  }
}

async function init(): Promise<void> {
  populateOptions();
  currentTarget = await getTargetQuality();
  renderTargetControls();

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

  await refreshActiveTabStatus();
}

void init();
