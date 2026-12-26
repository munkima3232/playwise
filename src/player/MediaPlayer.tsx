// ---------------------------------------------------------------------------
// MediaPlayer — Step 5: minimal working player
// Video (<video>) or audio (<audio>) depending on state.kind.
// Full rewrite into sub-components happens in later steps.
// ---------------------------------------------------------------------------

import { useEffect, useReducer, useRef } from "react";
import { getSavedTime, saveTime, setLastPlayed } from "./progressStore";
import { INITIAL_STATE, PlaylistItem } from "./types";
import { playerReducer } from "./playerReducer";
import { useMediaElement } from "./useMediaElement";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface MediaPlayerProps {
  /** Initial item to load. */
  item?: PlaylistItem;
}

export default function MediaPlayer({ item }: MediaPlayerProps) {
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

  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const commands = useMediaElement(mediaRef as unknown as React.RefObject<HTMLMediaElement>, state, dispatch);

  // --- Resume memory: restore saved time once metadata is loaded ---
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

  // --- Save current time periodically while playing & on pause ---
  useEffect(() => {
    if (state.status !== "playing") return;
    const id = state.playlist[state.currentIndex]?.id ?? state.src;
    if (!id) return;
    const iv = window.setInterval(() => {
      saveTime(id, state.currentTime);
    }, 3000);
    return () => {
      window.clearInterval(iv);
      saveTime(id, state.currentTime);
    };
  }, [state.status, state.playlist, state.currentIndex, state.src, state.currentTime]);


  const isVideo = state.kind === "video";
  const isPlaying = state.status === "playing";

  return (
    <div className="bg-player-surface rounded-xl overflow-hidden shadow-2xl border border-white/10">
      {/* Title bar (visible for both video and audio) */}
      <div className="px-4 py-2 bg-black/40 border-b border-white/10 flex items-center gap-2">
        <span className="text-xs uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-white/70">
          {state.kind}
        </span>
        <span className="font-medium truncate">
          {state.title ?? "Untitled"}
        </span>
        {state.artist && (
          <span className="text-sm text-white/60 truncate">— {state.artist}</span>
        )}
      </div>

      {/* Surface: video or audio */}
      <div className="relative bg-black aspect-video flex items-center justify-center">
        {isVideo ? (
          <video
            ref={mediaRef}
            className="w-full h-full"
            playsInline
            poster={state.poster}
          />
        ) : (
          <>
            <audio
              ref={mediaRef}
              className="hidden"
              preload="metadata"
            />
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              {state.poster ? (
                <img
                  src={state.poster}
                  alt={state.title ?? "Album art"}
                  className="w-40 h-40 object-cover rounded-lg shadow-lg"
                />
              ) : (
                <div className="w-40 h-40 rounded-lg bg-white/5 flex items-center justify-center text-4xl">
                  ♪
                </div>
              )}
              <div>
                <div className="font-semibold text-lg">{state.title ?? "Untitled"}</div>
                {state.artist && (
                  <div className="text-sm text-white/60">{state.artist}</div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Error banner */}
        {state.status === "error" && (
          <div className="absolute inset-x-4 bottom-4 bg-red-600/90 text-white text-sm px-4 py-2 rounded">
            {state.error ?? "Playback error"}
          </div>
        )}
      </div>

      {/* Minimal controls */}
      <div className="p-4 space-y-3">
        {/* Progress */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/60 w-12 text-right tabular-nums">
            {formatTime(state.currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={state.duration || 0}
            step={0.1}
            value={state.currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              dispatch({ type: "SEEK", time: t });
              commands.seek(t);
            }}
            className="flex-1 accent-player-accent"
          />
          <span className="text-xs text-white/60 w-12 tabular-nums">
            {formatTime(state.duration)}
          </span>
        </div>

        {/* Buttons + volume */}
        <div className="flex items-center gap-3">
          <button
            onClick={commands.togglePlay}
            disabled={!state.src || state.status === "loading"}
            className="px-4 py-2 rounded bg-player-accent hover:bg-player-accentHover disabled:opacity-40 disabled:cursor-not-allowed font-medium"
          >
            {isPlaying ? "Pause" : "Play"}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => commands.setMuted(!state.muted)}
              className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-sm"
              title={state.muted ? "Unmute" : "Mute"}
            >
              {state.muted || state.volume === 0 ? "🔇" : "🔊"}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={state.muted ? 0 : state.volume}
              onChange={(e) => commands.setVolume(Number(e.target.value))}
              className="w-24 accent-player-accent"
              aria-label="Volume"
            />
          </div>
        </div>

        {/* Debug status line — remove in Step 9 */}
        <div className="text-[11px] text-white/40 font-mono">
          status={state.status} · time={state.currentTime.toFixed(1)} · dur=
          {state.duration.toFixed(1)} · vol={state.volume.toFixed(2)}
          {state.muted ? " (muted)" : ""}
        </div>
      </div>
    </div>
  );
}
