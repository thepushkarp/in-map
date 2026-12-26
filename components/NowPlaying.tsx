"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./NowPlaying.module.css";

export const NOW_PLAYING_TRACK = {
  title: "Tunes before war",
  artist: "Emperor Samudragupta",
  src: "/audio/bansuri-venu.mp3",
  artwork: "/coins/samudragupta-lyrist-dinar.jpg",
  artworkAlt: "Gold dinar of Samudragupta showing the king seated on a couch, playing a lyre",
  recordingCredit: "Recording: “Bass Bansuri (Veṇu)” by Prithoo, public domain.",
  artworkCredit: "Coin photo: SpeakingArch, Wikimedia Commons, CC BY-SA 4.0 (resized).",
} as const;

const DEFAULT_VOLUME = 0.35;
const DUCK_MULTIPLIER = 0.72;
const SEEK_STEP_SECONDS = 10;

type Props = {
  /** Whether the player panel is open. The audio keeps its state when the panel is minimised. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gently lowers the volume while a site panel is being read. */
  ducked?: boolean;
  /** Tells the parent whenever playback starts or pauses. */
  onPlayingChange?: (playing: boolean) => void;
  /** Hides the collapsed tab (the panel can still be opened from the menu). */
  disabled?: boolean;
};

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function NowPlaying({
  open,
  onOpenChange,
  ducked = false,
  onPlayingChange,
  disabled = false,
}: Props) {
  const panelId = useId();
  const titleId = useId();
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loop, setLoop] = useState(true);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [failed, setFailed] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(open);
  const loopRef = useRef(loop);
  const volumeRef = useRef(volume);
  const duckedRef = useRef(ducked);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [onPlayingChange, playing]);

  // One persistent audio element for the life of the page. It is created on first use,
  // so nothing is fetched and nothing plays until the reader asks for it.
  const ensureAudio = useCallback(() => {
    let audio = audioRef.current;
    if (audio) return audio;
    audio = new Audio(NOW_PLAYING_TRACK.src);
    audio.preload = "metadata";
    audio.loop = loopRef.current;
    audio.volume = volumeRef.current * (duckedRef.current ? DUCK_MULTIPLIER : 1);
    audio.addEventListener("timeupdate", () => setCurrent(audio!.currentTime));
    audio.addEventListener("loadedmetadata", () => setDuration(audio!.duration));
    audio.addEventListener("durationchange", () => setDuration(audio!.duration));
    audio.addEventListener("play", () => setPlaying(true));
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("ended", () => setPlaying(false));
    audio.addEventListener("error", () => {
      setFailed(true);
      setPlaying(false);
    });
    audioRef.current = audio;
    return audio;
  }, []);

  const togglePlay = useCallback(() => {
    const audio = ensureAudio();
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setFailed(false);
    void audio.play().catch(() => setPlaying(false));
    if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: NOW_PLAYING_TRACK.title,
        artist: NOW_PLAYING_TRACK.artist,
        album: "Gupta India",
        artwork: [{ src: NOW_PLAYING_TRACK.artwork, sizes: "560x560", type: "image/jpeg" }],
      });
    }
  }, [ensureAudio]);

  const seekBy = useCallback(
    (delta: number) => {
      const audio = ensureAudio();
      const end = Number.isFinite(audio.duration) ? audio.duration : 0;
      const next = Math.min(Math.max(audio.currentTime + delta, 0), end || 0);
      audio.currentTime = next;
      setCurrent(next);
    },
    [ensureAudio],
  );

  const seekTo = useCallback(
    (value: number) => {
      const audio = ensureAudio();
      audio.currentTime = value;
      setCurrent(value);
    },
    [ensureAudio],
  );

  useEffect(() => {
    loopRef.current = loop;
    if (audioRef.current) audioRef.current.loop = loop;
  }, [loop]);

  useEffect(() => {
    volumeRef.current = volume;
    duckedRef.current = ducked;
    if (audioRef.current) {
      audioRef.current.volume = Math.min(1, volume * (ducked ? DUCK_MULTIPLIER : 1));
    }
  }, [volume, ducked]);

  // Load the length of the track when the panel is first opened, so the time shows before play.
  useEffect(() => {
    if (open) ensureAudio();
  }, [open, ensureAudio]);

  // Move focus into the panel when it opens and back to the tab when it is minimised.
  useEffect(() => {
    if (open && !wasOpenRef.current) playRef.current?.focus({ preventScroll: true });
    if (!open && wasOpenRef.current) tabRef.current?.focus({ preventScroll: true });
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progress = safeDuration ? Math.min(current / safeDuration, 1) : 0;

  return (
    <div className={styles.root} data-open={open} data-disabled={disabled || undefined}>
      <button
        ref={tabRef}
        type="button"
        className={styles.tab}
        data-playing={playing || undefined}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
      >
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8.5 14.2V5.4l7.5-1.6v8.8" />
          <circle cx="6.2" cy="14.5" r="2.2" />
          <circle cx="13.7" cy="12.9" r="2.2" />
        </svg>
        <span>Now Playing</span>
        <span className={styles.tabDot} aria-hidden="true" />
        <span className={styles.srOnly}>{playing ? "(playing)" : "(paused)"}</span>
      </button>

      <section
        id={panelId}
        className={styles.panel}
        role="region"
        aria-labelledby={titleId}
        hidden={!open}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          onOpenChange(false);
        }}
      >
        <p className={styles.eyebrow}>Now Playing</p>
        <button
          type="button"
          className={styles.close}
          aria-label="Minimise the player (music keeps playing)"
          onClick={() => onOpenChange(false)}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>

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
            width={112}
            height={112}
            loading="lazy"
            decoding="async"
          />
        </div>

        <input
          className={styles.seek}
          type="range"
          min={0}
          max={safeDuration || 1}
          step={0.1}
          value={Math.min(current, safeDuration || 1)}
          disabled={!safeDuration}
          aria-label="Position in the track"
          aria-valuetext={`${formatTime(current)} of ${formatTime(safeDuration)}`}
          style={{ "--progress": `${progress * 100}%` } as React.CSSProperties}
          onChange={(event) => seekTo(Number(event.target.value))}
        />
        <div className={styles.times} aria-hidden="true">
          <span>{formatTime(current)}</span>
          <span>{safeDuration ? formatTime(safeDuration) : "–:––"}</span>
        </div>

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.small}
            data-active={loop || undefined}
            aria-pressed={loop}
            aria-label="Repeat the track"
            onClick={() => setLoop((value) => !value)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M17 2.5l3 3-3 3" />
              <path d="M4 11V9.5a4 4 0 0 1 4-4h12" />
              <path d="M7 21.5l-3-3 3-3" />
              <path d="M20 13v1.5a4 4 0 0 1-4 4H4" />
            </svg>
          </button>
          <button
            type="button"
            className={styles.small}
            aria-label="Back 10 seconds"
            onClick={() => seekBy(-SEEK_STEP_SECONDS)}
          >
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
              <path d="M4 3.5v3.4h3.4" />
              <text x="12.2" y="15" textAnchor="middle" fontSize="6.6" fontWeight="700" fill="currentColor" stroke="none">10</text>
            </svg>
          </button>
          <button
            ref={playRef}
            type="button"
            className={styles.play}
            aria-label={playing ? "Pause" : "Play"}
            onClick={togglePlay}
          >
            {playing ? (
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <rect x="6.5" y="5" width="3.8" height="14" rx="1" fill="currentColor" />
                <rect x="13.7" y="5" width="3.8" height="14" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path d="M8.2 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.4 4.5a.8.8 0 0 0-1.2.7Z" fill="currentColor" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className={styles.small}
            aria-label="Forward 10 seconds"
            onClick={() => seekBy(SEEK_STEP_SECONDS)}
          >
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" />
              <path d="M20 3.5v3.4h-3.4" />
              <text x="11.8" y="15" textAnchor="middle" fontSize="6.6" fontWeight="700" fill="currentColor" stroke="none">10</text>
            </svg>
          </button>
          <label className={styles.volume}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
              <path d="M15.5 9a4 4 0 0 1 0 6" />
            </svg>
            <span className={styles.srOnly}>Volume</span>
            <input
              className={styles.volumeRange}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              aria-valuetext={`${Math.round(volume * 100)} percent`}
              style={{ "--progress": `${volume * 100}%` } as React.CSSProperties}
              onChange={(event) => setVolume(Number(event.target.value))}
            />
          </label>
        </div>

        <p className={styles.credit}>
          {failed ? "The recording could not be loaded. " : null}
          {NOW_PLAYING_TRACK.recordingCredit} {NOW_PLAYING_TRACK.artworkCredit}
        </p>
      </section>
    </div>
  );
}
