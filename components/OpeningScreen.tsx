"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./OpeningScreen.module.css";

const BRAHMI_SRI_CANDRAGUPTA =
  "\u{11030}\u{11046}\u{1102D}\u{1103B}\u{11018}\u{11026}\u{11046}\u{11024}\u{11046}\u{1102D}\u{11015}\u{1103C}\u{11027}\u{11046}\u{11022}";

/** The journey runs backwards from the present year to the first year of the Gupta era. */
const FROM_YEAR = 2026;
const TO_YEAR = 319;
/** How long the years take to run back when nothing holds them up. */
const TRAVEL_MS = 4800;
/** The count waits near the end, at most this long in all, for the map behind to be drawn. */
const MAX_WAIT_MS = 10000;
/** A beat on "319 CE" before the curtain opens. */
const ARRIVAL_HOLD_MS = 520;
/** Length of the opening of the curtain; matches the CSS. */
const REVEAL_MS = 1500;
/** Until the map is ready, the count stops short of the last few decades. */
const HOLD_AT = 0.955;

type Props = {
  siteCount: number;
  /** True once the map behind is drawn. */
  ready: boolean;
  /** Called as the curtain starts to open: the map may begin to move. */
  onReveal: () => void;
  /** Called when the curtain is fully open and this screen can be removed. */
  onGone: () => void;
};

/**
 * The opening of the atlas: a dark hall, a gold dinar of Samudragupta, the monuments of the age
 * drawn in gold line along the horizon, and the years running back from today to 319 CE while the
 * map is prepared behind. When the count arrives the curtain opens from the centre onto the map.
 * Nothing needs to be pressed; a press or a key simply opens it sooner.
 */
export default function OpeningScreen({ siteCount, ready, onReveal, onGone }: Props) {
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
    const travel = reduced ? 1400 : TRAVEL_MS;
    const start = performance.now();
    let frame = 0;
    let arrivedAt = 0;
    let goneTimer = 0;
    let shown = 0;
    let last = start;

    const reveal = () => {
      if (revealedRef.current) return;
      revealedRef.current = true;
      setRevealing(true);
      onRevealRef.current();
      goneTimer = window.setTimeout(() => onGoneRef.current(), reduced ? 320 : REVEAL_MS);
    };

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(elapsed / travel, 1);
      // Quick through the modern centuries, slowing as the Gupta age comes near.
      let target = 1 - (1 - t) ** 3;
      const mayArrive = readyRef.current || hurryRef.current || elapsed >= MAX_WAIT_MS;
      if (!mayArrive) target = Math.min(target, HOLD_AT);
      // The shown value follows the target smoothly, so the last decades are never skipped when a
      // slow map finally lets the count finish.
      shown += (target - shown) * (1 - Math.exp(-(now - last) / 110));
      last = now;
      if (target - shown < 0.0006) shown = target;
      const progress = shown;
      const year = Math.round(FROM_YEAR - progress * (FROM_YEAR - TO_YEAR));
      root.style.setProperty("--progress", progress.toFixed(4));
      if (yearRef.current) yearRef.current.textContent = String(year);

      if (progress >= 1) {
        if (!arrivedAt) arrivedAt = now;
        if (hurryRef.current || now - arrivedAt >= ARRIVAL_HOLD_MS) {
          reveal();
          return;
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    // A press or a key opens the curtain at once.
    const hurry = () => {
      hurryRef.current = true;
      window.cancelAnimationFrame(frame);
      root.style.setProperty("--progress", "1");
      if (yearRef.current) yearRef.current.textContent = String(TO_YEAR);
      reveal();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") hurry();
    };
    root.addEventListener("pointerdown", hurry);
    window.addEventListener("keydown", onKey);

    return () => {
      window.cancelAnimationFrame(frame);
      // The closing timer is left to run if the curtain is already opening.
      if (!revealedRef.current) window.clearTimeout(goneTimer);
      root.removeEventListener("pointerdown", hurry);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={rootRef} className={styles.root} data-opening-screen data-phase={revealing ? "reveal" : "travel"}>
      <div className={styles.veil}>
        {/* Beaded rings, as on the rim of a Gupta dinar. */}
        <svg className={styles.rings} viewBox="-500 -500 1000 1000" aria-hidden="true">
          <circle r="318" className={styles.ringBeads} />
          <circle r="352" className={styles.ringLine} />
          <circle r="452" className={styles.ringBeadsFar} />
        </svg>

        {/* The monuments of the age, drawn in gold line along the horizon. */}
        <svg
          className={styles.horizon}
          viewBox="0 0 1680 380"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <g className={styles.monuments}>
            {/* Sanchi, Temple 17: a flat-roofed shrine with a four-pillared porch */}
            <path pathLength={1} transform="translate(-60 0)" style={{ animationDelay: "0.5s" }} d="M96 356H352V340H96Z M214 340V250H328V340 M206 250H336V240H206Z M254 340V288H288V340 M128 340V266 M150 340V266 M172 340V266 M194 340V266 M122 266H202V256H122Z M116 256H208V246H116Z" />
            {/* The iron pillar of Chandra */}
            <path pathLength={1} transform="translate(-100 0)" style={{ animationDelay: "0.8s" }} d="M436 356L441 150 M462 356L457 150 M434 150Q449 120 464 150Z M439 122H459V114H439Z M442 114H456V106H442Z M444 106H454V92H444Z M424 356H474" />
            {/* A brick temple with a curved tower, as at Bhitargaon and Deogarh */}
            <path pathLength={1} transform="translate(-180 0)" style={{ animationDelay: "1.0s" }} d="M560 356H760V334H560Z M580 334H740V322H580Z M606 322V236H714V322 M642 322V270H678V322 M634 270H686 M606 236C612 178 634 122 660 88C686 122 708 178 714 236 M616 204H704 M626 172H694 M637 142H683 M648 114H672 M646 88Q660 76 674 88Q660 96 646 88 M660 78V58 M656 58H664" />
            {/* The Dhamek stupa at Sarnath */}
            <path pathLength={1} transform="translate(100 0)" style={{ animationDelay: "1.2s" }} d="M1010 356H1190V338H1010Z M1026 338V258H1174V338 M1026 300H1174 M1026 284H1174 M1052 338V314Q1062 302 1072 314V338 M1090 338V314Q1100 302 1110 314V338 M1128 338V314Q1138 302 1148 314V338 M1044 258V196Q1100 132 1156 196V258" />
            {/* A rock-cut hall with a horseshoe window, as at Ajanta and Udayagiri */}
            <path pathLength={1} transform="translate(90 0)" style={{ animationDelay: "1.4s" }} d="M1240 356V262L1262 232L1300 214L1338 196L1380 206L1412 230L1430 262V356 M1262 356V292H1408V356 M1298 356V292 M1335 356V292 M1372 356V292 M1305 270Q1300 226 1335 222Q1370 226 1365 270 M1318 270Q1318 240 1335 238Q1352 240 1352 270 M1296 270H1374" />
            {/* The tower of the Mahabodhi temple at Bodh Gaya */}
            <path pathLength={1} transform="translate(88 0)" style={{ animationDelay: "1.6s" }} d="M1468 356H1580V336H1468Z M1482 336L1508 124H1540L1566 336 M1487 296H1561 M1492 256H1556 M1497 216H1551 M1502 176H1546 M1506 144H1542 M1512 124Q1524 110 1536 124 M1524 112V88 M1519 96H1529 M1512 336V310H1536V336" />
          </g>
          <path className={styles.ground} pathLength={1} d="M0 357H1680" />
        </svg>

        <div className={styles.stage}>
          <div className={styles.coin} aria-hidden="true">
            <span className={styles.coinFace} />
            <span className={styles.coinGlint} />
          </div>

          <p className={styles.title}>Remnants of the Gupta Age</p>
          <p className={styles.period}>
            <span className={styles.rule} aria-hidden="true" />
            319–675 CE
            <span className={styles.rule} aria-hidden="true" />
          </p>
          <p className={styles.brahmi} lang="sa-Brah" aria-label="Śrī-Candragupta, in Brahmi letters">
            {BRAHMI_SRI_CANDRAGUPTA}
          </p>
          <p className={styles.lead}>
            Explore the world of the Guptas through {siteCount} monuments, inscriptions and
            archaeological remains.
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
