import { useEffect, useMemo, useRef, useState } from "react";
import MediaPlayer from "./player/MediaPlayer";
import TitleBar from "./player/TitleBar";
import type { PlaylistItem } from "./player/types";
import { filesToPlaylist } from "./player/scanFolder";

const isLikelyMkv = (item: PlaylistItem) =>
  item.id.toLowerCase().endsWith(".mkv") ||
  item.src.toLowerCase().endsWith(".mkv");

export default function App() {
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [autoPlay, setAutoPlay] = useState(false);

  // Hover-to-reveal + pin state for playlist drawer
  const [pinned, setPinned] = useState(false);
  const [hoveringEdge, setHoveringEdge] = useState(false);
  const hoverTimer = useRef<number | null>(null);

  const current = playlist[index];
  const isElectron = typeof window !== "undefined" && !!window.playwise;

  const showDrawer = pinned || hoveringEdge;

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
    setAutoPlay(true);
  };

  const handleSelect = async (i: number) => {
    const item = playlist[i];
    if (!item) return;

    const isMkv =
      item.id.toLowerCase().endsWith(".mkv") ||
      item.src.toLowerCase().endsWith(".mkv");

    if (isMkv && isElectron && window.playwise) {
      try {
        const mp4Path = await window.playwise.remuxToMp4(item.id);
        const updated: PlaylistItem = { ...item, src: "file://" + mp4Path };
        setPlaylist((prev) => {
          const next = [...prev];
          next[i] = updated;
          return next;
        });
      } catch (err) {
        console.error("MKV remux failed:", err);
      }
    }

    setAutoPlay(true);
    setIndex(i);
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

  // --- Right-edge hover reveal ---
  const handleMouseMove = (e: React.MouseEvent) => {
    const nearRight = window.innerWidth - e.clientX < 28;
    if (nearRight) {
      if (hoverTimer.current) {
        window.clearTimeout(hoverTimer.current);
        hoverTimer.current = null;
      }
      setHoveringEdge(true);
    } else if (hoveringEdge) {
      if (!hoverTimer.current) {
        hoverTimer.current = window.setTimeout(() => {
          setHoveringEdge(false);
          hoverTimer.current = null;
        }, 250);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    };
  }, []);

  return (
    <div
      className="h-screen w-screen bg-[#141416] text-white flex flex-col overflow-hidden"
      onMouseMove={handleMouseMove}
    >
      <TitleBar />

      {/* Top bar */}
      <header className="flex items-center justify-between gap-3 px-4 md:px-6 py-3 border-b border-white/5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-player-accent text-black flex items-center justify-center shadow-lg shadow-yellow-500/20 shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
          </div>
          <div className="flex flex-col">
            <h1 className="text-2xl font-extrabold tracking-tight text-player-accent leading-none">
              PlayWise
            </h1>
            <span className="text-xs text-player-blue mt-0.5 font-medium">
              v0.1 · WiseTools
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="px-3 py-1.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-sm font-medium cursor-pointer border border-white/10">
            Open file
            <input
              type="file"
              accept="video/mp4,audio/mpeg,.mp4,.mp3"
              className="hidden"
              onChange={onSingleFile}
            />
          </label>
          <label className="px-3 py-1.5 rounded-lg bg-player-blue hover:bg-player-blueHover text-black font-semibold text-sm cursor-pointer shadow-md shadow-sky-500/20">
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
              className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 text-sm font-medium border border-red-500/30"
            >
              Clear
            </button>
          )}

          <button
            onClick={() => setPinned((v) => !v)}
            className={`ml-1 px-3 py-1.5 rounded-lg border text-sm font-medium flex items-center gap-2 ${
              pinned
                ? "bg-player-accent/20 border-player-accent/50 text-player-accent"
                : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
            }`}
            title="Toggle playlist pin"
          >
            ≡ Playlist
            {playlist.length > 0 && (
              <span className="text-[11px] px-1.5 py-0.2 rounded bg-white/10 text-white/70">
                {playlist.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main area */}
      <main className="flex-1 min-h-0 flex items-stretch justify-center px-4 md:px-6 py-4 relative">
        <div className="w-full max-w-[1300px] flex flex-col min-h-0">
          {current ? (
            <MediaPlayer
              key={current.id + index}
              item={current}
              playlist={playlist}
              index={index}
              autoPlay={autoPlay}
              onIndexChange={(i) => {
                setAutoPlay(true);
                setIndex(i);
              }}
            />
          ) : (
            <div className="flex-1 min-h-0 rounded-2xl border border-white/10 bg-[#1c1c1f] flex flex-col items-center justify-center gap-5 p-8 text-center">
              <div className="w-20 h-20 rounded-2xl bg-player-accent text-black flex items-center justify-center shadow-lg shadow-yellow-500/20 text-4xl">
                ▶
              </div>
              <div className="space-y-1">
                <div className="text-xl font-semibold">Welcome to PlayWise</div>
                <div className="text-sm text-white/50">
                  Open a video (MP4) or audio (MP3) file — or pick a folder to start
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-2 text-xs text-white/50">
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">🎬 MP4</span>
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">🎵 MP3 / Audio</span>
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">📂 Folder scan</span>
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">💾 Smart resume</span>
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">⌨️ Shortcuts</span>
                <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">🖥 Fullscreen · PiP · Mini</span>
              </div>
            </div>
          )}

          {current && isLikelyMkv(current) && (
            <div className="mt-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2">
              ⚠ This file is <b>.mkv</b> — most browsers cannot decode it natively. Convert to MP4 (
              <code className="text-amber-200">ffmpeg -i in.mkv -c copy out.mp4</code>) to play it here.
            </div>
          )}
        </div>

        {/* Hover-reveal playlist drawer */}
        <aside
          onMouseEnter={() => {
            if (hoverTimer.current) {
              window.clearTimeout(hoverTimer.current);
              hoverTimer.current = null;
            }
            setHoveringEdge(true);
          }}
          onMouseLeave={() => {
            if (!pinned) setHoveringEdge(false);
          }}
          className={`absolute right-4 top-4 bottom-4 w-[340px] bg-[#1c1c1f] border border-white/10 rounded-xl p-3 flex flex-col transition-all duration-200 shadow-2xl shadow-black/50 ${
            showDrawer
              ? "translate-x-0 opacity-100 pointer-events-auto"
              : "translate-x-[380px] opacity-0 pointer-events-none"
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider text-player-blue font-semibold">
              Playlist ({filtered.length}
              {query ? ` / ${playlist.length}` : ""})
            </span>
            <button
              onClick={() => setPinned((v) => !v)}
              className="text-[11px] px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-white/60"
              title={pinned ? "Unpin" : "Pin open"}
            >
              {pinned ? "Pinned" : "Pin"}
            </button>
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter…"
            className="mb-2 px-2 py-1 rounded bg-white/5 border border-white/10 text-sm outline-none focus:border-player-accent"
          />

          <ul className="space-y-1 overflow-auto no-scrollbar flex-1">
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
      </main>
    </div>
  );
}
