"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AMBIENT_TRACKS,
  DEFAULT_AUDIO_VOLUME,
  NOW_PLAYING_TRACK,
  getAmbientAudioSnapshot,
  getAmbientTrackById,
  seekAmbientAudioTo,
  selectAmbientTrack,
  setAmbientAudioLoop,
  setAmbientAudioMix,
  startAmbientAutoPlay,
  stepAmbientTrack,
  subscribeAmbientAudio,
  toggleAmbientAudio,
  type AmbientAudioSnapshot,
} from "@/lib/ambient-audio";
import styles from "./NowPlaying.module.css";

export { NOW_PLAYING_TRACK };

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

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
  /** Whether the Spotify-style player card is expanded. Audio keeps playing when minimised. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Attempts to start looped ambient playback automatically (and retries on first gesture if blocked). */
  autoPlay?: boolean;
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
  ducked = false,
  onPlayingChange,
  disabled = false,
}: Props) {
  const panelId = useId();
  const titleId = useId();
  const [audioState, setAudioState] = useState<AmbientAudioSnapshot>(getAmbientAudioSnapshot);
  const [volume, setVolume] = useState(DEFAULT_AUDIO_VOLUME);
  const [muted, setMuted] = useState(false);

  const tabRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(open);
  const focusOnToggleRef = useRef(false);

  const { trackId, playing, awaitingGesture, failed, loop, currentTime, duration } = audioState;
  const activeTrack = getAmbientTrackById(trackId);

  useEffect(() => {
    const unsubscribe = subscribeAmbientAudio(setAudioState);
    if (autoPlay) startAmbientAutoPlay();
    return unsubscribe;
  }, [autoPlay]);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [onPlayingChange, playing]);

  useEffect(() => {
    setAmbientAudioMix(volume, muted, ducked);
  }, [volume, muted, ducked]);

  // Only move focus when open/minimise was triggered by keyboard (never on mouse click or initial paint).
  useEffect(() => {
    if (focusOnToggleRef.current) {
      if (open && !wasOpenRef.current) playRef.current?.focus({ preventScroll: true });
      if (!open && wasOpenRef.current) tabRef.current?.focus({ preventScroll: true });
      focusOnToggleRef.current = false;
    }
    wasOpenRef.current = open;
  }, [open]);

  const setOpenWithIntent = (next: boolean, fromKeyboard: boolean) => {
    focusOnToggleRef.current = fromKeyboard;
    onOpenChange(next);
  };

  const displayVolume = muted ? 0 : volume;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const eyebrowLabel = playing
    ? "Now Playing"
    : awaitingGesture
      ? "Tap anywhere to play"
      : "Veena soundtrack";

  return (
    <div className={styles.root} data-open={open} data-disabled={disabled || undefined}>
      <div className={styles.tabGroup} data-open={open} data-playing={playing || undefined}>
        <button
          type="button"
          className={styles.tabToggle}
          data-music-toggle="true"
          data-playing={playing || undefined}
          aria-pressed={playing}
          aria-label={playing ? "Pause music" : "Play music"}
          data-tooltip={playing ? `Pause ${activeTrack.title}` : `Play ${activeTrack.title}`}
          onClick={toggleAmbientAudio}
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
              ? `Minimise ${activeTrack.title} audio card`
              : `Expand ${activeTrack.title} audio card`
          }
          data-tooltip={open ? "Minimise audio card" : `Veena tracks · ${activeTrack.title}`}
          onClick={(event) => setOpenWithIntent(!open, event.detail === 0)}
        >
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
            <span
              className={styles.liveDot}
              data-playing={playing || undefined}
              aria-hidden="true"
            />
            {eyebrowLabel}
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
              {activeTrack.title}
            </h2>
            <p className={styles.artist}>{activeTrack.artist}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.coin}
            src={activeTrack.artwork}
            alt={activeTrack.artworkAlt}
            width={52}
            height={52}
            decoding="async"
          />
        </div>

        <div className={styles.trackRow} role="radiogroup" aria-label="Veena recordings">
          {AMBIENT_TRACKS.map((track) => {
            const active = track.id === activeTrack.id;
            return (
              <button
                key={track.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-music-toggle="true"
                className={styles.trackPill}
                data-active={active || undefined}
                data-tooltip={`${track.title} — ${track.artist}`}
                onClick={() => selectAmbientTrack(track.id, { autoPlay: true })}
              >
                {track.shortLabel}
              </button>
            );
          })}
        </div>

        <input
          className={styles.seek}
          type="range"
          min={0}
          max={safeDuration || 1}
          step={0.1}
          value={Math.min(currentTime, safeDuration || 1)}
          disabled={!safeDuration}
          aria-label="Position in the track"
          aria-valuetext={`${formatTime(currentTime)} of ${safeDuration ? formatTime(safeDuration) : "unknown length"}`}
          style={{ "--progress": `${progressPct}%` } as React.CSSProperties}
          onChange={(event) => seekAmbientAudioTo(Number(event.target.value))}
        />
        <div className={styles.times} aria-hidden="true">
          <span>{formatTime(currentTime)}</span>
          <span>{safeDuration ? formatTime(safeDuration) : "–:––"}</span>
        </div>

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.small}
            data-active={loop || undefined}
            aria-pressed={loop}
            aria-label={loop ? "Repeat current track (click to play all)" : "Play all tracks in order"}
            data-tooltip={loop ? "Repeat track: on" : "Play next track on end"}
            onClick={() => setAmbientAudioLoop(!loop)}
          >
            <svg
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M17 2.5l3 3-3 3" />
              <path d="M4 11V9.5a4 4 0 0 1 4-4h12" />
              <path d="M7 21.5l-3-3 3-3" />
              <path d="M20 13v1.5a4 4 0 0 1-4 4H4" />
            </svg>
          </button>

          <button
            type="button"
            className={styles.small}
            data-music-toggle="true"
            aria-label="Previous veena track"
            data-tooltip="Previous track"
            onClick={() => stepAmbientTrack(-1, { autoPlay: true })}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <rect x="5" y="6" width="2.2" height="12" rx="0.8" />
              <path d="M18.5 6.4v11.2a.7.7 0 0 1-1.1.6l-8.6-5.6a.7.7 0 0 1 0-1.2l8.6-5.6a.7.7 0 0 1 1.1.6Z" />
            </svg>
          </button>

          <button
            ref={playRef}
            type="button"
            className={styles.play}
            data-music-toggle="true"
            data-playing={playing || undefined}
            aria-pressed={playing}
            aria-label={playing ? "Pause music" : "Play music"}
            data-tooltip={playing ? "Pause" : "Play"}
            onClick={toggleAmbientAudio}
          >
            {playing ? (
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                <rect x="6.5" y="5" width="3.8" height="14" rx="1" fill="currentColor" />
                <rect x="13.7" y="5" width="3.8" height="14" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                <path
                  d="M8.4 5.2v13.6a.8.8 0 0 0 1.2.7l10.4-6.8a.8.8 0 0 0 0-1.4L9.6 4.5a.8.8 0 0 0-1.2.7Z"
                  fill="currentColor"
                />
              </svg>
            )}
          </button>

          <button
            type="button"
            className={styles.small}
            data-music-toggle="true"
            aria-label="Next veena track"
            data-tooltip="Next track"
            onClick={() => stepAmbientTrack(1, { autoPlay: true })}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <rect x="16.8" y="6" width="2.2" height="12" rx="0.8" />
              <path d="M5.5 6.4v11.2a.7.7 0 0 0 1.1.6l8.6-5.6a.7.7 0 0 0 0-1.2L6.6 5.8a.7.7 0 0 0-1.1.6Z" />
            </svg>
          </button>

          <div className={styles.volume}>
            <button
              type="button"
              className={styles.muteBtn}
              aria-label={muted || volume === 0 ? "Unmute volume" : "Mute volume"}
              onClick={() => {
                if (muted || volume === 0) {
                  setMuted(false);
                  if (volume === 0) setVolume(DEFAULT_AUDIO_VOLUME);
                } else {
                  setMuted(true);
                }
              }}
            >
              {muted || volume === 0 ? (
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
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
                  width="16"
                  height="16"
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
