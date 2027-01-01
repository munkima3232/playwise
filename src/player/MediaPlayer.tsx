// ---------------------------------------------------------------------------
// MediaPlayer — Step 8
// Icon control bar, fullscreen toggle, auto-hide controls, center play overlay
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { INITIAL_STATE, PlaylistItem, LoopMode } from "./types";
import { playerReducer } from "./playerReducer";
import { useMediaElement } from "./useMediaElement";
import { getSavedTime, saveTime, setLastPlayed } from "./progressStore";
import ProgressBar from "./ProgressBar";
import { useKeyboardShortcuts } from "./useKeyboardShortcuts";
import {
  PlayIcon,
  PauseIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon,
  MuteIcon,
  LoopIcon,
  LoopOneIcon,
  FullscreenIcon,
  ExitFullscreenIcon,
  NextIcon,
  PrevIcon,
  PiPIcon,
  MiniPlayerIcon,
} from "./icons";

interface MediaPlayerProps {
  item?: PlaylistItem;
  playlist?: PlaylistItem[];
  index?: number;
  onIndexChange?: (index: number) => void;
  autoPlay?: boolean;
  onPlayingChange?: (playing: boolean) => void;
}

const AUTO_HIDE_MS = 2500;
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function MediaPlayer({ item, playlist, index, onIndexChange, autoPlay, onPlayingChange }: MediaPlayerProps) {
  const [state, dispatch] = useReducer(playerReducer, undefined, () =>
    item
      ? {
          ...INITIAL_STATE,
          kind: item.kind,
          src: item.src,
          title: item.title,
          artist: item.artist,
          poster: item.poster,
          status: "loading" as const,
          playlist: [item],
          currentIndex: 0,
        }
      : INITIAL_STATE
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const commands = useMediaElement(
    mediaRef as unknown as React.RefObject<HTMLMediaElement>,
    state,
    dispatch
  );

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [isMini, setIsMini] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [volBadgeVisible, setVolBadgeVisible] = useState(false);
  const volBadgeTimer = useRef<number | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("playwise:autoAdvance");
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  });

  const toggleAutoAdvance = () => {
    setAutoAdvance((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("playwise:autoAdvance", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };
  const hideTimer = useRef<number | null>(null);

  const isVideo = state.kind === "video";
  const isPlaying = state.status === "playing";

  // Notify parent of play state for equalizer UI
  const playingRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (playingRef.current === isPlaying) return;
    playingRef.current = isPlaying;
    onPlayingChange?.(isPlaying);
  }, [isPlaying, onPlayingChange]);

  const effPlaylist: PlaylistItem[] =
    playlist && playlist.length > 0 ? playlist : state.playlist;
  const effIndex = typeof index === "number" ? index : state.currentIndex;
  const hasPrev = effIndex > 0;
  const hasNext = effIndex >= 0 && effIndex < effPlaylist.length - 1;

  const autoPlayRef = useRef(Boolean(autoPlay));

  const goNext = () => {
    if (!hasNext) return;
    autoPlayRef.current = true;
    onIndexChange?.(effIndex + 1);
  };
  const goPrev = () => {
    if (!hasPrev) return;
    autoPlayRef.current = true;
    onIndexChange?.(effIndex - 1);
  };

  // Auto-play when the new item becomes ready after advancing
  useEffect(() => {
    if (state.status !== "ready") return;
    if (!autoPlayRef.current) return;
    autoPlayRef.current = false;
    commands.play();
  }, [state.status, commands]);

  // --- Resume memory --------------------------------------------------------
  const resumedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== "ready" && state.status !== "playing") return;
    if (!state.src || !state.duration) return;
    const key = state.playlist[state.currentIndex]?.id ?? state.src;
    if (resumedForRef.current === key) return;
    resumedForRef.current = key;
    setLastPlayed(key);

    const saved = getSavedTime(key);
    if (saved && saved > 5 && saved < state.duration - 10) {
      commands.seek(saved);
    }
  }, [state.status, state.duration, state.src, state.currentIndex, state.playlist, commands]);

  useEffect(() => {
    if (state.status !== "playing") return;
    const id = state.playlist[state.currentIndex]?.id ?? state.src;
    if (!id) return;
    const iv = window.setInterval(() => saveTime(id, state.currentTime), 3000);
    return () => {
      window.clearInterval(iv);
      saveTime(id, state.currentTime);
    };
  }, [state.status, state.playlist, state.currentIndex, state.src, state.currentTime]);

  // --- Fullscreen -----------------------------------------------------------
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen();
    }
  }, []);

  // --- Picture-in-Picture (video only) --------------------------------------
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const onEnter = () => setIsPiP(true);
    const onLeave = () => setIsPiP(false);
    el.addEventListener("enterpictureinpicture", onEnter);
    el.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      el.removeEventListener("enterpictureinpicture", onEnter);
      el.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, [mediaRef]);

  const togglePiP = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture();
    } else if (document.pictureInPictureEnabled) {
      void el.requestPictureInPicture().catch(() => {
        /* ignore if unsupported / blocked */
      });
    }
  }, [mediaRef]);

  const toggleMini = useCallback(() => {
    setIsMini((v) => !v);
  }, []);

  // --- Auto-hide controls ---------------------------------------------------
  const showControls = useCallback(() => {
    dispatch({ type: "SET_CONTROLS_VISIBLE", visible: true });
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (state.status === "playing") {
        dispatch({ type: "SET_CONTROLS_VISIBLE", visible: false });
      }
    }, AUTO_HIDE_MS);
  }, [state.status]);

  useEffect(() => {
    if (state.status !== "playing") {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      dispatch({ type: "SET_CONTROLS_VISIBLE", visible: true });
    } else {
      showControls();
    }
  }, [state.status, showControls]);

  useEffect(() => {
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, []);

  const controlsVisible = state.controlsVisible || !isPlaying || isMini;

  // --- Loop button ----------------------------------------------------------
  const cycleLoop = () => {
    const order: LoopMode[] = ["off", "one", "all"];
    const idx = order.indexOf(state.loop);
    const next = order[(idx + 1) % order.length];
    dispatch({ type: "SET_LOOP", mode: next });
  };

  const loopTitle =
    state.loop === "off" ? "Loop: off" : state.loop === "one" ? "Loop: one" : "Loop: all";

  const skipBy = (delta: number) => {
    const t = Math.min(Math.max(state.currentTime + delta, 0), state.duration || 0);
    dispatch({ type: "SEEK", time: t });
    commands.seek(t);
  };

  const stopPlayback = () => {
    commands.pause();
    commands.seek(0);
    dispatch({ type: "SEEK", time: 0 });
    dispatch({ type: "PAUSED" });
  };

  // Auto-advance when ended (loop "one" is handled by reducer replay)
  const endedHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== "ended") return;
    if (!autoAdvance) return;
    if (state.loop === "one") return;
    if (!hasNext) return;
    const key = `${effIndex}`;
    if (endedHandledRef.current === key) return;
    endedHandledRef.current = key;
    autoPlayRef.current = true;
    onIndexChange?.(effIndex + 1);
  }, [state.status, state.loop, hasNext, effIndex, onIndexChange]);

  // Player-wide wheel volume (scroll up = louder, scroll down = quieter)
  useEffect(() => {
    const isInsidePlaylistOrScrollable = (el: HTMLElement | null): boolean => {
      let cur: HTMLElement | null = el;
      while (cur) {
        if (cur.hasAttribute("data-wheel-ignore")) return true;
        const style = window.getComputedStyle(cur);
        const oy = style.overflowY;
        if (oy === "auto" || oy === "scroll") {
          // If the element can actually scroll, let it scroll
          if (cur.scrollHeight > cur.clientHeight + 2) return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement | null;
      if (isInsidePlaylistOrScrollable(t)) return;

      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      const next = Math.min(Math.max(state.volume + delta, 0), 1);
      if (next !== state.volume) {
        commands.setVolume(next);
        if (next > 0 && state.muted) commands.setMuted(false);
        setVolBadgeVisible(true);
        if (volBadgeTimer.current) window.clearTimeout(volBadgeTimer.current);
        volBadgeTimer.current = window.setTimeout(() => {
          setVolBadgeVisible(false);
        }, 1500);
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [state.volume, state.muted, commands]);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onTogglePlay: commands.togglePlay,
    onSkip: skipBy,
    onVolume: (d) => commands.setVolume(Math.min(Math.max(state.volume + d, 0), 1)),
    onToggleMute: () => commands.setMuted(!state.muted),
    onToggleFullscreen: toggleFullscreen,
    isVideo,
  });

  return (
    <div
      ref={containerRef}
      onMouseMove={showControls}
      onMouseLeave={() => {
        if (state.status === "playing") {
          dispatch({ type: "SET_CONTROLS_VISIBLE", visible: false });
        }
      }}
      className={`bg-player-surface overflow-hidden shadow-2xl border border-white/10 relative ${
        isMini
          ? "fixed bottom-4 right-4 w-80 z-50 rounded-xl"
          : isFullscreen
          ? "flex flex-col h-screen w-screen rounded-none"
          : "rounded-xl"
      }`}
    >
      {/* Title bar */}
      {!isMini && (
      <div className="px-4 py-2 bg-black/40 border-b border-white/10 flex items-center gap-2 shrink-0">
        <span
          className={`text-xs uppercase tracking-wider px-1.5 py-0.5 rounded ${
            state.kind === "audio"
              ? "bg-player-blue/20 text-player-blue"
              : "bg-player-accent/20 text-player-accent"
          }`}
        >
          {state.kind}
        </span>
        <span className="font-medium truncate">{state.title ?? "Untitled"}</span>
        {state.artist && (
          <span className="text-sm text-white/60 truncate">— {state.artist}</span>
        )}
      </div>
      )}

      {/* Volume wheel feedback badge (top-right) */}
      {volBadgeVisible && (
        <div className="absolute top-3 right-3 z-30 px-3 py-1.5 rounded-lg bg-black/75 backdrop-blur-sm border border-white/15 text-white text-sm font-semibold tabular-nums shadow-lg pointer-events-none">
          🔊 {Math.round((state.muted ? 0 : state.volume) * 100)}%
        </div>
      )}

      {/* Surface */}
      <div
        className={`relative bg-black flex items-center justify-center ${
          isMini ? "aspect-video" : isFullscreen ? "flex-1" : "aspect-video"
        }`}
        onClick={() => {
          if (state.status === "paused" || state.status === "ended") {
            commands.togglePlay();
          }
        }}
      >
        {isVideo ? (
          <video
            ref={mediaRef}
            className="w-full h-full"
            playsInline
            poster={state.poster}
          />
        ) : (
          <>
            <audio ref={mediaRef} className="hidden" preload="metadata" />
            <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
              {state.poster ? (
                <img
                  src={state.poster}
                  alt={state.title ?? "Album art"}
                  className="w-40 h-40 object-cover rounded-xl shadow-lg"
                />
              ) : (
                <div
                  className="relative w-40 h-40 rounded-xl shadow-lg overflow-hidden flex items-center justify-center"
                  style={{
                    background:
                      "linear-gradient(135deg, #38bdf8 0%, #6366f1 55%, #facc15 100%)",
                  }}
                >
                  <span className="text-6xl font-black text-black/70 select-none">
                    {(state.title ?? "♪").trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="absolute bottom-1.5 right-2 text-xs text-black/60 font-semibold tracking-wider">
                    MP3
                  </span>
                </div>
              )}
              <div className="max-w-[80%]">
                <div className="font-semibold text-lg truncate">
                  {state.title ?? "Untitled"}
                </div>
                {state.artist && (
                  <div className="text-sm text-white/60 truncate">{state.artist}</div>
                )}
              </div>
            </div>
          </>
        )}

        {state.status === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-10 h-10 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}

        {(state.status === "paused" || state.status === "ended" || state.status === "ready") && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              commands.togglePlay();
            }}
            className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors"
            aria-label="Play"
          >
            <div className="w-16 h-16 rounded-full bg-player-accent hover:bg-player-accentHover text-black flex items-center justify-center shadow-lg">
              <PlayIcon width={30} height={30} />
            </div>
          </button>
        )}

        {state.status === "error" && (
          <div className="absolute inset-x-4 bottom-4 bg-red-600/90 text-white text-sm px-4 py-2 rounded">
            {state.error ?? "Playback error"}
          </div>
        )}
      </div>

      {/* Controls */}
      <div
        className={`absolute left-0 right-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-4 pt-10 pb-3 transition-opacity duration-300 ${
          controlsVisible ? "opacity-100" : "opacity-0 pointer-events-none"
        } ${isFullscreen ? "" : "rounded-b-xl"}`}
      >
        {!isMini && (
          <ProgressBar
            currentTime={state.currentTime}
            duration={state.duration}
            buffered={state.buffered}
            onSeek={(t) => {
              dispatch({ type: "SEEK", time: t });
              commands.seek(t);
            }}
            onSeekStart={() => dispatch({ type: "SEEK_START" })}
            onSeekEnd={() => dispatch({ type: "SEEK_END" })}
          />
        )}

        <div className="flex items-center gap-1 mt-1">
          <button
            onClick={goPrev}
            className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30"
            title="Previous"
            disabled={!hasPrev}
          >
            <PrevIcon />
          </button>

          <button
            onClick={() => skipBy(-10)}
            className="p-1.5 rounded hover:bg-white/10"
            title="Back 10s"
            disabled={!state.src}
          >
            <SkipBackIcon />
          </button>

          <button
            onClick={commands.togglePlay}
            disabled={!state.src || state.status === "loading"}
            className="p-2.5 rounded-full bg-player-accent hover:bg-player-accentHover text-black shadow-lg shadow-yellow-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
            title={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? <PauseIcon width={22} height={22} /> : <PlayIcon width={22} height={22} />}
          </button>

          <button
            onClick={() => skipBy(10)}
            className="p-1.5 rounded hover:bg-white/10"
            title="Forward 10s"
            disabled={!state.src}
          >
            <SkipForwardIcon />
          </button>

          <button
            onClick={goNext}
            className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30"
            title="Next"
            disabled={!hasNext}
          >
            <NextIcon />
          </button>

          <div className="flex items-center gap-1.5 ml-2 shrink-0">
            <button
              onClick={() => commands.setMuted(!state.muted)}
              className="p-1.5 rounded hover:bg-white/10 shrink-0"
              title={state.muted ? "Unmute" : "Mute"}
            >
              {state.muted || state.volume === 0 ? <MuteIcon /> : <VolumeIcon />}
            </button>
            {!isMini && (
              <>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={state.muted ? 0 : state.volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (state.muted && v > 0) commands.setMuted(false);
                    commands.setVolume(v);
                  }}
                  className="w-20 accent-player-accent shrink-0"
                  aria-label="Volume"
                />
                <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-xs text-white/80 tabular-nums min-w-[2.5rem] text-right shrink-0">
                  {Math.round((state.muted ? 0 : state.volume) * 100)}%
                </span>
              </>
            )}
          </div>

          {isMini && (
            <button
              onClick={toggleMini}
              className="ml-auto p-1.5 rounded bg-white/10 hover:bg-white/20"
              title="Exit mini player"
            >
              <ExitFullscreenIcon />
            </button>
          )}

          {!isMini && (<span className="ml-2 text-xs text-white/70 tabular-nums hidden lg:inline">
            {Math.floor(state.currentTime / 60)}:
            {Math.floor(state.currentTime % 60)
              .toString()
              .padStart(2, "0")}{" "}
            /{" "}
            {Math.floor(state.duration / 60)}:
            {Math.floor(state.duration % 60)
              .toString()
              .padStart(2, "0")}
          </span>)}

          {!isMini && (
          <div className="ml-auto flex items-center gap-1 relative">
            <button
              onClick={() => setSpeedOpen((v) => !v)}
              className="px-2 py-1 rounded hover:bg-white/10 text-xs tabular-nums"
              title="Playback speed"
            >
              {state.playbackRate}x
            </button>
            {speedOpen && (
              <div
                className="absolute bottom-full right-0 mb-1 bg-black/95 border border-white/15 rounded shadow-lg py-1 min-w-[80px]"
                onMouseLeave={() => setSpeedOpen(false)}
              >
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      commands.setRate(s);
                      setSpeedOpen(false);
                    }}
                    className={`block w-full text-left px-3 py-1 text-xs hover:bg-white/10 ${
                      state.playbackRate === s ? "text-player-accent" : ""
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={cycleLoop}
              className={`p-2 rounded hover:bg-white/10 ${
                state.loop !== "off" ? "text-player-accent" : ""
              }`}
              title={loopTitle}
            >
              {state.loop === "one" ? <LoopOneIcon /> : <LoopIcon />}
            </button>

            {!isMini && (
              <div className="relative">
                <button
                  onClick={() => setMoreOpen((v) => !v)}
                  className="p-1.5 rounded hover:bg-white/10 text-white/70"
                  title="More options"
                >
                  ⋯
                </button>
                {moreOpen && (
                  <div
                    className="absolute bottom-full right-0 mb-1 bg-black/95 border border-white/15 rounded shadow-lg py-1 min-w-[140px]"
                    onMouseLeave={() => setMoreOpen(false)}
                  >
                    <button
                      onClick={toggleAutoAdvance}
                      className="block w-full text-left px-3 py-1 text-xs hover:bg-white/10 flex items-center gap-2"
                    >
                      <span className="w-3 inline-block">{autoAdvance ? "✔" : ""}</span>
                      Auto-advance
                    </button>
                    <div className="border-t border-white/10 my-1" />
                    <button
                      onClick={() => {
                        stopPlayback();
                        setMoreOpen(false);
                      }}
                      disabled={!state.src}
                      className="block w-full text-left px-3 py-1 text-xs hover:bg-white/10 disabled:opacity-30"
                    >
                      ⏹ Stop
                    </button>
                  </div>
                )}
              </div>
            )}

            {isVideo && (
              <button
                onClick={toggleMini}
                className={`p-1.5 rounded hover:bg-white/10 ${isMini ? "text-player-accent" : ""}`}
                title={isMini ? "Exit mini player" : "Mini player"}
              >
                <MiniPlayerIcon />
              </button>
            )}

            {isVideo && "pictureInPictureEnabled" in document && document.pictureInPictureEnabled && (
              <button
                onClick={togglePiP}
                className={`p-1.5 rounded hover:bg-white/10 ${isPiP ? "text-player-accent" : ""}`}
                title={isPiP ? "Exit Picture-in-Picture" : "Picture-in-Picture"}
              >
                <PiPIcon />
              </button>
            )}

            {isVideo && (
              <button
                onClick={toggleFullscreen}
                className="p-1.5 rounded hover:bg-white/10"
                title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
              </button>
            )}
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
