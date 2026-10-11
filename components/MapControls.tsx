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
            <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" fill="none" />
          </svg>
        </button>
        <button type="button" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M4 10h12" stroke="currentColor" strokeWidth="1.8" fill="none" />
          </svg>
        </button>
        <button type="button" onClick={onReset} aria-label="Show the whole subcontinent" title="Show the whole subcontinent">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path
              d="M4 8V4h4M16 8V4h-4M4 12v4h4M16 12v4h-4"
              stroke="currentColor"
              strokeWidth="1.8"
              fill="none"
            />
          </svg>
        </button>
      </div>

      {/* Decorative for assistive tech: a distance with no map to relate it to carries no meaning. */}
      <div className={styles.scale} aria-hidden="true">
        <span ref={scaleLabelRef} className={styles.scaleLabel} data-map-label />
        <span className={styles.scaleBar} />
      </div>
    </div>
  );
}
