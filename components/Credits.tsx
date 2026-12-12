"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CREDITS } from "@/lib/credits";
import { SITE_CATEGORIES } from "@/lib/site-icons";
import SiteCategoryIcon from "./SiteCategoryIcon";
import styles from "./AtlasMap.module.css";

type Props = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export default function Credits({ open: controlledOpen, onOpenChange }: Props = {}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setUncontrolledOpen(next);
  };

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
            // Closes only the popover; without this the same keypress would also close an open site.
            event.stopPropagation();
            close();
          }}
        >
          <div className={styles.creditsHeader}>
            <h2 id={titleId} className={styles.creditsTitle}>
              Map key &amp; credits
            </h2>
            <button
              ref={closeRef}
              type="button"
              className={styles.creditsClose}
              onClick={close}
              aria-label="Close map key and credits"
              title="Close map key and credits"
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
              </svg>
            </button>
          </div>

          <div className={styles.creditsKey}>
            <span>
              <svg className={styles.keySwatch} viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <circle cx="9" cy="9" r="5" fill="var(--geru)" />
              </svg>
              Gupta-period
            </span>
            <span>
              <svg className={styles.keySwatch} viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <circle cx="9" cy="9" r="5" fill="var(--regional)" />
                <path d="M5.6 11.4 A4.2 4.2 0 0 0 12.4 11.4" fill="none" stroke="var(--paper)" strokeWidth="1" strokeLinecap="round" />
              </svg>
              Regional / later
            </span>
            <span>
              <svg className={styles.keySwatch} viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <circle cx="9" cy="9" r="7.2" fill="var(--paper)" stroke="var(--selection-halo)" strokeWidth="1.5" />
                <circle cx="9" cy="9" r="4.3" fill="var(--geru)" stroke="var(--paper)" strokeWidth="1.1" />
              </svg>
              Selected site
            </span>
            <span>
              <svg className={styles.keySwatch} viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <circle cx="9" cy="9" r="7.4" fill="none" stroke="var(--ink)" strokeWidth="1.15" strokeOpacity="0.65" />
                <circle cx="9" cy="9" r="4.8" fill="var(--ink)" stroke="var(--paper)" strokeWidth="1.2" />
              </svg>
              Mixed cluster
            </span>
            <span>
              <svg className={styles.keySwatch} viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <circle
                  cx="9"
                  cy="9"
                  r="7.4"
                  fill="var(--brass)"
                  fillOpacity="0.22"
                  stroke="var(--brass)"
                  strokeWidth="1.1"
                />
                <circle cx="9" cy="9" r="3.8" fill="var(--geru)" stroke="var(--paper)" strokeWidth="1.1" />
              </svg>
              Approx. locality
            </span>
          </div>

          <div className={styles.creditsIconKey} aria-label="Site type icons">
            {SITE_CATEGORIES.map(({ id, label }) => (
              <span key={id}>
                <SiteCategoryIcon category={id} size={20} className={styles.keyIconSwatch} />
                {label}
              </span>
            ))}
          </div>

          <ul className={styles.creditsList}>
            {CREDITS.map((credit) => (
              <li key={credit.source}>
                {credit.subject}:{" "}
                <a href={credit.href} target="_blank" rel="noopener noreferrer">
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
        aria-label="Map key and credits"
        title="Map key and credits"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen(!open)}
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
