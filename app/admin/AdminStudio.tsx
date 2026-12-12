"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { SignedStagingReceipt } from "@/lib/admin-auth";
import type { CatalogueDocument, CatalogueEntry } from "@/lib/catalogue";
import { buildDefaultCommitMessage, diffCatalogues } from "@/lib/catalogue-diff";
import type { AdminCatalogueResult, SaveCatalogueResult } from "@/lib/catalogue-store";
import { validateCatalogueDocument, type ValidationIssue } from "@/lib/catalogue-validation";
import BibliographyManager from "./BibliographyManager";
import RevisionsPanel from "./RevisionsPanel";
import SectionsManager from "./SectionsManager";
import SiteEditor from "./SiteEditor";
import styles from "./AdminStudio.module.css";

type ActiveTab = "sites" | "bibliography" | "sections" | "revisions";

type Props = {
  initialData: AdminCatalogueResult;
};

type BannerState = {
  tone: "success" | "warn" | "error";
  text: string;
  linkUrl?: string | null;
  linkLabel?: string;
} | null;

export default function AdminStudio({ initialData }: Props) {
  const [baseline, setBaseline] = useState<CatalogueDocument>(initialData.catalogue);
  const [draft, setDraft] = useState<CatalogueDocument>(() => structuredClone(initialData.catalogue));
  const [headSha, setHeadSha] = useState<string>(initialData.headSha);
  const [serverMediaDisplayUrls, setServerMediaDisplayUrls] = useState<Record<string, string>>(
    initialData.mediaDisplayUrls ?? {},
  );
  const [remoteNewerSha, setRemoteNewerSha] = useState<string | null>(null);
  const [draftGeneration, setDraftGeneration] = useState(0);

  const [activeTab, setActiveTab] = useState<ActiveTab>("sites");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(
    initialData.catalogue.sites[0]?.id ?? "",
  );

  // Retain File + ObjectURL alongside receipts; revoke only on explicit replace/discard/publish so
  // React <Activity> hide/show never leaves broken revoked URLs in preserved state (L3).
  const [stagedAssets, setStagedAssets] = useState<
    Record<string, { receipt: SignedStagingReceipt; file: File; previewUrl: string }>
  >({});

  const [isUploading, setIsUploading] = useState(false);
  const [pendingBibForm, setPendingBibForm] = useState(false);
  const [pendingSecForm, setPendingSecForm] = useState(false);
  const [pendingInlineSource, setPendingInlineSource] = useState(false);

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [commitMessage, setCommitMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [banner, setBanner] = useState<BannerState>(null);

  const baselineSitesById = useMemo(
    () => new Map<string, CatalogueEntry>(baseline.sites.map((s) => [s.id, s])),
    [baseline.sites],
  );

  const diff = useMemo(() => diffCatalogues(baseline, draft), [baseline, draft]);
  const hasPendingSubform = pendingBibForm || pendingSecForm || pendingInlineSource;
  const hasUnsavedChanges = diff.totalChanges > 0 || hasPendingSubform;

  const combinedPreviewOverrides = useMemo(() => {
    const merged: Record<string, string> = { ...serverMediaDisplayUrls };
    for (const [src, asset] of Object.entries(stagedAssets)) {
      merged[src] = asset.previewUrl;
    }
    return merged;
  }, [serverMediaDisplayUrls, stagedAssets]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Escape closes Publish modal
  useEffect(() => {
    if (!showPublishModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) setShowPublishModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showPublishModal, saving]);

  // Check if another collaborator published a newer revision when returning focus to the window
  useEffect(() => {
    const onFocus = async () => {
      try {
        const res = await fetch("/api/admin/catalogue", { cache: "no-store" });
        if (!res.ok) return;
        const latest = (await res.json()) as AdminCatalogueResult;
        if (latest.headSha && latest.headSha !== headSha) {
          setRemoteNewerSha(latest.headSha);
        }
      } catch {
        // ignore transient errors
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [headSha]);

  const clearStagedAssets = useCallback(() => {
    setStagedAssets((prev) => {
      for (const asset of Object.values(prev)) {
        URL.revokeObjectURL(asset.previewUrl);
      }
      return {};
    });
  }, []);

  const resetDraftForms = useCallback(() => {
    setPendingBibForm(false);
    setPendingSecForm(false);
    setPendingInlineSource(false);
    setDraftGeneration((g) => g + 1);
  }, []);

  const reloadFromServer = useCallback(async () => {
    const res = await fetch("/api/admin/catalogue", { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Could not refresh latest catalogue from server.");
    }
    const latest = (await res.json()) as AdminCatalogueResult;
    setBaseline(latest.catalogue);
    setDraft(structuredClone(latest.catalogue));
    setHeadSha(latest.headSha);
    setServerMediaDisplayUrls(latest.mediaDisplayUrls ?? {});
    setRemoteNewerSha(null);
    clearStagedAssets();
    resetDraftForms();
    if (!latest.catalogue.sites.some((s) => s.id === selectedSiteId)) {
      setSelectedSiteId(latest.catalogue.sites[0]?.id ?? "");
    }
  }, [selectedSiteId, clearStagedAssets, resetDraftForms]);

  const notifyPublished = () => {
    try {
      window.sessionStorage.setItem("in-map:last-published", String(Date.now()));
    } catch {
      // ignore storage errors
    }
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("in-map-catalogue");
      ch.postMessage({ type: "published", at: Date.now() });
      ch.close();
    }
  };

  const handleStageReceipt = useCallback((receipt: SignedStagingReceipt, file: File) => {
    const previewUrl = URL.createObjectURL(file);
    setStagedAssets((prev) => {
      const existing = prev[receipt.src];
      if (existing) URL.revokeObjectURL(existing.previewUrl);
      return { ...prev, [receipt.src]: { receipt, file, previewUrl } };
    });
  }, []);

  const openPublishDialog = () => {
    if (isUploading) return;
    const issues = validateCatalogueDocument(draft);
    setValidationIssues(issues);
    setCommitMessage(buildDefaultCommitMessage(diff));
    setShowPublishModal(true);
  };

  const handlePublish = async () => {
    if (isUploading) return;
    const issues = validateCatalogueDocument(draft);
    if (issues.length > 0) {
      setValidationIssues(issues);
      return;
    }

    setSaving(true);
    setBanner(null);

    try {
      const referencedSrcs = new Set(
        draft.sites
          .flatMap((s) => [s.image?.src, s.detailImage?.src])
          .filter((s): s is string => Boolean(s)),
      );
      const receiptsToSend = Object.values(stagedAssets)
        .filter((a) => referencedSrcs.has(a.receipt.src))
        .map((a) => a.receipt);

      const res = await fetch("/api/admin/catalogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catalogue: draft,
          baseSha: headSha,
          commitMessage: commitMessage.trim() || undefined,
          stagingReceipts: receiptsToSend,
        }),
      });
      const data = (await res.json()) as Partial<SaveCatalogueResult> & {
        error?: string;
        issues?: ValidationIssue[];
        currentHeadSha?: string;
      };

      if (res.status === 409) {
        setRemoteNewerSha(data.currentHeadSha ?? "newer");
        setShowPublishModal(false);
        setBanner({
          tone: "warn",
          text:
            data.error ??
            "Another edit was published while you were working. Reload latest or copy your changes before retrying.",
        });
        return;
      }

      if (!res.ok) {
        if (data.issues && data.issues.length > 0) {
          setValidationIssues(data.issues);
        } else {
          setBanner({ tone: "error", text: data.error ?? "Failed to publish changes." });
          setShowPublishModal(false);
        }
        return;
      }

      // Publication succeeded — immediately record the new headSha & baseline so a subsequent
      // reload error can never misreport a committed change as failed (M11).
      const publishedHead = data.headSha ?? headSha;
      setHeadSha(publishedHead);
      setBaseline(structuredClone(draft));
      clearStagedAssets();
      resetDraftForms();
      setShowPublishModal(false);
      notifyPublished();

      try {
        await reloadFromServer();
        setBanner({
          tone: data.revalidated === false ? "warn" : "success",
          text:
            data.revalidated === false
              ? `Published (${data.shortSha}): ${data.message}. Cache revalidation reported a warning; refresh the atlas shortly.`
              : `Published (${data.shortSha}): ${data.message}. The live atlas has been updated.`,
          linkUrl: data.commitUrl,
          linkLabel: data.commitUrl ? "View GitHub commit ↗" : undefined,
        });
      } catch {
        setBanner({
          tone: "warn",
          text: `Published (${data.shortSha}): ${data.message}, but refreshing fresh media URLs failed. Click Reload latest before making more edits.`,
          linkUrl: data.commitUrl,
          linkLabel: data.commitUrl ? "View GitHub commit ↗" : undefined,
        });
        setRemoteNewerSha(publishedHead);
      }
    } catch {
      setBanner({ tone: "error", text: "Network error while publishing changes." });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardAll = () => {
    if (!window.confirm("Discard all unsaved edits in this session?")) return;
    setDraft(structuredClone(baseline));
    clearStagedAssets();
    resetDraftForms();
    setValidationIssues([]);
    setBanner({ tone: "warn", text: "Discarded unsaved edits." });
  };

  const handleOpenAtlas = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      hasUnsavedChanges &&
      !window.confirm("You have unsaved edits. Leave Curator Studio without saving?")
    ) {
      event.preventDefault();
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    if (
      hasUnsavedChanges &&
      !window.confirm("You have unsaved edits. Sign out and discard them?")
    ) {
      return;
    }
    setSigningOut(true);
    try {
      const res = await fetch("/api/admin/auth/logout", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setBanner({
          tone: "error",
          text: data.error ?? "Sign out failed on the server. Please try again.",
        });
        setSigningOut(false);
        return;
      }
      // Full document reload ensures Next.js <Activity> never retains authenticated editor state.
      window.location.reload();
    } catch {
      setBanner({
        tone: "error",
        text: "Network error while signing out. Your session may still be active — please retry.",
      });
      setSigningOut(false);
    }
  };

  return (
    <div className={styles.studio}>
      <header className={styles.topBar}>
        <div className={styles.topBarMain}>
          <div className={styles.brandGroup}>
            <h1 className={styles.brandTitle}>Curator Studio</h1>
            <span className={styles.modeBadge}>
              {initialData.mode === "github" ? `GitHub · ${initialData.branch}` : "Local Workspace"}
            </span>
          </div>

          <div className={styles.topActions}>
            {isUploading ? <span className={styles.dirtyPill}>Uploading…</span> : null}
            {diff.totalChanges > 0 ? (
              <>
                <span className={`${styles.dirtyPill} ${styles.desktopOnlyAction}`}>
                  {diff.totalChanges} unsaved {diff.totalChanges === 1 ? "change" : "changes"}
                </span>
                <button
                  type="button"
                  className={`${styles.topBarButton} ${styles.desktopOnlyAction}`}
                  onClick={handleDiscardAll}
                >
                  Discard
                </button>
              </>
            ) : hasPendingSubform ? (
              <span className={`${styles.dirtyPill} ${styles.desktopOnlyAction}`}>
                Unapplied form draft
              </span>
            ) : null}
            <button
              type="button"
              className={styles.primaryButton}
              disabled={diff.totalChanges === 0 || saving || isUploading}
              onClick={openPublishDialog}
            >
              {diff.totalChanges > 0 ? `Publish (${diff.totalChanges})` : "Save & Publish"}
            </button>
            <Link
              href="/"
              className={`${styles.topBarButton} ${styles.desktopOnlyAction}`}
              onClick={handleOpenAtlas}
            >
              View Atlas ↗
            </Link>
            <button
              type="button"
              className={`${styles.topBarButton} ${styles.desktopOnlyAction}`}
              disabled={signingOut}
              onClick={() => void handleSignOut()}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
            <button
              type="button"
              className={styles.mobileMenuToggle}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle studio menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? "✕" : "⋯"}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className={styles.mobileMenuDrawer}>
            <span className={styles.modeBadge}>
              {initialData.mode === "github" ? `GitHub · ${initialData.branch}` : "Local Workspace"}
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {diff.totalChanges > 0 ? (
                <button
                  type="button"
                  className={styles.topBarButton}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleDiscardAll();
                  }}
                >
                  Discard ({diff.totalChanges})
                </button>
              ) : null}
              <Link href="/" className={styles.topBarButton} onClick={handleOpenAtlas}>
                View Atlas ↗
              </Link>
              <button
                type="button"
                className={styles.topBarButton}
                disabled={signingOut}
                onClick={() => void handleSignOut()}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
        ) : null}

        <nav className={styles.navTabs} aria-label="Admin sections">
          {(
            [
              ["sites", `Sites (${draft.sites.length})`],
              ["bibliography", `Bibliography (${draft.sources.length})${pendingBibForm ? " *" : ""}`],
              ["sections", `Sections (${draft.sections.length})${pendingSecForm ? " *" : ""}`],
              ["revisions", "Revisions"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={styles.navTab}
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => {
                setActiveTab(id);
                setMobileMenuOpen(false);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {remoteNewerSha ? (
        <div className={`${styles.banner} ${styles.bannerWarn}`} role="status">
          <span>
            A newer revision ({remoteNewerSha.slice(0, 7)}) is available on the server.
            {hasUnsavedChanges
              ? " Your local draft has been preserved — reload latest when ready."
              : " Reload to pull the latest catalogue."}
          </span>
          <div className={styles.bannerActions}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => {
                if (
                  hasUnsavedChanges &&
                  !window.confirm("Reloading latest will discard your unsaved edits. Continue?")
                ) {
                  return;
                }
                void reloadFromServer().catch((err) =>
                  setBanner({
                    tone: "error",
                    text: err instanceof Error ? err.message : "Failed to reload.",
                  }),
                );
              }}
            >
              Reload latest
            </button>
          </div>
        </div>
      ) : null}

      {banner ? (
        <div
          className={`${styles.banner} ${
            banner.tone === "success"
              ? styles.bannerSuccess
              : banner.tone === "warn"
                ? styles.bannerWarn
                : styles.bannerError
          }`}
          role="status"
        >
          <span>{banner.text}</span>
          <div className={styles.bannerActions}>
            {banner.linkUrl ? (
              <a
                href={banner.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.textLink}
              >
                {banner.linkLabel ?? "Inspect ↗"}
              </a>
            ) : null}
            <button type="button" className={styles.ghostButton} onClick={() => setBanner(null)}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* Keep manager tabs mounted across tab switches (M14), keyed by draftGeneration so discard/reload/restore resets pending forms. */}
      <div style={{ display: activeTab === "sites" ? "contents" : "none" }}>
        <SiteEditor
          key={`sites-${draftGeneration}`}
          catalogue={draft}
          baselineSitesById={baselineSitesById}
          selectedSiteId={selectedSiteId}
          draftGeneration={draftGeneration}
          previewImageOverrides={combinedPreviewOverrides}
          onSelectSite={setSelectedSiteId}
          onUpdateCatalogue={setDraft}
          onStageReceipt={handleStageReceipt}
          onUploadingChange={setIsUploading}
          onPendingChange={setPendingInlineSource}
        />
      </div>
      <div style={{ display: activeTab === "bibliography" ? "contents" : "none" }}>
        <BibliographyManager
          key={`bib-${draftGeneration}`}
          sources={draft.sources}
          sites={draft.sites}
          onChangeSources={(next) => setDraft((prev) => ({ ...prev, sources: next }))}
          onPendingChange={setPendingBibForm}
        />
      </div>
      <div style={{ display: activeTab === "sections" ? "contents" : "none" }}>
        <SectionsManager
          key={`sec-${draftGeneration}`}
          sections={draft.sections}
          sites={draft.sites}
          onChangeSections={(next) => setDraft((prev) => ({ ...prev, sections: next }))}
          onPendingChange={setPendingSecForm}
        />
      </div>
      <div style={{ display: activeTab === "revisions" ? "contents" : "none" }}>
        <RevisionsPanel
          baseSha={headSha}
          hasUnsavedChanges={hasUnsavedChanges}
          onRestored={async (res) => {
            setHeadSha(res.headSha);
            notifyPublished();
            try {
              await reloadFromServer();
              setBanner({
                tone: res.revalidated ? "success" : "warn",
                text: `Restored revision (${res.shortSha}): ${res.message}. The live atlas is updated.`,
              });
            } catch {
              setBanner({
                tone: "warn",
                text: `Restored revision (${res.shortSha}), but refreshing the editor failed. Click Reload latest.`,
              });
              setRemoteNewerSha(res.headSha);
            }
          }}
        />
      </div>

      {showPublishModal ? (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Save and publish changes"
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Save &amp; Publish to Atlas</h3>
              <button
                type="button"
                className={styles.ghostButton}
                disabled={saving}
                onClick={() => setShowPublishModal(false)}
              >
                Close
              </button>
            </div>

            {hasPendingSubform ? (
              <p className={styles.alertError}>
                You have an unapplied draft form open in Bibliography, Sections, or Quick-Add Source.
                Apply or cancel it first if you want it included in this publish.
              </p>
            ) : null}

            {validationIssues.length > 0 ? (
              <div className={styles.alertError} role="alert">
                <strong>
                  Please fix {validationIssues.length} validation issue(s) before publishing:
                </strong>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                  {validationIssues.slice(0, 12).map((issue, i) => (
                    <li key={`${issue.path}-${i}`}>
                      <code>{issue.path}</code>: {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.88rem" }}>
                  {diff.sitesAdded.length > 0 ? (
                    <div>
                      <span className={styles.diffBadgeAdd}>+{diff.sitesAdded.length} added:</span>{" "}
                      {diff.sitesAdded.map((s) => `#${s.id} ${s.name}`).join(", ")}
                    </div>
                  ) : null}
                  {diff.sitesModified.length > 0 ? (
                    <div>
                      <span className={styles.diffBadgeMod}>
                        ~{diff.sitesModified.length} modified:
                      </span>{" "}
                      {diff.sitesModified
                        .map((s) => `#${s.id} ${s.name} (${s.changedFields.join(", ")})`)
                        .join("; ")}
                    </div>
                  ) : null}
                  {diff.sitesRemoved.length > 0 ? (
                    <div>
                      <span className={styles.diffBadgeRemove}>
                        −{diff.sitesRemoved.length} removed:
                      </span>{" "}
                      {diff.sitesRemoved.map((s) => `#${s.id} ${s.name}`).join(", ")}
                    </div>
                  ) : null}
                  {diff.sitesReordered ? (
                    <div>
                      <strong>Site order:</strong> catalogue ordering updated
                    </div>
                  ) : null}
                  {diff.sourcesAdded.length +
                    diff.sourcesModified.length +
                    diff.sourcesRemoved.length >
                  0 ? (
                    <div>
                      <strong>Bibliography:</strong> +{diff.sourcesAdded.length} / ~
                      {diff.sourcesModified.length} / −{diff.sourcesRemoved.length}
                    </div>
                  ) : null}
                  {diff.sectionsChanged ? (
                    <div>
                      <strong>Sections:</strong> chapter labels or order updated
                    </div>
                  ) : null}
                  {diff.groupOverridesChanged.length > 0 ? (
                    <div>
                      <strong>Complex labels / motifs:</strong>{" "}
                      {diff.groupOverridesChanged.length} updated
                    </div>
                  ) : null}
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="commit-message">
                    Revision note (saved in Git history)
                  </label>
                  <input
                    id="commit-message"
                    type="text"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    placeholder="e.g. Updated coordinates and motive for Sanchi Temple 17"
                    className={styles.input}
                  />
                </div>
              </>
            )}

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.ghostButton}
                disabled={saving}
                onClick={() => setShowPublishModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={saving || validationIssues.length > 0 || isUploading}
                onClick={() => void handlePublish()}
              >
                {saving ? "Publishing…" : "Confirm & Publish"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
