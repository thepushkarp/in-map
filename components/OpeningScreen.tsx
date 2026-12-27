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

        {/* Architectural gold-line elevations of six Gupta-age monuments along the horizon */}
        <svg
          className={styles.horizon}
          viewBox="0 0 1680 380"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <g className={styles.monumentsFill}>
            {/* Subtle translucent architectural fills grounding each silhouette */}
            <path d="M52 356H316V334H290V234H168V252H78V334H52Z" />
            <path d="M350 356L359 148L373 148L382 356Z" />
            <path d="M402 356H598V324H554V234C548 176 526 122 500 84C474 122 452 176 446 234V324H402Z" />
            <path d="M1086 356H1282V340H1266V256V198Q1184 124 1102 198V256V340H1086Z" />
            <path d="M1324 356V268C1324 222 1368 198 1421 186C1474 198 1518 222 1518 268V356Z" />
            <path d="M1552 356H1672V334H1654L1626 118H1598L1570 334H1552Z" />
          </g>

          <g className={styles.monuments}>
            {/* 1. Sāñcī Temple 17: stepped adhiṣṭhāna plinth, four bell-capital porch columns, flat sanctum */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.25s" }}
              d="M48 356H318V344H48Z M62 344V334H304V344 M170 334V242H290V334 M160 242H298V234H160Z M166 234H292V226H166Z M208 334V274H252V334 M200 274H260 M86 334V262 M112 334V262 M138 334V262 M162 334V262 M76 262H170V253H76Z M70 253H172V245H70Z"
            />
            {/* 2. Mehraulī Iron Pillar of Candra: tapered shaft, inverted-lotus bell capital, āmalaka & abacus */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.4s" }}
              d="M342 356H390 M349 356V346H383V356 M355 346L360 154 M377 346L372 154 M352 154C353 136 360 128 366 128C372 128 379 136 380 154Z M356 128H376V121H356Z M353 121C353 114 358 112 366 112C374 112 379 114 379 121Z M356 112H376V102H356Z"
            />
            {/* 3. Bhitargāon / Deogaṛh śikhara temple: terraced jagatī, stepped portal, curvilinear rekha spire, āmalaka & kalaśa */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.55s" }}
              d="M398 356H602V338H398Z M416 338V324H584V338 M444 324V234H556V324 M478 324V266H522V324 M470 266H530 M444 234C450 174 471 118 488 86H512C529 118 550 174 556 234 M484 80C484 74 491 71 500 71C509 71 516 74 516 80C516 85 509 87 500 87C491 87 484 85 484 80Z M494 71C493 64 497 59 500 54C503 59 507 64 506 71Z"
            />
            {/* 4. Sārnāth Dhamekh Stūpa: cylindrical plinth, carved niche drum, dome, harmikā & chattrāvalī spire */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.7s" }}
              d="M1082 356H1286V340H1082Z M1100 340V256H1268V340 M1114 256V198Q1184 126 1254 198V256 M1166 156H1202V141H1166Z M1184 141V112 M1171 132H1197 M1175 124H1193 M1179 117H1189"
            />
            {/* 5. Ajaṇṭā Cave 19 caitya hall: ogee kūḍu façade, pillared portico & ribbed horseshoe gavākṣa */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.85s" }}
              d="M1320 356V268C1320 226 1356 202 1404 194C1414 192 1418 188 1421 182C1424 188 1428 192 1438 194C1486 202 1522 226 1522 268V356 M1342 356V288H1500V356 M1380 356V288 M1462 356V288 M1388 268C1384 226 1402 208 1421 206C1440 208 1458 226 1454 268 M1378 268H1464"
            />
            {/* 6. Bodh Gayā Mahābodhi tower: terraced base, corner turrets, pyramidal spire, āmalaka & stūpa finial */}
            <path
              pathLength={1}
              style={{ animationDelay: "1.0s" }}
              d="M1550 356H1674V336H1550Z M1566 336L1596 120H1628L1658 336 M1597 115C1597 110 1604 107 1612 107C1620 107 1627 110 1627 115C1627 119 1620 121 1612 121C1604 121 1597 119 1597 115Z M1606 107C1606 98 1609 93 1612 87C1615 93 1618 98 1618 107Z M1598 336V302H1626V336"
            />
          </g>

          {/* Fine architectural inner moldings, capitals, niche arches, and spire tiers */}
          <g className={styles.monumentsDetail}>
            {/* Sāñcī bell capitals, plinth bases & stepped śākhā inner doorway */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.45s" }}
              d="M79 268H93 M105 268H119 M131 268H145 M155 268H169 M81 329H91 M107 329H117 M133 329H143 M216 334V282H244V334 M170 288H208 M252 288H290"
            />
            {/* Mehraulī lotus flutes & inscription band */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.6s" }}
              d="M358 152V137 M366 152V131 M374 152V137 M357 254H375 M357 264H375"
            />
            {/* Bhitargāon bhūmi tiers, central gavākṣa ribs & inner sanctuary portal */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.75s" }}
              d="M452 206H548 M461 178H539 M470 150H530 M480 122H520 M488 99H512 M492 206Q500 192 508 206 M493 178Q500 166 507 178 M494 150Q500 139 506 150 M458 282V316 M542 282V316 M488 324V278H512V324"
            />
            {/* Dhamekh carved scroll bands, harmikā railing & Buddha niches */}
            <path
              pathLength={1}
              style={{ animationDelay: "0.9s" }}
              d="M1100 296H1268 M1100 278H1268 M1174 156V141 M1184 156V141 M1194 156V141 M1124 340V310Q1136 296 1148 310V340 M1172 340V310Q1184 296 1196 310V340 M1220 340V310Q1232 296 1244 310V340"
            />
            {/* Ajaṇṭā inner gavākṣa timber ribs & rock-cut votive stūpa inside hall */}
            <path
              pathLength={1}
              style={{ animationDelay: "1.05s" }}
              d="M1400 268C1398 238 1409 224 1421 222C1433 224 1444 238 1442 268 M1421 206V222 M1399 235L1411 243 M1443 235L1431 243 M1393 252L1407 255 M1449 252L1435 255 M1405 356V328Q1421 306 1437 328V356 M1415 316H1427V311H1415Z M1421 311V304"
            />
            {/* Mahābodhi horizontal niche tiers, corner miniature śikharas & sanctum arch */}
            <path
              pathLength={1}
              style={{ animationDelay: "1.15s" }}
              d="M1556 336L1562 294H1568L1572 336 M1652 336L1656 294H1662L1668 336 M1572 296H1652 M1577 260H1647 M1582 224H1642 M1587 188H1637 M1592 154H1632 M1604 296V266Q1612 258 1620 266V296 M1606 224V196Q1612 189 1618 196V224 M1607 154V132"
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
