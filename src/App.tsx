import { useMemo, useState } from "react";
import MediaPlayer from "./player/MediaPlayer";
import type { PlaylistItem } from "./player/types";
import { filesToPlaylist } from "./player/scanFolder";

const isLikelyMkv = (item: PlaylistItem) =>
  item.id.toLowerCase().endsWith(".mkv") ||
  item.src.toLowerCase().endsWith(".mkv");

export default function App() {
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");

  const current = playlist[index];

  const isElectron = typeof window !== "undefined" && !!window.playwise;

  // When selecting an MKV inside Electron, remux it to a cached MP4 via ffmpeg
  const handleSelect = async (i: number) => {
    const item = playlist[i];
    if (!item) return;

    const isMkv =
      item.id.toLowerCase().endsWith(".mkv") ||
      item.src.toLowerCase().endsWith(".mkv");

    if (isMkv && isElectron && window.playwise) {
      try {
        const mp4Path = await window.playwise.remuxToMp4(item.id);
        const updated: PlaylistItem = {
          ...item,
          src: "file://" + mp4Path,
        };
        setPlaylist((prev) => {
          const next = [...prev];
          next[i] = updated;
          return next;
        });
      } catch (err) {
        console.error("MKV remux failed:", err);
      }
    }

    setIndex(i);
  };

  const filtered = useMemo(() => {
    if (!query.trim()) return playlist;
    const q = query.trim().toLowerCase();
    return playlist.filter((it) => {
      const t = (it.title ?? it.id).toLowerCase();
      return t.includes(q);
    });
  }, [playlist, query]);

  const pickSingle = (item: PlaylistItem) => {
    setPlaylist([item]);
    setIndex(0);
    setQuery("");
  };

  const onSingleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kind = file.type.startsWith("audio/") ? "audio" : "video";
    const realPath =
      typeof window !== "undefined" && window.playwise?.getPathForFile
        ? window.playwise.getPathForFile(file)
        : (file as any)?.path;
    pickSingle({
      id: realPath || file.name,
      kind,
      src: URL.createObjectURL(file),
      title: file.name.replace(/\.[^.]+$/, ""),
    });
    e.target.value = "";
  };

  const onFolder = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const items = filesToPlaylist(files);
    // In Electron, use webUtils.getPathForFile for the real absolute path
    if (typeof window !== "undefined" && window.playwise?.getPathForFile) {
      for (let i = 0; i < items.length; i++) {
        const raw = window.playwise.getPathForFile(files[i]);
        if (raw) items[i] = { ...items[i], id: raw };
      }
    }
    if (items.length === 0) {
      alert("No supported media files found in that folder.");
      return;
    }
    setPlaylist(items);
    setIndex(0);
    setQuery("");
    e.target.value = "";
  };

  return (
    <div className="min-h-full bg-player-bg text-white p-6 md:p-8 flex flex-col items-center gap-6">
      <header className="w-full max-w-5xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-player-accent text-black flex items-center justify-center shadow-lg shadow-yellow-500/25 shrink-0">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
          </div>
          <div className="flex flex-col">
            <h1 className="text-3xl font-extrabold tracking-tight text-player-accent leading-none">
              PlayWise
            </h1>
            <span className="text-sm text-player-blue mt-1 font-medium">
              v0.1 · WiseTools
            </span>
          </div>
        </div>
      </header>

      <div className="w-full max-w-5xl flex flex-wrap gap-2 justify-center">
        <label className="px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-sm font-medium cursor-pointer border border-white/10">
          Open file
          <input
            type="file"
            accept="video/mp4,audio/mpeg,.mp4,.mp3"
            className="hidden"
            onChange={onSingleFile}
          />
        </label>
        <label className="px-4 py-2 rounded-lg bg-player-blue hover:bg-player-blueHover text-black font-semibold text-sm cursor-pointer shadow-md shadow-sky-500/20">
          Open folder
          <input
            type="file"
            className="hidden"
            // @ts-expect-error non-standard, supported in Chromium/Firefox
            webkitdirectory=""
            multiple
            onChange={onFolder}
          />
        </label>
        {playlist.length > 0 && (
          <button
            onClick={() => {
              setPlaylist([]);
              setIndex(0);
            }}
            className="px-4 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 text-sm font-medium border border-red-500/30"
          >
            Clear
          </button>
        )}
      </div>

      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2">
          {current ? (
            <MediaPlayer
              key={current.id + index}
              item={current}
              playlist={playlist}
              index={index}
              onIndexChange={(i) => setIndex(i)}
            />
          ) : (
            <div className="aspect-video bg-player-surface rounded-xl border border-white/10 flex flex-col items-center justify-center text-white/50 gap-2">
              <div className="w-16 h-16 rounded-2xl bg-player-accent/10 text-player-accent flex items-center justify-center text-3xl">▶</div>
              <div className="text-sm">Open a file or folder to begin</div>
            </div>
          )}

          {current && isLikelyMkv(current) && (
            <div className="mt-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2">
              ⚠ This file is <b>.mkv</b> — most browsers cannot decode it natively. Convert to MP4 (
              <code className="text-amber-200">ffmpeg -i in.mkv -c copy out.mp4</code>) to play it here.
            </div>
          )}
        </div>

        <aside className="bg-player-surface rounded-xl border border-white/10 p-2 max-h-[480px] overflow-hidden flex flex-col">
          <div className="px-2 py-1 flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-player-blue font-semibold">
              Playlist ({filtered.length}
              {query ? ` / ${playlist.length}` : ""})
            </span>
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter…"
            className="mx-2 my-1 px-2 py-1 rounded bg-white/5 border border-white/10 text-sm outline-none focus:border-player-accent"
          />

          <ul className="space-y-1 overflow-auto no-scrollbar flex-1 mt-1">
            {filtered.map((it) => {
              const realIndex = playlist.indexOf(it);
              const active = realIndex === index;
              return (
                <li key={it.id}>
                  <button
                    onClick={() => handleSelect(realIndex)}
                    className={`w-full text-left px-2 py-1.5 rounded text-sm truncate flex items-center gap-2 ${
                      active
                        ? "bg-player-accent/30 text-white"
                        : "hover:bg-white/5 text-white/80"
                    }`}
                    title={it.id}
                  >
                    <span className="text-[10px] uppercase px-1 rounded bg-white/10 text-white/60">
                      {it.kind}
                    </span>
                    <span className="truncate">
                      {realIndex + 1}. {it.title ?? it.id}
                    </span>
                    {isLikelyMkv(it) && (
                      <span className="ml-auto text-[10px] text-amber-300">mkv</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}
