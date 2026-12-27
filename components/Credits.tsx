"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CREDITS } from "@/lib/credits";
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
              Atlas guide &amp; credits
            </h2>
            <button
              ref={closeRef}
              type="button"
              className={styles.creditsClose}
              onClick={close}
              aria-label="Close atlas guide and credits"
              data-tooltip="Close atlas guide & credits (Esc)"
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
              </svg>
            </button>
          </div>

          <div className={styles.creditsBody}>
            <p className={styles.creditsGuide}>
              Click a site to zoom in to its 3D monument miniature, then click again (or use the
              bottom card) to open its photos and history. Drag to pan; right-drag or two-finger
              drag to tilt and rotate. 3D miniatures are symbolic architectural illustrations, not
              to geographic scale.
            </p>

            <h3 className={styles.creditsSectionTitle}>Sources &amp; attribution</h3>
            <ul className={styles.creditsList}>
              {CREDITS.map((credit) => (
                <li key={credit.source}>
                  <span className={styles.creditsSubject}>{credit.subject}:</span>{" "}
                  <a
                    href={credit.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip={`Open ${credit.source} in a new tab`}
                  >
                    {credit.source}
                  </a>
                  {credit.note ? ` (${credit.note})` : null}
                </li>
              ))}
            </ul>

            <footer className={styles.creditsAuthors} aria-label="Created by Pushkar Chaudhary and Pushkar Patel">
              <p className={styles.creditsAuthorsLabel}>Created by</p>
              <div className={styles.creditsAuthorsRow}>
                <div className={styles.creditsAuthor}>
                  <span className={styles.creditsAuthorFirst}>Pushkar</span>
                  <span className={styles.creditsAuthorLast}>Chaudhary</span>
                  <div className={styles.creditsAuthorSocials}>
                    <a
                      href="https://x.com/Yaayaavara"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.creditsSocialLink}
                      aria-label="Pushkar Chaudhary on X"
                      data-tooltip="X (@Yaayaavara)"
                    >
                      <svg viewBox="0 0 20 20" width="13" height="13" fill="currentColor" aria-hidden="true">
                        <path d="M11.65 8.77 17.4 2h-1.36l-4.99 5.88L7.06 2H2.45l6.03 8.88L2.45 18h1.36l5.27-6.21L13.3 18h4.61l-6.26-9.23Zm-1.87 2.2-.61-.89L4.3 3.04h2.1l3.93 5.69.61.89 5.1 7.38h-2.1l-4.16-6.03Z" />
                      </svg>
                    </a>
                    <a
                      href="https://x.com/Yaayaavara"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.creditsSocialLink}
                      aria-label="Pushkar Chaudhary website"
                      data-tooltip="Website"
                    >
                      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="10" cy="10" r="7.2" />
                        <path d="M2.8 10h14.4M10 2.8a10.6 10.6 0 0 1 0 14.4M10 2.8a10.6 10.6 0 0 0 0 14.4" />
                      </svg>
                    </a>
                  </div>
                </div>

                <span className={styles.creditsAuthorAmp} aria-hidden="true">
                  &amp;
                </span>

                <div className={styles.creditsAuthor}>
                  <span className={styles.creditsAuthorFirst}>Pushkar</span>
                  <span className={styles.creditsAuthorLast}>Patel</span>
                  <div className={styles.creditsAuthorSocials}>
                    <a
                      href="https://twitter.com/thepushkarp"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.creditsSocialLink}
                      aria-label="Pushkar Patel on X"
                      data-tooltip="X (@thepushkarp)"
                    >
                      <svg viewBox="0 0 20 20" width="13" height="13" fill="currentColor" aria-hidden="true">
                        <path d="M11.65 8.77 17.4 2h-1.36l-4.99 5.88L7.06 2H2.45l6.03 8.88L2.45 18h1.36l5.27-6.21L13.3 18h4.61l-6.26-9.23Zm-1.87 2.2-.61-.89L4.3 3.04h2.1l3.93 5.69.61.89 5.1 7.38h-2.1l-4.16-6.03Z" />
                      </svg>
                    </a>
                    <a
                      href="https://www.thepushkarp.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.creditsSocialLink}
                      aria-label="Pushkar Patel website"
                      data-tooltip="thepushkarp.com"
                    >
                      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="10" cy="10" r="7.2" />
                        <path d="M2.8 10h14.4M10 2.8a10.6 10.6 0 0 1 0 14.4M10 2.8a10.6 10.6 0 0 0 0 14.4" />
                      </svg>
                    </a>
                  </div>
                </div>
              </div>
            </footer>
          </div>
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        className={styles.creditsButton}
        aria-label="Atlas guide and credits"
        data-tooltip={open ? "Close atlas guide & credits" : "Atlas guide & credits"}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" fill="none" />
          <circle cx="10" cy="6.2" r="1.15" fill="currentColor" />
          <path d="M10 9v5.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className={styles.barButtonText}>Credits</span>
      </button>
    </div>
  );
}
