import { useEffect, useMemo, useRef, useState } from "react";
import MediaPlayer from "./player/MediaPlayer";
import TitleBar from "./player/TitleBar";
import type { PlaylistItem } from "./player/types";
import { filesToPlaylist } from "./player/scanFolder";
import { ShuffleIcon } from "./player/icons";
import {
  getAllPlaylists,
  createPlaylist,
  deletePlaylist,
  addToPlaylist,
  setPlaylistItems,
} from "./player/playlistStore";
import type { SavedPlaylist } from "./player/playlistStore";

const isLikelyMkv = (item: PlaylistItem) =>
  item.id.toLowerCase().endsWith(".mkv") ||
  item.src.toLowerCase().endsWith(".mkv");

export default function App() {
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [autoPlay, setAutoPlay] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const originalOrderRef = useRef<PlaylistItem[] | null>(null);
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylist[]>(() =>
    getAllPlaylists()
  );
  const [addMenuFor, setAddMenuFor] = useState<string | null>(null);

  // Hover-to-reveal + pin state for playlist drawer
  const [pinned, setPinned] = useState(false);
  const [hoveringEdge, setHoveringEdge] = useState(false);
  const autoPinTimer = useRef<number | null>(null);
  const hoverTimer = useRef<number | null>(null);

  const current = playlist[index];
  const isAudioMode = current?.kind === "audio";
  const isElectron = typeof window !== "undefined" && !!window.playwise;

  // Handle "Open With" from OS: file path passed via Electron
  useEffect(() => {
    if (!isElectron || !window.playwise?.onOpenFile) return;
    const off = window.playwise.onOpenFile((filePath) => {
      const name = filePath.split(/[\\/]/).pop() || filePath;
      const isAudio = /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(name);
      const item: PlaylistItem = {
        id: filePath,
        kind: isAudio ? "audio" : "video",
        src: "file://" + filePath,
        title: name.replace(/\.[^.]+$/, ""),
      };
      setPlaylist([item]);
      setIndex(0);
      setAutoPlay(true);
    });
    return () => {
      if (typeof off === "function") off();
    };
  }, [isElectron]);

  // Convert the current MKV, however it was selected
  const remuxing = useRef(new Set<string>());
  const [failedId, setFailedId] = useState<string | null>(null);
  useEffect(() => {
    if (!isElectron || !window.playwise || !current) return;
    const { id, src } = current;
    if (!id.toLowerCase().endsWith(".mkv") || src.endsWith(".mp4")) return;
    if (remuxing.current.has(id)) return;
    remuxing.current.add(id);
    setFailedId(null);
    window.playwise
      .remuxToMp4(id)
      .then((mp4Path) => {
        setPlaylist((prev) =>
          prev.map((it) => (it.id === id ? { ...it, src: "file://" + mp4Path } : it))
        );
      })
      .catch((err) => {
        console.error("MKV remux failed:", err);
        setFailedId(id);
      })
      .finally(() => remuxing.current.delete(id));
  }, [isElectron, current?.id, current?.src]);

  const converting =
    isElectron &&
    !!current &&
    current.id.toLowerCase().endsWith(".mkv") &&
    !current.src.endsWith(".mp4");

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

    setAutoPlay(true);
    setIndex(i);
  };

  const refreshPlaylists = () => setSavedPlaylists(getAllPlaylists());

  const handleNewPlaylist = () => {
    const name = window.prompt("Playlist name:");
    if (!name || !name.trim()) return;
    createPlaylist(name.trim());
    refreshPlaylists();
  };

  const handleSaveCurrent = () => {
    if (playlist.length === 0) {
      alert("Open a file or folder first.");
      return;
    }
    const name = window.prompt("Save current playlist as:");
    if (!name || !name.trim()) return;
    const pl = createPlaylist(name.trim());
    setPlaylistItems(pl.id, playlist);
    refreshPlaylists();
  };

  const handleLoadSaved = (pl: SavedPlaylist) => {
    if (pl.items.length === 0) {
      alert("This playlist is empty.");
      return;
    }
    setPlaylist(pl.items);
    setIndex(0);
    setQuery("");
  };

  const handleDeleteSaved = (id: string) => {
    if (!window.confirm("Delete this saved playlist?")) return;
    deletePlaylist(id);
    refreshPlaylists();
  };

  const handleAddToPlaylist = (targetId: string, item: PlaylistItem) => {
    addToPlaylist(targetId, item);
    refreshPlaylists();
    setAddMenuFor(null);
  };

  const handleAddToNewPlaylist = (item: PlaylistItem) => {
    const name = window.prompt("New playlist name:");
    if (!name || !name.trim()) return;
    const pl = createPlaylist(name.trim());
    addToPlaylist(pl.id, item);
    refreshPlaylists();
    setAddMenuFor(null);
  };

  const toggleShuffle = () => {
    if (!shuffle) {
      originalOrderRef.current = playlist;
      if (playlist.length <= 1) {
        setShuffle(true);
        return;
      }
      const currentItem = playlist[index];
      const rest = playlist.filter((_, i) => i !== index);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      const newList = [currentItem, ...rest];
      setPlaylist(newList);
      setIndex(0);
      setShuffle(true);
    } else {
      const currentItem = playlist[index];
      const restored = originalOrderRef.current ?? playlist;
      const newIdx = restored.findIndex((it) => it.id === currentItem?.id);
      setPlaylist(restored);
      setIndex(newIdx >= 0 ? newIdx : 0);
      originalOrderRef.current = null;
      setShuffle(false);
    }
  };

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= playlist.length) return;
    const activeId = playlist[index]?.id;
    const next = [...playlist];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setPlaylist(next);
    // Keep the currently playing item selected
    if (activeId) {
      const newIdx = next.findIndex((it) => it.id === activeId);
      if (newIdx >= 0) setIndex(newIdx);
    }
  };

  const removeItem = (i: number) => {
    const activeId = playlist[index]?.id;
    const next = playlist.filter((_, idx) => idx !== i);
    setPlaylist(next);
    if (next.length === 0) {
      setIndex(0);
      return;
    }
    if (activeId) {
      const newIdx = next.findIndex((it) => it.id === activeId);
      if (newIdx >= 0) {
        setIndex(newIdx);
      } else {
        // current item was removed — pick next available (clamped)
        setIndex(Math.min(i, next.length - 1));
      }
    }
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
    // Auto-show the drawer for 3 seconds so the user knows it's there
    setHoveringEdge(true);
    if (autoPinTimer.current) window.clearTimeout(autoPinTimer.current);
    autoPinTimer.current = window.setTimeout(() => {
      if (!pinned) setHoveringEdge(false);
    }, 3000);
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

  const handlePeekClick = () => {
    setPinned((v) => !v);
  };

  return (
    <div
      className="app-frame-gradient h-screen w-screen bg-player-bg text-white flex flex-col overflow-hidden relative shadow-[0_30px_80px_rgba(0,0,0,0.55)]"
      onMouseMove={handleMouseMove}
    >
      {/* Ambient backdrop glow (behind player) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1200px] h-[760px] rounded-full opacity-60 blur-[56px] [background:radial-gradient(circle,rgba(250,204,21,0.65)_0%,rgba(56,189,248,0.45)_45%,transparent_75%)]" />
      </div>

      <div className="relative z-10 flex flex-col h-full w-full">
      <TitleBar />

      {/* Top bar */}
      <header className="flex items-center justify-between gap-3 px-4 md:px-6 py-3 border-b border-white/5 shrink-0">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-black ${
              isAudioMode
                ? "bg-player-blue shadow-lg shadow-sky-500/25"
                : "bg-player-accent shadow-lg shadow-yellow-500/20"
            }`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
          </div>
          <div className="flex flex-col">
            <h1 className="text-2xl font-extrabold tracking-tight text-player-accent leading-none">
              PlayWise
            </h1>
            <span className="text-xs text-player-blue mt-0.5 font-medium">
              {__APP_VERSION__} · WiseTools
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
            onClick={toggleShuffle}
            className={`px-3 py-1.5 rounded-lg border text-sm font-medium flex items-center gap-2 ${
              shuffle
                ? "bg-player-accent/20 border-player-accent/50 text-player-accent"
                : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
            }`}
            title={shuffle ? "Shuffle: on" : "Shuffle: off"}
          >
            <ShuffleIcon width={16} height={16} />
            Shuffle
          </button>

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
      <main className={`flex-1 min-h-0 flex items-stretch justify-center px-4 md:px-6 py-4 relative transition-[padding] duration-200 ${pinned ? "pr-[360px] md:pr-[380px]" : ""}`}>
        <div className="w-full max-w-[1300px] flex flex-col min-h-0">
          {current ? (
            <>
            {converting ? (
              <div className="aspect-video w-full rounded-xl bg-black flex flex-col items-center justify-center gap-3 text-sm text-white/80">
                {failedId === current?.id ? (
                  <span>Could not convert this file.</span>
                ) : (
                  <>
                    <div className="h-8 w-8 rounded-full border-2 border-white/20 border-t-yellow-400 animate-spin" />
                    <span>Converting…</span>
                  </>
                )}
              </div>
            ) : (
            <MediaPlayer
              key={current.src + index}
              item={current}
              playlist={playlist}
              index={index}
              autoPlay={autoPlay}
              onIndexChange={(i) => {
                setAutoPlay(true);
                setIndex(i);
              }}
            />
            )}
            </>
          ) : (
            <div className="flex-1 min-h-0 rounded-2xl border border-white/10 bg-player-surface flex flex-col items-center justify-center gap-5 p-8 text-center">
              <div className="relative">
                <div className="absolute inset-0 -m-8 rounded-full bg-player-accent/30 blur-[40px]" />
                <div className="relative w-20 h-20 rounded-2xl bg-player-accent text-black flex items-center justify-center shadow-lg shadow-yellow-500/30 text-4xl">
                  ▶
                </div>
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

          {!isElectron && current && isLikelyMkv(current) && (
            <div className="mt-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2">
              ⚠ This file is <b>.mkv</b> — most browsers cannot decode it natively. Convert to MP4 (
              <code className="text-amber-200">ffmpeg -i in.mkv -c copy out.mp4</code>) to play it here.
            </div>
          )}
        </div>

        {/* Right-edge peek handle — always visible, low opacity */}
        {!showDrawer && (
          <button
            onClick={handlePeekClick}
            onMouseEnter={() => setHoveringEdge(true)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-20 w-7 h-44 rounded-l-lg bg-player-surface/80 hover:bg-player-surface border border-white/10 border-r-0 backdrop-blur-sm text-[10px] font-semibold tracking-widest text-player-blue/80 hover:text-player-blue transition-all flex items-center justify-center"
            title="Show playlist"
            style={{ writingMode: "vertical-rl", transform: "translateY(-50%) rotate(180deg)" }}
          >
            PLAYLIST{playlist.length > 0 ? ` • ${playlist.length}` : ""}
          </button>
        )}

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
          className={`absolute right-4 top-4 bottom-4 w-[340px] bg-player-surface border border-white/10 rounded-xl p-3 flex flex-col transition-all duration-200 shadow-2xl shadow-black/50 ${
            showDrawer
              ? "translate-x-0 opacity-100 pointer-events-auto"
              : "translate-x-[380px] opacity-0 pointer-events-none"
          }`}
        >
          {/* Now Playing mini card */}
          {current && (
            <div
              className={`mb-2 rounded-lg border p-2 flex items-center gap-2 ${
                current.kind === "audio"
                  ? "border-player-blue/40 bg-gradient-to-br from-player-blue/10 to-transparent"
                  : "border-player-accent/30 bg-gradient-to-br from-player-accent/10 to-transparent"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 text-sm ${
                  current.kind === "audio"
                    ? "bg-player-blue/20 text-player-blue"
                    : "bg-player-accent/20 text-player-accent"
                }`}
              >
                {current.kind === "audio" ? "♪" : "▶"}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-[10px] uppercase tracking-wider font-semibold ${
                    current.kind === "audio"
                      ? "text-player-blue/90"
                      : "text-player-accent/80"
                  }`}
                >
                  Now playing · {current.kind}
                </div>
                <div className="text-xs text-white truncate" title={current.title ?? current.id}>
                  {current.title ?? current.id}
                </div>
              </div>
            </div>
          )}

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

          {/* Saved playlists section */}
          <div className="mb-2 rounded-lg border border-white/10 bg-white/[0.03] p-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] uppercase tracking-wider text-player-accent font-semibold">
                Saved playlists ({savedPlaylists.length})
              </span>
              <div className="flex gap-1">
                <button
                  onClick={handleNewPlaylist}
                  className="text-[11px] px-2 py-0.5 rounded bg-player-accent/20 hover:bg-player-accent/30 text-player-accent border border-player-accent/40"
                  title="New empty playlist"
                >
                  + New
                </button>
                <button
                  onClick={handleSaveCurrent}
                  className="text-[11px] px-2 py-0.5 rounded bg-player-blue/20 hover:bg-player-blue/30 text-player-blue border border-player-blue/40"
                  title="Save current list as new playlist"
                >
                  Save current
                </button>
              </div>
            </div>
            {savedPlaylists.length === 0 ? (
              <div className="text-[11px] text-white/35">
                No saved playlists yet — click “Save current”.
              </div>
            ) : (
              <ul className="space-y-1 max-h-32 overflow-auto no-scrollbar">
                {savedPlaylists.map((pl) => (
                  <li key={pl.id} className="flex items-center gap-1">
                    <button
                      onClick={() => handleLoadSaved(pl)}
                      className="flex-1 text-left text-xs px-2 py-1 rounded hover:bg-white/5 text-white/80 truncate"
                      title={`${pl.name} — ${pl.items.length} items`}
                    >
                      ▶ {pl.name}{" "}
                      <span className="text-white/40">({pl.items.length})</span>
                    </button>
                    <button
                      onClick={() => handleDeleteSaved(pl.id)}
                      className="text-[10px] px-1.5 py-0.5 rounded hover:bg-red-500/20 text-red-300/70"
                      title="Delete saved playlist"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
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
                  <div className="relative flex items-center gap-1 group">
                    <button
                      onClick={() => handleSelect(realIndex)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setAutoPlay(true);
                        handleSelect(realIndex);
                      }}
                      title="Left-click: play · Right-click: play all from here"
                      className={`flex-1 min-w-0 text-left px-2 py-1.5 rounded text-sm truncate flex items-center gap-2 ${
                        active
                          ? it.kind === "audio"
                            ? "bg-player-blue/30 text-white"
                            : "bg-player-accent/30 text-white"
                          : "hover:bg-white/5 text-white/80"
                      }`}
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
                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setAddMenuFor(addMenuFor === it.id ? null : it.id);
                      }}
                      className="text-[11px] px-1.5 py-0.5 rounded bg-white/5 hover:bg-player-accent/30 text-white/60 hover:text-player-accent shrink-0"
                      title="Add to saved playlist"
                    >
                      +
                    </button>
                    <div className="flex flex-col shrink-0">
                      <button
                        onClick={() => moveItem(realIndex, realIndex - 1)}
                        disabled={realIndex === 0}
                        className="text-[9px] px-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 disabled:cursor-not-allowed text-white/60 leading-none"
                        title="Move up"
                      >
                        ▲
                      </button>
                      <button
                        onClick={() => moveItem(realIndex, realIndex + 1)}
                        disabled={realIndex >= playlist.length - 1}
                        className="text-[9px] px-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 disabled:cursor-not-allowed text-white/60 leading-none"
                        title="Move down"
                      >
                        ▼
                      </button>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeItem(realIndex);
                      }}
                      className="text-[11px] px-1.5 py-0.5 rounded bg-white/5 hover:bg-red-500/25 text-white/50 hover:text-red-300 shrink-0"
                      title="Remove from playlist"
                    >
                      ×
                    </button>
                    </div>
                    {addMenuFor === it.id && (
                      <div className="absolute right-0 top-full mt-1 z-20 bg-[#0e0e12] border border-white/15 rounded-lg shadow-xl p-1 min-w-[160px]">
                        {savedPlaylists.length === 0 && (
                          <div className="text-[11px] text-white/40 px-2 py-1">
                            No playlists yet
                          </div>
                        )}
                        {savedPlaylists.map((pl) => (
                          <button
                            key={pl.id}
                            onClick={() => handleAddToPlaylist(pl.id, it)}
                            className="block w-full text-left text-xs px-2 py-1 rounded hover:bg-white/10 text-white/80 truncate"
                          >
                            + {pl.name}
                          </button>
                        ))}
                        <button
                          onClick={() => handleAddToNewPlaylist(it)}
                          className="block w-full text-left text-xs px-2 py-1 rounded hover:bg-player-accent/20 text-player-accent mt-1 border-t border-white/10 pt-1"
                        >
                          + New playlist…
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      </main>
      </div>
    </div>
  );
}
