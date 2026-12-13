"use client";

import { MotifCanvas } from "@/components/MotifCanvas";
import type { SiteCategory } from "@/lib/catalogue";
import {
  bespokeMotifForSiteId,
  defaultMotifForCategory,
  MOTIF_LABELS,
  REUSABLE_MOTIFS,
  type ReusableMotifId,
} from "@/lib/motifs";
import styles from "./AdminStudio.module.css";

type Props = {
  siteId: string;
  category: SiteCategory;
  value: ReusableMotifId | undefined;
  onChange: (motif: ReusableMotifId | undefined) => void;
};

export default function MotifPicker({ siteId, category, value, onChange }: Props) {
  const bespokeMotif = bespokeMotifForSiteId(siteId);
  const categoryDefault = defaultMotifForCategory(category);

  if (bespokeMotif) {
    return (
      <div className={styles.field}>
        <span className={styles.fieldLabel}>
          Map motif (automatic custom model)
          <span className={styles.fieldMeta}>Active: {MOTIF_LABELS[bespokeMotif]}</span>
        </span>
        <div className={styles.bespokeNotice}>
          <MotifCanvas motif={bespokeMotif} size={36} className={styles.motifCanvas} />
          <div className={styles.bespokeNoticeText}>
            <strong>Custom monument model: {MOTIF_LABELS[bespokeMotif]}</strong>
            <span>
              Site #{siteId} automatically uses its dedicated bespoke atlas symbol and cannot be
              overridden with a standard miniature.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const activeSummary = value
    ? MOTIF_LABELS[value]
    : `Category default (${MOTIF_LABELS[categoryDefault]})`;

  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>
        Map motif (optional · independent of filter category)
        <span className={styles.fieldMeta}>Active: {activeSummary}</span>
      </span>

      <div className={styles.motifPickerGrid} role="group" aria-label="Map motif">
        <button
          type="button"
          className={styles.motifCard}
          aria-pressed={value === undefined}
          onClick={() => onChange(undefined)}
        >
          <MotifCanvas motif={categoryDefault} size={30} className={styles.motifCanvas} />
          <span className={styles.motifCardLabel}>Category default</span>
          <span className={styles.motifCardSub}>{MOTIF_LABELS[categoryDefault]}</span>
        </button>

        {REUSABLE_MOTIFS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.motifCard}
            aria-pressed={value === item.id}
            onClick={() => onChange(item.id)}
          >
            <MotifCanvas motif={item.id} size={30} className={styles.motifCanvas} />
            <span className={styles.motifCardLabel}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
