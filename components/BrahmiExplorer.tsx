"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./BrahmiExplorer.module.css";

/** Asked for by other parts of the page (the opening screen) to open the explorer. */
export const OPEN_BRAHMI_EVENT = "gupta-atlas:open-brahmi";

// Śrī-Candragupta, letter group by letter group, as cut in Udayagiri Cave 6 (Gupta year 82, 401 CE).
const AKSHARAS: readonly { brahmi: string; roman: string; note: string }[] = [
  { brahmi: "\u{11030}\u{11046}\u{1102D}\u{1103B}", roman: "śrī", note: "śa + ra joined, with the long vowel ī" },
  { brahmi: "\u{11018}", roman: "ca", note: "the letter ca; its short a is not written" },
  { brahmi: "\u{11026}\u{11046}\u{11024}\u{11046}\u{1102D}", roman: "ndra", note: "na + da + ra joined into one group" },
  { brahmi: "\u{11015}\u{1103C}", roman: "gu", note: "ga with the vowel u" },
  { brahmi: "\u{11027}\u{11046}\u{11022}", roman: "pta", note: "pa + ta joined" },
];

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
        <span className={brahmiClassName} lang="sa-Brah" aria-hidden="true">
          {AKSHARAS.map((item) => item.brahmi).join("")}
        </span>
        <span className={captionClassName} aria-hidden="true">
          Śrī-Candragupta · Udayagiri, Cave 6
        </span>
      </button>

      {open ? (
        <div ref={panelRef} id={panelId} className={styles.panel} role="dialog" aria-label="The Brahmi letters of Śrī-Candragupta">
          <p className={styles.eyebrow}>Read the letters</p>
          <div className={styles.letters} role="group" aria-label="Letter groups">
            {AKSHARAS.map((item, index) => (
              <button
                key={item.roman}
                type="button"
                className={styles.letter}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
              >
                <span className={styles.glyph} lang="sa-Brah" aria-hidden="true">
                  {item.brahmi}
                </span>
                <span className={styles.roman}>{item.roman}</span>
              </button>
            ))}
          </div>
          <p className={styles.note} aria-live="polite">
            <strong>{AKSHARAS[active].roman}</strong>: {AKSHARAS[active].note}.
          </p>
          <p className={styles.text}>
            Together they read <em>Śrī-Candragupta</em>, “the illustrious Chandragupta”. <em>Śrī</em> is a
            title of honour, and <em>Candra-gupta</em> means “protected by the Moon”. The words are
            cut in Cave 6 at Udayagiri, in an inscription dated in the year 82 of the Gupta era
            (401 CE), in the reign of Chandragupta II.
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
