"use client";

import styles from "./MapFailure.module.css";

export type MapFailureReason = "webgl" | "load";

const COPY: Record<MapFailureReason, { title: string; body: string }> = {
  webgl: {
    title: "This browser can't draw the map",
    body: "Try a recent version of Chrome, Firefox, Safari or Edge, and check that hardware acceleration is turned on.",
  },
  load: {
    title: "The map couldn't load",
    body: "Check your connection, then reload the page.",
  },
};

/** Shown in place of the map when WebGL cannot start or essential land data cannot be fetched. */
export default function MapFailure({ reason }: { reason: MapFailureReason }) {
  const { title, body } = COPY[reason];
  return (
    <div className={styles.failure} role="alert">
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.body}>{body}</p>
      {reason === "load" ? (
        <button type="button" className={styles.reload} onClick={() => window.location.reload()}>
          Reload
        </button>
      ) : null}
    </div>
  );
}
