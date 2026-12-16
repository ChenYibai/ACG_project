import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEVEL_COUNT,
  SAVE_KEY,
  SAVE_VERSION,
  clearProgress,
  cloneSave,
  createDefaultSave,
  formatTime,
  loadSave,
  persistSave,
  recordSelectedLevel,
  recordWin,
  sanitizeSave,
  updateSettings,
} from '../src/members/studentB/storage.js';

class MemoryStorage {
  constructor() {
    this.values = new Map();
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }
}

test('a fresh record is versioned and starts with only level one unlocked', () => {
  const save = createDefaultSave();
  assert.equal(save.version, SAVE_VERSION);
  assert.equal(save.unlockedLevels, 1);
  assert.deepEqual(save.completed, Array(LEVEL_COUNT).fill(false));
  assert.deepEqual(save.bestTimes, {});
  assert.equal(save.lastLevel, 0);
  assert.equal(save.settings.volume, 0.8);
});

test('winning unlocks the next level, records a best time, and pre-selects it', () => {
  const first = recordWin(createDefaultSave(), 0, 12.34);
  assert.equal(first.newBest, true);
  assert.equal(first.save.unlockedLevels, 2);
  assert.equal(first.save.completed[0], true);
  assert.equal(first.save.bestTimes['the-turn'], 12.34);
  assert.equal(first.save.lastLevel, 1);

  const slower = recordWin(first.save, 0, 40);
  assert.equal(slower.newBest, false);
  assert.equal(slower.save.bestTimes['the-turn'], 12.34);

  const second = recordWin(first.save, 1, 9.99);
  assert.equal(second.save.unlockedLevels, 3);
  assert.equal(second.save.lastLevel, 2);
});

test('level selection only moves the pointer inside unlocked levels', () => {
  const save = createDefaultSave();
  assert.equal(recordSelectedLevel(save, 1).lastLevel, 0);
  const unlocked = recordWin(save, 0, 5).save;
  assert.equal(recordSelectedLevel(unlocked, 1).lastLevel, 1);
});

test('sanitizing a bad record repairs fields instead of crashing', () => {
  const raw = {
    version: SAVE_VERSION,
    unlockedLevels: 99,
    completed: [true, 'x'],
    bestTimes: { 'the-turn': -5, unknown: 10 },
    lastLevel: 9,
    settings: { volume: 2, muted: 'yes', hdr: 0, showSkeleton: true },
  };
  const result = sanitizeSave(raw);
  assert.equal(result.repaired, true);
  assert.equal(result.save.unlockedLevels, 2); // level 0 completed implies level 1 unlocks
  assert.equal(result.save.completed[0], true);
  assert.equal(result.save.completed[1], false);
  assert.deepEqual(result.save.bestTimes, {});
  assert.equal(result.save.lastLevel, 0);
  assert.equal(result.save.settings.volume, 1);
  assert.equal(result.save.settings.muted, false);
  assert.equal(result.save.settings.hdr, true);
  assert.equal(result.save.settings.showSkeleton, true);
});

test('a different or missing save version resets the record', () => {
  assert.equal(sanitizeSave({ version: 99, unlockedLevels: 4 }).repaired, true);
  assert.equal(sanitizeSave({ version: 99, unlockedLevels: 4 }).save.unlockedLevels, 1);
  assert.equal(sanitizeSave({ unlockedLevels: 4 }).save.unlockedLevels, 1);
});

test('loadSave handles missing, corrupt, and unavailable storage', () => {
  const memory = new MemoryStorage();
  const missing = loadSave(memory);
  assert.equal(missing.repaired, false);
  assert.equal(missing.available, true);
  assert.equal(missing.save.unlockedLevels, 1);

  memory.setItem(SAVE_KEY, '{not json');
  const corrupt = loadSave(memory);
  assert.equal(corrupt.available, true);
  assert.equal(corrupt.repaired, true);
  assert.equal(corrupt.save.unlockedLevels, 1);

  const broken = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  const unavailable = loadSave(broken);
  assert.equal(unavailable.available, false);
  assert.equal(persistSave(createDefaultSave(), broken), false);
});

test('a saved record round-trips through storage and clearProgress keeps settings', () => {
  const memory = new MemoryStorage();
  const save = recordWin(createDefaultSave(), 0, 21.5).save;
  assert.equal(persistSave(save, memory), true);
  const loaded = loadSave(memory);
  assert.equal(loaded.save.unlockedLevels, 2);
  assert.equal(loaded.save.bestTimes['the-turn'], 21.5);

  const custom = updateSettings(save, { volume: 0.25, muted: true, showSkeleton: true, hdr: false });
  const cleared = clearProgress(custom);
  assert.equal(cleared.unlockedLevels, 1);
  assert.deepEqual(cleared.completed, Array(LEVEL_COUNT).fill(false));
  assert.deepEqual(cleared.bestTimes, {});
  assert.equal(cleared.lastLevel, 0);
  assert.equal(cleared.settings.volume, 0.25);
  assert.equal(cleared.settings.muted, true);
  assert.equal(cleared.settings.hdr, false);
  assert.equal(cleared.settings.showSkeleton, true);

  const copy = cloneSave(cleared);
  copy.completed[0] = true;
  assert.equal(cleared.completed[0], false);
});

test('settings validation clamps volume and keeps booleans', () => {
  const save = updateSettings(createDefaultSave(), { volume: -1, muted: true });
  assert.equal(save.settings.volume, 0);
  assert.equal(save.settings.muted, true);
});

test('times format as minutes, seconds and tenths', () => {
  assert.equal(formatTime(0), '00:00.0');
  assert.equal(formatTime(12.34), '00:12.3');
  assert.equal(formatTime(65.6), '01:05.6');
  assert.equal(formatTime(Number.NaN), '00:00.0');
});
