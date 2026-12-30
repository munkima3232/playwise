// ---------------------------------------------------------------------------
// Custom frameless titlebar for Electron.
// Renders nothing in normal browsers.
// ---------------------------------------------------------------------------

export default function TitleBar() {
  const isElectron = typeof window !== "undefined" && !!window.playwise;
  if (!isElectron) return null;

  return (
    <div
      className="app-drag h-9 w-full bg-[#101014] border-b border-white/5 flex items-center justify-between select-none shrink-0"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-2 px-3 text-xs text-white/60">
        <span className="w-4 h-4 rounded bg-player-accent text-black flex items-center justify-center text-[9px] font-bold">
          ▶
        </span>
        <span className="font-medium text-white/80">PlayWise</span>
        <span className="text-white/30">{__APP_VERSION__}</span>
      </div>

      <div className="app-no-drag flex items-center">
        <button
          onClick={() => window.playwise?.minimize()}
          className="w-10 h-9 flex items-center justify-center text-white/60 hover:bg-white/10 hover:text-white"
          title="Minimize"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <rect x="1" y="6" width="10" height="1.2" fill="currentColor" />
          </svg>
        </button>
        <button
          onClick={() => window.playwise?.maximize()}
          className="w-10 h-9 flex items-center justify-center text-white/60 hover:bg-white/10 hover:text-white"
          title="Maximize / Restore"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>
        <button
          onClick={() => window.playwise?.close()}
          className="w-10 h-9 flex items-center justify-center text-white/60 hover:bg-red-600 hover:text-white"
          title="Close"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <line x1="2" y1="2" x2="10" y2="10" stroke="currentColor" strokeWidth="1.4" />
            <line x1="10" y1="2" x2="2" y2="10" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>
      </div>
    </div>
  );
}
