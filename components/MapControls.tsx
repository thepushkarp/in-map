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
        <button type="button" onClick={onZoomIn} aria-label="Zoom in" data-tooltip="Zoom in closer">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" fill="none" />
          </svg>
        </button>
        <button type="button" onClick={onZoomOut} aria-label="Zoom out" data-tooltip="Zoom out for a wider view">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M4.5 10h11" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" fill="none" />
          </svg>
        </button>
        <button
          type="button"
          onClick={onReset}
          aria-label="Show the whole subcontinent"
          data-tooltip="Reset view to the whole subcontinent"
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path
              d="M4.2 7.8V4.2h3.6M15.8 7.8V4.2h-3.6M4.2 12.2v3.6h3.6M15.8 12.2v3.6h-3.6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <rect x="9" y="9" width="2" height="2" transform="rotate(45 10 10)" fill="var(--geru)" />
          </svg>
        </button>
      </div>

      {/* Classic Survey-of-India alternating 4-division cartographic scale bar matching SCALE_WIDTH_PX (56px). */}
      <div className={styles.scale} aria-hidden="true">
        <span ref={scaleLabelRef} className={styles.scaleLabel} />
        <svg className={styles.scaleBarSvg} viewBox="0 0 58 10" width="58" height="10">
          {/* End risers and fine vermilion midpoint index */}
          <line x1="1" y1="0.5" x2="1" y2="9.2" stroke="var(--ink)" strokeWidth="1" />
          <line x1="29" y1="1.5" x2="29" y2="9.2" stroke="var(--geru)" strokeWidth="0.9" />
          <line x1="57" y1="0.5" x2="57" y2="9.2" stroke="var(--ink)" strokeWidth="1" />
          {/* Four alternating 14px ink & warm parchment ivory divisions */}
          <rect x="1" y="4.2" width="14" height="4.2" fill="var(--ink)" stroke="var(--ink)" strokeWidth="0.65" />
          <rect x="15" y="4.2" width="14" height="4.2" fill="var(--paper)" stroke="var(--ink)" strokeWidth="0.65" />
          <rect x="29" y="4.2" width="14" height="4.2" fill="var(--ink)" stroke="var(--ink)" strokeWidth="0.65" />
          <rect x="43" y="4.2" width="14" height="4.2" fill="var(--paper)" stroke="var(--ink)" strokeWidth="0.65" />
        </svg>
      </div>
    </div>
  );
}
