"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CatalogueDiffSummary } from "@/lib/catalogue-diff";
import type { RevisionSummary } from "@/lib/catalogue-store";
import styles from "./AdminStudio.module.css";

type RevisionDetail = {
  targetSha: string;
  shortSha: string;
  diffFromLive: CatalogueDiffSummary;
  targetSiteCount: number;
  targetSourceCount: number;
};

type Props = {
  baseSha: string;
  hasUnsavedChanges: boolean;
  onRestored: (result: {
    headSha: string;
    shortSha: string;
    message: string;
    revalidated: boolean;
  }) => Promise<void>;
};

function formatDate(iso: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function RevisionsPanel({ baseSha, hasUnsavedChanges, onRestored }: Props) {
  const [revisions, setRevisions] = useState<RevisionSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");
  const [detail, setDetail] = useState<RevisionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Immutable snapshot bound to the confirmation modal so out-of-order responses can never mismatch.
  const [confirmTarget, setConfirmTarget] = useState<RevisionDetail | null>(null);
  const [restoring, setRestoring] = useState(false);

  const inspectReqSeqRef = useRef(0);
  const inspectAbortRef = useRef<AbortController | null>(null);

  const fetchRevisions = useCallback(async () => {
    const res = await fetch("/api/admin/revisions", { cache: "no-store" });
    const data = (await res.json()) as { revisions?: RevisionSummary[]; error?: string };
    if (!res.ok) throw new Error(data.error ?? "Failed to load revisions.");
    return data.revisions ?? [];
  }, []);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await fetchRevisions();
      setRevisions(list);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to load revisions.");
    } finally {
      setLoadingList(false);
    }
  }, [fetchRevisions]);

  // Invalidate inspected diff & refresh revision list whenever live baseSha advances.
  useEffect(() => {
    let active = true;
    inspectAbortRef.current?.abort();
    inspectReqSeqRef.current += 1;

    fetchRevisions()
      .then((list) => {
        if (!active) return;
        setRevisions(list);
        setListError(null);
        setLoadingList(false);
        setDetail(null);
        setSelectedSha(null);
        setMobileView("list");
        setConfirmTarget(null);
      })
      .catch((err) => {
        if (!active) return;
        setListError(err instanceof Error ? err.message : "Failed to load revisions.");
        setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [fetchRevisions, baseSha]);

  // Support Escape to close confirmation modal
  useEffect(() => {
    if (!confirmTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !restoring) setConfirmTarget(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmTarget, restoring]);

  const inspectRevision = async (sha: string) => {
    inspectAbortRef.current?.abort();
    const controller = new AbortController();
    inspectAbortRef.current = controller;
    const reqId = ++inspectReqSeqRef.current;

    setSelectedSha(sha);
    setMobileView("detail");
    setLoadingDetail(true);
    setDetailError(null);
    setDetail(null);
    setConfirmTarget(null);

    try {
      const res = await fetch(`/api/admin/revisions/${encodeURIComponent(sha)}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await res.json()) as RevisionDetail & { error?: string };
      if (reqId !== inspectReqSeqRef.current) return;
      if (!res.ok) throw new Error(data.error ?? "Failed to inspect revision.");
      setDetail(data);
    } catch (err) {
      if (reqId !== inspectReqSeqRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setDetailError(err instanceof Error ? err.message : "Failed to inspect revision.");
    } finally {
      if (reqId === inspectReqSeqRef.current) {
        setLoadingDetail(false);
      }
    }
  };

  const executeRestore = async () => {
    if (!confirmTarget || restoring) return;
    const targetSha = confirmTarget.targetSha;
    setRestoring(true);
    setDetailError(null);
    try {
      const res = await fetch(
        `/api/admin/revisions/${encodeURIComponent(targetSha)}/restore`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ baseSha }),
        },
      );
      const data = (await res.json()) as {
        headSha?: string;
        shortSha?: string;
        message?: string;
        revalidated?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Restore failed.");
      setConfirmTarget(null);
      await onRestored({
        headSha: data.headSha!,
        shortSha: data.shortSha!,
        message: data.message ?? "Restored revision.",
        revalidated: data.revalidated ?? true,
      });
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Restore failed.");
    } finally {
      setRestoring(false);
    }
  };

  const detailMatchesSelection = detail !== null && detail.targetSha === selectedSha;
  const selectedRev = revisions.find((r) => r.sha === selectedSha) ?? null;

  return (
    <div className={styles.fullPane}>
      <div className={styles.fullContainer}>
        <div className={styles.editorHeader}>
          <div>
            <h2 className={styles.editorTitle}>Revision History &amp; Restore</h2>
            <p className={styles.editorSub}>
              Every save creates an auditable revision. Select any past revision to compare it against
              the live atlas and restore it safely as a new forward commit.
            </p>
          </div>
          <button type="button" className={styles.ghostButton} onClick={loadList}>
            Refresh history
          </button>
        </div>

        {listError ? <p className={styles.alertError}>{listError}</p> : null}

        {loadingList ? (
          <p>Loading revision history…</p>
        ) : revisions.length === 0 ? (
          <div className={styles.card}>
            <p className={styles.cardHint}>
              No saved revisions recorded yet. Once you publish an edit, previous snapshots will appear
              here for one-click restore.
            </p>
          </div>
        ) : (
          <div className={styles.revisionsGrid} data-mobile-view={mobileView}>
            <ul className={styles.revisionList}>
              {revisions.map((rev, idx) => (
                <li key={rev.sha}>
                  <button
                    type="button"
                    className={styles.revisionItem}
                    aria-current={rev.sha === selectedSha ? "true" : undefined}
                    onClick={() => void inspectRevision(rev.sha)}
                  >
                    <span className={styles.revisionMessage}>
                      {idx === 0 ? "● Live · " : ""}
                      {rev.message}
                    </span>
                    <span className={styles.revisionMeta}>
                      <span className={styles.codeChip}>{rev.shortSha}</span>
                      <span>{formatDate(rev.date)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className={`${styles.card} ${styles.revisionDetailPane}`}>
              <div className={styles.mobileBackBar} style={{ margin: "-14px -12px 4px" }}>
                <button
                  type="button"
                  className={styles.ghostButton}
                  onClick={() => setMobileView("list")}
                >
                  ← All revisions
                </button>
                {selectedSha ? <span className={styles.codeChip}>{selectedSha.slice(0, 7)}</span> : null}
              </div>
              {!selectedSha ? (
                <p className={styles.cardHint}>
                  Select a revision on the left to inspect what restoring it would change compared to
                  the current live atlas.
                </p>
              ) : loadingDetail ? (
                <p>Comparing revision {selectedSha.slice(0, 7)} against live atlas…</p>
              ) : detailError ? (
                <p className={styles.alertError}>{detailError}</p>
              ) : detailMatchesSelection && detail ? (
                <>
                  <div className={styles.editorHeader}>
                    <div>
                      <h3 className={styles.cardTitle} style={{ border: 0, padding: 0 }}>
                        Revision {detail.shortSha}
                      </h3>
                      <p className={styles.editorSub}>
                        {selectedRev?.message} · {detail.targetSiteCount} sites ·{" "}
                        {detail.targetSourceCount} sources
                      </p>
                    </div>
                    {selectedRev?.url ? (
                      <a
                        href={selectedRev.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.textLink}
                      >
                        View on GitHub ↗
                      </a>
                    ) : null}
                  </div>

                  {detail.diffFromLive.totalChanges === 0 ? (
                    <p className={styles.alertSuccess}>
                      This revision matches the currently live catalogue and photographs identically.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <p className={styles.cardHint}>
                        Restoring this revision would apply{" "}
                        <strong>{detail.diffFromLive.totalChanges}</strong> change
                        {detail.diffFromLive.totalChanges === 1 ? "" : "s"} to the live atlas:
                      </p>

                      {detail.diffFromLive.sitesAdded.length > 0 ? (
                        <div>
                          <span className={styles.diffBadgeAdd}>
                            + Re-add {detail.diffFromLive.sitesAdded.length} site(s):
                          </span>{" "}
                          {detail.diffFromLive.sitesAdded
                            .map((s) => `#${s.id} ${s.name}`)
                            .join(", ")}
                        </div>
                      ) : null}

                      {detail.diffFromLive.sitesRemoved.length > 0 ? (
                        <div>
                          <span className={styles.diffBadgeRemove}>
                            − Remove {detail.diffFromLive.sitesRemoved.length} site(s):
                          </span>{" "}
                          {detail.diffFromLive.sitesRemoved
                            .map((s) => `#${s.id} ${s.name}`)
                            .join(", ")}
                        </div>
                      ) : null}

                      {detail.diffFromLive.sitesModified.length > 0 ? (
                        <div>
                          <span className={styles.diffBadgeMod}>
                            ~ Revert {detail.diffFromLive.sitesModified.length} site(s):
                          </span>
                          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                            {detail.diffFromLive.sitesModified.map((m) => (
                              <li key={m.id}>
                                <strong>
                                  #{m.id} {m.name}
                                </strong>{" "}
                                ({m.changedFields.join(", ")})
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {detail.diffFromLive.sitesReordered ? (
                        <div>
                          <strong>Site ordering:</strong> catalogue navigation order will revert
                        </div>
                      ) : null}

                      {detail.diffFromLive.imagesChanged.length > 0 ? (
                        <div>
                          <strong>Photographs to restore:</strong>{" "}
                          {detail.diffFromLive.imagesChanged.join(", ")}
                        </div>
                      ) : null}

                      {detail.diffFromLive.sourcesAdded.length +
                        detail.diffFromLive.sourcesRemoved.length +
                        detail.diffFromLive.sourcesModified.length >
                      0 ? (
                        <div>
                          <strong>Bibliography changes:</strong>{" "}
                          +{detail.diffFromLive.sourcesAdded.length} added, ~
                          {detail.diffFromLive.sourcesModified.length} modified, −
                          {detail.diffFromLive.sourcesRemoved.length} removed
                        </div>
                      ) : null}

                      {detail.diffFromLive.sectionsChanged ? (
                        <div>
                          <strong>Sections:</strong> chapter labels or ordering will revert
                        </div>
                      ) : null}

                      {detail.diffFromLive.groupOverridesChanged.length > 0 ? (
                        <div>
                          <strong>Complex labels/motifs:</strong>{" "}
                          {detail.diffFromLive.groupOverridesChanged.length} complex override(s)
                        </div>
                      ) : null}

                      <div style={{ paddingTop: 6 }}>
                        <button
                          type="button"
                          className={styles.primaryButton}
                          onClick={() => setConfirmTarget(detail)}
                        >
                          Restore revision {detail.shortSha}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        )}

        {confirmTarget ? (
          <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
            <div className={styles.modalCard}>
              <h3 className={styles.modalTitle}>Restore revision {confirmTarget.shortSha}?</h3>
              <p style={{ margin: 0 }}>
                This creates a new forward commit reverting the live atlas (including any modified or
                deleted site photos) to revision <strong>{confirmTarget.shortSha}</strong>.
              </p>
              {hasUnsavedChanges ? (
                <p className={styles.alertError}>
                  You have unsaved edits in your current session. Restoring will replace your editor
                  draft with the restored revision.
                </p>
              ) : null}
              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.ghostButton}
                  disabled={restoring}
                  onClick={() => setConfirmTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={restoring}
                  onClick={() => void executeRestore()}
                >
                  {restoring ? "Restoring…" : "Confirm restore"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
