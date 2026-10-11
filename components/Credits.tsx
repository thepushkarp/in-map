"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CREDITS } from "@/lib/credits";
import styles from "./AtlasMap.module.css";

/** An "i" button that opens a popover listing the map credits, closed by its x, by Escape or by the button again. */
export default function Credits() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const popoverId = useId();

  // Opening moves focus into the popover so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div className={styles.credits}>
      {open ? (
        <div
          id={popoverId}
          role="dialog"
          aria-labelledby={titleId}
          className={styles.creditsPopover}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            // Closes only the popover; without this the same keypress would also close an open place.
            event.stopPropagation();
            close();
          }}
        >
          <div className={styles.creditsHeader}>
            <h2 id={titleId} className={styles.creditsTitle}>
              Map credits
            </h2>
            <button ref={closeRef} type="button" className={styles.creditsClose} onClick={close} aria-label="Close map credits">
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
              </svg>
            </button>
          </div>
          <ul className={styles.creditsList}>
            {CREDITS.map((credit) => (
              <li key={credit.source}>
                {credit.subject}:{" "}
                <a href={credit.href} target="_blank" rel="noopener">
                  {credit.source}
                </a>
                {credit.note ? ` (${credit.note})` : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        className={styles.creditsButton}
        aria-label="Map credits"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" fill="none" />
          <circle cx="10" cy="6.2" r="1.15" fill="currentColor" />
          <path d="M10 9v5.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
