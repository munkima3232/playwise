import type { PlaylistItem } from "./types";
import { sortByPath } from "./sortFiles";

const VIDEO_EXT = [
  ".mp4",
  ".m4v",
  ".webm",
  ".mov",
  ".mkv",
  ".avi",
  ".ts",
];
const AUDIO_EXT = [".mp3", ".m4a", ".wav", ".ogg", ".flac", ".aac"];

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

function titleFromPath(path: string): string {
  const clean = path.replace(/^.*[\\/]/, "");
  return clean.replace(/\.[^.]+$/, "");
}

export function filesToPlaylist(
  files: FileList | File[],
  getPath?: (file: File) => string
): PlaylistItem[] {
  const arr = Array.from(files);
  const media = arr.filter((f) => {
    const e = extOf(f.name);
    return VIDEO_EXT.includes(e) || AUDIO_EXT.includes(e);
  });

  const sorted = sortByPath(
    media.map((f) => (f as any).webkitRelativePath || f.name)
  );

  const byPath = new Map<string, File>();
  for (const f of media) {
    byPath.set((f as any).webkitRelativePath || f.name, f);
  }

  return sorted.map((path) => {
    const file = byPath.get(path)!;
    const ext = extOf(file.name);
    const kind = AUDIO_EXT.includes(ext) ? "audio" : "video";
    return {
      id: getPath?.(file) || path,
      kind,
      src: URL.createObjectURL(file),
      title: titleFromPath(path),
    } as PlaylistItem;
  });
}
