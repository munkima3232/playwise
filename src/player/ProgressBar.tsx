// ---------------------------------------------------------------------------
// ProgressBar — custom timeline with buffered track, scrubber, hover preview
// ---------------------------------------------------------------------------

import { useRef, useState } from "react";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface ProgressBarProps {
  currentTime: number;
  duration: number;
  buffered: number;
  onSeek: (time: number) => void;
  onSeekStart?: () => void;
  onSeekEnd?: () => void;
}

export default function ProgressBar({
  currentTime,
  duration,
  buffered,
  onSeek,
  onSeekStart,
  onSeekEnd,
}: ProgressBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragTime, setDragTime] = useState<number | null>(null);

  const safeDuration = duration > 0 ? duration : 0;

  const timeFromEvent = (clientX: number): number => {
    const el = barRef.current;
    if (!el || safeDuration === 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    return ratio * safeDuration;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (safeDuration === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = timeFromEvent(e.clientX);
    setDragging(true);
    setDragTime(t);
    onSeekStart?.();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (safeDuration === 0) return;
    const t = timeFromEvent(e.clientX);
    setHoverTime(t);
    if (dragging) setDragTime(t);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const t = timeFromEvent(e.clientX);
    setDragging(false);
    setDragTime(null);
    onSeek(t);
    onSeekEnd?.();
  };

  const handlePointerLeave = () => {
    setHoverTime(null);
  };

  const displayTime = dragging && dragTime !== null ? dragTime : currentTime;
  const playedPct = safeDuration ? (displayTime / safeDuration) * 100 : 0;
  const bufferedPct = safeDuration
    ? Math.min((buffered / safeDuration) * 100, 100)
    : 0;

  return (
    <div className="flex items-center gap-3 select-none">
      <span className="text-xs text-white/60 w-12 text-right tabular-nums">
        {formatTime(displayTime)}
      </span>

      <div
        ref={barRef}
        className="relative flex-1 h-5 flex items-center cursor-pointer group"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={safeDuration}
        aria-valuenow={displayTime}
      >
        {/* Track background */}
        <div className="absolute inset-x-0 h-1 rounded-full bg-white/15 group-hover:h-1.5 transition-all" />

        {/* Buffered track */}
        <div
          className="absolute left-0 h-1 rounded-full bg-white/30 group-hover:h-1.5 transition-all"
          style={{ width: `${bufferedPct}%` }}
        />

        {/* Played track */}
        <div
          className="absolute left-0 h-1 rounded-full bg-player-accent group-hover:h-1.5 transition-all"
          style={{ width: `${playedPct}%` }}
        />

        {/* Scrubber thumb */}
        <div
          className="absolute -translate-x-1/2 rounded-full bg-player-accent shadow shadow-yellow-500/40 ring-1 ring-black/30"
          style={{
            left: `${playedPct}%`,
            width: dragging ? 14 : 12,
            height: dragging ? 14 : 12,
            transition: dragging ? "none" : "all 120ms",
          }}
        />

        {/* Hover preview tooltip */}
        {hoverTime !== null && safeDuration > 0 && (
          <div
            className="absolute -top-8 -translate-x-1/2 px-2 py-0.5 rounded bg-black/90 border border-white/15 text-[11px] tabular-nums pointer-events-none"
            style={{
              left: `${safeDuration ? (hoverTime / safeDuration) * 100 : 0}%`,
            }}
          >
            {formatTime(hoverTime)}
          </div>
        )}
      </div>

      <span className="text-xs text-white/60 w-12 tabular-nums">
        {formatTime(safeDuration)}
      </span>
    </div>
  );
}
