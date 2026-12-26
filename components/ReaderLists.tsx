"use client";

import { useEffect, useRef, useState } from "react";
import {
  READER_LISTS_EVENT,
  getRecentSites,
  getSavedSites,
  toggleSavedSite,
} from "@/lib/reader-lists";
import styles from "./ReaderLists.module.css";

type Props = {
  getSiteName: (id: string) => string | undefined;
  onOpenSite: (id: string) => void;
  onClose: () => void;
};

/** The reader's saved monuments and the ones they opened most recently, kept in this browser. */
export default function ReaderLists({ getSiteName, onOpenSite, onClose }: Props) {
  const [saved, setSaved] = useState<string[]>(() => getSavedSites());
  const [recent, setRecent] = useState<string[]>(() => getRecentSites());
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const refresh = () => {
      setSaved(getSavedSites());
      setRecent(getRecentSites());
    };
    window.addEventListener(READER_LISTS_EVENT, refresh);
    return () => window.removeEventListener(READER_LISTS_EVENT, refresh);
  }, []);

  const row = (id: string, removable: boolean) => {
    const name = getSiteName(id);
    if (!name) return null;
    return (
      <li key={id} className={styles.row}>
        <button type="button" className={styles.open} onClick={() => onOpenSite(id)}>
          <span className={styles.number}>{id}</span> {name}
        </button>
        {removable ? (
          <button
            type="button"
            className={styles.remove}
            aria-label={`Remove ${name} from saved`}
            onClick={() => toggleSavedSite(id)}
          >
            ×
          </button>
        ) : null}
      </li>
    );
  };

  return (
    <section
      className={styles.panel}
      role="dialog"
      aria-label="Saved and recently explored"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
    >
      <button ref={closeRef} type="button" className={styles.close} aria-label="Close" onClick={onClose}>
        ×
      </button>
      <h2 className={styles.heading}>Saved monuments</h2>
      {saved.length > 0 ? (
        <ul className={styles.list}>{saved.map((id) => row(id, true))}</ul>
      ) : (
        <p className={styles.empty}>
          Nothing saved yet. Open a monument and press Save to keep it here.
        </p>
      )}
      <h2 className={styles.heading}>Recently explored</h2>
      {recent.length > 0 ? (
        <ul className={styles.list}>{recent.map((id) => row(id, false))}</ul>
      ) : (
        <p className={styles.empty}>The monuments you open will be listed here.</p>
      )}
      <p className={styles.note}>These lists are kept in this browser only.</p>
    </section>
  );
}
