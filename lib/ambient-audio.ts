"use client";

export const NOW_PLAYING_TRACK = {
  title: "Tunes before war",
  artist: "Emperor Samudragupta",
  src: "/audio/bansuri-venu.mp3",
  artwork: "/coins/samudragupta-lyrist-dinar.jpg",
  artworkAlt: "Gold dinar of Samudragupta showing the king seated on a couch, playing a lyre",
} as const;

export const DEFAULT_AUDIO_VOLUME = 0.35;
const DUCK_MULTIPLIER = 0.72;

export type AmbientAudioSnapshot = {
  playing: boolean;
  awaitingGesture: boolean;
  failed: boolean;
};

type Listener = (snapshot: AmbientAudioSnapshot) => void;

const ACTIVATION_EVENTS = ["pointerdown", "mousedown", "touchstart", "click", "keydown"] as const;

let audioEl: HTMLAudioElement | null = null;
let userStopped = false;
let currentVolume = DEFAULT_AUDIO_VOLUME;
let currentMuted = false;
let currentDucked = false;
let listenersAttached = false;
let snapshot: AmbientAudioSnapshot = {
  playing: false,
  awaitingGesture: false,
  failed: false,
};

const subscribers = new Set<Listener>();

function computeEffectiveVolume(): number {
  if (currentMuted) return 0;
  return Math.min(1, Math.max(0, currentVolume * (currentDucked ? DUCK_MULTIPLIER : 1)));
}

function emit(patch: Partial<AmbientAudioSnapshot>) {
  const next: AmbientAudioSnapshot = {
    playing: patch.playing ?? snapshot.playing,
    awaitingGesture: patch.awaitingGesture ?? snapshot.awaitingGesture,
    failed: patch.failed ?? snapshot.failed,
  };
  if (
    next.playing === snapshot.playing &&
    next.awaitingGesture === snapshot.awaitingGesture &&
    next.failed === snapshot.failed
  ) {
    return;
  }
  snapshot = next;
  for (const listener of subscribers) {
    listener(snapshot);
  }
}

function setMediaSessionMetadata() {
  if (typeof navigator === "undefined") return;
  if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: NOW_PLAYING_TRACK.title,
      artist: NOW_PLAYING_TRACK.artist,
      album: "Remnants of the Gupta Age",
      artwork: [{ src: NOW_PLAYING_TRACK.artwork, sizes: "560x560", type: "image/jpeg" }],
    });
  }
}

function ensureAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (audioEl) return audioEl;

  const audio = new Audio(NOW_PLAYING_TRACK.src);
  audio.preload = "auto";
  audio.loop = true;
  audio.muted = false;
  audio.volume = computeEffectiveVolume();

  audio.addEventListener("play", () => {
    detachGestureListeners();
    emit({ playing: true, awaitingGesture: false, failed: false });
  });
  audio.addEventListener("pause", () => {
    emit({ playing: false });
  });
  audio.addEventListener("ended", () => {
    // Belt-and-suspenders loop guard for mobile browsers that occasionally ignore `loop = true`.
    if (audio.loop && !userStopped) {
      audio.currentTime = 0;
      void audio.play().catch(() => emit({ playing: false }));
      return;
    }
    emit({ playing: false });
  });
  audio.addEventListener("error", () => {
    detachGestureListeners();
    emit({ playing: false, awaitingGesture: false, failed: true });
  });

  audioEl = audio;
  return audio;
}

function onActivationGesture(event: Event) {
  if (userStopped) {
    detachGestureListeners();
    return;
  }
  // Let explicit clicks on our own music toggle button be handled by toggleAmbientAudio().
  const target = event.target as HTMLElement | null;
  if (target?.closest?.('[data-music-toggle="true"]')) {
    return;
  }
  // Call audio.play() synchronously within the user activation turn (required by Safari & Chrome).
  void tryStartAmbientAudio();
}

function attachGestureListeners() {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;
  for (const evt of ACTIVATION_EVENTS) {
    window.addEventListener(evt, onActivationGesture, { capture: true });
  }
}

function detachGestureListeners() {
  if (!listenersAttached || typeof window === "undefined") return;
  listenersAttached = false;
  for (const evt of ACTIVATION_EVENTS) {
    window.removeEventListener(evt, onActivationGesture, true);
  }
}

/**
 * Synchronously invokes `audio.play()` unmuted and looped.
 * Safe to call inside click/pointerdown/touchstart/keydown handlers without losing browser user activation.
 */
export function tryStartAmbientAudio(): Promise<boolean> {
  if (userStopped) return Promise.resolve(false);
  const audio = ensureAudio();
  if (!audio) return Promise.resolve(false);

  audio.loop = true;
  audio.muted = false;
  audio.volume = computeEffectiveVolume();

  if (!audio.paused) {
    detachGestureListeners();
    emit({ playing: true, awaitingGesture: false, failed: false });
    return Promise.resolve(true);
  }

  emit({ failed: false });

  try {
    const playPromise = audio.play();
    if (!playPromise || typeof playPromise.then !== "function") {
      detachGestureListeners();
      setMediaSessionMetadata();
      emit({ playing: true, awaitingGesture: false, failed: false });
      return Promise.resolve(true);
    }
    return playPromise.then(
      () => {
        detachGestureListeners();
        setMediaSessionMetadata();
        emit({ playing: true, awaitingGesture: false, failed: false });
        return true;
      },
      (err: unknown) => {
        const name = err instanceof Error ? err.name : "";
        if (name === "AbortError") {
          return !audio.paused;
        }
        // Browser autoplay policy blocked unmuted playback before user activation:
        // keep synchronous capture listeners armed for the very first interaction.
        if (!userStopped) {
          attachGestureListeners();
          emit({ playing: false, awaitingGesture: true });
        } else {
          emit({ playing: false, awaitingGesture: false });
        }
        return false;
      },
    );
  } catch {
    if (!userStopped) {
      attachGestureListeners();
      emit({ playing: false, awaitingGesture: true });
    }
    return Promise.resolve(false);
  }
}

/**
 * Begins unmuted looped playback immediately if the browser allows it, and arms
 * synchronous first-interaction listeners immediately (before any promise settles)
 * so the very first click, tap, map drag, or keypress starts audio with zero delay.
 */
export function startAmbientAutoPlay() {
  if (userStopped) return;
  attachGestureListeners();
  void tryStartAmbientAudio();
}

/** Called synchronously from OpeningScreen click/key handlers before AtlasMap finishes mounting. */
export function unlockAmbientAudioFromGesture() {
  if (userStopped) return;
  void tryStartAmbientAudio();
}

export function toggleAmbientAudio() {
  const audio = ensureAudio();
  if (!audio) return;
  if (!audio.paused) {
    userStopped = true;
    detachGestureListeners();
    audio.pause();
    audio.currentTime = 0;
    emit({ playing: false, awaitingGesture: false });
    return;
  }
  userStopped = false;
  emit({ awaitingGesture: false });
  void tryStartAmbientAudio();
}

export function setAmbientAudioMix(volume: number, muted: boolean, ducked: boolean) {
  currentVolume = volume;
  currentMuted = muted;
  currentDucked = ducked;
  if (audioEl) {
    audioEl.muted = false;
    audioEl.volume = computeEffectiveVolume();
  }
}

export function getAmbientAudioSnapshot(): AmbientAudioSnapshot {
  return snapshot;
}

export function subscribeAmbientAudio(listener: Listener): () => void {
  subscribers.add(listener);
  listener(snapshot);
  return () => {
    subscribers.delete(listener);
    queueMicrotask(() => {
      if (subscribers.size === 0) {
        detachGestureListeners();
        if (audioEl && !audioEl.paused) {
          audioEl.pause();
        }
        emit({ playing: false, awaitingGesture: false });
      }
    });
  };
}
