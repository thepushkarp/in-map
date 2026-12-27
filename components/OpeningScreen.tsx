"use client";

import { useEffect, useRef, useState } from "react";
import { unlockAmbientAudioFromGesture } from "@/lib/ambient-audio";
import { GuptaBrahmiWord } from "./GuptaBrahmi";
import styles from "./OpeningScreen.module.css";

/** The journey runs backwards from the present year to the first year of the Gupta era. */
const FROM_YEAR = 2026;
const TO_YEAR = 319;
/** How long the years take to run back when the map behind is ready. */
const TRAVEL_MS = 2800;
/** Never hold the map longer than this even on slow networks. */
const MAX_WAIT_MS = 8500;
/** A brief beat on "319 CE" before the iris opens. */
const ARRIVAL_HOLD_MS = 340;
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
 * Gupta shakha brass corners, Samudragupta's lyrist dinar, gold-line monument silhouettes along
 * the horizon, the Allahabad pillar epigraph, and a reverse-chronology 2026 -> 319 CE slider with
 * a rolling dinar coin while the map draws behind. Clicking or pressing a key skips immediately.
 */
export default function OpeningScreen({ ready, onReveal, onGone }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLSpanElement>(null);
  const readyRef = useRef(ready);
  const hurryRef = useRef(false);
  const revealedRef = useRef(false);
  const onRevealRef = useRef(onReveal);
  const onGoneRef = useRef(onGone);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    readyRef.current = ready;
    onRevealRef.current = onReveal;
    onGoneRef.current = onGone;
  }, [ready, onReveal, onGone]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const travel = reduced ? 1100 : TRAVEL_MS;
    const start = performance.now();
    let frame = 0;
    let arrivedAt = 0;
    let goneTimer = 0;
    let shown = 0;
    let last = start;

    const reveal = (fromUserGesture: boolean) => {
      if (fromUserGesture) unlockAmbientAudioFromGesture();
      if (revealedRef.current) return;
      revealedRef.current = true;
      setRevealing(true);
      onRevealRef.current(fromUserGesture);
      goneTimer = window.setTimeout(() => onGoneRef.current(), reduced ? 240 : REVEAL_MS);
    };

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(elapsed / travel, 1);
      // Fast through modern centuries, easing smoothly as the Gupta era approaches.
      let target = 1 - (1 - t) ** 3;
      const mayArrive = readyRef.current || hurryRef.current || elapsed >= MAX_WAIT_MS;
      if (!mayArrive) target = Math.min(target, HOLD_AT);
      shown += (target - shown) * (1 - Math.exp(-(now - last) / 95));
      last = now;
      if (target - shown < 0.0006) shown = target;
      const progress = shown;
      const year = Math.round(FROM_YEAR - progress * (FROM_YEAR - TO_YEAR));
      root.style.setProperty("--progress", progress.toFixed(4));
      if (yearRef.current) yearRef.current.textContent = String(year);

      if (progress >= 1) {
        if (!arrivedAt) arrivedAt = now;
        if (hurryRef.current || now - arrivedAt >= ARRIVAL_HOLD_MS) {
          reveal(false);
          return;
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    const hurry = () => {
      hurryRef.current = true;
      window.cancelAnimationFrame(frame);
      root.style.setProperty("--progress", "1");
      if (yearRef.current) yearRef.current.textContent = String(TO_YEAR);
      reveal(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        hurry();
      }
    };
    root.addEventListener("pointerdown", hurry);
    window.addEventListener("keydown", onKey);

    return () => {
      window.cancelAnimationFrame(frame);
      if (!revealedRef.current) window.clearTimeout(goneTimer);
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

        {/* Concentric beaded brass rings slowly rotating behind the dinar */}
        <svg className={styles.rings} viewBox="-500 -500 1000 1000" aria-hidden="true">
          <circle r="298" className={styles.ringBeads} />
          <circle r="352" className={styles.ringLine} />
          <circle r="452" className={styles.ringBeadsFar} />
        </svg>

        {/* Monuments of the Gupta age drawn in gold line along the horizon */}
        <svg
          className={styles.horizon}
          viewBox="0 0 1680 380"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <g className={styles.monuments}>
            {/* Sanchi, Temple 17: flat-roofed shrine with four-pillared porch */}
            <path
              pathLength={1}
              transform="translate(-60 0)"
              style={{ animationDelay: "0.35s" }}
              d="M96 356H352V340H96Z M214 340V250H328V340 M206 250H336V240H206Z M254 340V288H288V340 M128 340V266 M150 340V266 M172 340V266 M194 340V266 M122 266H202V256H122Z M116 256H208V246H116Z"
            />
            {/* Iron pillar of Chandra */}
            <path
              pathLength={1}
              transform="translate(-100 0)"
              style={{ animationDelay: "0.55s" }}
              d="M436 356L441 150 M462 356L457 150 M434 150Q449 120 464 150Z M439 122H459V114H439Z M442 114H456V106H442Z M444 106H454V92H444Z M424 356H474"
            />
            {/* Brick shikhara temple (Bhitargaon / Deogarh) */}
            <path
              pathLength={1}
              transform="translate(-180 0)"
              style={{ animationDelay: "0.7s" }}
              d="M560 356H760V334H560Z M580 334H740V322H580Z M606 322V236H714V322 M642 322V270H678V322 M634 270H686 M606 236C612 178 634 122 660 88C686 122 708 178 714 236 M616 204H704 M626 172H694 M637 142H683 M648 114H672 M646 88Q660 76 674 88Q660 96 646 88 M660 78V58 M656 58H664"
            />
            {/* Dhamek stupa at Sarnath */}
            <path
              pathLength={1}
              transform="translate(100 0)"
              style={{ animationDelay: "0.85s" }}
              d="M1010 356H1190V338H1010Z M1026 338V258H1174V338 M1026 300H1174 M1026 284H1174 M1052 338V314Q1062 302 1072 314V338 M1090 338V314Q1100 302 1110 314V338 M1128 338V314Q1138 302 1148 314V338 M1044 258V196Q1100 132 1156 196V258"
            />
            {/* Rock-cut chaitya hall (Ajanta / Udayagiri) */}
            <path
              pathLength={1}
              transform="translate(90 0)"
              style={{ animationDelay: "1.0s" }}
              d="M1240 356V262L1262 232L1300 214L1338 196L1380 206L1412 230L1430 262V356 M1262 356V292H1408V356 M1298 356V292 M1335 356V292 M1372 356V292 M1305 270Q1300 226 1335 222Q1370 226 1365 270 M1318 270Q1318 240 1335 238Q1352 240 1352 270 M1296 270H1374"
            />
            {/* Mahabodhi temple tower at Bodh Gaya */}
            <path
              pathLength={1}
              transform="translate(88 0)"
              style={{ animationDelay: "1.15s" }}
              d="M1468 356H1580V336H1468Z M1482 336L1508 124H1540L1566 336 M1487 296H1561 M1492 256H1556 M1497 216H1551 M1502 176H1546 M1506 144H1542 M1512 124Q1524 110 1536 124 M1524 112V88 M1519 96H1529 M1512 336V310H1536V336"
            />
          </g>
          <path className={styles.ground} pathLength={1} d="M0 357H1680" />
        </svg>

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

        <div className={styles.loader} role="status" aria-label="Taking you back to 319 CE">
          <div className={styles.loaderHead} aria-hidden="true">
            <span className={styles.loaderLabel}>Taking you back</span>
            <span className={styles.loaderYear}>
              <span ref={yearRef}>{FROM_YEAR}</span> <small>CE</small>
            </span>
          </div>
          <div className={styles.track} aria-hidden="true">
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
