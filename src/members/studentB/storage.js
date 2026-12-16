import { LEVELS } from './levels.js';

export const SAVE_KEY = 'surface-shift.save';
export const SAVE_VERSION = 1;
export const LEVEL_COUNT = LEVELS.length;
const LEVEL_IDS = new Set(LEVELS.map(level => level.id));

export function defaultSettings() {
  return {
    volume: 0.8,
    muted: false,
    hdr: true,
    showSkeleton: false,
  };
}

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    unlockedLevels: 1,
    completed: Array(LEVEL_COUNT).fill(false),
    bestTimes: {},
    lastLevel: 0,
    settings: defaultSettings(),
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates an arbitrary parsed record and returns a usable save. Bad fields
 * are repaired or reset; a wrong/missing version resets the whole record.
 * This is the function used on every load, so a corrupt localStorage payload
 * can never crash the game.
 */
export function sanitizeSave(raw) {
  const save = createDefaultSave();
  if (!isPlainObject(raw)) return { save, repaired: true, issues: ['record is not an object'] };
  if (raw.version !== SAVE_VERSION) {
    return { save, repaired: true, issues: [`unsupported save version: ${raw.version}`] };
  }

  const issues = [];
  if (
    Number.isInteger(raw.unlockedLevels)
    && raw.unlockedLevels >= 1
    && raw.unlockedLevels <= LEVEL_COUNT
  ) {
    save.unlockedLevels = raw.unlockedLevels;
  } else {
    issues.push('invalid unlockedLevels');
  }

  if (Array.isArray(raw.completed)) {
    for (let i = 0; i < LEVEL_COUNT; i++) {
      if (typeof raw.completed[i] === 'boolean') save.completed[i] = raw.completed[i];
      else if (raw.completed[i] !== undefined) issues.push(`invalid completed[${i}]`);
    }
  } else if (raw.completed !== undefined) {
    issues.push('invalid completed');
  }

  if (isPlainObject(raw.bestTimes)) {
    for (const [id, time] of Object.entries(raw.bestTimes)) {
      if (LEVEL_IDS.has(id) && Number.isFinite(time) && time > 0) {
        save.bestTimes[id] = time;
      } else {
        issues.push(`invalid best time for ${id}`);
      }
    }
  } else if (raw.bestTimes !== undefined) {
    issues.push('invalid bestTimes');
  }

  if (
    Number.isInteger(raw.lastLevel)
    && raw.lastLevel >= 0
    && raw.lastLevel < LEVEL_COUNT
    && raw.lastLevel < save.unlockedLevels
  ) {
    save.lastLevel = raw.lastLevel;
  } else if (raw.lastLevel !== undefined) {
    issues.push('invalid lastLevel');
  }

  if (isPlainObject(raw.settings)) {
    const settings = raw.settings;
    if (Number.isFinite(settings.volume)) {
      save.settings.volume = Math.max(0, Math.min(1, settings.volume));
    } else if (settings.volume !== undefined) {
      issues.push('invalid volume');
    }
    for (const key of ['muted', 'hdr', 'showSkeleton']) {
      if (typeof settings[key] === 'boolean') save.settings[key] = settings[key];
      else if (settings[key] !== undefined) issues.push(`invalid settings.${key}`);
    }
  } else if (raw.settings !== undefined) {
    issues.push('invalid settings');
  }

  // A completed level can never remain locked. Repair the common inconsistent
  // case where a record was hand-edited or written by an older draft.
  let contiguousCompleted = 0;
  while (contiguousCompleted < LEVEL_COUNT && save.completed[contiguousCompleted]) {
    contiguousCompleted++;
  }
  const impliedUnlocked = Math.min(LEVEL_COUNT, contiguousCompleted + 1);
  if (save.unlockedLevels < impliedUnlocked) {
    save.unlockedLevels = impliedUnlocked;
    issues.push('unlockedLevels repaired from completed levels');
  }
  if (save.lastLevel >= save.unlockedLevels) {
    save.lastLevel = Math.max(0, save.unlockedLevels - 1);
    issues.push('lastLevel clamped to unlocked range');
  }

  return { save, repaired: issues.length > 0, issues };
}

function getStorage(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function loadSave(storage) {
  const target = getStorage(storage);
  if (!target) {
    return {
      save: createDefaultSave(),
      repaired: true,
      available: false,
      issues: ['localStorage unavailable'],
    };
  }
  let text;
  try {
    text = target.getItem(SAVE_KEY);
  } catch {
    return {
      save: createDefaultSave(),
      repaired: true,
      available: false,
      issues: ['localStorage could not be read'],
    };
  }
  if (!text) return { save: createDefaultSave(), repaired: false, available: true, issues: [] };
  try {
    const parsed = JSON.parse(text);
    const result = sanitizeSave(parsed);
    return { ...result, available: true };
  } catch {
    return {
      save: createDefaultSave(),
      repaired: true,
      available: true,
      issues: ['save data could not be parsed'],
    };
  }
}

export function persistSave(save, storage) {
  const target = getStorage(storage);
  if (!target) return false;
  try {
    target.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function cloneSave(save) {
  return {
    ...save,
    completed: [...save.completed],
    bestTimes: { ...save.bestTimes },
    settings: { ...save.settings },
  };
}

export function recordWin(save, levelIndex, time) {
  const next = cloneSave(save);
  const level = LEVELS[levelIndex];
  if (!level) return { save: next, newBest: false };
  next.completed[levelIndex] = true;
  next.unlockedLevels = Math.min(LEVEL_COUNT, Math.max(next.unlockedLevels, levelIndex + 2));
  next.lastLevel = levelIndex < LEVEL_COUNT - 1 ? levelIndex + 1 : levelIndex;
  const previous = next.bestTimes[level.id];
  const newBest = !Number.isFinite(previous) || time < previous;
  if (newBest) next.bestTimes[level.id] = time;
  return { save: next, newBest };
}

export function recordSelectedLevel(save, levelIndex) {
  const next = cloneSave(save);
  if (
    Number.isInteger(levelIndex)
    && levelIndex >= 0
    && levelIndex < next.unlockedLevels
  ) {
    next.lastLevel = levelIndex;
  }
  return next;
}

export function updateSettings(save, partial) {
  const next = cloneSave(save);
  if ('volume' in partial && Number.isFinite(partial.volume)) {
    next.settings.volume = Math.max(0, Math.min(1, partial.volume));
  }
  for (const key of ['muted', 'hdr', 'showSkeleton']) {
    if (typeof partial[key] === 'boolean') next.settings[key] = partial[key];
  }
  return next;
}

export function clearProgress(save) {
  const next = cloneSave(save);
  next.unlockedLevels = 1;
  next.completed = Array(LEVEL_COUNT).fill(false);
  next.bestTimes = {};
  next.lastLevel = 0;
  return next;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const totalTenths = Math.round(seconds * 10);
  const minutes = Math.floor(totalTenths / 600);
  const remainder = totalTenths % 600;
  const wholeSeconds = Math.floor(remainder / 10);
  const tenths = remainder % 10;
  return `${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${tenths}`;
}
