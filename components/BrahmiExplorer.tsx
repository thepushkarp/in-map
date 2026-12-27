"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { GUPTA_AKSHARAS, GuptaBrahmiGlyph, GuptaBrahmiWord } from "./GuptaBrahmi";
import styles from "./BrahmiExplorer.module.css";

/** Asked for by other parts of the page (the opening screen) to open the explorer. */
export const OPEN_BRAHMI_EVENT = "gupta-atlas:open-brahmi";

/** The Brahmi signature in the title bar. A click opens it letter by letter. */
export default function BrahmiExplorer({
  triggerClassName,
  brahmiClassName,
  captionClassName,
}: {
  triggerClassName: string;
  brahmiClassName: string;
  captionClassName: string;
}) {
  const router = useRouter();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_BRAHMI_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_BRAHMI_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Śrī-Candragupta, from the inscription of Udayagiri Cave 6. Read the letters one by one"
        onClick={() => setOpen((value) => !value)}
      >
        <span className={brahmiClassName} aria-hidden="true">
          <GuptaBrahmiWord />
        </span>
        <span className={captionClassName} aria-hidden="true">
          Śrī-Candragupta · Udayagiri, Cave 6
        </span>
      </button>

      {open ? (
        <div ref={panelRef} id={panelId} className={styles.panel} role="dialog" aria-label="The Gupta Brahmi letters of Śrī-Candragupta">
          <p className={styles.eyebrow}>Read the Gupta Brahmi</p>
          <div className={styles.letters} role="group" aria-label="Letter groups">
            {GUPTA_AKSHARAS.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={styles.letter}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
              >
                <span className={styles.glyph} aria-hidden="true">
                  <GuptaBrahmiGlyph id={item.id} />
                </span>
                <span className={styles.roman}>{item.roman}</span>
              </button>
            ))}
          </div>
          <p className={styles.note} aria-live="polite">
            <strong>{GUPTA_AKSHARAS[active].roman}</strong>: {GUPTA_AKSHARAS[active].note}.
          </p>
          <p className={styles.text}>
            Together they read <em>Śrī-Candragupta</em>, “the illustrious Candragupta”, rendered in
            Northern Gupta Brāhmī with its characteristic nail-headed serifs and curved medial vowels.
            The words are cut in Cave 6 at Udayagiri, in an inscription dated Gupta year 82 (401 CE),
            during the reign of Candragupta II.
          </p>
          <button
            type="button"
            className={styles.go}
            onClick={() => {
              setOpen(false);
              router.push("/?site=022");
            }}
          >
            Go to Udayagiri and open the inscription
          </button>
        </div>
      ) : null}
    </>
  );
}
