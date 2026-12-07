import type { PlayerSnapshot } from '../lib/bridge';
import { PLAYBACK_MODE_OPTIONS, type PreferredPlaybackMode } from '../lib/playback-mode';
import {
  QUALITY_OPTIONS,
  type TargetQuality,
  formatPillDisplay,
  formatQualityShort,
} from '../lib/quality';

export interface PlayerBarDropdownCallbacks {
  onSelectTarget: (target: TargetQuality) => void;
  onSelectPlaybackMode: (mode: PreferredPlaybackMode) => void;
}

export type MountMode = 'player-bar' | 'fullscreen' | 'nav-bar' | 'floating';

export interface MountTarget {
  container: HTMLElement;
  mode: MountMode;
  insertBefore?: Element | null;
}

const HOST_ID = 'ytm-force-hd-root';

const STYLES = `
:host {
  all: initial;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  position: relative;
  font-family: Roboto, "YouTube Sans", "Segoe UI", Arial, sans-serif;
  color: #ffffff;
  z-index: 100;
}

* {
  box-sizing: border-box;
}

.pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
}

.pill-btn:hover {
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.46);
}

.pill-btn:focus-visible {
  outline: 2px solid #ffffff;
  outline-offset: 2px;
}

.pill-btn[aria-expanded="true"] {
  background: rgba(255, 255, 255, 0.26);
  border-color: rgba(255, 255, 255, 0.56);
}

.pill-btn.is-inactive {
  color: #d4d4d4;
  border-color: rgba(255, 255, 255, 0.2);
}

.pill-btn.is-floating {
  background: rgba(24, 24, 24, 0.92);
  border-color: rgba(255, 255, 255, 0.28);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(8px);
}

.pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ff2e4c;
  flex-shrink: 0;
}

.pill-dot.is-auto {
  background: #9a9a9a;
}

.pill-dot.is-override {
  background: #ffb020;
}

.pill-dot.is-idle {
  background: rgba(255, 255, 255, 0.55);
}

.chevron {
  width: 12px;
  height: 12px;
  opacity: 0.85;
  transition: transform 140ms ease;
  flex-shrink: 0;
}

.pill-btn[aria-expanded="true"] .chevron {
  transform: rotate(180deg);
}

.menu {
  position: fixed;
  z-index: 2147483647;
  width: 232px;
  background: #212121;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 12px;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.65);
  padding: 6px 0;
  display: none;
  flex-direction: column;
  overflow: hidden;
  font-family: Roboto, "YouTube Sans", "Segoe UI", Arial, sans-serif;
  color: #ffffff;
}

.menu.is-open {
  display: flex;
}

.menu-header {
  padding: 8px 14px 9px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
}

.menu-title {
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: 0.02em;
}

.menu-subtitle {
  margin-top: 3px;
  font-size: 11px;
  color: #aaaaaa;
  line-height: 1.3;
}

.menu-list {
  display: flex;
  flex-direction: column;
  padding: 4px 0;
  overflow-y: auto;
}

.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 14px;
  border: 0;
  background: transparent;
  color: #f1f1f1;
  font-family: inherit;
  font-size: 13px;
  font-weight: 400;
  text-align: left;
  cursor: pointer;
  transition: background 110ms ease;
}

.menu-item:hover {
  background: rgba(255, 255, 255, 0.1);
}

.menu-item:focus-visible {
  outline: none;
  background: rgba(255, 255, 255, 0.16);
}

.menu-item.is-selected {
  font-weight: 600;
  color: #ffffff;
}

.menu-item.is-unavailable {
  color: #8f8f8f;
}

.item-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.check-slot {
  width: 14px;
  height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ff2e4c;
  flex-shrink: 0;
}

.item-right {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  line-height: 1.3;
  letter-spacing: 0.03em;
}

.tag-playing {
  background: rgba(255, 46, 76, 0.22);
  color: #ff6b81;
  border: 1px solid rgba(255, 46, 76, 0.45);
}

.tag-badge {
  background: rgba(255, 255, 255, 0.1);
  color: #cccccc;
}

.menu-divider {
  height: 1px;
  margin: 4px 12px;
  background: rgba(255, 255, 255, 0.08);
}

.mode-section {
  padding: 9px 14px 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.mode-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.mode-label {
  font-size: 11px;
  font-weight: 700;
  color: #cccccc;
  letter-spacing: 0.02em;
}

.mode-note {
  font-size: 10px;
  color: #ffd07a;
}

.mode-group {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  background: rgba(255, 255, 255, 0.06);
  padding: 3px;
  border-radius: 8px;
}

.mode-btn {
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #bdbdbd;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 5px 4px;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.mode-btn:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
}

.mode-btn.is-active {
  background: rgba(255, 46, 76, 0.28);
  color: #ffffff;
  box-shadow: inset 0 0 0 1px rgba(255, 46, 76, 0.55);
}
`;

export class PlayerBarDropdown {
  readonly host: HTMLDivElement;
  private readonly shadow: ShadowRoot;
  private readonly button: HTMLButtonElement;
  private readonly dot: HTMLSpanElement;
  private readonly labelEl: HTMLSpanElement;
  private readonly menu: HTMLDivElement;
  private readonly subtitleEl: HTMLDivElement;
  private readonly listEl: HTMLDivElement;
  private readonly modeGroupEl: HTMLDivElement;
  private readonly modeNoteEl: HTMLSpanElement;

  private isOpen = false;
  private mountMode: MountMode = 'player-bar';
  private snapshot: PlayerSnapshot;
  private readonly callbacks: PlayerBarDropdownCallbacks;

  private readonly handleOutsideClick = (event: MouseEvent) => {
    if (!this.isOpen) {
      return;
    }
    const path = event.composedPath();
    if (!path.includes(this.host)) {
      this.setOpen(false);
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.isOpen) {
      this.setOpen(false);
      this.button.focus();
    }
  };

  private readonly handleViewportChange = () => {
    if (this.isOpen) {
      this.positionMenu();
    }
  };

  constructor(initialSnapshot: PlayerSnapshot, callbacks: PlayerBarDropdownCallbacks) {
    this.snapshot = initialSnapshot;
    this.callbacks = callbacks;

    this.host = document.createElement('div');
    this.host.id = HOST_ID;
    this.applyHostLayout('player-bar');
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = STYLES;
    this.shadow.appendChild(styleEl);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'pill-btn';
    this.button.setAttribute('aria-haspopup', 'menu');
    this.button.setAttribute('aria-expanded', 'false');

    this.dot = document.createElement('span');
    this.dot.className = 'pill-dot';

    this.labelEl = document.createElement('span');

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 16 16');
    chevron.setAttribute('fill', 'none');
    chevron.setAttribute('aria-hidden', 'true');
    chevron.classList.add('chevron');
    const chevronPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    chevronPath.setAttribute('d', 'M4 10l4-4 4 4');
    chevronPath.setAttribute('stroke', 'currentColor');
    chevronPath.setAttribute('stroke-width', '1.8');
    chevronPath.setAttribute('stroke-linecap', 'round');
    chevronPath.setAttribute('stroke-linejoin', 'round');
    chevron.appendChild(chevronPath);

    this.button.append(this.dot, this.labelEl, chevron);
    this.button.addEventListener('click', (event) => {
      event.stopPropagation();
      this.setOpen(!this.isOpen);
    });

    this.menu = document.createElement('div');
    this.menu.className = 'menu';
    this.menu.setAttribute('role', 'menu');
    this.menu.setAttribute('aria-label', 'Target video quality');
    this.menu.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    const header = document.createElement('div');
    header.className = 'menu-header';

    const title = document.createElement('div');
    title.className = 'menu-title';
    title.textContent = 'Target Video Quality';

    this.subtitleEl = document.createElement('div');
    this.subtitleEl.className = 'menu-subtitle';

    header.append(title, this.subtitleEl);

    this.listEl = document.createElement('div');
    this.listEl.className = 'menu-list';

    const modeSection = document.createElement('div');
    modeSection.className = 'mode-section';

    const modeHeader = document.createElement('div');
    modeHeader.className = 'mode-header';

    const modeLabel = document.createElement('span');
    modeLabel.className = 'mode-label';
    modeLabel.textContent = 'Auto Mode';

    this.modeNoteEl = document.createElement('span');
    this.modeNoteEl.className = 'mode-note';

    modeHeader.append(modeLabel, this.modeNoteEl);

    this.modeGroupEl = document.createElement('div');
    this.modeGroupEl.className = 'mode-group';
    this.modeGroupEl.setAttribute('role', 'radiogroup');
    this.modeGroupEl.setAttribute('aria-label', 'Auto Song or Video playback mode');

    modeSection.append(modeHeader, this.modeGroupEl);

    this.menu.append(header, this.listEl, modeSection);
    this.shadow.append(this.button, this.menu);

    document.addEventListener('click', this.handleOutsideClick, true);
    document.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('resize', this.handleViewportChange, { passive: true });
    window.addEventListener('scroll', this.handleViewportChange, { passive: true, capture: true });

    this.render();
  }

  setMountMode(mode: MountMode): void {
    if (this.mountMode === mode) {
      return;
    }
    this.mountMode = mode;
    this.applyHostLayout(mode);
    this.button.classList.toggle('is-floating', mode === 'floating');
    if (this.isOpen) {
      this.positionMenu();
    }
  }

  update(snapshot: PlayerSnapshot): void {
    this.snapshot = snapshot;
    this.render();
  }

  destroy(): void {
    document.removeEventListener('click', this.handleOutsideClick, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('resize', this.handleViewportChange);
    window.removeEventListener('scroll', this.handleViewportChange, true);
    this.host.remove();
  }

  private applyHostLayout(mode: MountMode): void {
    // Inline styles prevent YouTube Music light-DOM rules from overriding :host display/flex rules.
    if (mode === 'floating') {
      this.host.style.cssText = [
        'position: fixed',
        'right: 20px',
        'bottom: 84px',
        'display: inline-flex',
        'align-items: center',
        'z-index: 2147483646',
        'visibility: visible',
        'opacity: 1',
        'pointer-events: auto',
      ].join('; ');
    } else if (mode === 'fullscreen') {
      this.host.style.cssText = [
        'position: relative',
        'display: inline-flex',
        'align-items: center',
        'vertical-align: top',
        'height: 100%',
        'margin: 0 6px',
        'flex-shrink: 0',
        'visibility: visible',
        'opacity: 1',
        'pointer-events: auto',
      ].join('; ');
    } else {
      this.host.style.cssText = [
        'position: relative',
        'display: inline-flex',
        'align-items: center',
        'flex-shrink: 0',
        'margin: 0 8px',
        'visibility: visible',
        'opacity: 1',
        'pointer-events: auto',
        'z-index: 100',
      ].join('; ');
    }
  }

  private setOpen(open: boolean): void {
    this.isOpen = open;
    this.menu.classList.toggle('is-open', open);
    this.button.setAttribute('aria-expanded', String(open));
    if (open) {
      this.positionMenu();
    }
  }

  private positionMenu(): void {
    const rect = this.button.getBoundingClientRect();
    const menuWidth = 232;
    const margin = 10;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let left = rect.right - menuWidth;
    if (left < margin) {
      left = Math.max(margin, rect.left);
    }
    if (left + menuWidth > viewportWidth - margin) {
      left = Math.max(margin, viewportWidth - menuWidth - margin);
    }

    this.menu.style.left = `${Math.round(left)}px`;
    this.menu.style.right = 'auto';

    const spaceAbove = rect.top;
    const spaceBelow = viewportHeight - rect.bottom;
    if (spaceAbove >= 280 || spaceAbove >= spaceBelow) {
      this.menu.style.bottom = `${Math.round(viewportHeight - rect.top + 8)}px`;
      this.menu.style.top = 'auto';
      this.menu.style.maxHeight = `${Math.max(180, Math.round(spaceAbove - 16))}px`;
    } else {
      this.menu.style.top = `${Math.round(rect.bottom + 8)}px`;
      this.menu.style.bottom = 'auto';
      this.menu.style.maxHeight = `${Math.max(180, Math.round(spaceBelow - 16))}px`;
    }
  }

  private render(): void {
    const display = formatPillDisplay({
      target: this.snapshot.targetQuality,
      activeQuality: this.snapshot.activeQuality,
      availableQualities: this.snapshot.availableQualities,
      manualOverrideActive: this.snapshot.manualOverrideActive,
    });

    this.labelEl.textContent = display.pillText;
    this.button.title = display.tooltip;
    this.button.setAttribute('aria-label', `Video quality: ${display.tooltip}`);
    this.button.classList.toggle('is-inactive', !display.isActiveVideo);

    this.dot.className = 'pill-dot';
    if (this.snapshot.targetQuality === 'auto') {
      this.dot.classList.add('is-auto');
    } else if (this.snapshot.manualOverrideActive) {
      this.dot.classList.add('is-override');
    } else if (!display.isActiveVideo) {
      this.dot.classList.add('is-idle');
    }

    this.subtitleEl.textContent = display.tooltip;
    this.renderMenuItems();
    this.renderModeSelector();
  }

  private renderModeSelector(): void {
    this.modeNoteEl.textContent = this.snapshot.avManualOverrideActive ? 'Manual (this track)' : '';
    this.modeGroupEl.replaceChildren();

    for (const option of PLAYBACK_MODE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-btn';
      btn.setAttribute('role', 'radio');
      const isSelected = this.snapshot.preferredPlaybackMode === option.value;
      btn.setAttribute('aria-checked', String(isSelected));
      btn.title = option.description;
      btn.textContent = option.label;
      if (isSelected) {
        btn.classList.add('is-active');
      }
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        this.callbacks.onSelectPlaybackMode(option.value);
      });
      this.modeGroupEl.appendChild(btn);
    }
  }

  private renderMenuItems(): void {
    const availableSet = new Set<string>(this.snapshot.availableQualities);
    const hasVideo = this.snapshot.availableQualities.length > 0;

    this.listEl.replaceChildren();

    for (const option of QUALITY_OPTIONS) {
      if (option.value === 'auto') {
        const divider = document.createElement('div');
        divider.className = 'menu-divider';
        this.listEl.appendChild(divider);
      }

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'menu-item';
      item.setAttribute('role', 'menuitemradio');

      const isSelected = this.snapshot.targetQuality === option.value;
      item.setAttribute('aria-checked', String(isSelected));
      if (isSelected) {
        item.classList.add('is-selected');
      }

      const isConcreteResolution = option.value !== 'auto' && option.value !== 'max';
      if (hasVideo && isConcreteResolution && !availableSet.has(option.value)) {
        item.classList.add('is-unavailable');
      }

      const left = document.createElement('span');
      left.className = 'item-left';

      const check = document.createElement('span');
      check.className = 'check-slot';
      check.textContent = isSelected ? '✓' : '';

      const label = document.createElement('span');
      label.textContent = option.label;

      left.append(check, label);

      const right = document.createElement('span');
      right.className = 'item-right';

      if (hasVideo && isConcreteResolution && this.snapshot.activeQuality === option.value) {
        const playingTag = document.createElement('span');
        playingTag.className = 'tag tag-playing';
        playingTag.textContent = 'NOW';
        right.appendChild(playingTag);
      } else if (option.badge) {
        const badge = document.createElement('span');
        badge.className = 'tag tag-badge';
        badge.textContent = option.badge;
        right.appendChild(badge);
      } else if (option.value === 'max' && hasVideo && this.snapshot.availableQualities[0]) {
        const topBadge = document.createElement('span');
        topBadge.className = 'tag tag-badge';
        topBadge.textContent = formatQualityShort(this.snapshot.availableQualities[0]);
        right.appendChild(topBadge);
      }

      item.append(left, right);
      item.addEventListener('click', (event) => {
        event.stopPropagation();
        this.callbacks.onSelectTarget(option.value);
        this.setOpen(false);
      });

      this.listEl.appendChild(item);
    }
  }
}

export function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected || el.hidden || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function querySelectorInsideHost(hostSelector: string, innerSelector: string): HTMLElement | null {
  const host = document.querySelector<HTMLElement>(hostSelector);
  if (!host) {
    return null;
  }
  const inLightDom = host.querySelector<HTMLElement>(innerSelector);
  if (inLightDom) {
    return inLightDom;
  }
  if (host.shadowRoot) {
    return host.shadowRoot.querySelector<HTMLElement>(innerSelector);
  }
  return null;
}

export function findMountTarget(
  visibilityCheck: (el: HTMLElement) => boolean = isElementVisible,
): MountTarget | null {
  // 1. Fullscreen video mode: dock inside the fullscreen player's right controls.
  const fsEl = document.fullscreenElement;
  if (fsEl instanceof HTMLElement) {
    const ytpRight = fsEl.querySelector<HTMLElement>('.ytp-right-controls');
    if (ytpRight && visibilityCheck(ytpRight)) {
      return {
        container: ytpRight,
        mode: 'fullscreen',
        insertBefore: ytpRight.firstElementChild,
      };
    }
  }

  // 2. Primary target: visible YouTube Music bottom player bar right-side controls.
  const rightButtons = querySelectorInsideHost('ytmusic-player-bar', '.right-controls-buttons');
  if (rightButtons && visibilityCheck(rightButtons)) {
    const expandBtn = rightButtons.querySelector(
      '.toggle-player-page-button, .expand-button, #expand-button',
    );
    return {
      container: rightButtons,
      mode: 'player-bar',
      insertBefore: expandBtn,
    };
  }

  // 3. Responsive / narrow viewport fallback: .right-controls-buttons is hidden on compact widths,
  //    while .right-controls / #right-controls remains visible.
  const rightControls =
    querySelectorInsideHost('ytmusic-player-bar', '.right-controls') ??
    querySelectorInsideHost('ytmusic-player-bar', '#right-controls');
  if (rightControls && visibilityCheck(rightControls)) {
    const toggleBtn = rightControls.querySelector(
      '.toggle-player-page-button, .expand-button, #expand-button, .menu',
    );
    return {
      container: rightControls,
      mode: 'player-bar',
      insertBefore: toggleBtn,
    };
  }

  // 4. Top nav bar fallback when player bar isn't open yet (e.g. home/browse before playback).
  const navRight =
    querySelectorInsideHost('ytmusic-nav-bar', '.right-content') ??
    querySelectorInsideHost('ytmusic-nav-bar', '#right-content');
  if (navRight && visibilityCheck(navRight)) {
    return {
      container: navRight,
      mode: 'nav-bar',
      insertBefore: navRight.firstElementChild,
    };
  }

  // 5. Guaranteed fallback: floating pill so the in-page control is always reachable.
  if (document.body) {
    return {
      container: document.body,
      mode: 'floating',
      insertBefore: null,
    };
  }

  return null;
}
