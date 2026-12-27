"use client";

import { useEffect, useId, useRef } from "react";
import { CREDITS } from "@/lib/credits";
import styles from "./AtlasMap.module.css";

type Props = {
  onClose: () => void;
};

export default function Credits({ onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Opening moves focus into the dialog so keyboard and screen-reader users land on it.
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      role="dialog"
      aria-labelledby={titleId}
      className={styles.creditsPopover}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Closes only the dialog; without this the same keypress would also close an open site.
        event.stopPropagation();
        onClose();
      }}
    >
      <div className={styles.creditsHeader}>
        <h2 id={titleId} className={styles.creditsTitle}>
          Credits &amp; sources
        </h2>
        <button
          ref={closeRef}
          type="button"
          className={styles.creditsClose}
          onClick={onClose}
          aria-label="Close credits and sources"
          data-tooltip="Close credits & sources (Esc)"
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
          </svg>
        </button>
      </div>

      <div className={styles.creditsBody}>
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
  );
}
