// ---------------------------------------------------------------------------
// Media Player — state machine reducer
// Pure function: (state, action) => nextState
// No DOM access, no side effects. All media element wiring happens elsewhere.
// ---------------------------------------------------------------------------

import {
  PlayerState,
  PlayerAction,
  PlaylistItem,
  INITIAL_STATE,
} from "./types";

/** Build a fresh state seeded from a playlist item, keeping user settings. */
function stateForItem(
  prev: PlayerState,
  item: PlaylistItem,
  playlist: PlaylistItem[],
  index: number
): PlayerState {
  return {
    ...prev,
    kind: item.kind,
    src: item.src,
    title: item.title,
    artist: item.artist,
    poster: item.poster,

    status: "loading",
    currentTime: 0,
    duration: 0,
    buffered: 0,
    isSeeking: false,
    error: undefined,

    playlist,
    currentIndex: index,
  };
}

export function playerReducer(
  state: PlayerState,
  action: PlayerAction
): PlayerState {
  switch (action.type) {
    // ----- source / playlist ------------------------------------------------
    case "LOAD": {
      const playlist = action.playlist ?? state.playlist;
      const index =
        action.index ??
        (playlist.length > 0 ? playlist.findIndex((p) => p.id === action.item.id) : -1);
      return stateForItem(state, action.item, playlist, index);
    }

    case "SET_PLAYLIST": {
      const playlist = action.playlist;
      if (playlist.length === 0) {
        return { ...state, playlist: [], currentIndex: -1 };
      }
      const index = action.index ?? 0;
      const item = playlist[Math.min(Math.max(index, 0), playlist.length - 1)];
      return stateForItem(state, item, playlist, index);
    }

    case "NEXT": {
      if (state.playlist.length === 0) return state;
      const nextIndex =
        state.currentIndex < state.playlist.length - 1
          ? state.currentIndex + 1
          : 0; // wrap around
      return stateForItem(
        state,
        state.playlist[nextIndex],
        state.playlist,
        nextIndex
      );
    }

    case "PREV": {
      if (state.playlist.length === 0) return state;
      const prevIndex =
        state.currentIndex > 0
          ? state.currentIndex - 1
          : state.playlist.length - 1; // wrap around
      return stateForItem(
        state,
        state.playlist[prevIndex],
        state.playlist,
        prevIndex
      );
    }

    case "RETRY": {
      if (!state.src) return state;
      return {
        ...state,
        status: "loading",
        error: undefined,
        currentTime: 0,
        buffered: 0,
      };
    }

    // ----- media element events -> state ------------------------------------
    case "METADATA_LOADED":
      return {
        ...state,
        duration: Number.isFinite(action.duration) ? action.duration : 0,
      };

    case "CAN_PLAY":
      return {
        ...state,
        status: state.status === "playing" ? "playing" : "ready",
      };

    case "TIME_UPDATE":
      return {
        ...state,
        currentTime: action.currentTime,
        buffered: Math.max(state.buffered, action.buffered),
      };

    case "PLAYING":
      return { ...state, status: "playing", error: undefined };

    case "PAUSED":
      return state.status === "ended"
        ? state
        : { ...state, status: "paused" };

    case "ENDED": {
      if (state.loop === "one") {
        return {
          ...state,
          status: "playing",
          currentTime: 0,
        };
      }
      if (state.loop === "all" && state.playlist.length > 0) {
        const nextIndex = (state.currentIndex + 1) % state.playlist.length;
        return stateForItem(
          state,
          state.playlist[nextIndex],
          state.playlist,
          nextIndex
        );
      }
      return { ...state, status: "ended", currentTime: state.duration };
    }

    case "ERROR":
      return { ...state, status: "error", error: action.message };

    // ----- user intents -----------------------------------------------------
    case "SEEK":
      return {
        ...state,
        currentTime: Math.min(Math.max(action.time, 0), state.duration || 0),
      };

    case "SEEK_START":
      return { ...state, isSeeking: true };

    case "SEEK_END":
      return { ...state, isSeeking: false };

    case "SET_VOLUME":
      return {
        ...state,
        volume: Math.min(Math.max(action.volume, 0), 1),
        muted: action.volume === 0 ? true : state.muted,
      };

    case "TOGGLE_MUTE":
      return { ...state, muted: !state.muted };

    case "SET_MUTED":
      return { ...state, muted: action.muted };

    case "SET_RATE":
      return {
        ...state,
        playbackRate: Math.min(Math.max(action.rate, 0.25), 2),
      };

    case "SET_LOOP":
      return { ...state, loop: action.mode };

    // ----- ui ---------------------------------------------------------------
    case "SET_CONTROLS_VISIBLE":
      return { ...state, controlsVisible: action.visible };

    default:
      return state;
  }
}

/** Handy for tests / reset. */
export { INITIAL_STATE };
