"use client";

import { useEffect, useMemo } from "react";
import PlacePanel from "@/components/PlacePanel";
import { deriveCatalogue, type CatalogueDocument } from "@/lib/catalogue";
import styles from "./AdminStudio.module.css";

type Props = {
  catalogue: CatalogueDocument;
  entryId: string;
  previewImageOverrides: Readonly<Record<string, string>>;
  onSelectEntry: (id: string) => void;
  onClose: () => void;
};

export default function SitePreviewModal({
  catalogue,
  entryId,
  previewImageOverrides,
  onSelectEntry,
  onClose,
}: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const previewCatalogue = useMemo<CatalogueDocument>(() => {
    if (Object.keys(previewImageOverrides).length === 0) return catalogue;
    return {
      ...catalogue,
      sites: catalogue.sites.map((site) => {
        const mainOverride = site.image ? previewImageOverrides[site.image.src] : undefined;
        const detailOverride = site.detailImage
          ? previewImageOverrides[site.detailImage.src]
          : undefined;
        if (!mainOverride && !detailOverride) return site;
        return {
          ...site,
          ...(mainOverride && site.image ? { image: { ...site.image, src: mainOverride } } : {}),
          ...(detailOverride && site.detailImage
            ? { detailImage: { ...site.detailImage, src: detailOverride } }
            : {}),
        };
      }),
    };
  }, [catalogue, previewImageOverrides]);

  const derived = useMemo(() => deriveCatalogue(previewCatalogue), [previewCatalogue]);
  const entry = derived.sitesById.get(entryId) ?? null;
  const currentIndex = entry ? (derived.siteIndexById.get(entry.id) ?? 0) : 0;
  const group = entry ? (derived.groupByEntryId.get(entry.id) ?? null) : null;
  const siblings = useMemo(() => {
    if (!entry) return [];
    if (!group) return [entry];
    return group.entryIds
      .map((id) => derived.sitesById.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [entry, group, derived.sitesById]);

  const step = (delta: -1 | 1) => {
    if (derived.sites.length === 0) return;
    const nextIdx = (currentIndex + delta + derived.sites.length) % derived.sites.length;
    const next = derived.sites[nextIdx];
    if (next) onSelectEntry(next.id);
  };

  return (
    <div
      className={styles.previewBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Live site card preview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <PlacePanel
        entry={entry}
        siblings={siblings}
        groupLabel={group?.label ?? null}
        currentIndex={currentIndex}
        totalSites={derived.sites.length}
        sectionsById={derived.sectionsById}
        sourcesByCode={derived.sourcesByCode}
        groupTabLabels={derived.groupTabLabels}
        onSelectEntry={onSelectEntry}
        onPrevEntry={() => step(-1)}
        onNextEntry={() => step(1)}
        onClose={onClose}
      />
    </div>
  );
}
