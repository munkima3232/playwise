// ---------------------------------------------------------------------------
// Media Player — shared type definitions
// Pure types only. No runtime code, no React, no DOM references.
// ---------------------------------------------------------------------------

/** What kind of media we are playing. Determines which surface renders. */
export type MediaKind = "video" | "audio";

/** The player lifecycle state machine. */
export type PlayerStatus =
  | "idle" // nothing loaded yet
  | "loading" // src set, waiting for metadata
  | "ready" // metadata loaded, can play
  | "playing"
  | "paused"
  | "ended"
  | "error";

/** Loop behaviour when a track ends. */
export type LoopMode = "off" | "one" | "all";

/** One entry in the playlist. */
export interface PlaylistItem {
  id: string;
  kind: MediaKind;
  src: string;
  title?: string;
  artist?: string; // audio only
  poster?: string; // video poster / audio album art
}

/** The complete player state. Owned by the reducer. */
export interface PlayerState {
  // --- source ---
  kind: MediaKind;
  src: string;
  title?: string;
  artist?: string;
  poster?: string;

  // --- playback ---
  status: PlayerStatus;
  currentTime: number; // seconds
  duration: number; // seconds (0 until metadata loads)
  buffered: number; // furthest buffered time, seconds
  volume: number; // 0..1
  muted: boolean;
  playbackRate: number; // 0.5..2
  loop: LoopMode;

  // --- ui ---
  controlsVisible: boolean;
  isSeeking: boolean; // true while dragging the scrubber
  error?: string;

  // --- playlist ---
  playlist: PlaylistItem[];
  currentIndex: number;
}

/** Every action the reducer understands. */
export type PlayerAction =
  // source / playlist
  | { type: "LOAD"; item: PlaylistItem; playlist?: PlaylistItem[]; index?: number }
  | { type: "SET_PLAYLIST"; playlist: PlaylistItem[]; index?: number }
  | { type: "NEXT" }
  | { type: "PREV" }
  | { type: "RETRY" }
  // media element events -> state
  | { type: "METADATA_LOADED"; duration: number }
  | { type: "CAN_PLAY" }
  | { type: "TIME_UPDATE"; currentTime: number; buffered: number }
  | { type: "PLAYING" }
  | { type: "PAUSED" }
  | { type: "ENDED" }
  | { type: "ERROR"; message: string }
  // user intents
  | { type: "SEEK"; time: number }
  | { type: "SEEK_START" }
  | { type: "SEEK_END" }
  | { type: "SET_VOLUME"; volume: number }
  | { type: "TOGGLE_MUTE" }
  | { type: "SET_MUTED"; muted: boolean }
  | { type: "SET_RATE"; rate: number }
  | { type: "SET_LOOP"; mode: LoopMode }
  // ui
  | { type: "SET_CONTROLS_VISIBLE"; visible: boolean };

/** Convenience: the initial state before anything is loaded. */
export const INITIAL_STATE: PlayerState = {
  kind: "video",
  src: "",
  title: undefined,
  artist: undefined,
  poster: undefined,

  status: "idle",
  currentTime: 0,
  duration: 0,
  buffered: 0,
  volume: 1,
  muted: false,
  playbackRate: 1,
  loop: "off",

  controlsVisible: true,
  isSeeking: false,
  error: undefined,

  playlist: [],
  currentIndex: -1,
};

// Exposed by Electron preload (undefined in normal browser)
declare global {
  interface Window {
    playwise?: {
      remuxToMp4: (inputPath: string) => Promise<string>;
      getPathForFile: (file: File) => string;
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      onOpenFile: (cb: (path: string) => void) => (() => void) | void;
      renameFile: (
        oldPath: string,
        newFileName: string
      ) => Promise<{ ok: boolean; newPath?: string; error?: string }>;
      deleteFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
    };
  }
}


declare global {
  const __APP_VERSION__: string;
}
