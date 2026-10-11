"use client";

import { useEffect, useRef, useState } from "react";
import type { City } from "@/data/cities";
import styles from "./PlacePanel.module.css";

type Props = {
  /** The selected place; the panel is closed when null. */
  city: City | null;
  onClose: () => void;
};

export default function PlacePanel({ city, onClose }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Initialised from the first `city`, so opening a shared link, and React Strict Mode's second
  // run of this effect in development, both see "no change" and leave focus alone.
  const previousId = useRef(city?.id ?? null);

  // Keep rendering the last place while the panel slides out, so its content does not vanish
  // before the panel has left the screen.
  const [shown, setShown] = useState(city);
  if (city && city !== shown) setShown(city);

  useEffect(() => {
    const closedId = previousId.current;
    previousId.current = city?.id ?? null;
    if (city?.id === closedId) return;

    if (city) {
      // Land on the new place's heading so keyboard and screen-reader users reach what they asked for.
      headingRef.current?.focus({ preventScroll: true });
      return;
    }

    // Closing hides the panel, which would drop focus onto the page. If focus is still inside the
    // panel (or nowhere), send it back to the marker that opened it. When the user closed the
    // panel by clicking the map, focus is already elsewhere and stays there.
    const active = document.activeElement;
    const focusIsLost = !active || active === document.body || panelRef.current?.contains(active);
    if (focusIsLost && closedId) {
      document.querySelector<HTMLElement>(`[data-city-marker][data-city-id="${closedId}"]`)?.focus();
    }
  }, [city]);

  return (
    <section ref={panelRef} className={styles.panel} data-open={city !== null} aria-label="Place details">
      {shown ? (
        // Keyed by place so each one opens at the top rather than at the previous scroll position.
        <div key={shown.id} className={styles.scroll}>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close place details" title="Close place details">
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
            </svg>
          </button>

          <article>
            {shown.ancientName ? (
              <p className={styles.ancient}>
                <span className={styles.devanagari} lang="sa">
                  {shown.ancientName.devanagari}
                </span>
                {/* Where the ancient name is spelled like the modern one, the heading already says it. */}
                {shown.ancientName.latin !== shown.name ? (
                  <span className={styles.transliteration}>{shown.ancientName.latin}</span>
                ) : null}
              </p>
            ) : null}

            <h2 ref={headingRef} tabIndex={-1} className={styles.name}>
              {shown.name}
            </h2>
            {/* Delhi, Chandigarh and Puducherry are their own territory; repeating the name adds nothing. */}
            {shown.state !== shown.name ? <p className={styles.state}>{shown.state}</p> : null}
            <p className={styles.body}>{shown.summary}</p>

            {shown.significance ? (
              <section className={styles.significance}>
                <h3>Why it matters</h3>
                <p className={styles.body}>{shown.significance}</p>
              </section>
            ) : null}
          </article>
        </div>
      ) : null}
    </section>
  );
}
