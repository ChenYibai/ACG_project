import { LEVELS } from './levels.js';
import { formatTime } from './storage.js';

const PANEL_KEYS = ['loading', 'start', 'level', 'pause', 'settings', 'win', 'lose'];

function levelCount(index) {
  return `${String(index + 1).padStart(2, '0')} / ${String(LEVELS.length).padStart(2, '0')}`;
}

/**
 * DOM-side menus (member B). Panels live in the overlay; the game only tells
 * this class which panel to show and passes save/level data down. Level cards
 * are regenerated from the save record so locks, completion and best times are
 * always consistent.
 */
export class UI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.overlay = document.querySelector('#overlay');
    this.hud = document.querySelector('#hud');
    this.crosshair = document.querySelector('#crosshair');
    this.hint = document.querySelector('#hint');
    this.hudTimer = document.querySelector('#hud-timer');
    this.hudLevel = document.querySelector('#hud-level');
    this.levelBanner = document.querySelector('#level-banner');
    this.toastEl = document.querySelector('#toast');

    this.panels = {};
    for (const key of PANEL_KEYS) {
      this.panels[key] = document.querySelector(`#${key}-panel`);
    }
    this.startLevelName = document.querySelector('#start-level-name');
    this.startLevelIndex = document.querySelector('#start-level-index');
    this.startLevelSummary = document.querySelector('#start-level-summary');
    this.pauseLevelName = document.querySelector('#pause-level-name');
    this.pauseLevelIndex = document.querySelector('#pause-level-index');
    this.winName = document.querySelector('#win-level-name');
    this.winCount = document.querySelector('#win-level-count');
    this.winTime = document.querySelector('#win-time');
    this.winBest = document.querySelector('#win-best');
    this.winCopy = document.querySelector('#win-copy');
    this.loseName = document.querySelector('#lose-level-name');
    this.loseCount = document.querySelector('#lose-level-count');
    this.winNext = document.querySelector('#next-level');
    this.levelGrid = document.querySelector('#level-grid');
    this.volume = document.querySelector('#volume');
    this.volumeValue = document.querySelector('#volume-value');
    this.mute = document.querySelector('#mute');
    this.hdr = document.querySelector('#hdr-toggle');
    this.skeleton = document.querySelector('#skeleton-toggle');
    this.saveStatus = document.querySelector('#save-status');
    this.clearButton = document.querySelector('#clear-progress');
    this.loadingBar = document.querySelector('#loading-bar');
    this.loadingStatus = document.querySelector('#loading-status');

    this.currentPanel = 'loading';
    this.returnPanel = 'start';
    this.currentLevelIndex = 0;
    this.save = null;
    this.settings = null;
    this.envAvailable = true;
    this.storageAvailable = true;
    this.toastTimer = null;
    this.bannerTimer = null;
    this.clearTimer = null;
    this.clearArmed = false;
    this.bind();
    this.resetClearButton();
  }

  bind() {
    const click = (id, handler) => {
      document.querySelector(`#${id}`)?.addEventListener('click', handler);
    };
    click('start', () => this.callbacks.onBegin?.());
    click('resume', () => this.callbacks.onResume?.());
    click('pause-restart', () => this.callbacks.onRestart?.());
    click('replay', () => this.callbacks.onReplay?.());
    click('retry', () => this.callbacks.onRetry?.());
    click('next-level', () => this.callbacks.onNextLevel?.());
    click('open-levels', () => this.showLevelSelect());
    click('pause-levels', () => this.showLevelSelect());
    click('win-levels', () => this.showLevelSelect());
    click('lose-levels', () => this.showLevelSelect());
    click('open-settings', () => this.showSettings());
    click('pause-settings', () => this.showSettings());
    click('levels-back', () => this.closeSubpanel());
    click('settings-back', () => this.closeSubpanel());
    click('clear-progress', () => this.handleClearProgress());

    this.levelGrid.addEventListener('click', event => {
      const card = event.target.closest('.level-card');
      if (!card || card.disabled) return;
      const index = Number(card.dataset.levelIndex);
      if (Number.isInteger(index)) this.callbacks.onSelectLevel?.(index);
    });

    this.volume.addEventListener('input', () => this.emitSettings());
    this.mute.addEventListener('change', () => this.emitSettings());
    this.hdr.addEventListener('change', () => this.emitSettings());
    this.skeleton.addEventListener('change', () => this.emitSettings());
  }

  showPanel(name, focusSelector = null) {
    if (!this.panels[name]) return;
    for (const key of PANEL_KEYS) this.panels[key].hidden = key !== name;
    this.overlay.hidden = false;
    this.currentPanel = name;
    if (name !== 'settings') this.resetClearButton();
    const panel = this.panels[name];
    let target = focusSelector ? panel.querySelector(focusSelector) : null;
    if (name !== 'loading') {
      const visible = [...panel.querySelectorAll('button, input')].filter(
        element => !element.disabled && !element.hidden && !element.closest('[hidden]'),
      );
      if (!target || target.disabled || target.hidden || target.closest('[hidden]')) {
        target = visible[0];
      }
    }
    if (target) requestAnimationFrame(() => target.focus({ preventScroll: true }));
  }

  hideOverlay() {
    this.overlay.hidden = true;
    this.currentPanel = null;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  showLoading(progress = 0) {
    this.showPanel('loading');
    this.setLoading(progress);
  }

  setLoading(progress, label) {
    const value = Math.max(0, Math.min(1, progress));
    this.loadingBar.style.width = `${Math.round(value * 100)}%`;
    if (label) this.loadingStatus.textContent = label;
  }

  showStart() {
    this.showPanel('start', '#start');
  }

  showPause() {
    this.showPanel('pause', '#resume');
  }

  showWin({ index, time, bestTime, newBest = false, hasNext }) {
    const level = LEVELS[index];
    this.winName.textContent = level?.name ?? '';
    this.winCount.textContent = levelCount(index);
    this.winTime.textContent = formatTime(time);
    this.winBest.textContent = formatTime(bestTime ?? time);
    this.winCopy.textContent = newBest
      ? 'A new best turn.'
      : hasNext
        ? 'You found your way around.'
        : 'Every surface is yours.';
    this.winNext.hidden = !hasNext;
    this.showPanel('win', hasNext ? '#next-level' : '#replay');
  }

  showLose({ index }) {
    const level = LEVELS[index];
    this.loseName.textContent = level?.name ?? '';
    this.loseCount.textContent = levelCount(index);
    this.showPanel('lose', '#retry');
  }

  showLevelSelect() {
    if (this.currentPanel && !['level', 'settings'].includes(this.currentPanel)) {
      this.returnPanel = this.currentPanel;
    }
    this.refreshLevelGrid();
    this.showPanel('level', '.level-card:not(:disabled)');
  }

  showSettings() {
    if (this.currentPanel && !['level', 'settings'].includes(this.currentPanel)) {
      this.returnPanel = this.currentPanel;
    }
    this.renderSettings();
    this.showPanel('settings', '#volume');
  }

  closeSubpanel() {
    const target = this.returnPanel || 'start';
    this.showPanel(target);
  }

  setProgress(save) {
    this.save = save;
    if (this.currentPanel === 'level') this.refreshLevelGrid();
  }

  setSettings(settings) {
    this.settings = { ...settings };
    this.renderSettings();
  }

  renderSettings() {
    if (!this.settings) return;
    const percent = Math.round(this.settings.volume * 100);
    this.volume.value = String(percent);
    this.volumeValue.textContent = `${percent}%`;
    this.mute.checked = Boolean(this.settings.muted);
    this.hdr.checked = Boolean(this.settings.hdr) && this.envAvailable;
    this.hdr.disabled = !this.envAvailable;
    this.skeleton.checked = Boolean(this.settings.showSkeleton);
    this.hdr.title = this.envAvailable ? '' : 'HDR environment failed to load';
  }

  readSettings() {
    return {
      volume: Number(this.volume.value) / 100,
      muted: this.mute.checked,
      // Keep the saved preference when the HDR asset could not be loaded and
      // the control is disabled/unchecked.
      hdr: this.envAvailable ? this.hdr.checked : (this.settings?.hdr ?? true),
      showSkeleton: this.skeleton.checked,
    };
  }

  emitSettings() {
    const settings = this.readSettings();
    this.settings = settings;
    this.volumeValue.textContent = `${Math.round(settings.volume * 100)}%`;
    this.callbacks.onSettingsChange?.(settings);
  }

  setCurrentLevel(index) {
    const safe = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.currentLevelIndex = safe;
    const level = LEVELS[safe];
    this.startLevelName.textContent = level.name;
    this.startLevelIndex.textContent = levelCount(safe);
    this.startLevelSummary.textContent = level.summary;
    this.pauseLevelName.textContent = level.name;
    this.pauseLevelIndex.textContent = levelCount(safe);
    this.loseName.textContent = level.name;
    this.loseCount.textContent = levelCount(safe);
    this.hudLevel.textContent = `LEVEL ${String(safe + 1).padStart(2, '0')} / ${String(LEVELS.length).padStart(2, '0')} · ${level.name}`;
    if (this.currentPanel === 'level') this.refreshLevelGrid();
  }

  refreshLevelGrid() {
    if (!this.save) return;
    this.levelGrid.replaceChildren();
    LEVELS.forEach((level, index) => {
      const unlocked = index < this.save.unlockedLevels;
      const completed = Boolean(this.save.completed[index]);
      const best = this.save.bestTimes[level.id];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'level-card';
      button.dataset.levelIndex = String(index);
      if (!unlocked) {
        button.classList.add('locked');
        button.disabled = true;
      }
      if (index === this.currentLevelIndex) button.classList.add('current');
      button.setAttribute('aria-label', `Level ${index + 1}: ${level.name}, ${unlocked ? (completed ? 'completed' : 'available') : 'locked'}${best ? `, best ${formatTime(best)}` : ''}`);

      const top = document.createElement('span');
      top.className = 'level-card-top';
      const number = document.createElement('span');
      number.className = 'level-card-number';
      number.textContent = String(index + 1).padStart(2, '0');
      const diff = document.createElement('span');
      diff.className = 'level-card-diff';
      diff.textContent = level.difficulty;
      top.append(number, diff);

      const name = document.createElement('strong');
      name.className = 'level-card-name';
      name.textContent = level.name;

      const summary = document.createElement('span');
      summary.className = 'level-card-summary';
      summary.textContent = level.summary;

      const meta = document.createElement('span');
      meta.className = 'level-card-meta';
      meta.textContent = !unlocked
        ? 'LOCKED'
        : best
          ? `BEST ${formatTime(best)}${completed ? ' · COMPLETE' : ''}`
          : completed
            ? 'COMPLETE'
            : 'READY';

      button.append(top, name, summary, meta);
      this.levelGrid.append(button);
    });
  }

  setTimer(seconds) {
    this.hudTimer.textContent = formatTime(seconds);
  }

  setHudVisible(visible) {
    this.hud.hidden = !visible;
    this.crosshair.hidden = !visible;
    this.hint.hidden = !visible;
    if (!visible) {
      this.levelBanner.hidden = true;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
    }
  }

  showBanner(index, level) {
    document.querySelector('#level-banner-index').textContent =
      `${String(index + 1).padStart(2, '0')} / ${String(LEVELS.length).padStart(2, '0')}`;
    document.querySelector('#level-banner-name').textContent = level.name;
    document.querySelector('#level-banner-hint').textContent = level.hint;
    this.levelBanner.hidden = false;
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      this.levelBanner.hidden = true;
    }, 4300);
  }

  toast(message, duration = 2800) {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.hidden = true;
    }, duration);
  }

  setEnvironmentAvailable(available) {
    this.envAvailable = available;
    this.renderSettings();
  }

  setStorageAvailable(available) {
    this.storageAvailable = available;
    this.saveStatus.textContent = available
      ? 'Progress and settings save automatically in this browser.'
      : 'This browser is blocking local saving. Progress will not persist.';
  }

  resetClearButton() {
    this.clearArmed = false;
    if (this.clearTimer) clearTimeout(this.clearTimer);
    if (this.clearButton) this.clearButton.textContent = 'CLEAR PROGRESS';
  }

  handleClearProgress() {
    if (!this.clearArmed) {
      this.clearArmed = true;
      this.clearButton.textContent = 'CLICK AGAIN TO CLEAR';
      this.clearTimer = setTimeout(() => this.resetClearButton(), 3200);
      return;
    }
    this.resetClearButton();
    this.callbacks.onClearProgress?.();
  }
}
