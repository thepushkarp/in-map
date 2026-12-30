"use client";

export type AmbientTrackId = "kiravani" | "ritigaula" | "bhairavi" | "haratanaya";

export type AmbientTrack = {
  readonly id: AmbientTrackId;
  readonly shortLabel: string;
  readonly title: string;
  readonly artist: string;
  readonly src: string;
  readonly artwork: string;
  readonly artworkAlt: string;
};

const LYRIST_ARTWORK = "/coins/samudragupta-lyrist-dinar-448.webp";
const LYRIST_ALT =
  "Gold dinar of Samudragupta showing the king seated on a couch, playing a veena";

export const AMBIENT_TRACKS: readonly AmbientTrack[] = [
  {
    id: "kiravani",
    shortLabel: "Kīravāṇī",
    title: "Rāga Kīravāṇī",
    artist: "Saraswati veena · L. Ramakrishnan",
    src: "/audio/veena-kiravani.mp3",
    artwork: LYRIST_ARTWORK,
    artworkAlt: LYRIST_ALT,
  },
  {
    id: "ritigaula",
    shortLabel: "Rītigauḷa",
    title: "Rāga Rītigauḷa",
    artist: "Saraswati veena · L. Ramakrishnan",
    src: "/audio/veena-ritigaula.mp3",
    artwork: LYRIST_ARTWORK,
    artworkAlt: LYRIST_ALT,
  },
  {
    id: "bhairavi",
    shortLabel: "Bhairavī",
    title: "Rāga Bhairavī",
    artist: "Saraswati veena · Pushpa Srivatsan",
    src: "/audio/veena-bhairavi.mp3",
    artwork: LYRIST_ARTWORK,
    artworkAlt: LYRIST_ALT,
  },
  {
    id: "haratanaya",
    shortLabel: "Haratanaya",
    title: "Haratanaya Sree",
    artist: "Saraswati veena · Veena Kinhal",
    src: "/audio/veena-haratanaya.mp3",
    artwork: LYRIST_ARTWORK,
    artworkAlt: LYRIST_ALT,
  },
] as const;

export const NOW_PLAYING_TRACK: AmbientTrack = AMBIENT_TRACKS[0];

export function getAmbientTrackById(id: string | null | undefined): AmbientTrack {
  return AMBIENT_TRACKS.find((track) => track.id === id) ?? AMBIENT_TRACKS[0];
}

export const DEFAULT_AUDIO_VOLUME = 0.35;
const DUCK_MULTIPLIER = 0.72;
const USER_STOPPED_STORAGE_KEY = "gupta-atlas-music-off-v1";
const TRACK_STORAGE_KEY = "gupta-atlas-music-track-v1";

export type AmbientAudioSnapshot = {
  trackId: AmbientTrackId;
  playing: boolean;
  awaitingGesture: boolean;
  failed: boolean;
  loop: boolean;
  currentTime: number;
  duration: number;
};

type Listener = (snapshot: AmbientAudioSnapshot) => void;

const ACTIVATION_EVENTS = ["pointerdown", "mousedown", "touchstart", "click", "keydown"] as const;

let audioEl: HTMLAudioElement | null = null;
let userStoppedLoaded = false;
let userStopped = false;
let savedTrackLoaded = false;
let currentTrackId: AmbientTrackId = AMBIENT_TRACKS[0].id;

function readUserStopped(): boolean {
  if (userStoppedLoaded) return userStopped;
  userStoppedLoaded = true;
  if (typeof window === "undefined") return false;
  try {
    userStopped = window.localStorage.getItem(USER_STOPPED_STORAGE_KEY) === "1";
  } catch {
    userStopped = false;
  }
  return userStopped;
}

function writeUserStopped(stopped: boolean) {
  userStoppedLoaded = true;
  userStopped = stopped;
  if (typeof window === "undefined") return;
  try {
    if (stopped) {
      window.localStorage.setItem(USER_STOPPED_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(USER_STOPPED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function readSavedTrackId(): AmbientTrackId {
  if (savedTrackLoaded) return currentTrackId;
  savedTrackLoaded = true;
  if (typeof window === "undefined") return currentTrackId;
  try {
    const raw = window.localStorage.getItem(TRACK_STORAGE_KEY);
    currentTrackId = getAmbientTrackById(raw).id;
  } catch {
    currentTrackId = AMBIENT_TRACKS[0].id;
  }
  return currentTrackId;
}

function writeSavedTrackId(id: AmbientTrackId) {
  savedTrackLoaded = true;
  currentTrackId = id;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TRACK_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

let currentVolume = DEFAULT_AUDIO_VOLUME;
let currentMuted = false;
let currentDucked = false;
let currentLoop = true;
let listenersAttached = false;
let snapshot: AmbientAudioSnapshot = {
  trackId: AMBIENT_TRACKS[0].id,
  playing: false,
  awaitingGesture: false,
  failed: false,
  loop: true,
  currentTime: 0,
  duration: 0,
};

const subscribers = new Set<Listener>();

function computeEffectiveVolume(): number {
  if (currentMuted) return 0;
  return Math.min(1, Math.max(0, currentVolume * (currentDucked ? DUCK_MULTIPLIER : 1)));
}

function emit(patch: Partial<AmbientAudioSnapshot>) {
  const next: AmbientAudioSnapshot = {
    trackId: patch.trackId ?? snapshot.trackId,
    playing: patch.playing ?? snapshot.playing,
    awaitingGesture: patch.awaitingGesture ?? snapshot.awaitingGesture,
    failed: patch.failed ?? snapshot.failed,
    loop: patch.loop ?? snapshot.loop,
    currentTime: patch.currentTime ?? snapshot.currentTime,
    duration: patch.duration ?? snapshot.duration,
  };
  if (
    next.trackId === snapshot.trackId &&
    next.playing === snapshot.playing &&
    next.awaitingGesture === snapshot.awaitingGesture &&
    next.failed === snapshot.failed &&
    next.loop === snapshot.loop &&
    next.currentTime === snapshot.currentTime &&
    next.duration === snapshot.duration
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
  const track = getAmbientTrackById(readSavedTrackId());
  if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: "Remnants of the Gupta Age",
      artwork: [
        { src: track.artwork, sizes: "448x448", type: "image/webp" },
        { src: "/coins/samudragupta-lyrist-dinar.jpg", sizes: "560x560", type: "image/jpeg" },
      ],
    });
  }
}

function ensureAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (audioEl) return audioEl;

  const track = getAmbientTrackById(readSavedTrackId());
  if (snapshot.trackId !== track.id) {
    snapshot = { ...snapshot, trackId: track.id };
  }

  const audio = new Audio();
  // A browser that blocks autoplay can wait for the first gesture before downloading the track.
  audio.preload = "none";
  audio.src = track.src;
  audio.loop = currentLoop;
  audio.muted = false;
  audio.volume = computeEffectiveVolume();

  audio.addEventListener("loadedmetadata", () => {
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    emit({ duration: dur });
  });
  audio.addEventListener("durationchange", () => {
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    emit({ duration: dur });
  });
  audio.addEventListener("timeupdate", () => {
    const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    emit({ currentTime: cur });
  });
  audio.addEventListener("play", () => {
    detachGestureListeners();
    emit({ playing: true, awaitingGesture: false, failed: false });
  });
  audio.addEventListener("pause", () => {
    emit({ playing: false });
  });
  audio.addEventListener("ended", () => {
    if (readUserStopped()) {
      emit({ playing: false });
      return;
    }
    // Belt-and-suspenders loop guard for mobile browsers that occasionally ignore `loop = true`.
    if (currentLoop) {
      audio.currentTime = 0;
      void audio.play().catch(() => emit({ playing: false }));
      return;
    }
    // When repeat-single is off, advance smoothly to the next veena recording.
    stepAmbientTrack(1, { autoPlay: true });
  });
  audio.addEventListener("error", () => {
    detachGestureListeners();
    emit({ playing: false, awaitingGesture: false, failed: true });
  });

  audioEl = audio;
  return audio;
}

function onActivationGesture(event: Event) {
  if (readUserStopped()) {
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
  if (readUserStopped()) return Promise.resolve(false);
  const audio = ensureAudio();
  if (!audio) return Promise.resolve(false);

  audio.loop = currentLoop;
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
        if (!readUserStopped()) {
          attachGestureListeners();
          emit({ playing: false, awaitingGesture: true });
        } else {
          emit({ playing: false, awaitingGesture: false });
        }
        return false;
      },
    );
  } catch {
    if (!readUserStopped()) {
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
  if (readUserStopped()) return;
  attachGestureListeners();
  void tryStartAmbientAudio();
}

/** Called synchronously from OpeningScreen click/key handlers before AtlasMap finishes mounting. */
export function unlockAmbientAudioFromGesture() {
  if (readUserStopped()) return;
  void tryStartAmbientAudio();
}

export function selectAmbientTrack(
  trackId: AmbientTrackId,
  options?: { autoPlay?: boolean },
) {
  const track = getAmbientTrackById(trackId);
  const wasSameTrack = readSavedTrackId() === track.id;
  writeSavedTrackId(track.id);

  const audio = ensureAudio();
  if (!audio) {
    emit({ trackId: track.id, currentTime: 0, duration: 0, failed: false });
    return;
  }

  const shouldPlay = options?.autoPlay ?? (!audio.paused || !readUserStopped());

  if (!wasSameTrack) {
    audio.pause();
    audio.src = track.src;
    audio.currentTime = 0;
    audio.load();
  }

  audio.loop = currentLoop;
  audio.volume = computeEffectiveVolume();
  setMediaSessionMetadata();
  emit({
    trackId: track.id,
    currentTime: wasSameTrack ? audio.currentTime : 0,
    duration: wasSameTrack && Number.isFinite(audio.duration) ? audio.duration : 0,
    failed: false,
  });

  if (shouldPlay) {
    writeUserStopped(false);
    void tryStartAmbientAudio();
  }
}

export function stepAmbientTrack(delta: -1 | 1, options?: { autoPlay?: boolean }) {
  const activeId = readSavedTrackId();
  const idx = AMBIENT_TRACKS.findIndex((track) => track.id === activeId);
  const currentIdx = idx >= 0 ? idx : 0;
  const nextIdx = (currentIdx + delta + AMBIENT_TRACKS.length) % AMBIENT_TRACKS.length;
  selectAmbientTrack(AMBIENT_TRACKS[nextIdx].id, options);
}

export function toggleAmbientAudio() {
  const audio = ensureAudio();
  if (!audio) return;
  if (!audio.paused) {
    writeUserStopped(true);
    detachGestureListeners();
    audio.pause();
    emit({ playing: false, awaitingGesture: false });
    return;
  }
  writeUserStopped(false);
  emit({ awaitingGesture: false });
  void tryStartAmbientAudio();
}

export function setAmbientAudioLoop(loop: boolean) {
  currentLoop = loop;
  if (audioEl) audioEl.loop = loop;
  emit({ loop });
}

export function seekAmbientAudioTo(seconds: number) {
  const audio = ensureAudio();
  if (!audio) return;
  const end = Number.isFinite(audio.duration) ? audio.duration : 0;
  const next = Math.min(Math.max(seconds, 0), end || 0);
  audio.currentTime = next;
  emit({ currentTime: next });
}

export function seekAmbientAudioBy(deltaSeconds: number) {
  const audio = ensureAudio();
  if (!audio) return;
  seekAmbientAudioTo(audio.currentTime + deltaSeconds);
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
  const saved = readSavedTrackId();
  if (snapshot.trackId !== saved) {
    snapshot = { ...snapshot, trackId: saved };
  }
  return snapshot;
}

export function subscribeAmbientAudio(listener: Listener): () => void {
  const saved = readSavedTrackId();
  if (snapshot.trackId !== saved) {
    snapshot = { ...snapshot, trackId: saved };
  }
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
