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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Keep rendering the last place while the panel slides out, so its content does not vanish
  // before the panel has left the screen.
  const [shown, setShown] = useState(city);
  if (city && city !== shown) setShown(city);

  // Move focus to the new place's heading so keyboard and screen-reader users land on the
  // content they asked for. Skipped on first render so opening a shared link does not steal focus.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (city) headingRef.current?.focus({ preventScroll: true });
  }, [city]);

  return (
    <aside className={styles.panel} data-open={city !== null} aria-label="Place details">
      {shown ? (
        <div className={styles.scroll}>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close place details">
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
                <span className={styles.transliteration}>{shown.ancientName.latin}</span>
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
    </aside>
  );
}
