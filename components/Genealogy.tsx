"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { ReignId } from "@/data/reigns";
import styles from "./Genealogy.module.css";

type Person = {
  name: string;
  /** The reign in the atlas that this person belongs to, if any. */
  reign?: ReignId;
  spouse?: string;
  note?: string;
  /** Shown with a dotted frame: the person's place in the line is debated. */
  uncertain?: boolean;
};

// One row per generation, eldest first. After Skandagupta the links follow the royal seals.
const GENERATIONS: readonly (readonly Person[])[] = [
  [{ name: "Gupta", note: "Maharaja. Founder of the family" }],
  [{ name: "Ghatotkacha", note: "Maharaja" }],
  [{ name: "Chandragupta I", reign: "chandragupta-i", spouse: "Kumaradevi, a Licchavi princess" }],
  [{ name: "Samudragupta", reign: "samudragupta", spouse: "Dattadevi" }],
  [
    { name: "Ramagupta", note: "Elder son. Whether he ruled is debated", uncertain: true },
    { name: "Chandragupta II", reign: "chandragupta-ii", spouse: "Dhruvadevi; Kuberanaga" },
  ],
  [
    { name: "Kumaragupta I", reign: "kumaragupta-i", spouse: "Anantadevi", note: "Son of Dhruvadevi" },
    { name: "Govindagupta", note: "Prince, named in an inscription of Mandsaur" },
    {
      name: "Prabhavatigupta",
      note: "Daughter. Married the Vakataka king Rudrasena II and later ruled as regent",
    },
  ],
  [
    { name: "Skandagupta", reign: "skandagupta", note: "His mother is not named in the records" },
    { name: "Purugupta", reign: "later-imperial", note: "Son of Anantadevi" },
  ],
  [
    { name: "Budhagupta", reign: "later-imperial", note: "Son of Purugupta" },
    { name: "Narasimhagupta Baladitya", reign: "later-imperial", note: "Son of Purugupta" },
    { name: "Kumaragupta II", reign: "later-imperial", note: "Parentage not known", uncertain: true },
  ],
  [{ name: "Kumaragupta III", reign: "later-imperial", note: "Son of Narasimhagupta" }],
  [{ name: "Vishnugupta", reign: "later-imperial", note: "Son of Kumaragupta III. Last of the line" }],
];

/** The Gupta family, generation by generation. Rulers lead to their reign on the map. */
export default function Genealogy({
  onSelectReign,
  onClose,
}: {
  onSelectReign: (id: ReignId) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="The Gupta family"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          onClose();
        }}
      >
        <header className={styles.head}>
          <div>
            <h2 className={styles.title}>The Gupta family</h2>
            <p className={styles.lead}>Eldest generation first. Press a ruler to see that reign on the map.</p>
          </div>
          <button ref={closeRef} type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <ol className={styles.tree}>
          {GENERATIONS.map((people, index) => (
            <li key={index} className={styles.generation}>
              {people.map((person) => {
                const body = (
                  <>
                    <span className={styles.name}>{person.name}</span>
                    {person.spouse ? <span className={styles.spouse}>married {person.spouse}</span> : null}
                    {person.note ? <span className={styles.note}>{person.note}</span> : null}
                  </>
                );
                return person.reign ? (
                  <button
                    key={person.name}
                    type="button"
                    className={styles.person}
                    data-ruler="true"
                    data-uncertain={person.uncertain || undefined}
                    onClick={() => {
                      onSelectReign(person.reign!);
                      onClose();
                    }}
                  >
                    {body}
                  </button>
                ) : (
                  <div key={person.name} className={styles.person} data-uncertain={person.uncertain || undefined}>
                    {body}
                  </div>
                );
              })}
            </li>
          ))}
        </ol>
        <p className={styles.foot}>
          The line down to Skandagupta rests on inscriptions. After him it follows the royal seals, and
          some links are still debated. A dotted frame marks an uncertain place in the line.
        </p>
      </section>
    </div>,
    document.body,
  );
}
