"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./MapLayers.module.css";

export type LayerId = "monuments" | "inscriptions" | "cities" | "boundaries" | "kingdoms";
export type LayerState = Readonly<Record<LayerId, boolean>>;

export const ALL_SITES_LAYERS: LayerState = {
  monuments: true,
  inscriptions: true,
  cities: true,
  boundaries: false,
  kingdoms: false,
};

/** The clean political view: only the Gupta extent and the kingdoms around it, with their names. */
export const POLITICAL_LAYERS: LayerState = {
  monuments: false,
  inscriptions: false,
  cities: false,
  boundaries: true,
  kingdoms: true,
};

export function isPoliticalView(layers: LayerState): boolean {
  return (layers.boundaries || layers.kingdoms) && !layers.monuments && !layers.inscriptions;
}

const LAYER_ROWS: readonly { id: LayerId; label: string; hint: string }[] = [
  { id: "monuments", label: "Monuments", hint: "Temples, caves, stupas, monasteries, pillars and other remains" },
  { id: "inscriptions", label: "Inscriptions", hint: "Places where inscribed records were found" },
  { id: "cities", label: "Ancient cities", hint: "Important towns of the period" },
  { id: "boundaries", label: "Political boundaries", hint: "Approximate extent of Gupta rule in the chosen reign" },
  { id: "kingdoms", label: "Contemporary kingdoms", hint: "Vakatakas, Western Kshatrapas and others, by reign" },
];

type Props = {
  layers: LayerState;
  onToggleLayer: (id: LayerId) => void;
  political: boolean;
  onTogglePolitical: () => void;
  disabled?: boolean;
};

/** Side controls: the "India in the age of the Guptas" view and the Layers switches. */
export default function MapLayers({
  layers,
  onToggleLayer,
  political,
  onTogglePolitical,
  disabled = false,
}: Props) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.root} inert={disabled}>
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
        <span>{political ? "Back to the monuments" : "India in the age of the Guptas"}</span>
      </button>

      <button
        ref={buttonRef}
        type="button"
        className={styles.layersButton}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="m10 3 7 3.6-7 3.6-7-3.6L10 3Z" />
          <path d="m3 10 7 3.6 7-3.6M3 13.4 10 17l7-3.6" />
        </svg>
        <span>Layers</span>
      </button>

      {open ? (
        <fieldset id={panelId} className={styles.panel}>
          <legend className={styles.legend}>Show on the map</legend>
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
            Boundaries are approximate. Choose a ruler under “Explore reigns” to see another reign.
          </p>
        </fieldset>
      ) : null}
    </div>
  );
}
