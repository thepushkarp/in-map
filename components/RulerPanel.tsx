"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { ReignStop } from "@/data/reigns";
import { COIN_COLLECTION_NOTE, COIN_LEGEND_NOTE, type RulerProfile } from "@/data/rulers";
import styles from "./RulerPanel.module.css";

export type RulerTab = "profile" | "coin";

type Props = {
  reign: ReignStop;
  profile: RulerProfile;
  tab: RulerTab;
  onTabChange: (tab: RulerTab) => void;
  /** Names of the neighbouring powers drawn on the map for this reign. */
  contemporaries: readonly string[];
  /** Entries of the atlas that carry a date inside this reign. */
  datedRecords: readonly { id: string; name: string }[];
  onOpenSite?: (id: string) => void;
  onClose: () => void;
};

/** A short profile of the ruler, and a closer look at the coin that stands for the reign. */
export default function RulerPanel({
  reign,
  profile,
  tab,
  onTabChange,
  contemporaries,
  datedRecords,
  onOpenSite,
  onClose,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  const coin = profile.coin;

  // Rendered on the page itself, not inside the reigns panel, so it can cover the whole screen.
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
        aria-label={`${reign.label}: profile and coin`}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          onClose();
        }}
      >
        <header className={styles.head}>
          <div>
            <h2 className={styles.name}>{reign.label}</h2>
            <p className={styles.dates}>{reign.dateRange}, following the atlas chronology</p>
          </div>
          <button ref={closeRef} type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>

        <div className={styles.tabs} role="tablist" aria-label="Ruler profile and coin">
          <button type="button" role="tab" aria-selected={tab === "profile"} className={styles.tab} onClick={() => onTabChange("profile")}>
            Profile
          </button>
          {coin ? (
            <button type="button" role="tab" aria-selected={tab === "coin"} className={styles.tab} onClick={() => onTabChange("coin")}>
              The coin
            </button>
          ) : null}
        </div>

        <div className={styles.body}>
          {tab === "coin" && coin ? (
            <>
              <div className={styles.coinRow}>
                {reign.coinSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className={styles.coinImage} src={reign.coinSrc} alt={reign.coinCaption ?? "Gold coin"} width={160} height={160} />
                ) : null}
                <div>
                  <h3 className={styles.section}>{coin.type}</h3>
                  {reign.coinCaption ? <p className={styles.caption}>{reign.coinCaption}</p> : null}
                </div>
              </div>
              <dl className={styles.facts}>
                <dt>Side shown (obverse)</dt>
                <dd>{coin.obverse}</dd>
                <dt>Other side (reverse)</dt>
                <dd>{coin.reverse}</dd>
                {coin.measure ? (
                  <>
                    <dt>Weight</dt>
                    <dd>{coin.measure}</dd>
                  </>
                ) : null}
                <dt>Other coin types of this ruler</dt>
                <dd>{coin.otherTypes}</dd>
                <dt>Collection</dt>
                <dd>{COIN_COLLECTION_NOTE}</dd>
              </dl>
              <p className={styles.note}>{COIN_LEGEND_NOTE}</p>
            </>
          ) : (
            <>
              <h3 className={styles.section}>Family</h3>
              <p>{profile.genealogy}</p>
              <h3 className={styles.section}>Titles</h3>
              <p>{profile.titles}</p>
              <h3 className={styles.section}>What happened</h3>
              <ul>
                {profile.developments.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {datedRecords.length > 0 ? (
                <>
                  <h3 className={styles.section}>Dated records of this reign in the atlas</h3>
                  <ul className={styles.records}>
                    {datedRecords.map((record) => (
                      <li key={record.id}>
                        {onOpenSite ? (
                          <button type="button" className={styles.record} onClick={() => onOpenSite(record.id)}>
                            {record.name}
                          </button>
                        ) : (
                          record.name
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {contemporaries.length > 0 ? (
                <>
                  <h3 className={styles.section}>Other powers of the time</h3>
                  <p>{contemporaries.join(", ")}.</p>
                </>
              ) : null}
              <h3 className={styles.section}>What scholars still debate</h3>
              <ul>
                {profile.debates.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}
