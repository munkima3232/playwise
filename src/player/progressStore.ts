// Local playback memory — keyed by PlaylistItem.id (or title if id is missing).
const KEY = "media-player:progress";
const LAST_KEY = "media-player:last-played";

type ProgressMap = Record<string, number>;

function read(): ProgressMap {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as ProgressMap;
  } catch {
    return {};
  }
}

function write(map: ProgressMap) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // quota / private mode — ignore
  }
}

export function getSavedTime(id: string): number | undefined {
  return read()[id];
}

export function saveTime(id: string, time: number) {
  if (!id) return;
  const map = read();
  map[id] = time;
  write(map);
}

export function clearSavedTime(id: string) {
  const map = read();
  delete map[id];
  write(map);
}

export function setLastPlayed(id: string) {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    /* ignore */
  }
}

export function getLastPlayed(): string | null {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

/**
 * Move saved resume time from oldId to newId (called after a file rename).
 * No-op if no time is saved for oldId.
 */
export function renameKey(oldId: string, newId: string) {
  if (!oldId || !newId || oldId === newId) return;
  const map = read();
  if (!(oldId in map)) return;
  map[newId] = map[oldId];
  delete map[oldId];
  write(map);

  // Also update "last played" key if it was this file
  try {
    if (localStorage.getItem(LAST_KEY) === oldId) {
      localStorage.setItem(LAST_KEY, newId);
    }
  } catch {
    /* ignore */
  }
}

