"use client";

import type { RefObject } from "react";
import styles from "./AtlasMap.module.css";

type Props = {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  /** The scale's distance text. The map writes to it directly on every move, so React never re-renders per frame. */
  scaleLabelRef: RefObject<HTMLSpanElement | null>;
};

export default function MapControls({ onZoomIn, onZoomOut, onReset, scaleLabelRef }: Props) {
  return (
    <div className={styles.column}>
      <div className={styles.controls} role="group" aria-label="Map zoom">
        <button type="button" onClick={onZoomIn} aria-label="Zoom in" title="Zoom in">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" fill="none" />
          </svg>
        </button>
        <button type="button" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M4.5 10h11" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" fill="none" />
          </svg>
        </button>
        <button type="button" onClick={onReset} aria-label="Show the whole subcontinent" title="Show the whole subcontinent">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path
              d="M4.5 8V4.5H8M15.5 8V4.5H12M4.5 12v3.5H8M15.5 12v3.5H12"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </button>
      </div>

      {/* Classic alternating 4-division cartographic scale bar matching SCALE_WIDTH_PX (56px). */}
      <div className={styles.scale} aria-hidden="true">
        <span ref={scaleLabelRef} className={styles.scaleLabel} />
        <svg className={styles.scaleBarSvg} viewBox="0 0 58 9" width="58" height="9">
          {/* Fine vertical end ticks rising to 8px */}
          <line x1="1" y1="0.5" x2="1" y2="8.5" stroke="var(--ink)" strokeWidth="1" />
          <line x1="29" y1="2" x2="29" y2="8.5" stroke="var(--ink)" strokeWidth="0.75" />
          <line x1="57" y1="0.5" x2="57" y2="8.5" stroke="var(--ink)" strokeWidth="1" />
          {/* Four alternating 14px ink/paper divisions */}
          <rect x="1" y="3.5" width="14" height="4.5" fill="var(--ink)" stroke="var(--ink)" strokeWidth="0.7" />
          <rect x="15" y="3.5" width="14" height="4.5" fill="var(--paper)" stroke="var(--ink)" strokeWidth="0.7" />
          <rect x="29" y="3.5" width="14" height="4.5" fill="var(--ink)" stroke="var(--ink)" strokeWidth="0.7" />
          <rect x="43" y="3.5" width="14" height="4.5" fill="var(--paper)" stroke="var(--ink)" strokeWidth="0.7" />
        </svg>
      </div>
    </div>
  );
}
