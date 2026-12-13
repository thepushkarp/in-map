"use client";

import { MotifCanvas } from "@/components/MotifCanvas";
import type { SiteCategory } from "@/lib/catalogue";
import { familyForMotif, MOTIF_FAMILIES, type MotifFamily } from "@/lib/motif-families";
import {
  bespokeMotifForSiteId,
  defaultMotifForCategory,
  MOTIF_LABELS,
  REUSABLE_MOTIFS,
  type ReusableMotifId,
} from "@/lib/motifs";
import styles from "./AdminStudio.module.css";

const FAMILY_LABELS: Readonly<Record<MotifFamily, string>> = Object.fromEntries(
  MOTIF_FAMILIES.map((family) => [family.id, family.label]),
) as Record<MotifFamily, string>;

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
    const bespokeFamily = FAMILY_LABELS[familyForMotif(bespokeMotif)];
    return (
      <div className={styles.field}>
        <span className={styles.fieldLabel}>
          Map miniature
          <span className={styles.fieldMeta}>Explore sites · {bespokeFamily}</span>
        </span>
        <div className={styles.bespokeNotice}>
          <MotifCanvas motif={bespokeMotif} size={36} className={styles.motifCanvas} />
          <div className={styles.bespokeNoticeText}>
            <strong>{MOTIF_LABELS[bespokeMotif]}</strong>
            <span>This site has a dedicated 3D model.</span>
          </div>
        </div>
      </div>
    );
  }

  const activeFamily = FAMILY_LABELS[familyForMotif(value ?? categoryDefault)];

  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>
        Map miniature
        <span className={styles.fieldMeta}>Explore sites · {activeFamily}</span>
      </span>

      <div className={styles.motifPickerGrid} role="group" aria-label="Map miniature">
        <button
          type="button"
          className={styles.motifCard}
          aria-pressed={value === undefined}
          title={`Category default (${MOTIF_LABELS[categoryDefault]} · Explore sites: ${FAMILY_LABELS[familyForMotif(categoryDefault)]})`}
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
            title={`${item.label} · Explore sites: ${FAMILY_LABELS[familyForMotif(item.id)]}`}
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
