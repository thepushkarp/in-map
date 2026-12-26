"use client";

import { useState, type ReactNode } from "react";
import styles from "./FirstUseHint.module.css";

const PREFIX = "gupta-atlas-hint-";

function wasSeen(id: string): boolean {
  try {
    return window.localStorage.getItem(PREFIX + id) === "1";
  } catch {
    return true;
  }
}

/** A short tip shown the first time a reader meets a feature, and never again once dismissed. */
export default function FirstUseHint({
  id,
  children,
  className,
}: {
  id: string;
  children: ReactNode;
  className?: string;
}) {
  const [visible, setVisible] = useState(() => !wasSeen(id));
  if (!visible) return null;
  return (
    <p className={`${styles.hint} ${className ?? ""}`} role="note">
      <span>{children}</span>
      <button
        type="button"
        className={styles.dismiss}
        onClick={() => {
          try {
            window.localStorage.setItem(PREFIX + id, "1");
          } catch {
            // Without storage the tip simply shows again next time.
          }
          setVisible(false);
        }}
      >
        Got it
      </button>
    </p>
  );
}
