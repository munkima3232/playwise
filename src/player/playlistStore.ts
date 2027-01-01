// ---------------------------------------------------------------------------
// Saved playlists (persisted in localStorage) — works for MP3 and MP4 items.
// ---------------------------------------------------------------------------

import type { PlaylistItem } from "./types";

const KEY = "playwise:playlists";

export interface SavedPlaylist {
  id: string;
  name: string;
  items: PlaylistItem[];
  updatedAt: number;
}

function read(): SavedPlaylist[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(list: SavedPlaylist[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* quota / private mode — ignore */
  }
}

export function getAllPlaylists(): SavedPlaylist[] {
  return read();
}

export function createPlaylist(name: string): SavedPlaylist {
  const list = read();
  const pl: SavedPlaylist = {
    id: "pl-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
    name: name.trim() || "Untitled playlist",
    items: [],
    updatedAt: Date.now(),
  };
  list.push(pl);
  write(list);
  return pl;
}

export function deletePlaylist(id: string) {
  write(read().filter((p) => p.id !== id));
}

export function renamePlaylist(id: string, name: string) {
  const list = read();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  p.name = name.trim() || p.name;
  p.updatedAt = Date.now();
  write(list);
}

export function addToPlaylist(id: string, item: PlaylistItem) {
  const list = read();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  if (!p.items.some((it) => it.id === item.id)) {
    p.items.push(item);
    p.updatedAt = Date.now();
    write(list);
  }
}

export function removeFromPlaylist(id: string, itemId: string) {
  const list = read();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  p.items = p.items.filter((it) => it.id !== itemId);
  p.updatedAt = Date.now();
  write(list);
}

export function setPlaylistItems(id: string, items: PlaylistItem[]) {
  const list = read();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  p.items = items;
  p.updatedAt = Date.now();
  write(list);
}

/**
 * Update an item inside every saved playlist: change its id (path) and title.
 * Called after a file is renamed on disk so saved playlists keep pointing to the
 * correct file.
 */
export function updateItemIdInSaved(oldId: string, newId: string, newTitle?: string) {
  const list = read();
  let changed = false;
  for (const pl of list) {
    for (const it of pl.items) {
      if (it.id === oldId) {
        it.id = newId;
        if (newTitle !== undefined) it.title = newTitle;
        changed = true;
      }
    }
    if (changed) pl.updatedAt = Date.now();
  }
  if (changed) write(list);
}

