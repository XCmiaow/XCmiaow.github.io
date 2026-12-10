import { getFavorites, mergeFavorites, publicHref, type Entry } from './localLibrary';

const allowed = {
  'resume-theme': ['dark', 'light', 'system'],
  'fluxian-motion': ['full', 'simple', 'off'],
  'fluxian-reading-size': ['small', 'standard', 'large'],
  'fluxian-gravity-disabled': ['true', 'false'],
  'fluxian-reading-focus': ['true', 'false'],
} as const;

type Preferences = Partial<Record<keyof typeof allowed, string>>;
type Backup = { format: 'fluxian-local-v1'; preferences: Preferences; favorites: Entry[] };
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function exportLocalData(): Backup {
  const preferences: Preferences = {};
  for (const key of Object.keys(allowed) as (keyof typeof allowed)[]) {
    const value = localStorage.getItem(key);
    if (value !== null && (allowed[key] as readonly string[]).includes(value)) preferences[key] = value;
  }
  return { format: 'fluxian-local-v1', preferences, favorites: getFavorites() };
}

export function validateBackup(value: unknown): Backup {
  if (
    !isRecord(value) ||
    value.format !== 'fluxian-local-v1' ||
    !isRecord(value.preferences) ||
    !Array.isArray(value.favorites) ||
    value.favorites.length > 200
  ) {
    throw new Error('Invalid backup format');
  }
  const preferences: Preferences = {};
  for (const [key, setting] of Object.entries(value.preferences)) {
    if (!Object.prototype.hasOwnProperty.call(allowed, key)) throw new Error('Unknown preference');
    const options: readonly string[] = allowed[key as keyof typeof allowed];
    if (typeof setting !== 'string' || !options.includes(setting)) throw new Error('Invalid preference');
    preferences[key as keyof typeof allowed] = setting;
  }
  const favorites: Entry[] = value.favorites.map((entry: unknown) => {
    if (
      !isRecord(entry) ||
      typeof entry.href !== 'string' ||
      typeof entry.title !== 'string' ||
      !entry.title.trim() ||
      entry.title.length > 300 ||
      typeof entry.time !== 'number' ||
      !Number.isFinite(entry.time) ||
      entry.time < 0
    ) {
      throw new Error('Invalid favorite');
    }
    const href = publicHref(entry.href);
    if (!href) throw new Error('Invalid favorite URL');
    return { href, title: entry.title, time: entry.time };
  });
  return { format: 'fluxian-local-v1', preferences, favorites };
}

export function importLocalData(backup: Backup) {
  const safe = validateBackup(backup);
  for (const [key, value] of Object.entries(safe.preferences)) localStorage.setItem(key, value);
  const added = mergeFavorites(safe.favorites);
  window.dispatchEvent(new Event('fluxian:restore-preferences'));
  return added;
}
