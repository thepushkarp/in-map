"use client";

import { useEffect, useMemo, useState } from "react";
import type { CatalogueEntry, SectionInfo } from "@/lib/catalogue";
import styles from "./AdminStudio.module.css";

type Props = {
  sections: readonly SectionInfo[];
  sites: readonly CatalogueEntry[];
  onChangeSections: (next: SectionInfo[]) => void;
  onPendingChange?: (hasPendingForm: boolean) => void;
};

export default function SectionsManager({
  sections,
  sites,
  onChangeSections,
  onPendingChange,
}: Props) {
  const [newLabel, setNewLabel] = useState("");
  const [newShortLabel, setNewShortLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  const hasPendingForm = Boolean(newLabel.trim() || newShortLabel.trim());
  useEffect(() => {
    onPendingChange?.(hasPendingForm);
  }, [hasPendingForm, onPendingChange]);

  const countBySection = useMemo(() => {
    const map = new Map<number, number>();
    for (const site of sites) {
      map.set(site.section, (map.get(site.section) ?? 0) + 1);
    }
    return map;
  }, [sites]);

  const updateSection = (id: number, patch: Partial<SectionInfo>) => {
    onChangeSections(sections.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onChangeSections(copy);
  };

  const addSection = () => {
    const label = newLabel.trim();
    const shortLabel = newShortLabel.trim();
    if (!label || !shortLabel) {
      setError("Both full section label and short eyebrow label are required.");
      return;
    }
    const maxId = sections.reduce((max, s) => Math.max(max, s.id), 0);
    onChangeSections([...sections, { id: maxId + 1, label, shortLabel }]);
    setNewLabel("");
    setNewShortLabel("");
    setError(null);
  };

  const deleteSection = (id: number) => {
    if ((countBySection.get(id) ?? 0) > 0 || sections.length <= 1) return;
    onChangeSections(sections.filter((s) => s.id !== id));
  };

  return (
    <div className={styles.fullPane}>
      <div className={styles.fullContainer}>
        <div className={styles.editorHeader}>
          <div>
            <h2 className={styles.editorTitle}>Catalogue Sections ({sections.length})</h2>
            <p className={styles.editorSub}>
              Organize monuments into regional or thematic chapters shown in site eyebrows and filters.
            </p>
          </div>
        </div>

        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Existing Sections</h3>
          <table className={`${styles.table} ${styles.responsiveTable}`}>
            <thead>
              <tr>
                <th style={{ width: 64 }}>ID</th>
                <th>Full label</th>
                <th style={{ width: 220 }}>Short label (site card)</th>
                <th style={{ width: 80 }}>Sites</th>
                <th style={{ width: 170 }}>Order &amp; Actions</th>
              </tr>
            </thead>
            <tbody>
              {sections.map((sec, idx) => {
                const count = countBySection.get(sec.id) ?? 0;
                return (
                  <tr key={sec.id}>
                    <td data-label="Section ID">
                      <span className={styles.codeChip}>#{sec.id}</span>
                    </td>
                    <td data-label="Full label">
                      <input
                        type="text"
                        value={sec.label}
                        onChange={(e) => updateSection(sec.id, { label: e.target.value })}
                        className={styles.input}
                        aria-label={`Section ${sec.id} full label`}
                      />
                    </td>
                    <td data-label="Short label (site card)">
                      <input
                        type="text"
                        value={sec.shortLabel}
                        onChange={(e) => updateSection(sec.id, { shortLabel: e.target.value })}
                        className={styles.input}
                        aria-label={`Section ${sec.id} short label`}
                      />
                    </td>
                    <td data-label="Sites">{count}</td>
                    <td data-label="Order & Actions">
                      <div className={styles.inlineRow} style={{ gap: 4 }}>
                        <button
                          type="button"
                          className={styles.ghostButton}
                          disabled={idx === 0}
                          aria-label="Move section up"
                          onClick={() => moveSection(idx, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className={styles.ghostButton}
                          disabled={idx === sections.length - 1}
                          aria-label="Move section down"
                          onClick={() => moveSection(idx, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className={styles.dangerButton}
                          disabled={count > 0 || sections.length <= 1}
                          title={
                            count > 0
                              ? `Cannot delete while ${count} site(s) belong to this section`
                              : "Delete empty section"
                          }
                          onClick={() => deleteSection(sec.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Add New Section</h3>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="sec-label">
                Full section label
              </label>
              <input
                id="sec-label"
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. Sculptural workshops and terracotta shrines"
                className={styles.input}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="sec-short">
                Short label
              </label>
              <input
                id="sec-short"
                type="text"
                value={newShortLabel}
                onChange={(e) => setNewShortLabel(e.target.value)}
                placeholder="e.g. Terracotta shrines"
                className={styles.input}
              />
            </div>
          </div>
          {error ? <p className={styles.alertError}>{error}</p> : null}
          <div>
            <button type="button" className={styles.secondaryButton} onClick={addSection}>
              + Add Section
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
