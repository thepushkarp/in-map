"use client";

import { useEffect, useMemo, useState } from "react";
import type { CatalogueEntry, SourceReference } from "@/lib/catalogue";
import { isSafeHttpUrl, SOURCE_CODE_RE } from "@/lib/catalogue-validation";
import styles from "./AdminStudio.module.css";

type Props = {
  sources: readonly SourceReference[];
  sites: readonly CatalogueEntry[];
  onChangeSources: (next: SourceReference[]) => void;
  onPendingChange?: (hasPendingForm: boolean) => void;
};

export default function BibliographyManager({
  sources,
  sites,
  onChangeSources,
  onPendingChange,
}: Props) {
  const [query, setQuery] = useState("");
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [draftCode, setDraftCode] = useState("");
  const [draftCitation, setDraftCitation] = useState("");
  const [draftUrl, setDraftUrl] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const hasPendingForm =
    (isAdding || editingCode !== null) &&
    Boolean(draftCode.trim() || draftCitation.trim() || draftUrl.trim());
  useEffect(() => {
    onPendingChange?.(hasPendingForm);
  }, [hasPendingForm, onPendingChange]);

  const usageByCode = useMemo(() => {
    const map = new Map<string, CatalogueEntry[]>();
    for (const site of sites) {
      for (const c of site.sources) {
        const list = map.get(c.code) ?? [];
        if (!list.includes(site)) list.push(site);
        map.set(c.code, list);
      }
    }
    return map;
  }, [sites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.citation.toLowerCase().includes(q) ||
        (s.url ?? "").toLowerCase().includes(q),
    );
  }, [sources, query]);

  const openAdd = () => {
    setIsAdding(true);
    setEditingCode(null);
    setDraftCode("");
    setDraftCitation("");
    setDraftUrl("");
    setFormError(null);
  };

  const openEdit = (source: SourceReference) => {
    setIsAdding(false);
    setEditingCode(source.code);
    setDraftCode(source.code);
    setDraftCitation(source.citation);
    setDraftUrl(source.url ?? "");
    setFormError(null);
  };

  const closeForm = () => {
    setIsAdding(false);
    setEditingCode(null);
    setFormError(null);
  };

  const saveForm = () => {
    const code = draftCode.trim().toUpperCase();
    const citation = draftCitation.trim();
    const url = draftUrl.trim();

    if (!SOURCE_CODE_RE.test(code)) {
      setFormError("Code must start with A–Z and contain 1–16 uppercase letters, digits, _ or -.");
      return;
    }
    if (!citation) {
      setFormError("Citation text is required.");
      return;
    }
    if (url && !isSafeHttpUrl(url)) {
      setFormError("URL must be a valid http:// or https:// link.");
      return;
    }

    if (isAdding) {
      if (sources.some((s) => s.code === code)) {
        setFormError(`Source code "${code}" already exists.`);
        return;
      }
      const next = [
        ...sources,
        { code, citation, ...(url ? { url } : {}) },
      ].sort((a, b) => a.code.localeCompare(b.code));
      onChangeSources(next);
      closeForm();
      return;
    }

    if (editingCode) {
      const next = sources.map((s) =>
        s.code === editingCode
          ? { code: editingCode, citation, ...(url ? { url } : {}) }
          : s,
      );
      onChangeSources(next);
      closeForm();
    }
  };

  const deleteSource = (code: string) => {
    const usedBy = usageByCode.get(code) ?? [];
    if (usedBy.length > 0) return;
    onChangeSources(sources.filter((s) => s.code !== code));
  };

  return (
    <div className={styles.fullPane}>
      <div className={styles.fullContainer}>
        <div className={styles.editorHeader}>
          <div>
            <h2 className={styles.editorTitle}>Bibliography Sources ({sources.length})</h2>
            <p className={styles.editorSub}>
              Manage shared reference codes cited across site cards.
            </p>
          </div>
          <div className={styles.editorHeaderActions}>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, author, title…"
              className={`${styles.input} ${styles.searchInput}`}
            />
            <button type="button" className={styles.primaryButton} onClick={openAdd}>
              + New Source
            </button>
          </div>
        </div>

        {isAdding || editingCode ? (
          <div className={styles.card}>
            <h3 className={styles.cardTitle}>
              {isAdding ? "Add Bibliography Source" : `Edit Source · ${editingCode}`}
            </h3>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="bib-code">
                  Source code
                </label>
                <input
                  id="bib-code"
                  type="text"
                  value={draftCode}
                  disabled={!isAdding}
                  onChange={(e) => setDraftCode(e.target.value.toUpperCase())}
                  placeholder="e.g. ASI2026"
                  className={styles.input}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="bib-url">
                  Reference URL (optional)
                </label>
                <input
                  id="bib-url"
                  type="url"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  placeholder="https://…"
                  className={styles.input}
                />
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="bib-citation">
                Full bibliographic citation
              </label>
              <textarea
                id="bib-citation"
                value={draftCitation}
                onChange={(e) => setDraftCitation(e.target.value)}
                rows={3}
                className={styles.textarea}
              />
            </div>
            {formError ? <p className={styles.alertError}>{formError}</p> : null}
            <div className={styles.modalFooter}>
              <button type="button" className={styles.ghostButton} onClick={closeForm}>
                Cancel
              </button>
              <button type="button" className={styles.secondaryButton} onClick={saveForm}>
                {isAdding ? "Add source" : "Apply changes"}
              </button>
            </div>
          </div>
        ) : null}

        <table className={`${styles.table} ${styles.responsiveTable}`}>
          <thead>
            <tr>
              <th style={{ width: 110 }}>Code</th>
              <th>Citation &amp; Link</th>
              <th style={{ width: 90 }}>Cited by</th>
              <th style={{ width: 150 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((source) => {
              const usedBy = usageByCode.get(source.code) ?? [];
              return (
                <tr key={source.code}>
                  <td data-label="Code">
                    <span className={styles.codeChip}>{source.code}</span>
                  </td>
                  <td data-label="Citation & Link">
                    <div>{source.citation}</div>
                    {source.url ? (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.textLink}
                        style={{ fontSize: "0.78rem", wordBreak: "break-all" }}
                      >
                        {source.url} ↗
                      </a>
                    ) : null}
                  </td>
                  <td data-label="Cited by">
                    {usedBy.length} {usedBy.length === 1 ? "site" : "sites"}
                  </td>
                  <td data-label="Actions">
                    <div className={styles.inlineRow} style={{ gap: 6 }}>
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => openEdit(source)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.dangerButton}
                        disabled={usedBy.length > 0}
                        title={
                          usedBy.length > 0
                            ? `Cited by ${usedBy.map((s) => `#${s.id}`).join(", ")}`
                            : "Delete unused source"
                        }
                        onClick={() => deleteSource(source.code)}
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
    </div>
  );
}
