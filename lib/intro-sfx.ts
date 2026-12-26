export const AUDIO_ENABLED_STORAGE_KEY = "in-map:music-enabled";

export function isAudioOptedIn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(AUDIO_ENABLED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveAudioOptIn(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) window.localStorage.setItem(AUDIO_ENABLED_STORAGE_KEY, "1");
    else window.localStorage.removeItem(AUDIO_ENABLED_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

let context: AudioContext | undefined;

async function play(effect: (audio: AudioContext) => void): Promise<boolean> {
  if (typeof window === "undefined" || !window.AudioContext) return false;

  try {
    if (!context || context.state === "closed") context = new window.AudioContext();
    const audio = context;
    if (audio.state === "suspended") {
      // Autoplay restrictions can leave resume() pending until a later gesture.
      // Expire this cue so a future click cannot replay an old reveal.
      let timeout: number | undefined;
      try {
        await Promise.race([
          audio.resume(),
          new Promise<void>((resolve) => {
            timeout = window.setTimeout(resolve, 200);
          }),
        ]);
      } finally {
        window.clearTimeout(timeout);
      }
    }
    if (audio.state !== "running") return false;
    effect(audio);
    return true;
  } catch {
    // Browsers can deny context creation or resume, even during a gesture.
    return false;
  }
}

function wind(audio: AudioContext, start: number) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 3.2), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < samples.length; i++) {
    brown = 0.99 * brown + 0.055 * (Math.random() * 2 - 1);
    samples[i] = brown;
  }

  const source = audio.createBufferSource();
  source.buffer = buffer;
  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(320, start);
  band.frequency.exponentialRampToValueAtTime(780, start + 1.35);
  band.frequency.exponentialRampToValueAtTime(220, start + 3.2);

  const pan = audio.createStereoPanner();
  pan.pan.setValueAtTime(-0.65, start);
  pan.pan.linearRampToValueAtTime(0.65, start + 3.2);
  const level = audio.createGain();
  level.gain.setValueCurveAtTime([0, 0.018, 0.06, 0.11, 0.125, 0.1, 0.05, 0.012, 0], start, 3.2);
  source.connect(band).connect(pan).connect(level).connect(audio.destination);
  source.start(start);
}

function strike(
  audio: AudioContext,
  start: number,
  attack: number,
  partials: readonly [frequency: number, peak: number, duration: number][],
) {
  const warmth = audio.createBiquadFilter();
  warmth.type = "lowpass";
  warmth.frequency.value = 1250;
  warmth.Q.value = -3;
  warmth.connect(audio.destination);

  for (const [frequency, peak, duration] of partials) {
    const tone = audio.createOscillator();
    tone.frequency.value = frequency;
    const level = audio.createGain();
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(peak, start + attack);
    level.gain.exponentialRampToValueAtTime(0.00001, start + duration - 0.02);
    level.gain.linearRampToValueAtTime(0, start + duration);
    tone.connect(level).connect(warmth);
    tone.start(start);
    tone.stop(start + duration);
  }
}

export function playCloudPartSfx(): Promise<boolean> {
  return play((audio) => {
    const start = audio.currentTime + 0.01;
    wind(audio, start);
    strike(audio, start + 0.35, 0.035, [
      [220, 0.027, 3],
      [440.8, 0.016, 2.85],
      [617, 0.01, 2.55],
      [884, 0.008, 2.15],
      [1328, 0.005, 1.7],
    ]);
  });
}

export function playMonumentChimeSfx(): Promise<boolean> {
  return play((audio) => {
    strike(audio, audio.currentTime, 0.012, [
      [293.66, 0.021, 0.9],
      [440, 0.01, 0.72],
    ]);
  });
}
