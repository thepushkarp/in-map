"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./OpeningScreen.module.css";

const BRAHMI_SRI_CANDRAGUPTA =
  "\u{11030}\u{11046}\u{1102D}\u{1103B}\u{11018}\u{11026}\u{11046}\u{11024}\u{11046}\u{1102D}\u{11015}\u{1103C}\u{11027}\u{11046}\u{11022}";

/** Minimum beat on the title plate so the loading rule finishes cleanly without flashing. */
const MIN_DISPLAY_MS = 1050;
/** Never hold the map longer than this even on slow networks. */
const MAX_WAIT_MS = 3800;
/** Fade-out transition duration matching CSS. */
const REVEAL_MS = 320;

type Props = {
  siteCount: number;
  /** True once the map behind is drawn. */
  ready: boolean;
  /** Called as the plate begins to fade away: the map may settle and audio may begin. */
  onReveal: (fromUserGesture: boolean) => void;
  /** Called when the fade finishes and this screen can unmount. */
  onGone: () => void;
};

/**
 * Opening cartographic title plate styled in the atlas's own museum-folio system:
 * mineral-teal sea ground with fine graticule hairlines and a flat ivory plate framed by stepped
 * Gupta shakha corners, left-aligned Spectral typography, the Udayagiri Brahmi excerpt, and
 * Samudragupta's lyrist dinar specimen. Clears automatically once the map is ready.
 */
export default function OpeningScreen({ siteCount, ready, onReveal, onGone }: Props) {
  const readyRef = useRef(ready);
  const revealedRef = useRef(false);
  const mountedAtRef = useRef<number>(0);
  const onRevealRef = useRef(onReveal);
  const onGoneRef = useRef(onGone);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    readyRef.current = ready;
    onRevealRef.current = onReveal;
    onGoneRef.current = onGone;
  }, [ready, onReveal, onGone]);

  const triggerReveal = useCallback((fromUserGesture: boolean) => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setRevealing(true);
    onRevealRef.current(fromUserGesture);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => onGoneRef.current(), reduced ? 100 : REVEAL_MS);
  }, []);

  useEffect(() => {
    mountedAtRef.current = performance.now();
    const fallbackTimer = window.setTimeout(() => triggerReveal(false), MAX_WAIT_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        triggerReveal(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [triggerReveal]);

  useEffect(() => {
    if (!ready || revealedRef.current) return;
    const elapsed = performance.now() - mountedAtRef.current;
    const remaining = Math.max(200, MIN_DISPLAY_MS - elapsed);
    const timer = window.setTimeout(() => triggerReveal(false), remaining);
    return () => window.clearTimeout(timer);
  }, [ready, triggerReveal]);

  return (
    <div
      className={styles.root}
      data-opening-screen
      data-phase={revealing ? "reveal" : "idle"}
      data-ready={ready ? "true" : undefined}
      onClick={() => triggerReveal(true)}
    >
      <div className={styles.plate}>
        <div className={styles.inner}>
          <header className={styles.colophon}>
            <span className={styles.dates}>319–675 CE</span>
            <span className={styles.coords} aria-hidden="true">
              6°N–36°N · 66°E–97°E
            </span>
          </header>

          <div className={styles.body}>
            <div className={styles.copy}>
              <h1 className={styles.title}>Remnants of the Gupta Age</h1>

              <p
                className={styles.brahmiRow}
                lang="sa-Brah"
                aria-label="Śrī-Candragupta, in Brahmi letters"
              >
                <span className={styles.brahmi}>{BRAHMI_SRI_CANDRAGUPTA}</span>
                <span className={styles.brahmiGloss} lang="en">
                  Śrī-Candragupta
                </span>
              </p>

              <p className={styles.scope}>
                A cartographic catalogue of {siteCount} temples, caves, stupas, pillars and dated
                inscriptions across the Indian subcontinent.
              </p>
            </div>

            <figure className={styles.specimen}>
              <span className={styles.coin} aria-hidden="true">
                <span className={styles.coinFace} />
              </span>
              <figcaption className={styles.specimenCaption}>
                <span>Lyrist dinar</span>
                <span>Samudragupta</span>
              </figcaption>
            </figure>
          </div>

          <footer className={styles.footer} role="status" aria-live="polite">
            <div className={styles.loaderTrack} aria-hidden="true">
              <span className={styles.loaderBar} />
            </div>
            <div className={styles.footerMeta}>
              <span className={styles.status}>
                {ready ? "Opening the map…" : "Drawing the subcontinent…"}
              </span>
              <span className={styles.count}>{siteCount} entries</span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
