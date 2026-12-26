// ---------------------------------------------------------------------------
// Media Player — DOM bridge hook
// Owns all side effects against the <video>/<audio> element.
// The reducer never touches the DOM; components never touch the DOM either.
// ---------------------------------------------------------------------------

import { useEffect, useRef, type RefObject } from "react";
import type { PlayerState, PlayerAction } from "./types";

export interface MediaCommands {
  play(): void;
  pause(): void;
  togglePlay(): void;
  seek(time: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setRate(rate: number): void;
  reload(): void;
}

export function useMediaElement(
  mediaRef: RefObject<HTMLMediaElement>,
  state: PlayerState,
  dispatch: React.Dispatch<PlayerAction>
): MediaCommands {
  // Keep latest state in a ref so event handlers don't need to re-bind.
  const stateRef = useRef(state);
  stateRef.current = state;

  // --- 1. Bind DOM events -> dispatch -------------------------------------
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;

    const onLoadedMetadata = () => {
      dispatch({ type: "METADATA_LOADED", duration: el.duration });
    };
    const onCanPlay = () => dispatch({ type: "CAN_PLAY" });
    const onTimeUpdate = () => {
      // buffered: furthest buffered end time
      let bufferedEnd = 0;
      for (let i = 0; i < el.buffered.length; i++) {
        bufferedEnd = Math.max(bufferedEnd, el.buffered.end(i));
      }
      dispatch({
        type: "TIME_UPDATE",
        currentTime: el.currentTime,
        buffered: bufferedEnd,
      });
    };
    const onProgress = () => {
      let bufferedEnd = 0;
      for (let i = 0; i < el.buffered.length; i++) {
        bufferedEnd = Math.max(bufferedEnd, el.buffered.end(i));
      }
      dispatch({
        type: "TIME_UPDATE",
        currentTime: el.currentTime,
        buffered: bufferedEnd,
      });
    };
    const onPlaying = () => dispatch({ type: "PLAYING" });
    const onPause = () => dispatch({ type: "PAUSED" });
    const onEnded = () => dispatch({ type: "ENDED" });
    const onError = () => {
      const err = el.error;
      const msg =
        err?.message ||
        (err
          ? `Media error code ${err.code}`
          : "Unknown media error");
      dispatch({ type: "ERROR", message: msg });
    };
    const onVolumeChange = () => {
      // Only sync DOM -> state when NOT driven by our own setVolume call.
      // We read muted; volume is already in state from setVolume.
      const st = stateRef.current;
      if (el.muted !== st.muted) {
        dispatch({ type: "SET_MUTED", muted: el.muted });
      }
    };

    el.addEventListener("loadedmetadata", onLoadedMetadata);
    el.addEventListener("canplay", onCanPlay);
    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("progress", onProgress);
    el.addEventListener("playing", onPlaying);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    el.addEventListener("volumechange", onVolumeChange);

    return () => {
      el.removeEventListener("loadedmetadata", onLoadedMetadata);
      el.removeEventListener("canplay", onCanPlay);
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("progress", onProgress);
      el.removeEventListener("playing", onPlaying);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
      el.removeEventListener("volumechange", onVolumeChange);
    };
  }, [mediaRef, dispatch]);

  // --- 2. Sync state -> DOM (volume, muted, rate) -------------------------
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.volume !== state.volume) el.volume = state.volume;
    if (el.muted !== state.muted) el.muted = state.muted;
    if (el.playbackRate !== state.playbackRate) el.playbackRate = state.playbackRate;
  }, [mediaRef, state.volume, state.muted, state.playbackRate]);

  // --- 3. Sync src when it changes ----------------------------------------
  useEffect(() => {
    const el = mediaRef.current;
    if (!el || !state.src) return;
    // Compare resolved URLs so we don't reload on every state tick.
    if (el.src !== state.src && el.currentSrc !== state.src) {
      el.src = state.src;
      el.load();
    }
  }, [mediaRef, state.src]);

  // --- 4. Sync seek when state.isSeeking flips false ----------------------
  // (Components dispatch SEEK directly; this effect is a safety net if the
  // reducer moved currentTime outside of normal playback.)
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (state.isSeeking) return;
    const diff = Math.abs(el.currentTime - state.currentTime);
    if (diff > 0.25) {
      el.currentTime = state.currentTime;
    }
  }, [mediaRef, state.currentTime, state.isSeeking]);

  // --- 5. Expose imperative commands --------------------------------------
  const commandsRef = useRef<MediaCommands>({
    play: () => {},
    pause: () => {},
    togglePlay: () => {},
    seek: () => {},
    setVolume: () => {},
    setMuted: () => {},
    setRate: () => {},
    reload: () => {},
  });

  commandsRef.current = {
    play() {
      const el = mediaRef.current;
      if (!el) return;
      void el.play().catch((err: unknown) => {
        // Autoplay policies or decode errors surface here.
        const message =
          err instanceof Error ? err.message : "Playback was blocked or failed";
        dispatch({ type: "ERROR", message });
      });
    },
    pause() {
      mediaRef.current?.pause();
    },
    togglePlay() {
      const el = mediaRef.current;
      if (!el) return;
      if (el.paused) {
        void el.play().catch((err: unknown) => {
          const message =
            err instanceof Error ? err.message : "Playback was blocked or failed";
          dispatch({ type: "ERROR", message });
        });
      } else {
        el.pause();
      }
    },
    seek(time: number) {
      const el = mediaRef.current;
      if (!el) return;
      el.currentTime = time;
      dispatch({ type: "SEEK", time });
    },
    setVolume(volume: number) {
      const el = mediaRef.current;
      if (el) el.volume = volume;
      dispatch({ type: "SET_VOLUME", volume });
    },
    setMuted(muted: boolean) {
      const el = mediaRef.current;
      if (el) el.muted = muted;
      dispatch({ type: "SET_MUTED", muted });
    },
    setRate(rate: number) {
      const el = mediaRef.current;
      if (el) el.playbackRate = rate;
      dispatch({ type: "SET_RATE", rate });
    },
    reload() {
      const el = mediaRef.current;
      if (!el) return;
      el.load();
      dispatch({ type: "RETRY" });
    },
  };

  return commandsRef.current;
}
