// ---------------------------------------------------------------------------
// Global keyboard shortcuts for the media player
// Space: play/pause, ←/→: seek 5s, ↑/↓: volume, M: mute, F: fullscreen
// ---------------------------------------------------------------------------

import { useEffect } from "react";

interface Options {
  onTogglePlay: () => void;
  onSkip: (delta: number) => void;
  onVolume: (delta: number) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  enabled?: boolean;
  isVideo?: boolean;
}

export function useKeyboardShortcuts({
  onTogglePlay,
  onSkip,
  onVolume,
  onToggleMute,
  onToggleFullscreen,
  enabled = true,
  isVideo = false,
}: Options) {
  useEffect(() => {
    if (!enabled) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Don't hijack typing in inputs / textareas / contenteditable
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      switch (e.key) {
        case " ":
        case "k":
        case "K":
          e.preventDefault();
          onTogglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          onSkip(-5);
          break;
        case "ArrowRight":
          e.preventDefault();
          onSkip(5);
          break;
        case "ArrowUp":
          e.preventDefault();
          onVolume(0.05);
          break;
        case "ArrowDown":
          e.preventDefault();
          onVolume(-0.05);
          break;
        case "m":
        case "M":
          e.preventDefault();
          onToggleMute();
          break;
        case "f":
        case "F":
          if (isVideo) {
            e.preventDefault();
            onToggleFullscreen();
          }
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled, isVideo, onTogglePlay, onSkip, onVolume, onToggleMute, onToggleFullscreen]);
}
