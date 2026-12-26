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
