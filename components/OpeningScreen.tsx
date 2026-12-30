"use client";

import { useEffect, useRef, useState } from "react";
import { unlockAmbientAudioFromGesture } from "@/lib/ambient-audio";
import { GuptaBrahmiWord } from "./GuptaBrahmi";
import OpeningHorizon from "./OpeningHorizon";
import styles from "./OpeningScreen.module.css";

/** The journey runs backwards from the present year to the first year of the Gupta era. */
const FROM_YEAR = 2026;
const TO_YEAR = 319;
/**
 * Two-act choreography:
 * Act 1 (0 -> LOADER_START_MS): title, epigraph, and the six crisp monument elevations finish drawing.
 * Act 2 (LOADER_START_MS -> +TRAVEL_MS): the time-travel loader illuminates and rolls from 2026 -> 319 CE.
 */
const LOADER_START_MS = 1650;
const TRAVEL_MS = 2350;
/** Never hold the map longer than this even on slow networks. */
const MAX_WAIT_MS = 9500;
/** A brief beat on "319 CE" before the iris opens. */
const ARRIVAL_HOLD_MS = 380;
/** Length of the circular iris reveal; matches CSS. */
const REVEAL_MS = 1050;
/** Until the map behind is drawn, hold just short of 319 CE. */
const HOLD_AT = 0.955;

type Props = {
  /** True once the map behind is drawn. */
  ready: boolean;
  /** Called as the iris begins to open: the map settles and audio may begin. */
  onReveal: (fromUserGesture: boolean) => void;
  /** Called when the reveal finishes and this screen can unmount. */
  onGone: () => void;
};

/**
 * Full-screen atmospheric opening for the atlas: a dark umber-sepia hall framed with stepped
 * Gupta shakha brass corners, Samudragupta's lyrist dinar, crisp copperplate-engraved monument
 * elevations along the horizon, the Allahabad pillar epigraph, and a staged reverse-chronology
 * 2026 -> 319 CE slider with a rolling dinar coin that starts once the title and monuments settle.
 * Clicking or pressing a key skips immediately.
 */
export default function OpeningScreen({ ready, onReveal, onGone }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLSpanElement>(null);
  const readyRef = useRef(ready);
  const revealedRef = useRef(false);
  const onRevealRef = useRef(onReveal);
  const onGoneRef = useRef(onGone);
  const [revealing, setRevealing] = useState(false);
  const [loaderActive, setLoaderActive] = useState(false);

  useEffect(() => {
    readyRef.current = ready;
    onRevealRef.current = onReveal;
    onGoneRef.current = onGone;
  }, [ready, onReveal, onGone]);

  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delayBeforeRoll = reduced ? 200 : LOADER_START_MS;
    const travel = reduced ? 900 : TRAVEL_MS;
    const start = performance.now();
    let frame = 0;
    let arrivedAt = 0;
    let goneTimer = 0;
    let shown = 0;
    let last = start;
    let activated = false;
    let displayedProgress = "0.0000";
    let displayedYear = FROM_YEAR;

    const showProgress = (progress: number) => {
      const value = progress.toFixed(4);
      const year = Math.round(FROM_YEAR - progress * (FROM_YEAR - TO_YEAR));
      if (value !== displayedProgress) {
        track.style.setProperty("--progress", value);
        displayedProgress = value;
      }
      if (year !== displayedYear && yearRef.current) {
        yearRef.current.textContent = String(year);
        displayedYear = year;
      }
    };

    const reveal = (fromUserGesture: boolean) => {
      if (revealedRef.current) return;
      if (fromUserGesture) unlockAmbientAudioFromGesture();
      window.cancelAnimationFrame(frame);
      revealedRef.current = true;
      setRevealing(true);
      onRevealRef.current(fromUserGesture);
      goneTimer = window.setTimeout(() => onGoneRef.current(), reduced ? 240 : REVEAL_MS);
    };

    const tick = (now: number) => {
      const elapsed = now - start;
      const travelElapsed = Math.max(0, elapsed - delayBeforeRoll);

      if (travelElapsed > 0 && !activated) {
        activated = true;
        setLoaderActive(true);
      }

      if (travelElapsed > 0) {
        const t = Math.min(travelElapsed / travel, 1);
        // Smooth deceleration as the rolling dinar approaches 319 CE.
        let target = 1 - (1 - t) ** 3;
        const mayArrive = readyRef.current || elapsed >= MAX_WAIT_MS;
        if (!mayArrive) target = Math.min(target, HOLD_AT);
        shown += (target - shown) * (1 - Math.exp(-(now - last) / 90));
        if (target - shown < 0.0006) shown = target;
        showProgress(shown);

        if (shown >= 1) {
          if (!arrivedAt) arrivedAt = now;
          if (now - arrivedAt >= ARRIVAL_HOLD_MS) {
            reveal(false);
            return;
          }
        }
      }
      last = now;
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    const hurry = () => {
      showProgress(1);
      reveal(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if (revealedRef.current) return;
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        hurry();
      }
    };
    root.addEventListener("pointerdown", hurry);
    window.addEventListener("keydown", onKey);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(goneTimer);
      root.removeEventListener("pointerdown", hurry);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-opening-screen
      data-phase={revealing ? "reveal" : "idle"}
    >
      <div className={styles.veil}>
        <span className={styles.frame} aria-hidden="true" />

        <div className={styles.stage}>
          <div className={styles.coin} aria-hidden="true">
            <span className={styles.coinFace} />
            <span className={styles.coinGlint} />
          </div>

          <h1 className={styles.title}>Remnants of the Gupta Age</h1>

          <p className={styles.period}>
            <span className={styles.rule} aria-hidden="true" />
            319–675 CE
            <span className={styles.rule} aria-hidden="true" />
          </p>

          <p className={styles.brahmi} aria-label="Śrī-Candragupta, in Gupta Brahmi script">
            <GuptaBrahmiWord />
          </p>

          <p className={styles.lead}>
            Explore the world of the Guptas through temples, caves, stupas, pillars, ancient cities,
            and dated inscriptions across the Indian subcontinent.
          </p>

          <figure className={styles.epigraph}>
            <blockquote>
              His armies seized a rival king while he took his ease in the city named Pushpa.
            </blockquote>
            <figcaption>Of Samudragupta · Allahabad pillar inscription</figcaption>
          </figure>
        </div>

        <OpeningHorizon />

        <div
          className={styles.loader}
          data-active={loaderActive || undefined}
          role="status"
          aria-label="Taking you back to 319 CE"
        >
          <div className={styles.loaderHead} aria-hidden="true">
            <span className={styles.loaderLabel}>Taking you back</span>
            <span className={styles.loaderYear}>
              <span ref={yearRef}>{FROM_YEAR}</span> <small>CE</small>
            </span>
          </div>
          <div ref={trackRef} className={styles.track} aria-hidden="true">
            <span className={styles.trackFill} />
            <span className={styles.roller}>
              <span className={styles.rollerCoin} />
            </span>
          </div>
          <div className={styles.trackEnds} aria-hidden="true">
            <span>319 CE</span>
            <span>2026</span>
          </div>
        </div>
      </div>
      <span className={styles.irisRing} aria-hidden="true" />
    </div>
  );
}
