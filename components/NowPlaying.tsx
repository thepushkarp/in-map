"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./NowPlaying.module.css";

export const NOW_PLAYING_TRACK = {
  title: "Tunes before war",
  artist: "Emperor Samudragupta",
  src: "/audio/bansuri-venu.mp3",
  artwork: "/coins/samudragupta-lyrist-dinar.jpg",
  artworkAlt: "Gold dinar of Samudragupta showing the king seated on a couch, playing a lyre",
} as const;

const DEFAULT_VOLUME = 0.35;
const DUCK_MULTIPLIER = 0.72;

function MusicIcon({ active }: { active: boolean }) {
  return (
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
      {!active ? (
        <>
          <path d="M3.2 3.2 16.8 16.8" stroke="var(--music-slash-bg, #ede3cf)" strokeWidth="3.6" />
          <path d="M3.2 3.2 16.8 16.8" stroke="currentColor" strokeWidth="1.8" />
        </>
      ) : null}
    </svg>
  );
}

type Props = {
  /** Whether the compact player card is expanded. Audio keeps playing when minimised. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Attempts to start looped ambient playback automatically (and retries on first gesture if blocked). */
  autoPlay?: boolean;
  /** Incremented on an explicit user gesture (such as clicking Enter on the opening screen). */
  unlockSignal?: number;
  /** Gently lowers the volume while a site panel is being read. */
  ducked?: boolean;
  /** Tells the parent whenever playback starts or stops. */
  onPlayingChange?: (playing: boolean) => void;
  /** Hides the player while another full-screen overlay is active. */
  disabled?: boolean;
};

export default function NowPlaying({
  open,
  onOpenChange,
  autoPlay = true,
  unlockSignal = 0,
  ducked = false,
  onPlayingChange,
  disabled = false,
}: Props) {
  const panelId = useId();
  const titleId = useId();
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(open);
  const focusOnToggleRef = useRef(false);
  const userStoppedRef = useRef(false);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const duckedRef = useRef(ducked);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [onPlayingChange, playing]);

  const effectiveVolume = useCallback((vol: number, isMuted: boolean, isDucked: boolean) => {
    if (isMuted) return 0;
    return Math.min(1, Math.max(0, vol * (isDucked ? DUCK_MULTIPLIER : 1)));
  }, []);

  const ensureAudio = useCallback(() => {
    let audio = audioRef.current;
    if (audio) return audio;
    audio = new Audio(NOW_PLAYING_TRACK.src);
    audio.preload = "auto";
    audio.loop = true;
    audio.muted = false;
    audio.volume = effectiveVolume(volumeRef.current, mutedRef.current, duckedRef.current);
    audio.addEventListener("play", () => setPlaying(true));
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("ended", () => setPlaying(false));
    audio.addEventListener("error", () => {
      setFailed(true);
      setPlaying(false);
    });
    audioRef.current = audio;
    return audio;
  }, [effectiveVolume]);

  const startPlayback = useCallback(async (): Promise<boolean> => {
    const audio = ensureAudio();
    audio.loop = true;
    if (!audio.paused) return true;
    setFailed(false);
    try {
      await audio.play();
      if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: NOW_PLAYING_TRACK.title,
          artist: NOW_PLAYING_TRACK.artist,
          album: "Remnants of the Gupta Age",
          artwork: [{ src: NOW_PLAYING_TRACK.artwork, sizes: "560x560", type: "image/jpeg" }],
        });
      }
      return true;
    } catch {
      setPlaying(false);
      return false;
    }
  }, [ensureAudio]);

  const toggleMusic = useCallback(() => {
    const audio = ensureAudio();
    if (!audio.paused) {
      userStoppedRef.current = true;
      audio.pause();
      audio.currentTime = 0;
      return;
    }
    userStoppedRef.current = false;
    void startPlayback();
  }, [ensureAudio, startPlayback]);

  // Attempt default unmuted looped playback immediately on load; if the browser's autoplay
  // policy blocks it until user activation, keep listening on valid activation events
  // (click, touchend, pointerup, keydown) until playback actually starts or the user turns it off.
  useEffect(() => {
    if (!autoPlay || userStoppedRef.current) return;
    let active = true;
    let listenersAttached = false;
    const activationEvents = ["click", "touchend", "pointerup", "keydown"] as const;

    const removeGestureListeners = () => {
      if (!listenersAttached) return;
      listenersAttached = false;
      for (const evt of activationEvents) {
        window.removeEventListener(evt, onActivation, true);
      }
    };

    const onActivation = (event: Event) => {
      if (!active || userStoppedRef.current) {
        removeGestureListeners();
        return;
      }
      // If the reader explicitly clicked our music toggle button, let its own onClick handle it.
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-music-toggle="true"]')) {
        removeGestureListeners();
        return;
      }
      void startPlayback().then((started) => {
        if (started || !active || userStoppedRef.current) {
          removeGestureListeners();
        }
      });
    };

    void startPlayback().then((started) => {
      if (!active || started || userStoppedRef.current) return;
      listenersAttached = true;
      for (const evt of activationEvents) {
        window.addEventListener(evt, onActivation, { capture: true });
      }
    });

    return () => {
      active = false;
      removeGestureListeners();
    };
  }, [autoPlay, startPlayback]);

  useEffect(() => {
    if (unlockSignal <= 0 || userStoppedRef.current) return;
    void startPlayback();
  }, [unlockSignal, startPlayback]);

  useEffect(() => {
    volumeRef.current = volume;
    mutedRef.current = muted;
    duckedRef.current = ducked;
    if (audioRef.current) {
      audioRef.current.volume = effectiveVolume(volume, muted, ducked);
    }
  }, [volume, muted, ducked, effectiveVolume]);

  // Only move focus when open/minimise was triggered by keyboard (never on mouse click or initial paint).
  useEffect(() => {
    if (focusOnToggleRef.current) {
      if (open && !wasOpenRef.current) playRef.current?.focus({ preventScroll: true });
      if (!open && wasOpenRef.current) tabRef.current?.focus({ preventScroll: true });
      focusOnToggleRef.current = false;
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const setOpenWithIntent = (next: boolean, fromKeyboard: boolean) => {
    focusOnToggleRef.current = fromKeyboard;
    onOpenChange(next);
  };

  const displayVolume = muted ? 0 : volume;

  return (
    <div className={styles.root} data-open={open} data-disabled={disabled || undefined}>
      <div className={styles.tabGroup} data-open={open} data-playing={playing || undefined}>
        <button
          type="button"
          className={styles.tabToggle}
          data-music-toggle="true"
          data-playing={playing || undefined}
          aria-pressed={playing}
          aria-label={playing ? "Turn music off" : "Turn music on"}
          data-tooltip={playing ? "Turn music off" : "Turn music on"}
          onClick={toggleMusic}
        >
          <MusicIcon active={playing} />
        </button>
        <button
          ref={tabRef}
          type="button"
          className={styles.tabExpand}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={
            open
              ? `Minimise ${NOW_PLAYING_TRACK.title} audio card`
              : `Expand ${NOW_PLAYING_TRACK.title} audio card`
          }
          data-tooltip={open ? "Minimise audio card" : `Expand ${NOW_PLAYING_TRACK.title}`}
          onClick={(event) => setOpenWithIntent(!open, event.detail === 0)}
        >
          <span className={styles.tabLabel}>{NOW_PLAYING_TRACK.title}</span>
          <svg
            className={styles.tabChevron}
            data-open={open || undefined}
            viewBox="0 0 16 16"
            width="13"
            height="13"
            aria-hidden="true"
          >
            <path
              d="m3.8 9.8 4.2-4.2 4.2 4.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <section
        id={panelId}
        className={styles.panel}
        role="region"
        aria-labelledby={titleId}
        hidden={!open}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          setOpenWithIntent(false, true);
        }}
      >
        <div className={styles.topBar}>
          <p className={styles.eyebrow}>
            <span className={styles.liveDot} data-playing={playing || undefined} aria-hidden="true" />
            {playing ? "Now Playing" : "Soundtrack"}
          </p>
          <button
            type="button"
            className={styles.minimize}
            aria-label="Minimise audio card (music keeps playing)"
            data-tooltip="Minimise (music keeps playing)"
            onClick={(event) => setOpenWithIntent(false, event.detail === 0)}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M3.5 8h9"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </button>
        </div>

        <div className={styles.head}>
          <div className={styles.titles}>
            <h2 id={titleId} className={styles.title}>
              {NOW_PLAYING_TRACK.title}
            </h2>
            <p className={styles.artist}>{NOW_PLAYING_TRACK.artist}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.coin}
            src={NOW_PLAYING_TRACK.artwork}
            alt={NOW_PLAYING_TRACK.artworkAlt}
            width={44}
            height={44}
            decoding="async"
          />
        </div>

        <div className={styles.controls}>
          <button
            ref={playRef}
            type="button"
            className={styles.playStop}
            data-music-toggle="true"
            data-playing={playing || undefined}
            aria-pressed={playing}
            aria-label={playing ? "Turn music off" : "Turn music on"}
            data-tooltip={playing ? "Turn music off" : "Turn music on"}
            onClick={toggleMusic}
          >
            <MusicIcon active={playing} />
          </button>

          <div className={styles.volume}>
            <button
              type="button"
              className={styles.muteBtn}
              aria-label={muted || volume === 0 ? "Unmute volume" : "Mute volume"}
              onClick={() => {
                if (muted || volume === 0) {
                  setMuted(false);
                  if (volume === 0) setVolume(DEFAULT_VOLUME);
                } else {
                  setMuted(true);
                }
              }}
            >
              {muted || volume === 0 ? (
                <svg
                  viewBox="0 0 24 24"
                  width="17"
                  height="17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
                  <path d="m16 9 5 6M21 9l-5 6" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  width="17"
                  height="17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
                  <path d="M15.5 9a4 4 0 0 1 0 6" />
                </svg>
              )}
            </button>
            <input
              className={styles.volumeRange}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={displayVolume}
              aria-label="Volume"
              aria-valuetext={`${Math.round(displayVolume * 100)} percent`}
              style={{ "--progress": `${displayVolume * 100}%` } as React.CSSProperties}
              onChange={(event) => {
                const next = Number(event.target.value);
                setVolume(next);
                if (next > 0 && muted) setMuted(false);
              }}
            />
          </div>
        </div>

        {failed ? <p className={styles.credit}>The recording could not be loaded.</p> : null}
      </section>
    </div>
  );
}
