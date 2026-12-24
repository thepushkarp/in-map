"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./AmbientMusic.module.css";

const VENU_TRACK = {
  title: "Bass Bansuri (Veṇu)",
  artist: "Prithoo",
  src: "/audio/bansuri-venu.mp3",
} as const;

const MUTED_STORAGE_KEY = "in-map:music-muted";
const AMBIENT_VOLUME = 0.22;
const DUCK_MULTIPLIER = 0.72;

function readMutedPref(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function saveMutedPref(muted: boolean): void {
  try {
    if (muted) window.localStorage.setItem(MUTED_STORAGE_KEY, "1");
    else window.localStorage.removeItem(MUTED_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

type Props = {
  /** Start ambient music only once the opening clouds have cleared. */
  ready?: boolean;
  /** Gently ducks ambient volume while reading a monument showcase. */
  ducked?: boolean;
  /** Notifies parent whenever ambient music playback starts or pauses. */
  onPlayingChange?: (playing: boolean) => void;
};

export default function AmbientMusic({
  ready = true,
  ducked = false,
  onPlayingChange,
}: Props) {
  const [playing, setPlaying] = useState(false);
  const [mutedByUser, setMutedByUser] = useState(() => readMutedPref());

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const playingRef = useRef(false);
  const mutedByUserRef = useRef(mutedByUser);
  const duckedRef = useRef(ducked);
  const wasHiddenPlayingRef = useRef(false);
  const playAttemptRef = useRef(0);

  useEffect(() => {
    playingRef.current = playing;
    onPlayingChange?.(playing);
  }, [onPlayingChange, playing]);

  useEffect(() => {
    mutedByUserRef.current = mutedByUser;
  }, [mutedByUser]);

  useEffect(() => {
    duckedRef.current = ducked;
  }, [ducked]);

  const targetGain = useCallback(
    (isDucked: boolean = duckedRef.current) =>
      AMBIENT_VOLUME * (isDucked ? DUCK_MULTIPLIER : 1),
    [],
  );

  const ensureAudioGraph = useCallback(() => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio(VENU_TRACK.src);
      audio.preload = "none";
      audio.loop = true;
      audio.crossOrigin = "anonymous";
      audioRef.current = audio;
    }

    if ((!audioCtxRef.current || audioCtxRef.current.state === "closed") && typeof window !== "undefined") {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        try {
          const ctx = new Ctx();
          const source = ctx.createMediaElementSource(audio);
          const gain = ctx.createGain();
          gain.gain.value = 0;
          source.connect(gain);
          gain.connect(ctx.destination);
          audioCtxRef.current = ctx;
          gainNodeRef.current = gain;
        } catch {
          // Fall back to plain HTMLAudioElement volume if Web Audio graph cannot attach.
        }
      }
    }
    return audio;
  }, []);

  const rampGainTo = useCallback((value: number, seconds: number) => {
    const ctx = audioCtxRef.current;
    const gain = gainNodeRef.current;
    if (ctx && gain) {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(value, now + seconds);
    } else if (audioRef.current) {
      audioRef.current.volume = value;
    }
  }, []);

  const startPlayback = useCallback(async (options?: { boundedResume?: boolean }): Promise<boolean> => {
    const attempt = ++playAttemptRef.current;
    const audio = ensureAudioGraph();
    const ctx = audioCtxRef.current;

    try {
      if (ctx && ctx.state === "suspended") {
        if (options?.boundedResume) {
          let timeout: number | undefined;
          try {
            await Promise.race([
              ctx.resume(),
              new Promise<void>((resolve) => {
                timeout = window.setTimeout(resolve, 250);
              }),
            ]);
          } finally {
            window.clearTimeout(timeout);
          }
        } else {
          await ctx.resume();
        }
      }
      if (ctx && ctx.state !== "running") return false;
      if (attempt !== playAttemptRef.current) return false;
      if (gainNodeRef.current && ctx) {
        gainNodeRef.current.gain.setValueAtTime(0.001, ctx.currentTime);
      } else {
        audio.volume = targetGain();
      }
      await audio.play();
      if (attempt !== playAttemptRef.current) return false;
      setPlaying(true);
      playingRef.current = true;
      rampGainTo(targetGain(), 2.8);

      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: VENU_TRACK.title,
          artist: VENU_TRACK.artist,
          album: "Atlas of the Gupta Age",
        });
      }
      return true;
    } catch {
      if (attempt !== playAttemptRef.current) return false;
      setPlaying(false);
      playingRef.current = false;
      return false;
    }
  }, [ensureAudioGraph, rampGainTo, targetGain]);

  const pausePlayback = useCallback(() => {
    const audio = audioRef.current;
    setPlaying(false);
    playingRef.current = false;
    setMutedByUser(true);
    mutedByUserRef.current = true;
    saveMutedPref(true);
    if (!audio) return;
    rampGainTo(0, 0.45);
    window.setTimeout(() => {
      if (!playingRef.current && audioRef.current) {
        audioRef.current.pause();
      }
    }, 480);
  }, [rampGainTo]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      pausePlayback();
    } else {
      setMutedByUser(false);
      mutedByUserRef.current = false;
      saveMutedPref(false);
      void startPlayback();
    }
  }, [pausePlayback, startPlayback]);

  // ON by default once the opening clouds clear: register first-gesture unlock listeners
  // synchronously before attempting autoplay so a blocked/pending AudioContext.resume()
  // never prevents ordinary clicks or keypresses from starting playback.
  useEffect(() => {
    if (!ready || mutedByUserRef.current || playingRef.current) return;
    let cancelled = false;

    const cleanupListeners = () => {
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("keydown", onFirstGesture, true);
    };

    const onFirstGesture = (event: Event) => {
      cleanupListeners();
      if (cancelled || mutedByUserRef.current || playingRef.current) return;
      if (event.target instanceof Node && buttonRef.current?.contains(event.target)) return;
      void startPlayback();
    };

    window.addEventListener("pointerdown", onFirstGesture, true);
    window.addEventListener("keydown", onFirstGesture, true);

    void startPlayback({ boundedResume: true }).then((started) => {
      if (cancelled || started || mutedByUserRef.current) {
        cleanupListeners();
      }
    });

    return () => {
      cancelled = true;
      cleanupListeners();
    };
  }, [ready, startPlayback]);

  // Gently duck volume while a monument showcase is open.
  useEffect(() => {
    if (!playing) return;
    rampGainTo(targetGain(ducked), 0.45);
  }, [ducked, playing, rampGainTo, targetGain]);

  // Pause when tab is hidden; resume on return.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (playingRef.current) {
          wasHiddenPlayingRef.current = true;
          audioRef.current?.pause();
        }
      } else if (wasHiddenPlayingRef.current) {
        wasHiddenPlayingRef.current = false;
        if (playingRef.current) {
          void audioRef.current?.play().catch(() => {});
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Clean up audio resources on unmount.
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
      void audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      gainNodeRef.current = null;
    };
  }, []);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={styles.button}
      data-playing={playing || undefined}
      aria-pressed={playing}
      aria-label={playing ? "Turn ambient music off" : "Turn ambient music on"}
      data-tooltip={playing ? "Ambient Veṇu music on · Click to mute" : "Ambient Veṇu music off · Click to play"}
      onClick={togglePlay}
    >
      {playing ? (
        <span className={styles.equalizer} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      ) : (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8.5 14.2V5.4l7.5-1.6v8.8" />
          <circle cx="6.2" cy="14.5" r="2.2" />
          <circle cx="13.7" cy="12.9" r="2.2" />
          {mutedByUser ? <path d="M3.5 3.5 16.5 16.5" strokeWidth="1.5" /> : null}
        </svg>
      )}
    </button>
  );
}
