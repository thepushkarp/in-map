"use client";

import { useEffect, useRef } from "react";
import styles from "./OpeningScreen.module.css";

const BRAHMI_SRI_CANDRAGUPTA =
  "\u{11030}\u{11046}\u{1102D}\u{1103B}\u{11018}\u{11026}\u{11046}\u{11024}\u{11046}\u{1102D}\u{11015}\u{1103C}\u{11027}\u{11046}\u{11022}";

type Props = {
  /** True once the map behind is drawn; the veil then thins so the map shows through. */
  mapReady: boolean;
  siteCount: number;
  onExplore: () => void;
  onJourney: () => void;
  onOpenBrahmi: () => void;
};

/**
 * First thing a visitor sees: the name of the atlas, the Brahmi signature of Chandragupta II,
 * one sentence on what is inside, and two ways in. The map comes into view behind it.
 */
export default function OpeningScreen({ mapReady, siteCount, onExplore, onJourney, onOpenBrahmi }: Props) {
  const exploreRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    exploreRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className={styles.veil}
      data-ready={mapReady}
      role="dialog"
      aria-modal="true"
      aria-labelledby="opening-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") onExplore();
      }}
    >
      <div className={styles.card}>
        <p id="opening-title" className={styles.title}>
          Remnants of the Gupta Age
        </p>
        <p className={styles.period}>319–675 CE</p>
        <button
          type="button"
          className={styles.brahmi}
          lang="sa-Brah"
          aria-label="Śrī-Candragupta in Brahmi letters. Read the letters one by one"
          onClick={onOpenBrahmi}
        >
          {BRAHMI_SRI_CANDRAGUPTA}
        </button>
        <p className={styles.lead}>
          Explore the world of the Guptas through {siteCount} monuments, inscriptions and
          archaeological remains.
        </p>
        <div className={styles.actions}>
          <button ref={exploreRef} type="button" className={styles.primary} onClick={onExplore}>
            Explore the map
          </button>
          <button type="button" className={styles.secondary} onClick={onJourney}>
            Follow a historical journey
          </button>
        </div>
      </div>
    </div>
  );
}
