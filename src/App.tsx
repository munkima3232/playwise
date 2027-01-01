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
  removeFromPlaylist,
  setPlaylistItems,
} from "./player/playlistStore";
import { updateItemIdInSaved } from "./player/playlistStore";
import { renameKey, clearSavedTime } from "./player/progressStore";
import type { SavedPlaylist } from "./player/playlistStore";

const isLikelyMkv = (item: PlaylistItem) =>
  item.id.toLowerCase().endsWith(".mkv") ||
  item.src.toLowerCase().endsWith(".mkv");

export default function App() {
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [index, setIndex] = useState(0);
  // The actually-loaded media. Separate from `playlist[index]` so that
  // opening another folder/playlist doesn't stop what's playing.
  const [playingItem, setPlayingItem] = useState<PlaylistItem | null>(null);
  const [query, setQuery] = useState("");
  const [openFileMenu, setOpenFileMenu] = useState(false);
  const [openFolderMenu, setOpenFolderMenu] = useState(false);
  const inputModeRef = useRef<"replace" | "add" | "add-new-saved">("replace");
  const singleInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const shuffleOrderRef = useRef<number[]>([]);
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylist[]>(() =>
    getAllPlaylists()
  );
  const [addMenuFor, setAddMenuFor] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [dialog, setDialog] = useState<
    | { mode: "new" }
    | { mode: "save" }
    | { mode: "delete"; id: string; name: string }
    | { mode: "new-for-item"; item: PlaylistItem }
    | null
  >(null);
  const [dialogInput, setDialogInput] = useState("");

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
      setPlayingItem(item);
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
        setPlayingItem((p) => (p && p.id === id ? { ...p, src: "file://" + mp4Path } : p));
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
    setPlayingItem(item);
    setIndex(0);
    setQuery("");
    setAutoPlay(true);
  };

  const handleSelect = async (i: number) => {
    const item = playlist[i];
    if (!item) return;

    setAutoPlay(true);
    setPlayingItem(item);
    setIndex(i);
  };

  const refreshPlaylists = () => setSavedPlaylists(getAllPlaylists());

  const handleNewPlaylist = () => {
    setDialogInput("");
    setDialog({ mode: "new" });
  };

  const handleSaveCurrent = () => {
    if (playlist.length === 0) {
      setDialogInput("");
      setDialog({ mode: "new" });
      return;
    }
    setDialogInput("");
    setDialog({ mode: "save" });
  };

  const handleLoadSaved = (pl: SavedPlaylist) => {
    if (pl.items.length === 0) return;
    setPlaylist(pl.items);
    setIndex(0);
    setQuery("");
  };

  const handleDeleteSaved = (id: string, name: string) => {
    setDialog({ mode: "delete", id, name });
  };

  const handleAddToPlaylist = (targetId: string, item: PlaylistItem) => {
    addToPlaylist(targetId, item);
    refreshPlaylists();
    setAddMenuFor(null);
  };

  const handleAddToNewPlaylist = (item: PlaylistItem) => {
    setDialogInput("");
    setDialog({ mode: "new-for-item", item });
    setAddMenuFor(null);
  };

  const flashToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  };

  const startEdit = (item: PlaylistItem) => {
    setEditingId(item.id);
    // Strip extension for editing
    const base = item.title ?? item.id.replace(/\.[^.]+$/, "");
    setEditingTitle(base);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTitle("");
  };

  const saveEdit = async (item: PlaylistItem) => {
    const newBase = editingTitle.trim();
    if (!newBase) { cancelEdit(); return; }
    const oldId = item.id;
    const oldBase = item.title ?? oldId.replace(/\.[^.]+$/, "");
    if (newBase === oldBase) { cancelEdit(); return; }

    // Preserve extension
    const extMatch = oldId.match(/\.[^.]+$/);
    const ext = extMatch ? extMatch[0] : "";
    const newFileName = newBase + ext;

    // Is this a filesystem path (Electron)?
    const isElectronPath = isElectron && window.playwise?.renameFile;
    let newId = oldId;

    if (isElectronPath) {
      const res = await window.playwise!.renameFile(oldId, newFileName);
      if (!res.ok) {
        flashToast("Rename failed: " + (res.error ?? "unknown"));
        return;
      }
      newId = res.newPath ?? oldId;
    }

    setPlayingItem((p) => (p && p.id === oldId ? { ...p, id: newId, title: newBase } : p));
    // Update playlist item
    setPlaylist((prev) =>
      prev.map((it) =>
        it.id === oldId ? { ...it, id: newId, title: newBase } : it
      )
    );
    // Update saved playlists
    updateItemIdInSaved(oldId, newId, newBase);
    // Move resume timestamp
    renameKey(oldId, newId);
    // If the active item was renamed, keep pointing at the same file
    if (current?.id === oldId) {
      // active item id changed but index stays the same
      // (current is derived from playlist+index — will reflect on next render)
    }
    cancelEdit();
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent, item: PlaylistItem) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void saveEdit(item);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  };

  const handleDialogConfirm = () => {
    if (!dialog) return;
    if (dialog.mode === "new") {
      const name = dialogInput.trim();
      if (name) {
        createPlaylist(name);
        refreshPlaylists();
      }
    } else if (dialog.mode === "save") {
      const name = dialogInput.trim();
      if (name) {
        const pl = createPlaylist(name);
        setPlaylistItems(pl.id, playlist);
        refreshPlaylists();
      }
    } else if (dialog.mode === "delete") {
      deletePlaylist(dialog.id);
      refreshPlaylists();
    } else if (dialog.mode === "new-for-item") {
      const name = dialogInput.trim();
      if (name) {
        const pl = createPlaylist(name);
        addToPlaylist(pl.id, dialog.item);
        refreshPlaylists();
      }
    }
    setDialog(null);
    setDialogInput("");
  };

  const handleDialogCancel = () => {
    setDialog(null);
    setDialogInput("");
  };

  const buildShuffleOrder = (len: number, startIdx: number): number[] => {
    // current item stays first in the playback order, rest is shuffled
    const rest: number[] = [];
    for (let i = 0; i < len; i++) {
      if (i !== startIdx) rest.push(i);
    }
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [startIdx, ...rest];
  };

  const toggleShuffle = () => {
    if (!shuffle) {
      shuffleOrderRef.current = buildShuffleOrder(playlist.length, index);
      setShuffle(true);
    } else {
      shuffleOrderRef.current = [];
      setShuffle(false);
    }
    // Note: playlist order is intentionally NOT changed. Current item keeps playing.
  };

  // Compute next/prev index according to current shuffle state
  const stepIndex = (direction: 1 | -1, from: number): number => {
    if (playlist.length === 0) return from;
    if (!shuffle) {
      const next = from + direction;
      if (next < 0) return playlist.length - 1;
      if (next >= playlist.length) return 0;
      return next;
    }
    const order = shuffleOrderRef.current.length
      ? shuffleOrderRef.current
      : buildShuffleOrder(playlist.length, from);
    const pos = order.indexOf(from);
    if (pos === -1) return from;
    const nextPos = (pos + direction + order.length) % order.length;
    return order[nextPos];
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

  const handleDelete = async (i: number) => {
    const item = playlist[i];
    if (!item) return;
    const label = item.title || item.id;
    if (!window.confirm(`Delete "${label}"?\n\nThis removes it from the playlist and saved playlists. In Electron the file is moved to Trash.`)) {
      return;
    }
    // Electron: delete the file on disk first. Treat already-gone as success.
    if (isElectron && window.playwise?.deleteFile) {
      const res = await window.playwise.deleteFile(item.id);
      if (!res.ok) {
        flashToast("Delete failed: " + (res.error ?? "unknown"));
        return;
      }
    }
    // Remove from current playlist (repairs index if it was playing)
    removeItem(i);
    setPlayingItem((p) => (p && p.id === item.id ? null : p));
    // Prune from every saved playlist
    for (const pl of getAllPlaylists()) {
      removeFromPlaylist(pl.id, item.id);
    }
    refreshPlaylists();
    // Drop the resume timestamp
    clearSavedTime(item.id);
  };

  const autoSaveCurrentIfNeeded = () => {
    if (playlist.length === 0) return;
    // Check if current playlist exactly matches any saved playlist
    const saved = getAllPlaylists();
    const match = saved.find(
      (pl) =>
        pl.items.length === playlist.length &&
        pl.items.every((it, i) => it.id === playlist[i]?.id)
    );
    if (match) return; // already saved, nothing to do
    const ts = new Date();
    const name = `Auto-saved ${ts.toISOString().slice(0, 16).replace("T", " ")}`;
    const pl = createPlaylist(name);
    setPlaylistItems(pl.id, playlist);
    refreshPlaylists();
  };

  const handleSingleFileWithMode = (item: PlaylistItem) => {
    const mode = inputModeRef.current;
    if (mode === "replace") {
      autoSaveCurrentIfNeeded();
      pickSingle(item);
    } else if (mode === "add") {
      if (playlist.some((it) => it.id === item.id)) {
        // already in list, skip
        return;
      }
      setPlaylist((prev) => [...prev, item]);
    } else {
      // add-new-saved
      const ts = new Date();
      const name = `New playlist ${ts.toISOString().slice(0, 16).replace("T", " ")}`;
      const pl = createPlaylist(name);
      addToPlaylist(pl.id, item);
      refreshPlaylists();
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
    handleSingleFileWithMode({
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
    const items = filesToPlaylist(files, window.playwise?.getPathForFile);
    if (items.length === 0) {
      setDialogInput("");
      setDialog({ mode: "new" });
      e.target.value = "";
      return;
    }

    const mode = inputModeRef.current;
    if (mode === "replace") {
      autoSaveCurrentIfNeeded();
      setPlaylist(items);
      setIndex(0);
      setQuery("");
      // Auto-show drawer for 3 seconds
      setHoveringEdge(true);
      if (autoPinTimer.current) window.clearTimeout(autoPinTimer.current);
      autoPinTimer.current = window.setTimeout(() => {
        if (!pinned) setHoveringEdge(false);
      }, 3000);
    } else if (mode === "add") {
      setPlaylist((prev) => {
        const existing = new Set(prev.map((it) => it.id));
        const fresh = items.filter((it) => !existing.has(it.id));
        return [...prev, ...fresh];
      });
    } else {
      // add-new-saved
      const ts = new Date();
      const name = `Folder ${ts.toISOString().slice(0, 16).replace("T", " ")}`;
      const pl = createPlaylist(name);
      setPlaylistItems(pl.id, items);
      refreshPlaylists();
    }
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

        <div className="flex items-center gap-2 relative">
          {/* hidden inputs used by all modes */}
          <input
            ref={singleInputRef}
            type="file"
            className="hidden"
            onChange={onSingleFile}
          />
          <input
            ref={folderInputRef}
            type="file"
            className="hidden"
            // @ts-expect-error non-standard, supported in Chromium/Firefox
            webkitdirectory=""
            multiple
            onChange={onFolder}
          />

          {/* Open file split button */}
          <div className="relative">
            <div className="flex rounded-lg overflow-hidden border border-white/10">
              <button
                onClick={() => {
                  inputModeRef.current = "replace";
                  singleInputRef.current?.click();
                }}
                className="px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white text-sm font-medium"
              >
                Open file
              </button>
              <button
                onClick={() => setOpenFileMenu((v) => !v)}
                className="px-1.5 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white text-sm"
                title="More open options"
              >
                ▾
              </button>
            </div>
            {openFileMenu && (
              <div
                className="absolute right-0 top-full mt-1 z-40 bg-black/95 border border-white/15 rounded shadow-lg py-1 min-w-[200px]"
                onMouseLeave={() => setOpenFileMenu(false)}
              >
                <button
                  onClick={() => {
                    setOpenFileMenu(false);
                    inputModeRef.current = "replace";
                    singleInputRef.current?.click();
                  }}
                  className="block w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 text-white"
                >
                  Replace current
                </button>
                <button
                  onClick={() => {
                    setOpenFileMenu(false);
                    inputModeRef.current = "add";
                    singleInputRef.current?.click();
                  }}
                  className="block w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 text-white"
                >
                  Add to current playlist
                </button>
                <button
                  onClick={() => {
                    setOpenFileMenu(false);
                    inputModeRef.current = "add-new-saved";
                    singleInputRef.current?.click();
                  }}
                  className="block w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 text-player-accent"
                >
                  Add to new saved playlist…
                </button>
              </div>
            )}
          </div>

          {/* Open folder split button */}
          <div className="relative">
            <div className="flex rounded-lg overflow-hidden border border-player-blue/40">
              <button
                onClick={() => {
                  inputModeRef.current = "replace";
                  folderInputRef.current?.click();
                }}
                className="px-3 py-1.5 bg-player-blue hover:bg-player-blueHover text-black font-semibold text-sm"
              >
                Open folder
              </button>
              <button
                onClick={() => setOpenFolderMenu((v) => !v)}
                className="px-1.5 py-1.5 bg-player-blue hover:bg-player-blueHover text-black font-semibold text-sm"
                title="More open options"
              >
                ▾
              </button>
            </div>
            {openFolderMenu && (
              <div
                className="absolute right-0 top-full mt-1 z-40 bg-black/95 border border-white/15 rounded shadow-lg py-1 min-w-[220px]"
                onMouseLeave={() => setOpenFolderMenu(false)}
              >
                <button
                  onClick={() => {
                    setOpenFolderMenu(false);
                    inputModeRef.current = "replace";
                    folderInputRef.current?.click();
                  }}
                  className="block w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 text-white"
                >
                  Replace current
                </button>
                <button
                  onClick={() => {
                    setOpenFolderMenu(false);
                    inputModeRef.current = "add";
                    folderInputRef.current?.click();
                  }}
                  className="block w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 text-white"
                >
                  Add to current playlist
                </button>
                <button
                  onClick={() => {
                    setOpenFolderMenu(false);
                    inputModeRef.current = "add-new-saved";
                    folderInputRef.current?.click();
                  }}
                  className="block w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 text-player-accent"
                >
                  Add to new saved playlist…
                </button>
              </div>
            )}
          </div>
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
              key={(playingItem ?? current).src + (playingItem ?? current).id}
              item={playingItem ?? current}
              playlist={playlist}
              index={index}
              autoPlay={autoPlay}
              onPlayingChange={setIsPlaying}
              onIndexChange={(i) => {
                setAutoPlay(true);
                if (!shuffle) {
                  setPlayingItem(playlist[i] ?? null);
                  setIndex(i);
                  return;
                }
                // Shuffle is on: if i is "index + 1" (next) or "index - 1" (prev) or "0" (wrap from end) treat as step
                const isStep = i === index + 1 || i === index - 1 || (index === playlist.length - 1 && i === 0) || (index === 0 && i === playlist.length - 1);
                if (isStep) {
                  const dir: 1 | -1 = (i === index + 1) || (index === playlist.length - 1 && i === 0) ? 1 : -1;
                  const next = stepIndex(dir, index);
                  setPlayingItem(playlist[next] ?? null);
                  setIndex(next);
                } else {
                  // Explicit jump (e.g. "play from here" / clicking a row)
                  shuffleOrderRef.current = buildShuffleOrder(playlist.length, i);
                  setPlayingItem(playlist[i] ?? null);
                  setIndex(i);
                }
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
                <span
                  className={`flex items-end gap-[2px] h-4 ${
                    isPlaying ? "" : "eq-paused"
                  }`}
                  aria-label={isPlaying ? "Playing" : "Paused"}
                >
                  <span
                    className={`eq-bar ${
                      current.kind === "audio" ? "eq-bar--sky" : ""
                    }`}
                  />
                  <span
                    className={`eq-bar ${
                      current.kind === "audio" ? "eq-bar--sky" : ""
                    }`}
                  />
                  <span
                    className={`eq-bar ${
                      current.kind === "audio" ? "eq-bar--sky" : ""
                    }`}
                  />
                </span>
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
                      onClick={() => handleDeleteSaved(pl.id, pl.name)}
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

          <div className="relative mb-1">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              className="w-full px-2 py-1 pr-7 rounded bg-white/5 border border-white/10 text-sm outline-none focus:border-player-accent"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded hover:bg-white/10 text-white/50 hover:text-white text-xs"
                title="Clear search"
              >
                ×
              </button>
            )}
          </div>
          {query.trim() && (
            <div className="mb-2 text-[11px] text-white/40">
              {filtered.length} match{filtered.length === 1 ? "" : "es"}
            </div>
          )}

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
                      {editingId === it.id ? (
                        <input
                          autoFocus
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => handleTitleKeyDown(e, it)}
                          onBlur={() => void saveEdit(it)}
                          className="flex-1 min-w-0 px-1 py-0.5 rounded bg-white/10 border border-player-accent/60 text-white text-sm outline-none"
                        />
                      ) : (
                        <span
                          className="truncate"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            startEdit(it);
                          }}
                          title="Double-click to edit title (file on disk renames in Electron)"
                        >
                          {realIndex + 1}. {it.title ?? it.id}
                        </span>
                      )}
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
                                        <button
                      onClick={(e) => {
                        e.stopPropagation();
                        startEdit(it);
                      }}
                      title="Rename file"
                      className="text-[11px] px-1 rounded bg-white/5 hover:bg-player-accent/30 text-white/60 leading-none"
                    >
                      ✎
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(realIndex);
                      }}
                      title="Delete file"
                      className="text-[9px] px-1 rounded bg-white/5 hover:bg-red-500/30 hover:text-red-300 text-white/60 leading-none"
                    >
                      🗑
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

      {/* Playlist dialog (replaces window.prompt/confirm in Electron) */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-black/85 border border-red-500/40 text-red-200 text-sm shadow-lg">
          {toast}
        </div>
      )}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-player-surface border border-white/15 rounded-xl shadow-2xl w-[min(92vw,360px)] p-4">
            <h3 className="text-white font-semibold mb-2 text-sm">
              {dialog.mode === "new" && "New playlist"}
              {dialog.mode === "save" && "Save current playlist as"}
              {dialog.mode === "delete" && "Delete playlist"}
              {dialog.mode === "new-for-item" && "New playlist (add item)"}
            </h3>
            {(dialog.mode === "new" ||
              dialog.mode === "save" ||
              dialog.mode === "new-for-item") && (
              <input
                autoFocus
                type="text"
                value={dialogInput}
                onChange={(e) => setDialogInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleDialogConfirm();
                  if (e.key === "Escape") handleDialogCancel();
                }}
                placeholder="Playlist name"
                className="w-full px-2 py-1.5 rounded bg-white/5 border border-white/10 text-sm outline-none focus:border-player-accent text-white"
              />
            )}
            {dialog.mode === "delete" && (
              <p className="text-sm text-white/70 mb-3">
                Delete <b className="text-white">“{dialog.name}”</b>? This cannot be undone.
              </p>
            )}
            <div className="flex justify-end gap-2 mt-3">
              <button
                onClick={handleDialogCancel}
                className="px-3 py-1.5 rounded bg-white/5 hover:bg-white/10 text-white/70 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleDialogConfirm}
                className={`px-3 py-1.5 rounded text-sm font-medium ${
                  dialog.mode === "delete"
                    ? "bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40"
                    : "bg-player-accent hover:bg-player-accentHover text-black"
                }`}
              >
                {dialog.mode === "delete" ? "Delete" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
