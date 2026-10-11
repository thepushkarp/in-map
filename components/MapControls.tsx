"use client";

import styles from "./AtlasMap.module.css";

type Props = {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
};

export default function MapControls({ onZoomIn, onZoomOut, onReset }: Props) {
  return (
    <div className={styles.controls} role="group" aria-label="Map zoom">
      <button type="button" onClick={onZoomIn} aria-label="Zoom in">
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" fill="none" />
        </svg>
      </button>
      <button type="button" onClick={onZoomOut} aria-label="Zoom out">
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M4 10h12" stroke="currentColor" strokeWidth="1.8" fill="none" />
        </svg>
      </button>
      <button type="button" onClick={onReset} aria-label="Show all of India">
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
  );
}
