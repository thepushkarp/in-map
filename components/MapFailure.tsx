"use client";

import type { CatalogueEntry } from "@/lib/catalogue";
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

/**
 * Shown in place of the map when WebGL cannot start or essential land data cannot be fetched.
 * The catalogue is still readable: every site is listed by name with its date and place.
 */
export default function MapFailure({
  reason,
  sites = [],
}: {
  reason: MapFailureReason;
  sites?: readonly CatalogueEntry[];
}) {
  const { title, body } = COPY[reason];
  return (
    <div className={styles.failure}>
      <div className={styles.notice} role="alert">
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.body}>{body}</p>
        {reason === "load" ? (
          <button type="button" className={styles.reload} onClick={() => window.location.reload()}>
            Reload
          </button>
        ) : null}
      </div>
      {sites.length > 0 ? (
        <section className={styles.list} aria-label="All sites in the atlas">
          <h3 className={styles.listTitle}>The {sites.length} sites, without the map</h3>
          <ol className={styles.listItems}>
            {sites.map((site) => (
              <li key={site.id}>
                <details>
                  <summary>
                    <span className={styles.siteNumber}>{site.id}</span> {site.name}
                    <span className={styles.siteMeta}> · {site.dating}</span>
                  </summary>
                  <p className={styles.siteWhere}>{site.location}</p>
                  {site.description.split(/\n\s*\n/).map((para, index) => (
                    <p key={index}>{para}</p>
                  ))}
                </details>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
