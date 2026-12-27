"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CatalogueEntry } from "@/lib/catalogue";
import { FAMILY_SINGULAR_LABEL, familyForEntry } from "@/lib/motif-families";
import styles from "./CompareDialog.module.css";

function labelled(entry: CatalogueEntry, label: string): string | null {
  const para = entry.description.split(/\n\s*\n/).find((item) => item.trim().startsWith(`${label}:`));
  return para ? para.trim().slice(label.length + 1).trim() : null;
}

function Column({ entry }: { entry: CatalogueEntry }) {
  const photo = entry.image ?? entry.detailImage;
  const rows: [string, string | null][] = [
    ["Kind", FAMILY_SINGULAR_LABEL[familyForEntry(entry)]],
    ["Date", entry.dating],
    ["Place", entry.location],
    ["Builder or patron", entry.patron],
    ["What survives", labelled(entry, "What survives")],
    ["Look closely", labelled(entry, "Look closely")],
    ["Why it matters", labelled(entry, "Why it matters")],
  ];
  return (
    <div className={styles.column}>
      {photo ? (
        <Image
          className={styles.photo}
          src={photo.src}
          alt={photo.caption}
          width={photo.width}
          height={photo.height}
          sizes="(max-width: 700px) calc(100vw - 70px), (max-width: 1008px) calc(50vw - 55px), 450px"
        />
      ) : (
        <div className={styles.noPhoto}>No photograph in the atlas</div>
      )}
      <h3 className={styles.name}>
        <span className={styles.number}>{entry.id}</span> {entry.name}
      </h3>
      <dl className={styles.facts}>
        {rows.map(([label, value]) =>
          value ? (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  );
}

/** Two monuments side by side: photograph, date, place, patron, what survives and why it matters. */
export default function CompareDialog({
  sites,
  firstId,
  onClose,
}: {
  sites: readonly CatalogueEntry[];
  firstId: string;
  onClose: () => void;
}) {
  const [secondId, setSecondId] = useState("");
  const selectRef = useRef<HTMLSelectElement>(null);
  const first = useMemo(() => sites.find((site) => site.id === firstId), [firstId, sites]);
  const second = useMemo(() => sites.find((site) => site.id === secondId), [secondId, sites]);

  useEffect(() => {
    selectRef.current?.focus({ preventScroll: true });
  }, []);

  if (!first) return null;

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
        aria-label="Compare two monuments"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          onClose();
        }}
      >
        <header className={styles.head}>
          <h2 className={styles.title}>Compare two monuments</h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <label className={styles.picker}>
          <span>Compare {first.name} with</span>
          <select ref={selectRef} value={secondId} onChange={(event) => setSecondId(event.target.value)}>
            <option value="">Choose a monument…</option>
            {sites
              .filter((site) => site.id !== first.id)
              .map((site) => (
                <option key={site.id} value={site.id}>
                  {site.id} · {site.name}
                </option>
              ))}
          </select>
        </label>
        <div className={styles.columns}>
          <Column entry={first} />
          {second ? (
            <Column entry={second} />
          ) : (
            <div className={styles.placeholder}>Choose a second monument above to set it beside this one.</div>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}
