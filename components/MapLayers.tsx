"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./MapLayers.module.css";

export type LayerId = "monuments" | "inscriptions" | "cities" | "modernStates" | "boundaries" | "kingdoms";
export type LayerState = Readonly<Record<LayerId, boolean>>;

export const ALL_SITES_LAYERS: LayerState = {
  monuments: true,
  inscriptions: true,
  cities: true,
  modernStates: false,
  boundaries: false,
  kingdoms: false,
};

/** The clean political view: only the Gupta extent and the kingdoms around it, with their names. */
export const POLITICAL_LAYERS: LayerState = {
  monuments: false,
  inscriptions: false,
  cities: false,
  modernStates: false,
  boundaries: true,
  kingdoms: true,
};

export function isPoliticalView(layers: LayerState): boolean {
  return (layers.boundaries || layers.kingdoms) && !layers.monuments && !layers.inscriptions;
}

const LAYER_ROWS: readonly { id: Extract<LayerId, "monuments" | "inscriptions" | "cities" | "modernStates">; label: string; hint: string }[] = [
  { id: "monuments", label: "Monuments", hint: "Temples, caves, stupas, monasteries, pillars and other remains" },
  { id: "inscriptions", label: "Inscriptions", hint: "Places where inscribed records were found (including inscribed pillars and caves)" },
  { id: "cities", label: "Ancient cities", hint: "Important towns and capitals of the period" },
  { id: "modernStates", label: "Modern Indian states", hint: "Present-day Indian state and union territory boundaries" },
];

type PoliticalButtonProps = {
  political: boolean;
  onTogglePolitical: () => void;
  disabled?: boolean;
};

/** Top-left shortcut to view India at the peak of the Gupta Empire (Chandragupta II). */
export default function MapLayers({
  political,
  onTogglePolitical,
  disabled = false,
}: PoliticalButtonProps) {
  return (
    <div className={styles.root} inert={disabled}>
      <button
        type="button"
        className={styles.political}
        aria-pressed={political}
        onClick={onTogglePolitical}
      >
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 5.5 7.5 4l5 1.8L17 4v10.5L12.5 16l-5-1.8L3 16V5.5Z" />
          <path d="M7.5 4v10.2M12.5 5.8V16" />
        </svg>
        <span>{political ? "Back to all monuments" : "India at the peak of Gupta Empire"}</span>
      </button>
    </div>
  );
}

type LayersControlProps = {
  layers: LayerState;
  onToggleLayer: (id: LayerId) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
};

/** Bottom-left Layers button and upward-opening popover anchored above the music control. */
export function LayersControl({
  layers,
  onToggleLayer,
  open: controlledOpen,
  onOpenChange,
  disabled = false,
}: LayersControlProps) {
  const panelId = useId();
  const headingId = useId();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      if (controlledOpen === undefined) setUncontrolledOpen(false);
      onOpenChange?.(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (controlledOpen === undefined) setUncontrolledOpen(false);
      onOpenChange?.(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [controlledOpen, onOpenChange, open]);

  return (
    <div ref={rootRef} className={styles.layersWrap} inert={disabled}>
      {open ? (
        <div id={panelId} className={styles.panel} role="group" aria-labelledby={headingId}>
          <p id={headingId} className={styles.legend}>Show on the map</p>
          {LAYER_ROWS.map((row) => (
            <label key={row.id} className={styles.row}>
              <input
                type="checkbox"
                checked={layers[row.id]}
                onChange={() => onToggleLayer(row.id)}
              />
              <span>
                <span className={styles.rowLabel}>{row.label}</span>
                <span className={styles.rowHint}>{row.hint}</span>
              </span>
            </label>
          ))}
          <p className={styles.note}>
            Political boundaries and contemporary kingdoms can be toggled from “Explore reigns” along the bottom.
          </p>
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        className={styles.layersButton}
        aria-label="Map layers"
        aria-expanded={open}
        aria-controls={panelId}
        data-tooltip="Map layers"
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="m10 3 7 3.6-7 3.6-7-3.6L10 3Z" />
          <path d="m3 10 7 3.6 7-3.6M3 13.4 10 17l7-3.6" />
        </svg>
        <span className={styles.layersLabel}>Layers</span>
      </button>
    </div>
  );
}
