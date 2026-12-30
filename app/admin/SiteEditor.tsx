"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MotifCanvas } from "@/components/MotifCanvas";
import SiteCategoryIcon from "@/components/SiteCategoryIcon";
import type { SignedStagingReceipt } from "@/lib/admin-auth";
import {
  coordKey,
  deriveCatalogue,
  formatCoordinateDisplay,
  nextSiteId,
  parseCoordinateInput,
  type CatalogueDocument,
  type CatalogueEntry,
  type FactCheckVerdict,
  type GroupOverride,
  type SourceReference,
} from "@/lib/catalogue";
import { deepEqual } from "@/lib/catalogue-diff";
import { isSafeHttpUrl, SOURCE_CODE_RE } from "@/lib/catalogue-validation";
import {
  MOTIF_FAMILIES,
  familyForEntry,
  periodBucketForEntry,
} from "@/lib/motif-families";
import { MOTIF_LABELS, resolveMotif } from "@/lib/motifs";
import { SITE_CATEGORIES } from "@/lib/site-icons";
import MotifPicker from "./MotifPicker";
import SitePreviewModal from "./SitePreviewModal";
import styles from "./AdminStudio.module.css";

const SitePlacementMap = dynamic(() => import("./SitePlacementMap"), {
  ssr: false,
  loading: () => (
    <div
      className={styles.mapWrap}
      style={{ display: "grid", placeItems: "center", color: "var(--kaolin)" }}
    >
      Loading placement map…
    </div>
  ),
});

const COMMISSION_PRESETS = [
  "Vakataka",
  "Aulikara",
  "Later Gupta",
  "Dakshina Kosala",
  "Pre-Gupta core",
  "Pala-period fabric",
  "Possibly Pala-period",
  "Pratihara-era reuse",
  "Shailodbhava",
  "Kalachuri",
  "Western Kshatrapa",
  "Licchavi",
  "Gauda",
  "Huna period",
  "Post-550 / later phase",
] as const;

const LICENCE_PRESETS = [
  "CC BY-SA 4.0",
  "CC BY-SA 3.0",
  "CC BY 4.0",
  "CC BY 2.0",
  "CC0",
  "Public domain",
  "Public domain in India (government work)",
  "GODL-India",
] as const;

const EDITOR_SECTIONS = [
  { id: "site-editor-identity", label: "Identity" },
  { id: "site-editor-location", label: "Location" },
  { id: "site-editor-history", label: "History" },
  { id: "site-editor-photographs", label: "Photographs" },
  { id: "site-editor-inscription", label: "Inscription" },
  { id: "site-editor-sources", label: "Sources" },
  { id: "site-editor-fact-check", label: "Fact-check" },
] as const;

const VERDICT_OPTIONS: {
  value: FactCheckVerdict;
  label: string;
  filterLabel: string;
}[] = [
  { value: "ok", label: "Verified (no disclaimer)", filterLabel: "Verified" },
  { value: "minor", label: "Minor caveat", filterLabel: "Minor caveat" },
  {
    value: "questionable",
    label: "Questionable attribution / scope",
    filterLabel: "Questionable",
  },
  { value: "error", label: "Error correction", filterLabel: "Correction" },
];

type SavedPhotoAttribution = {
  credit: string;
  creditUrl?: string;
  licence: string;
  licenceUrl?: string;
  caption: string;
  date?: string;
};

type Props = {
  catalogue: CatalogueDocument;
  baselineSitesById: ReadonlyMap<string, CatalogueEntry>;
  selectedSiteId: string;
  draftGeneration: number;
  previewImageOverrides: Readonly<Record<string, string>>;
  onSelectSite: (id: string) => void;
  onUpdateCatalogue: (updater: (prev: CatalogueDocument) => CatalogueDocument) => void;
  onStageReceipt: (receipt: SignedStagingReceipt, file: File) => void;
  onUploadingChange?: (uploading: boolean) => void;
  onPendingChange?: (hasPendingForm: boolean) => void;
};

function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function SiteMiniature({ site }: { site: CatalogueEntry }) {
  const motif = resolveMotif(site);
  const period = periodBucketForEntry(site);
  const periodLabel =
    period === "gupta"
      ? "Gupta-period"
      : period === "regional"
        ? `Regional contemporary (${site.factCheck.commissionLabel})`
        : `Later / post-imperial (${site.factCheck.commissionLabel})`;
  const label = `${MOTIF_LABELS[motif]} · ${periodLabel}`;

  return (
    <span
      className={styles.siteListIcon}
      data-period={period}
      role="img"
      aria-label={label}
      title={label}
    >
      <MotifCanvas motif={motif} size={32} />
    </span>
  );
}

export default function SiteEditor({
  catalogue,
  baselineSitesById,
  selectedSiteId,
  draftGeneration,
  previewImageOverrides,
  onSelectSite,
  onUpdateCatalogue,
  onStageReceipt,
  onUploadingChange,
  onPendingChange,
}: Props) {
  const [search, setSearch] = useState("");
  const [mobileView, setMobileView] = useState<"list" | "editor">("list");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [filterSection, setFilterSection] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterVerdict, setFilterVerdict] = useState<string>("all");
  const [filterCommission, setFilterCommission] = useState<string>("all");
  const editorScrollRef = useRef<HTMLDivElement>(null);

  const activeFilterCount =
    (filterSection !== "all" ? 1 : 0) +
    (filterCategory !== "all" ? 1 : 0) +
    (filterVerdict !== "all" ? 1 : 0) +
    (filterCommission !== "all" ? 1 : 0);
  const hasActiveFilters = Boolean(search.trim()) || activeFilterCount > 0;

  const handleClearFilters = () => {
    setSearch("");
    setFilterSection("all");
    setFilterCategory("all");
    setFilterCommission("all");
    setFilterVerdict("all");
  };

  const openSiteOnMobile = (id: string) => {
    onSelectSite(id);
    setMobileView("editor");
  };

  // Separate coordinate text state prevents partial/invalid typing from crashing MapLibre (H5).
  const [coordInputState, setCoordInputState] = useState<{
    siteId: string;
    coordSig: string;
    latText: string;
    lngText: string;
    error: string | null;
  }>({
    siteId: "",
    coordSig: "",
    latText: "",
    lngText: "",
    error: null,
  });

  const [pasteInput, setPasteInput] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [uploadingCounts, setUploadingCounts] = useState<{ main: number; detail: number }>({
    main: 0,
    detail: 0,
  });
  const [uploadErrorBySlot, setUploadErrorBySlot] = useState<{
    siteId: string;
    main?: string;
    detail?: string;
  }>({ siteId: "" });
  const [prevAttributionBySite, setPrevAttributionBySite] = useState<
    Record<string, SavedPhotoAttribution>
  >({});
  const [showPreview, setShowPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Quick-add bibliography source inline drawer
  const [showNewSource, setShowNewSource] = useState(false);
  const [newSrcCode, setNewSrcCode] = useState("");
  const [newSrcCitation, setNewSrcCitation] = useState("");
  const [newSrcUrl, setNewSrcUrl] = useState("");
  const [newSrcError, setNewSrcError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const detailFileInputRef = useRef<HTMLInputElement>(null);
  const uploadGenRef = useRef(draftGeneration);

  useEffect(() => {
    uploadGenRef.current = draftGeneration;
  }, [draftGeneration]);

  const totalUploading = uploadingCounts.main + uploadingCounts.detail;
  useEffect(() => {
    onUploadingChange?.(totalUploading > 0);
  }, [totalUploading, onUploadingChange]);

  const hasPendingInlineSource =
    showNewSource && Boolean(newSrcCode.trim() || newSrcCitation.trim() || newSrcUrl.trim());
  useEffect(() => {
    onPendingChange?.(hasPendingInlineSource);
  }, [hasPendingInlineSource, onPendingChange]);

  // Escape closes delete modal
  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmDelete(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDelete]);

  // Memoize map GeoJSON strictly on map-relevant fields so typing descriptions never triggers MapLibre setData() (L6).
  const mapRelevantSignature = useMemo(
    () =>
      JSON.stringify({
        sites: catalogue.sites.map((s) => [
          s.id,
          s.name,
          s.section,
          s.category,
          s.motif ?? null,
          s.coordinates,
          Boolean(s.approximateLocation),
          s.factCheck.verdict,
          s.factCheck.commissionLabel ?? "",
        ]),
        groupOverrides: catalogue.groupOverrides,
      }),
    [catalogue.sites, catalogue.groupOverrides],
  );

  const mapDerived = useMemo(() => deriveCatalogue(catalogue), [mapRelevantSignature]); // eslint-disable-line react-hooks/exhaustive-deps
  const sitesById = useMemo(
    () => new Map<string, CatalogueEntry>(catalogue.sites.map((s) => [s.id, s])),
    [catalogue.sites],
  );
  const selectedSite = sitesById.get(selectedSiteId) ?? catalogue.sites[0] ?? null;
  const activeSiteId = selectedSite?.id ?? null;

  useLayoutEffect(() => {
    if (!activeSiteId || !editorScrollRef.current) return;
    if (mobileView === "list" && editorScrollRef.current.scrollTop === 0) return;
    editorScrollRef.current.scrollTop = 0;
  }, [mobileView, activeSiteId]);
  const selectedGroup = selectedSite
    ? (mapDerived.groupByEntryId.get(selectedSite.id) ?? null)
    : null;
  const isCoLocated = (selectedGroup?.entryIds.length ?? 0) > 1;
  const activeCoordKey = selectedSite?.coordinates ? coordKey(selectedSite.coordinates) : null;
  const activeGroupOverride: GroupOverride =
    (activeCoordKey ? catalogue.groupOverrides[activeCoordKey] : undefined) ?? {};
  const hasGroupOverride = Boolean(activeGroupOverride.label);

  // Sync lat/lng text boxes when selected site or committed coordinates change externally (e.g. map click/drag).
  const currentCoordSig = selectedSite?.coordinates
    ? `${selectedSite.coordinates[0]},${selectedSite.coordinates[1]}`
    : "null";
  const latText =
    selectedSite &&
    coordInputState.siteId === selectedSite.id &&
    coordInputState.coordSig === currentCoordSig
      ? coordInputState.latText
      : selectedSite?.coordinates
        ? String(selectedSite.coordinates[1])
        : "";
  const lngText =
    selectedSite &&
    coordInputState.siteId === selectedSite.id &&
    coordInputState.coordSig === currentCoordSig
      ? coordInputState.lngText
      : selectedSite?.coordinates
        ? String(selectedSite.coordinates[0])
        : "";
  const coordInputError =
    selectedSite &&
    coordInputState.siteId === selectedSite.id &&
    coordInputState.coordSig === currentCoordSig
      ? coordInputState.error
      : null;

  const filteredSites = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogue.sites.filter((s) => {
      if (filterSection !== "all" && String(s.section) !== filterSection) return false;
      if (filterCategory !== "all" && s.category !== filterCategory) return false;
      if (filterVerdict !== "all" && s.factCheck.verdict !== filterVerdict) return false;
      if (filterCommission !== "all" && periodBucketForEntry(s) !== filterCommission) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.patron.toLowerCase().includes(q) ||
        s.dating.toLowerCase().includes(q) ||
        MOTIF_LABELS[resolveMotif(s)].toLowerCase().includes(q) ||
        (s.motive ?? "").toLowerCase().includes(q)
      );
    });
  }, [catalogue.sites, search, filterSection, filterCategory, filterVerdict, filterCommission]);

  const existingComplexes = useMemo(
    () =>
      mapDerived.siteGroups
        .map((g) => ({
          id: g.id,
          label: `${g.label} (${g.entryIds.length > 1 ? `${g.entryIds.length} entries` : `#${g.entryIds[0]}`})`,
          coordinates: g.coordinates,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [mapDerived.siteGroups],
  );

  const updateSite = (patch: Partial<CatalogueEntry>) => {
    if (!selectedSite) return;
    const id = selectedSite.id;
    onUpdateCatalogue((prev) => ({
      ...prev,
      sites: prev.sites.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const updateFactCheck = (patch: Partial<CatalogueEntry["factCheck"]>) => {
    if (!selectedSite) return;
    const id = selectedSite.id;
    onUpdateCatalogue((prev) => ({
      ...prev,
      sites: prev.sites.map((s) =>
        s.id === id ? { ...s, factCheck: { ...s.factCheck, ...patch } } : s,
      ),
    }));
  };

  const updateGroupOverride = (patch: Partial<GroupOverride>) => {
    if (!activeCoordKey) return;
    onUpdateCatalogue((prev) => {
      const current = prev.groupOverrides[activeCoordKey] ?? {};
      const next: GroupOverride = { ...current, ...patch };
      const overrides = { ...prev.groupOverrides };
      if (!next.label?.trim()) {
        delete overrides[activeCoordKey];
      } else {
        overrides[activeCoordKey] = { label: next.label };
      }
      return { ...prev, groupOverrides: overrides };
    });
  };

  const setCoordinates = (coords: [number, number] | null) => {
    if (!selectedSite) return;
    const nextSig = coords ? `${coords[0]},${coords[1]}` : "null";
    setCoordInputState({
      siteId: selectedSite.id,
      coordSig: nextSig,
      latText: coords ? String(coords[1]) : "",
      lngText: coords ? String(coords[0]) : "",
      error: null,
    });
    updateSite({
      coordinates: coords,
      coordinateDisplay: coords ? formatCoordinateDisplay(coords) : null,
    });
  };

  const handleCoordTextChange = (axis: "lat" | "lng", value: string) => {
    if (!selectedSite) return;
    const nextLatText = axis === "lat" ? value : latText;
    const nextLngText = axis === "lng" ? value : lngText;

    if (!nextLatText.trim() && !nextLngText.trim()) {
      setCoordInputState({
        siteId: selectedSite.id,
        coordSig: "null",
        latText: "",
        lngText: "",
        error: null,
      });
      updateSite({ coordinates: null, coordinateDisplay: null });
      return;
    }

    const lat = Number(nextLatText);
    const lng = Number(nextLngText);
    const latValid =
      nextLatText.trim() !== "" && Number.isFinite(lat) && lat >= -90 && lat <= 90;
    const lngValid =
      nextLngText.trim() !== "" && Number.isFinite(lng) && lng >= -180 && lng <= 180;

    if (!latValid || !lngValid) {
      setCoordInputState({
        siteId: selectedSite.id,
        coordSig: currentCoordSig,
        latText: nextLatText,
        lngText: nextLngText,
        error: "Enter a valid latitude (−90 to 90) and longitude (−180 to 180).",
      });
      return;
    }

    const nextCoords: [number, number] = [lng, lat];
    const nextSig = `${lng},${lat}`;
    setCoordInputState({
      siteId: selectedSite.id,
      coordSig: nextSig,
      latText: nextLatText,
      lngText: nextLngText,
      error: null,
    });
    updateSite({
      coordinates: nextCoords,
      coordinateDisplay: formatCoordinateDisplay(nextCoords),
    });
  };

  const handlePasteCoords = () => {
    const parsed = parseCoordinateInput(pasteInput);
    if (!parsed) {
      setPasteError("Could not recognize coordinates. Try '23.47944, 77.73965' or a Google Maps URL.");
      return;
    }
    setPasteError(null);
    setPasteInput("");
    setCoordinates([parsed.lng, parsed.lat]);
  };

  // Start new sites unlocated with empty required metadata so invented placeholders cannot publish (L9 + M15).
  const handleAddSite = () => {
    const newId = nextSiteId(catalogue.sites, catalogue.nextSiteNumber);
    const nextNum = Number.parseInt(newId, 10) + 1;
    const defaultSection = catalogue.sections[0]?.id ?? 1;
    const blank: CatalogueEntry = {
      id: newId,
      section: defaultSection,
      name: "",
      location: "",
      category: "temple",
      coordinates: null,
      coordinateDisplay: null,
      coordinateNote: "",
      dating: "",
      patron: "",
      motive: "",
      description: "",
      sources: [],
      factCheck: { verdict: "ok" },
    };
    onUpdateCatalogue((prev) => ({
      ...prev,
      nextSiteNumber: Math.max(prev.nextSiteNumber ?? 0, nextNum),
      sites: [...prev.sites, blank],
    }));
    openSiteOnMobile(newId);
  };

  const handleDeleteSite = () => {
    if (!selectedSite || catalogue.sites.length <= 1) return;
    uploadGenRef.current += 1;
    const deletedId = selectedSite.id;
    const idx = catalogue.sites.findIndex((s) => s.id === deletedId);
    const fallback = catalogue.sites[idx - 1]?.id ?? catalogue.sites[idx + 1]?.id ?? "";
    onUpdateCatalogue((prev) => ({
      ...prev,
      sites: prev.sites.filter((s) => s.id !== deletedId),
    }));
    setConfirmDelete(false);
    setMobileView("list");
    if (fallback) onSelectSite(fallback);
  };

  const handleResetSite = () => {
    if (!selectedSite) return;
    const original = baselineSitesById.get(selectedSite.id);
    if (!original) return;
    uploadGenRef.current += 1;
    onUpdateCatalogue((prev) => ({
      ...prev,
      sites: prev.sites.map((s) => (s.id === selectedSite.id ? structuredClone(original) : s)),
    }));
  };

  const handlePhotoUpload = async (file: File, slot: "main" | "detail" = "main") => {
    if (!selectedSite) return;
    const targetSiteId = selectedSite.id;
    const startedGen = uploadGenRef.current;
    const inputRef = slot === "detail" ? detailFileInputRef : fileInputRef;

    // Warn before replacing an excluded-licence notice on the main photograph
    if (
      slot === "main" &&
      selectedSite.excludedImageNotice &&
      !window.confirm(
        `This site currently has an excluded-image notice:\n"${selectedSite.excludedImageNotice}"\n\nAttach a new freely-licensed photograph?`,
      )
    ) {
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    const previousImg = slot === "detail" ? selectedSite.detailImage : selectedSite.image;
    const attrKey = slot === "detail" ? `${targetSiteId}:detail` : targetSiteId;
    setUploadingCounts((prev) => ({ ...prev, [slot]: prev[slot] + 1 }));
    setUploadErrorBySlot((prev) => ({
      ...(prev.siteId === targetSiteId ? prev : { siteId: targetSiteId }),
      [slot]: undefined,
    }));
    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("siteId", slot === "detail" ? `${targetSiteId}-detail` : targetSiteId);
      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { receipt?: SignedStagingReceipt; error?: string };
      if (!res.ok || !data.receipt) {
        throw new Error(data.error ?? "Photo upload failed.");
      }

      // Guard against stale completion after discard/revert/delete/publish (M12)
      if (uploadGenRef.current !== startedGen) return;

      if (previousImg && (previousImg.credit || previousImg.licence)) {
        setPrevAttributionBySite((prev) => ({
          ...prev,
          [attrKey]: {
            credit: previousImg.credit,
            creditUrl: previousImg.creditUrl,
            licence: previousImg.licence,
            licenceUrl: previousImg.licenceUrl,
            caption: previousImg.caption,
            date: previousImg.date,
          },
        }));
      }

      const receipt = data.receipt;
      onStageReceipt(receipt, file);

      // Merge against the latest site state; require deliberate photographer & licence entry (M13).
      onUpdateCatalogue((prev) => ({
        ...prev,
        sites: prev.sites.map((s) => {
          if (s.id !== targetSiteId) return s;
          const nextImage = {
            src: receipt.src,
            caption: slot === "detail" ? "" : s.name || "",
            credit: "",
            licence: "",
            width: receipt.width,
            height: receipt.height,
          };
          if (slot === "detail") {
            return { ...s, detailImage: nextImage };
          }
          return {
            ...s,
            image: nextImage,
            excludedImageNotice: undefined,
          };
        }),
      }));
    } catch (err) {
      if (uploadGenRef.current === startedGen) {
        const message = err instanceof Error ? err.message : "Failed to upload photo.";
        setUploadErrorBySlot((prev) => ({
          ...(prev.siteId === targetSiteId ? prev : { siteId: targetSiteId }),
          [slot]: message,
        }));
      }
    } finally {
      setUploadingCounts((prev) => ({ ...prev, [slot]: Math.max(0, prev[slot] - 1) }));
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const updateInscription = (patch: Partial<NonNullable<CatalogueEntry["inscription"]>>) => {
    if (!selectedSite) return;
    const current = selectedSite.inscription ?? { originalText: "", translation: "" };
    const next = { ...current, ...patch };
    const hasAnyValue = Boolean(
      next.script?.trim() ||
        next.date?.trim() ||
        next.brahmiText?.trim() ||
        next.originalText.trim() ||
        next.translation.trim() ||
        next.source?.trim(),
    );
    updateSite({ inscription: hasAnyValue ? next : undefined });
  };

  const handleCreateInlineSource = () => {
    if (!selectedSite) return;
    const code = newSrcCode.trim().toUpperCase();
    const citation = newSrcCitation.trim();
    const url = newSrcUrl.trim();
    if (!SOURCE_CODE_RE.test(code)) {
      setNewSrcError("Code must start with A–Z and use 1–16 uppercase letters, digits, _ or -.");
      return;
    }
    if (catalogue.sources.some((s) => s.code === code)) {
      setNewSrcError(`Source code "${code}" already exists.`);
      return;
    }
    if (!citation) {
      setNewSrcError("Citation text is required.");
      return;
    }
    if (url && !isSafeHttpUrl(url)) {
      setNewSrcError("URL must start with http:// or https://.");
      return;
    }

    const newRef: SourceReference = { code, citation, ...(url ? { url } : {}) };
    const siteId = selectedSite.id;
    onUpdateCatalogue((prev) => ({
      ...prev,
      sources: [...prev.sources, newRef].sort((a, b) => a.code.localeCompare(b.code)),
      sites: prev.sites.map((s) =>
        s.id === siteId ? { ...s, sources: [...s.sources, { code, detail: "" }] } : s,
      ),
    }));
    setNewSrcCode("");
    setNewSrcCitation("");
    setNewSrcUrl("");
    setNewSrcError(null);
    setShowNewSource(false);
  };

  const isSiteDirty = (site: CatalogueEntry): boolean => {
    const base = baselineSitesById.get(site.id);
    if (!base) return true;
    return !deepEqual(base, site);
  };

  const selectedPeriod = selectedSite ? periodBucketForEntry(selectedSite) : "gupta";
  const isRegional = selectedPeriod !== "gupta";
  const resolvedPhotoPreview = selectedSite?.image
    ? previewImageOverrides[selectedSite.image.src] ?? selectedSite.image.src
    : null;
  const resolvedDetailPreview = selectedSite?.detailImage
    ? previewImageOverrides[selectedSite.detailImage.src] ?? selectedSite.detailImage.src
    : null;
  const savedPrevAttribution = selectedSite ? prevAttributionBySite[selectedSite.id] : undefined;
  const savedPrevDetailAttribution = selectedSite
    ? prevAttributionBySite[`${selectedSite.id}:detail`]
    : undefined;
  const mainUploadError =
    selectedSite && uploadErrorBySlot.siteId === selectedSite.id ? uploadErrorBySlot.main : undefined;
  const detailUploadError =
    selectedSite && uploadErrorBySlot.siteId === selectedSite.id
      ? uploadErrorBySlot.detail
      : undefined;

  const selectedSiteIndex = selectedSite
    ? catalogue.sites.findIndex((s) => s.id === selectedSite.id)
    : -1;
  const stepSelectedSite = (delta: -1 | 1) => {
    if (catalogue.sites.length === 0 || selectedSiteIndex < 0) return;
    const nextIdx = (selectedSiteIndex + delta + catalogue.sites.length) % catalogue.sites.length;
    const next = catalogue.sites[nextIdx];
    if (next) openSiteOnMobile(next.id);
  };

  const handleJumpToSection = (sectionId: string) => {
    if (!sectionId) return;
    const heading = document.getElementById(sectionId);
    if (!heading) return;
    heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
  };

  const selectedSectionOption = catalogue.sections.find(
    (sec) => String(sec.id) === filterSection,
  );
  const selectedCategoryOption = SITE_CATEGORIES.find((cat) => cat.id === filterCategory);
  const selectedVerdictOption = VERDICT_OPTIONS.find((opt) => opt.value === filterVerdict);
  const selectedPeriodTitle =
    filterCommission === "gupta"
      ? "Gupta-period sites only"
      : filterCommission === "regional"
        ? "Regional contemporaries only"
        : filterCommission === "later"
          ? "Later / post-imperial sites only"
          : undefined;

  const currentSiteSection = selectedSite
    ? catalogue.sections.find((sec) => sec.id === selectedSite.section)
    : undefined;

  return (
    <div className={styles.splitPane} data-mobile-view={mobileView}>
      {/* Left searchable/filterable site rail */}
      <aside className={styles.sidebar} aria-label="Catalogue sites">
        <div className={styles.sidebarTop}>
          <div className={styles.sidebarRow}>
            <strong className={styles.sidebarTitle}>
              Sites{" "}
              <span className={styles.siteCount}>
                {filteredSites.length} of {catalogue.sites.length}
              </span>
            </strong>
            {hasActiveFilters ? (
              <button
                type="button"
                className={styles.clearFilters}
                title="Clear search and all filters"
                onClick={handleClearFilters}
              >
                Clear
              </button>
            ) : null}
            <button type="button" className={styles.primaryButton} onClick={handleAddSite}>
              + New Site
            </button>
          </div>
          <div className={styles.searchFilterRow}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sites…"
              aria-label="Search sites by ID, name, location, patron, dating, motif, or historical purpose"
              className={styles.input}
            />
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.filterToggleBtn}`}
              aria-expanded={mobileFiltersOpen}
              onClick={() => setMobileFiltersOpen((v) => !v)}
            >
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
            </button>
          </div>
          <div className={styles.filterGrid} data-mobile-open={mobileFiltersOpen}>
            <label className={styles.filterField} data-wide={filterSection !== "all"}>
              <span>Section</span>
              <select
                value={filterSection}
                onChange={(e) => setFilterSection(e.target.value)}
                title={
                  selectedSectionOption
                    ? `${selectedSectionOption.id}. ${selectedSectionOption.label}`
                    : undefined
                }
                className={styles.select}
              >
                <option value="all">All sections</option>
                {catalogue.sections.map((sec) => (
                  <option
                    key={sec.id}
                    value={String(sec.id)}
                    title={`${sec.id}. ${sec.label}`}
                  >
                    {sec.id}. {sec.shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Category</span>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                title={selectedCategoryOption?.label}
                className={styles.select}
              >
                <option value="all">All categories</option>
                {SITE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id} title={cat.label}>
                    {cat.id === "archaeological_site" ? "Archaeology" : cat.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Period</span>
              <select
                value={filterCommission}
                onChange={(e) => setFilterCommission(e.target.value)}
                title={selectedPeriodTitle}
                className={styles.select}
              >
                <option value="all">All periods</option>
                <option value="gupta" title="Gupta-period sites only">
                  Gupta
                </option>
                <option
                  value="regional"
                  title="Contemporary regional dynasties (Vakataka, Aulikara, Licchavi…)"
                >
                  Regional contemporaries
                </option>
                <option
                  value="later"
                  title="Later & post-imperial sites (Later Gupta, Dakshina Kosala, Pala…)"
                >
                  Later / post-imperial
                </option>
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Verdict</span>
              <select
                value={filterVerdict}
                onChange={(e) => setFilterVerdict(e.target.value)}
                title={selectedVerdictOption?.label}
                className={styles.select}
              >
                <option value="all">All verdicts</option>
                {VERDICT_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value} title={v.label}>
                    {v.filterLabel}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <ul className={styles.siteList}>
          {filteredSites.length === 0 ? (
            <li className={styles.emptyState}>
              <p style={{ margin: 0 }}>
                {catalogue.sites.length === 0
                  ? "No sites in this catalogue yet."
                  : "No sites match your search or active filters."}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  className={styles.ghostButton}
                  onClick={handleClearFilters}
                >
                  Clear filters
                </button>
              ) : null}
            </li>
          ) : (
            filteredSites.map((site) => {
              const dirty = isSiteDirty(site);
              return (
                <li key={site.id}>
                  <button
                    type="button"
                    className={styles.siteListItem}
                    aria-current={site.id === selectedSite?.id ? "true" : undefined}
                    onClick={() => openSiteOnMobile(site.id)}
                  >
                    <SiteMiniature site={site} />
                    <span className={styles.siteListMeta}>
                      <span className={styles.siteListName}>
                        <span className={styles.siteNumber}>#{site.id}</span>{" "}
                        {site.name || "(Untitled site)"}
                      </span>
                      <span className={styles.siteListSub}>
                        {site.location || "No location entered yet"}
                      </span>
                    </span>
                    {dirty ? <span className={styles.siteDirtyDot} title="Unsaved edits" /> : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </aside>

      {/* Right full-featured site editor */}
      <section className={styles.editorPane} aria-label="Site editor">
        {selectedSite ? (
          <div className={styles.mobileBackBar}>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={() => setMobileView("list")}
            >
              ← All sites
            </button>
            <div className={styles.mobileBackNav}>
              <button
                type="button"
                className={styles.ghostButton}
                aria-label="Previous site"
                onClick={() => stepSelectedSite(-1)}
              >
                ←
              </button>
              <span className={styles.codeChip}>
                #{selectedSite.id} ({selectedSiteIndex + 1}/{catalogue.sites.length})
              </span>
              <button
                type="button"
                className={styles.ghostButton}
                aria-label="Next site"
                onClick={() => stepSelectedSite(1)}
              >
                →
              </button>
            </div>
          </div>
        ) : null}
        <div ref={editorScrollRef} className={styles.editorScrollInner}>
        {!selectedSite ? (
          <p>Select a site to begin editing.</p>
        ) : (
          <div className={styles.editorContainer}>
            <div className={styles.editorHeader}>
              <div className={styles.editorHeadingGroup}>
                <SiteMiniature site={selectedSite} />
                <div>
                  <h2 className={styles.editorTitle}>
                    #{selectedSite.id} · {selectedSite.name || "Untitled Site"}
                  </h2>
                  <p className={styles.editorSub}>
                    {selectedSite.coordinates
                      ? `Located at ${selectedSite.coordinates[1]}, ${selectedSite.coordinates[0]}`
                      : "Unlocated entry (no map pin)"}
                    {isCoLocated && selectedGroup
                      ? ` · Co-located in ${selectedGroup.label} (${selectedGroup.entryIds.length} entries)`
                      : ""}
                  </p>
                </div>
              </div>
              <div className={styles.editorHeaderActions}>
                <select
                  className={`${styles.select} ${styles.jumpSelect}`}
                  aria-label="Jump to editor section"
                  value=""
                  onChange={(e) => handleJumpToSection(e.target.value)}
                >
                  <option value="">Jump to…</option>
                  {EDITOR_SECTIONS.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  title="Preview site card"
                  onClick={() => setShowPreview(true)}
                >
                  Preview
                </button>
                {baselineSitesById.has(selectedSite.id) && isSiteDirty(selectedSite) ? (
                  <button type="button" className={styles.ghostButton} onClick={handleResetSite}>
                    Revert site
                  </button>
                ) : null}
                <button
                  type="button"
                  className={styles.dangerButton}
                  aria-label="Delete site"
                  title="Delete site"
                  disabled={catalogue.sites.length <= 1}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </button>
              </div>
            </div>

            {/* 1. Identity, Category, Motif & Badge */}
            <div className={styles.card}>
              <h3 id="site-editor-identity" tabIndex={-1} className={styles.cardTitle}>
                1. Identity, Category, Motif &amp; Badge
              </h3>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-name">
                    Site name (required)
                  </label>
                  <input
                    id="site-name"
                    type="text"
                    value={selectedSite.name}
                    onChange={(e) => updateSite({ name: e.target.value })}
                    placeholder="e.g. Sanchi Temple 17"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-section">
                    Catalogue section
                  </label>
                  <select
                    id="site-section"
                    value={selectedSite.section}
                    onChange={(e) => updateSite({ section: Number(e.target.value) })}
                    title={
                      currentSiteSection
                        ? `${currentSiteSection.id}. ${currentSiteSection.label}`
                        : undefined
                    }
                    className={styles.select}
                  >
                    {catalogue.sections.map((sec) => (
                      <option key={sec.id} value={sec.id} title={`${sec.id}. ${sec.label}`}>
                        {sec.id}. {sec.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  Site category
                  <span className={styles.fieldMeta}>
                    Sets the site card badge and default miniature.
                  </span>
                </span>
                <div className={styles.motifGrid} role="group" aria-label="Site category">
                  {SITE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={styles.motifOption}
                      aria-pressed={selectedSite.category === cat.id}
                      onClick={() => updateSite({ category: cat.id })}
                    >
                      <SiteCategoryIcon
                        category={cat.id}
                        variant={selectedPeriod}
                        size={26}
                      />
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <MotifPicker
                siteId={selectedSite.id}
                category={selectedSite.category}
                value={selectedSite.motif}
                onChange={(motif) => updateSite({ motif })}
              />

              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  Additional site tags
                  <span className={styles.fieldMeta}>
                    Let multi-faceted sites appear under more than one Site type filter (e.g. Pillar + Inscription).
                  </span>
                </span>
                <div className={styles.motifGrid} role="group" aria-label="Additional site tags">
                  {MOTIF_FAMILIES.map((family) => {
                    const primary = familyForEntry(selectedSite);
                    const isPrimary = primary === family.id;
                    const active = isPrimary || Boolean(selectedSite.tags?.includes(family.id));
                    return (
                      <button
                        key={family.id}
                        type="button"
                        className={styles.motifOption}
                        aria-pressed={active}
                        disabled={isPrimary}
                        title={
                          isPrimary
                            ? "Primary family derived from the site's motif"
                            : `Toggle ${family.label} tag`
                        }
                        onClick={() => {
                          const current = selectedSite.tags ?? [];
                          const next = current.includes(family.id)
                            ? current.filter((t) => t !== family.id)
                            : [...current, family.id];
                          updateSite({ tags: next.length > 0 ? next : undefined });
                        }}
                      >
                        <span>
                          {family.singularLabel}
                          {isPrimary ? " (primary)" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="site-state">
                  Modern state / territory
                  <span className={styles.fieldMeta}>
                    Modern Indian state or UT (or neighbouring country) used by the Modern state filter.
                  </span>
                </label>
                <input
                  id="site-state"
                  type="text"
                  value={selectedSite.state ?? ""}
                  onChange={(e) => updateSite({ state: e.target.value || undefined })}
                  placeholder="e.g. Madhya Pradesh, Gujarat, Uttar Pradesh"
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  Period
                  <span className={styles.fieldMeta}>Explore sites filter &amp; badge</span>
                </span>
                <div className={styles.segmented} role="group" aria-label="Period">
                  <button
                    type="button"
                    className={styles.segmentedBtn}
                    aria-pressed={!isRegional}
                    onClick={() => {
                      const hasNote = Boolean(selectedSite.factCheck.commissionNote?.trim());
                      const clearNote =
                        hasNote &&
                        window.confirm(
                          "Also clear the existing regional attribution note for this site?",
                        );
                      updateFactCheck({
                        commissionLabel: undefined,
                        ...(clearNote ? { commissionNote: undefined } : {}),
                      });
                    }}
                  >
                    <span className={styles.swatch} style={{ background: "var(--geru)" }} />
                    Gupta-period
                  </button>
                  <button
                    type="button"
                    className={styles.segmentedBtn}
                    aria-pressed={isRegional}
                    onClick={() =>
                      updateFactCheck({
                        commissionLabel: selectedSite.factCheck.commissionLabel || "Regional",
                      })
                    }
                  >
                    <span className={styles.swatch} style={{ background: "var(--lapis-river)" }} />
                    Regional / later
                  </button>
                </div>
              </div>

              {isRegional ? (
                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor="commission-label">
                      Dynasty / period badge label
                    </label>
                    <input
                      id="commission-label"
                      type="text"
                      list="commission-presets"
                      value={selectedSite.factCheck.commissionLabel ?? ""}
                      onChange={(e) => updateFactCheck({ commissionLabel: e.target.value })}
                      className={styles.input}
                      placeholder="e.g. Vakataka, Aulikara, Later Gupta"
                    />
                    <datalist id="commission-presets">
                      {COMMISSION_PRESETS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor="commission-note-quick">
                      Attribution note (shown in disclaimer)
                    </label>
                    <input
                      id="commission-note-quick"
                      type="text"
                      value={selectedSite.factCheck.commissionNote ?? ""}
                      onChange={(e) => updateFactCheck({ commissionNote: e.target.value })}
                      className={styles.input}
                      placeholder="Short note explaining regional/later patronage"
                    />
                  </div>
                </div>
              ) : null}

              {(isCoLocated || hasGroupOverride) && selectedGroup ? (
                <div className={styles.complexBox}>
                  <div className={styles.sidebarRow}>
                    <p className={styles.complexHeading}>
                      Shared complex at this coordinate ({selectedGroup.entryIds.length}{" "}
                      {selectedGroup.entryIds.length === 1 ? "entry" : "entries"}:{" "}
                      {selectedGroup.entryIds.map((id) => `#${id}`).join(", ")})
                    </p>
                    {hasGroupOverride ? (
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => updateGroupOverride({ label: undefined })}
                      >
                        Reset to default
                      </button>
                    ) : null}
                  </div>
                  <div className={styles.grid2}>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="group-label">
                        Place name
                      </label>
                      <input
                        id="group-label"
                        type="text"
                        value={activeGroupOverride.label ?? selectedGroup.label}
                        onChange={(e) => updateGroupOverride({ label: e.target.value })}
                        title="Shared heading for the map label and co-located site card list"
                        className={styles.input}
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="site-tab-label">
                        Entry label (optional)
                      </label>
                      <input
                        id="site-tab-label"
                        type="text"
                        value={selectedSite.tabLabel ?? ""}
                        onChange={(e) => updateSite({ tabLabel: e.target.value })}
                        placeholder={selectedSite.name}
                        title="Optional full label for this entry in the site card’s co-located list (avoid ellipses)"
                        className={styles.input}
                      />
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* 2. Placement */}
            <div className={styles.card}>
              <h3 id="site-editor-location" tabIndex={-1} className={styles.cardTitle}>
                2. Map Placement &amp; Location
              </h3>
              <SitePlacementMap
                coordinates={selectedSite.coordinates}
                sitesGeoJson={mapDerived.sitesGeoJson}
                selectedMotif={resolveMotif(selectedSite)}
                onChangeCoordinates={(coords) => setCoordinates(coords)}
              />

              <div className={styles.grid3}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-lat">
                    Latitude (°N)
                  </label>
                  <input
                    id="site-lat"
                    type="text"
                    inputMode="decimal"
                    value={latText}
                    onChange={(e) => handleCoordTextChange("lat", e.target.value)}
                    placeholder="e.g. 23.47944"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-lng">
                    Longitude (°E)
                  </label>
                  <input
                    id="site-lng"
                    type="text"
                    inputMode="decimal"
                    value={lngText}
                    onChange={(e) => handleCoordTextChange("lng", e.target.value)}
                    placeholder="e.g. 77.73965"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="snap-complex">
                    Snap to existing site/complex
                  </label>
                  <select
                    id="snap-complex"
                    value=""
                    onChange={(e) => {
                      const found = existingComplexes.find((c) => c.id === e.target.value);
                      if (found) setCoordinates([...found.coordinates]);
                    }}
                    className={styles.select}
                  >
                    <option value="">Choose a location to co-locate…</option>
                    {existingComplexes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {coordInputError ? <p className={styles.alertError}>{coordInputError}</p> : null}

              <div className={styles.inlineRow}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="paste-coords">
                    Paste coordinates or Google Maps link
                  </label>
                  <input
                    id="paste-coords"
                    type="text"
                    value={pasteInput}
                    onChange={(e) => setPasteInput(e.target.value)}
                    placeholder="e.g. 23.47944, 77.73965 or https://www.google.com/maps/…"
                    className={styles.input}
                  />
                </div>
                <button type="button" className={styles.secondaryButton} onClick={handlePasteCoords}>
                  Apply coords
                </button>
                {selectedSite.coordinates ? (
                  <button
                    type="button"
                    className={styles.ghostButton}
                    onClick={() => setCoordinates(null)}
                  >
                    Mark unlocated
                  </button>
                ) : null}
              </div>
              {pasteError ? <p className={styles.alertError}>{pasteError}</p> : null}

              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={Boolean(selectedSite.approximateLocation)}
                  onChange={(e) =>
                    updateSite({ approximateLocation: e.target.checked ? true : undefined })
                  }
                />
                Approximate locality (shows soft golden halo on the map &amp; badge on site card)
              </label>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="site-location">
                  Location description (required)
                </label>
                <input
                  id="site-location"
                  type="text"
                  value={selectedSite.location}
                  onChange={(e) => updateSite({ location: e.target.value })}
                  placeholder="e.g. Main terrace south of Stupa 1, Sanchi, Raisen, Madhya Pradesh"
                  className={styles.input}
                />
              </div>

              <div className={styles.grid3}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-coord-display">
                    Coordinate display text
                  </label>
                  <input
                    id="site-coord-display"
                    type="text"
                    value={selectedSite.coordinateDisplay ?? ""}
                    onChange={(e) => updateSite({ coordinateDisplay: e.target.value || null })}
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-coord-note">
                    Coordinate provenance note
                  </label>
                  <input
                    id="site-coord-note"
                    type="text"
                    value={selectedSite.coordinateNote}
                    onChange={(e) => updateSite({ coordinateNote: e.target.value })}
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-coord-url">
                    Coordinate source URL (optional)
                  </label>
                  <input
                    id="site-coord-url"
                    type="url"
                    value={selectedSite.coordinateSourceUrl ?? ""}
                    onChange={(e) => updateSite({ coordinateSourceUrl: e.target.value })}
                    placeholder="https://…"
                    className={styles.input}
                  />
                </div>
              </div>
            </div>

            {/* 3. Historical Details & Motive */}
            <div className={styles.card}>
              <h3 id="site-editor-history" tabIndex={-1} className={styles.cardTitle}>
                3. Historical Details &amp; Motive
              </h3>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-dating">
                    Dating (required)
                  </label>
                  <input
                    id="site-dating"
                    type="text"
                    value={selectedSite.dating}
                    onChange={(e) => updateSite({ dating: e.target.value })}
                    placeholder="e.g. Early fifth century CE, architectural comparison"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="site-patron">
                    Patron or builder (required)
                  </label>
                  <input
                    id="site-patron"
                    type="text"
                    value={selectedSite.patron}
                    onChange={(e) => updateSite({ patron: e.target.value })}
                    placeholder="e.g. Unknown, or Chandragupta II"
                    className={styles.input}
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="site-motive">
                  Historical motive / purpose
                  <span className={styles.fieldMeta}>
                    Shown in the site card metadata when filled
                  </span>
                </label>
                <textarea
                  id="site-motive"
                  rows={2}
                  value={selectedSite.motive ?? ""}
                  onChange={(e) => updateSite({ motive: e.target.value })}
                  placeholder="Optional: why this monument or foundation was commissioned…"
                  className={styles.textarea}
                  style={{ minHeight: 68 }}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="site-description">
                  Architectural &amp; historical description (required)
                  <span className={styles.fieldMeta}>
                    {wordCount(selectedSite.description)} words
                  </span>
                </label>
                <textarea
                  id="site-description"
                  rows={6}
                  value={selectedSite.description}
                  onChange={(e) => updateSite({ description: e.target.value })}
                  className={styles.textarea}
                />
              </div>
            </div>

            {/* 4. Photographs & Documentation */}
            <div className={styles.card}>
              <h3 id="site-editor-photographs" tabIndex={-1} className={styles.cardTitle}>
                4. Photographs &amp; Documentation
              </h3>
              <p className={styles.subSectionTitle}>Lead setting / façade photograph</p>
              <div className={styles.photoPanel}>
                <div className={styles.photoBox}>
                  {resolvedPhotoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolvedPhotoPreview}
                      alt={selectedSite.image?.caption || selectedSite.name}
                      className={styles.photoThumb}
                    />
                  ) : (
                    <div className={styles.photoPlaceholder}>No photograph attached</div>
                  )}
                  {selectedSite.image ? (
                    <span className={styles.fieldMeta}>
                      {selectedSite.image.width} × {selectedSite.image.height}px ·{" "}
                      {selectedSite.image.src}
                    </span>
                  ) : null}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handlePhotoUpload(file, "main");
                    }}
                  />
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={uploadingCounts.main > 0}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingCounts.main > 0
                      ? "Uploading…"
                      : selectedSite.image
                        ? "Replace photo"
                        : "Upload photo"}
                  </button>
                  {selectedSite.image ? (
                    <button
                      type="button"
                      className={styles.ghostButton}
                      onClick={() => updateSite({ image: undefined })}
                    >
                      Remove photo
                    </button>
                  ) : null}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {mainUploadError ? <p className={styles.alertError}>{mainUploadError}</p> : null}

                  {selectedSite.image ? (
                    <>
                      {savedPrevAttribution &&
                      (!selectedSite.image.credit || !selectedSite.image.licence) ? (
                        <div className={styles.complexBox}>
                          <div className={styles.sidebarRow}>
                            <span style={{ fontSize: "0.84rem" }}>
                              Please confirm photographer credit and open licence for this newly
                              uploaded photograph.
                            </span>
                            <button
                              type="button"
                              className={styles.ghostButton}
                              onClick={() =>
                                updateSite({
                                  image: {
                                    ...selectedSite.image!,
                                    credit: savedPrevAttribution.credit,
                                    creditUrl: savedPrevAttribution.creditUrl,
                                    licence: savedPrevAttribution.licence,
                                    licenceUrl: savedPrevAttribution.licenceUrl,
                                    caption:
                                      selectedSite.image!.caption || savedPrevAttribution.caption,
                                    date: selectedSite.image!.date || savedPrevAttribution.date,
                                  },
                                })
                              }
                            >
                              Reuse previous credit &amp; licence
                            </button>
                          </div>
                        </div>
                      ) : null}

                      <div className={styles.grid2}>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="img-caption">
                            Caption
                          </label>
                          <input
                            id="img-caption"
                            type="text"
                            value={selectedSite.image.caption}
                            onChange={(e) =>
                              updateSite({
                                image: { ...selectedSite.image!, caption: e.target.value },
                              })
                            }
                            className={styles.input}
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="img-date">
                            Photograph date (optional)
                          </label>
                          <input
                            id="img-date"
                            type="text"
                            value={selectedSite.image.date ?? ""}
                            onChange={(e) =>
                              updateSite({
                                image: {
                                  ...selectedSite.image!,
                                  date: e.target.value || undefined,
                                },
                              })
                            }
                            placeholder="e.g. 2019, or 1904–05"
                            className={styles.input}
                          />
                        </div>
                      </div>
                      <div className={styles.grid2}>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="img-credit">
                            Photographer / credit (required)
                          </label>
                          <input
                            id="img-credit"
                            type="text"
                            value={selectedSite.image.credit}
                            onChange={(e) =>
                              updateSite({
                                image: { ...selectedSite.image!, credit: e.target.value },
                              })
                            }
                            placeholder="Enter photographer or archive name"
                            className={styles.input}
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="img-credit-url">
                            Credit URL (optional)
                          </label>
                          <input
                            id="img-credit-url"
                            type="url"
                            value={selectedSite.image.creditUrl ?? ""}
                            onChange={(e) =>
                              updateSite({
                                image: { ...selectedSite.image!, creditUrl: e.target.value },
                              })
                            }
                            placeholder="https://…"
                            className={styles.input}
                          />
                        </div>
                      </div>
                      <div className={styles.grid2}>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="img-licence">
                            Licence (required)
                          </label>
                          <input
                            id="img-licence"
                            type="text"
                            list="licence-presets"
                            value={selectedSite.image.licence}
                            onChange={(e) =>
                              updateSite({
                                image: { ...selectedSite.image!, licence: e.target.value },
                              })
                            }
                            placeholder="e.g. CC BY-SA 4.0, CC0, Public domain"
                            className={styles.input}
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="img-licence-url">
                            Licence URL (optional)
                          </label>
                          <input
                            id="img-licence-url"
                            type="url"
                            value={selectedSite.image.licenceUrl ?? ""}
                            onChange={(e) =>
                              updateSite({
                                image: { ...selectedSite.image!, licenceUrl: e.target.value },
                              })
                            }
                            placeholder="https://creativecommons.org/…"
                            className={styles.input}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={styles.grid2}>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="doc-label">
                            Illustration / documentation label
                          </label>
                          <input
                            id="doc-label"
                            type="text"
                            value={selectedSite.illustrationDoc?.label ?? ""}
                            onChange={(e) =>
                              updateSite({
                                illustrationDoc: e.target.value
                                  ? {
                                      label: e.target.value,
                                      url: selectedSite.illustrationDoc?.url,
                                    }
                                  : undefined,
                              })
                            }
                            className={styles.input}
                          />
                        </div>
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor="doc-url">
                            Documentation URL
                          </label>
                          <input
                            id="doc-url"
                            type="url"
                            value={selectedSite.illustrationDoc?.url ?? ""}
                            onChange={(e) =>
                              updateSite({
                                illustrationDoc: {
                                  label: selectedSite.illustrationDoc?.label ?? "",
                                  url: e.target.value,
                                },
                              })
                            }
                            placeholder="https://…"
                            className={styles.input}
                          />
                        </div>
                      </div>
                      <div className={styles.field}>
                        <label className={styles.fieldLabel} htmlFor="excluded-notice">
                          Excluded image notice (optional)
                        </label>
                        <input
                          id="excluded-notice"
                          type="text"
                          value={selectedSite.excludedImageNotice ?? ""}
                          onChange={(e) => updateSite({ excludedImageNotice: e.target.value })}
                          className={styles.input}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Optional zoomable detail photograph (sculpture / inscription) */}
              <div className={styles.subSectionDivider}>
                <p className={styles.subSectionTitle}>
                  Detail photograph — sculpture or inscription (optional)
                </p>
                <div className={styles.photoPanel}>
                  <div className={styles.photoBox}>
                    {resolvedDetailPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolvedDetailPreview}
                        alt={selectedSite.detailImage?.caption || `${selectedSite.name} detail`}
                        className={styles.photoThumb}
                      />
                    ) : (
                      <div className={styles.photoPlaceholder}>No detail photo</div>
                    )}
                    {selectedSite.detailImage ? (
                      <span className={styles.fieldMeta}>
                        {selectedSite.detailImage.width} × {selectedSite.detailImage.height}px ·{" "}
                        {selectedSite.detailImage.src}
                      </span>
                    ) : null}
                    <input
                      ref={detailFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handlePhotoUpload(file, "detail");
                      }}
                    />
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={uploadingCounts.detail > 0}
                      onClick={() => detailFileInputRef.current?.click()}
                    >
                      {uploadingCounts.detail > 0
                        ? "Uploading…"
                        : selectedSite.detailImage
                          ? "Replace detail photo"
                          : "Upload detail photo"}
                    </button>
                    {selectedSite.detailImage ? (
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() => updateSite({ detailImage: undefined })}
                      >
                        Remove detail photo
                      </button>
                    ) : null}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {detailUploadError ? (
                      <p className={styles.alertError}>{detailUploadError}</p>
                    ) : null}
                    {selectedSite.detailImage ? (
                      <>
                        {savedPrevDetailAttribution &&
                        (!selectedSite.detailImage.credit || !selectedSite.detailImage.licence) ? (
                          <div className={styles.complexBox}>
                            <div className={styles.sidebarRow}>
                              <span style={{ fontSize: "0.84rem" }}>
                                Confirm credit and open licence for this detail photograph.
                              </span>
                              <button
                                type="button"
                                className={styles.ghostButton}
                                onClick={() =>
                                  updateSite({
                                    detailImage: {
                                      ...selectedSite.detailImage!,
                                      credit: savedPrevDetailAttribution.credit,
                                      creditUrl: savedPrevDetailAttribution.creditUrl,
                                      licence: savedPrevDetailAttribution.licence,
                                      licenceUrl: savedPrevDetailAttribution.licenceUrl,
                                      caption:
                                        selectedSite.detailImage!.caption ||
                                        savedPrevDetailAttribution.caption,
                                      date:
                                        selectedSite.detailImage!.date ||
                                        savedPrevDetailAttribution.date,
                                    },
                                  })
                                }
                              >
                                Reuse previous credit &amp; licence
                              </button>
                            </div>
                          </div>
                        ) : null}

                        <div className={styles.grid2}>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="detail-img-caption">
                              Detail caption
                            </label>
                            <input
                              id="detail-img-caption"
                              type="text"
                              value={selectedSite.detailImage.caption}
                              onChange={(e) =>
                                updateSite({
                                  detailImage: {
                                    ...selectedSite.detailImage!,
                                    caption: e.target.value,
                                  },
                                })
                              }
                              placeholder="e.g. Detail of sanctum doorway lintel or Brahmi inscription"
                              className={styles.input}
                            />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="detail-img-date">
                              Photograph date (optional)
                            </label>
                            <input
                              id="detail-img-date"
                              type="text"
                              value={selectedSite.detailImage.date ?? ""}
                              onChange={(e) =>
                                updateSite({
                                  detailImage: {
                                    ...selectedSite.detailImage!,
                                    date: e.target.value || undefined,
                                  },
                                })
                              }
                              placeholder="e.g. 2021"
                              className={styles.input}
                            />
                          </div>
                        </div>

                        <div className={styles.grid2}>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="detail-img-credit">
                              Photographer / credit (required)
                            </label>
                            <input
                              id="detail-img-credit"
                              type="text"
                              value={selectedSite.detailImage.credit}
                              onChange={(e) =>
                                updateSite({
                                  detailImage: {
                                    ...selectedSite.detailImage!,
                                    credit: e.target.value,
                                  },
                                })
                              }
                              placeholder="Enter photographer or archive name"
                              className={styles.input}
                            />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="detail-img-credit-url">
                              Credit URL (optional)
                            </label>
                            <input
                              id="detail-img-credit-url"
                              type="url"
                              value={selectedSite.detailImage.creditUrl ?? ""}
                              onChange={(e) =>
                                updateSite({
                                  detailImage: {
                                    ...selectedSite.detailImage!,
                                    creditUrl: e.target.value,
                                  },
                                })
                              }
                              placeholder="https://…"
                              className={styles.input}
                            />
                          </div>
                        </div>

                        <div className={styles.grid2}>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="detail-img-licence">
                              Licence (required)
                            </label>
                            <input
                              id="detail-img-licence"
                              type="text"
                              list="licence-presets"
                              value={selectedSite.detailImage.licence}
                              onChange={(e) =>
                                updateSite({
                                  detailImage: {
                                    ...selectedSite.detailImage!,
                                    licence: e.target.value,
                                  },
                                })
                              }
                              placeholder="e.g. CC BY-SA 4.0, CC0, Public domain"
                              className={styles.input}
                            />
                          </div>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor="detail-img-licence-url">
                              Licence URL (optional)
                            </label>
                            <input
                              id="detail-img-licence-url"
                              type="url"
                              value={selectedSite.detailImage.licenceUrl ?? ""}
                              onChange={(e) =>
                                updateSite({
                                  detailImage: {
                                    ...selectedSite.detailImage!,
                                    licenceUrl: e.target.value,
                                  },
                                })
                              }
                              placeholder="https://creativecommons.org/…"
                              className={styles.input}
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className={styles.fieldMeta} style={{ margin: 0 }}>
                        Optional close-up view of a carved relief, architectural detail, or
                        inscription. Appears as a zoomable companion panel on the site card.
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <datalist id="licence-presets">
                {LICENCE_PRESETS.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </div>

            {/* 5. Inscription Text & Translation (Optional) */}
            <div className={styles.card}>
              <div className={styles.sidebarRow}>
                <h3
                  id="site-editor-inscription"
                  tabIndex={-1}
                  className={styles.cardTitle}
                  style={{ border: 0, padding: 0 }}
                >
                  5. Inscription Text &amp; Translation (Optional)
                </h3>
                {selectedSite.inscription ? (
                  <button
                    type="button"
                    className={styles.ghostButton}
                    onClick={() => updateSite({ inscription: undefined })}
                  >
                    Clear inscription
                  </button>
                ) : null}
              </div>
              <p className={styles.fieldMeta} style={{ margin: 0 }}>
                When filled, the original text and English translation appear paired together on the
                site card. Both original text and translation are required if an inscription is
                attached.
              </p>
              <div className={styles.grid3}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="insc-script">
                    Script &amp; language (optional)
                  </label>
                  <input
                    id="insc-script"
                    type="text"
                    value={selectedSite.inscription?.script ?? ""}
                    onChange={(e) => updateInscription({ script: e.target.value })}
                    placeholder="e.g. Gupta Brahmi · Sanskrit"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="insc-date">
                    Inscription date (optional)
                  </label>
                  <input
                    id="insc-date"
                    type="text"
                    value={selectedSite.inscription?.date ?? ""}
                    onChange={(e) => updateInscription({ date: e.target.value })}
                    placeholder="e.g. GE 82 (401 CE)"
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="insc-source">
                    Edition / translation source (optional)
                  </label>
                  <input
                    id="insc-source"
                    type="text"
                    value={selectedSite.inscription?.source ?? ""}
                    onChange={(e) => updateInscription({ source: e.target.value })}
                    placeholder="e.g. Fleet, CII III, no. 3"
                    className={styles.input}
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="insc-brahmi">
                  Brahmi script excerpt (optional)
                </label>
                <textarea
                  id="insc-brahmi"
                  rows={2}
                  value={selectedSite.inscription?.brahmiText ?? ""}
                  onChange={(e) => updateInscription({ brahmiText: e.target.value })}
                  placeholder="Optional Unicode Gupta Brahmi line (U+11000–U+1107F)…"
                  className={styles.textarea}
                  style={{ minHeight: 60 }}
                />
              </div>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="insc-original">
                    Original text (transliteration or script)
                  </label>
                  <textarea
                    id="insc-original"
                    rows={4}
                    value={selectedSite.inscription?.originalText ?? ""}
                    onChange={(e) => updateInscription({ originalText: e.target.value })}
                    placeholder="Enter original text or Sanskrit transliteration…"
                    className={styles.textarea}
                    style={{ minHeight: 96 }}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="insc-translation">
                    English translation
                  </label>
                  <textarea
                    id="insc-translation"
                    rows={4}
                    value={selectedSite.inscription?.translation ?? ""}
                    onChange={(e) => updateInscription({ translation: e.target.value })}
                    placeholder="Enter paired English translation…"
                    className={styles.textarea}
                    style={{ minHeight: 96 }}
                  />
                </div>
              </div>
            </div>

            {/* 6. Sources & Citations */}
            <div className={styles.card}>
              <div className={styles.sidebarRow}>
                <h3
                  id="site-editor-sources"
                  tabIndex={-1}
                  className={styles.cardTitle}
                  style={{ border: 0, padding: 0 }}
                >
                  6. Sources &amp; Citations ({selectedSite.sources.length})
                </h3>
                <div className={styles.inlineRow} style={{ gap: 6 }}>
                  <button
                    type="button"
                    className={styles.ghostButton}
                    onClick={() => setShowNewSource((v) => !v)}
                  >
                    + New bibliography entry
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => {
                      const defaultCode = catalogue.sources[0]?.code;
                      if (!defaultCode) return;
                      updateSite({
                        sources: [...selectedSite.sources, { code: defaultCode, detail: "" }],
                      });
                    }}
                  >
                    + Attach source
                  </button>
                </div>
              </div>

              {showNewSource ? (
                <div className={styles.complexBox}>
                  <p className={styles.complexHeading}>
                    Quick-create bibliography source &amp; attach
                  </p>
                  <div className={styles.grid2}>
                    <input
                      type="text"
                      value={newSrcCode}
                      onChange={(e) => setNewSrcCode(e.target.value.toUpperCase())}
                      placeholder="Short code (e.g. WILLIS)"
                      className={styles.input}
                    />
                    <input
                      type="url"
                      value={newSrcUrl}
                      onChange={(e) => setNewSrcUrl(e.target.value)}
                      placeholder="https://… (optional)"
                      className={styles.input}
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={newSrcCitation}
                    onChange={(e) => setNewSrcCitation(e.target.value)}
                    placeholder="Full citation text"
                    className={styles.textarea}
                    style={{ minHeight: 60 }}
                  />
                  {newSrcError ? <p className={styles.alertError}>{newSrcError}</p> : null}
                  <div className={styles.inlineRow} style={{ justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className={styles.ghostButton}
                      onClick={() => setShowNewSource(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={styles.primaryButton}
                      onClick={handleCreateInlineSource}
                    >
                      Create &amp; attach
                    </button>
                  </div>
                </div>
              ) : null}

              {selectedSite.sources.map((citation, idx) => (
                <div key={`${citation.code}-${idx}`} className={styles.citationRow}>
                  <select
                    aria-label={`Citation ${idx + 1} source code`}
                    value={citation.code}
                    onChange={(e) => {
                      const next = selectedSite.sources.map((c, i) =>
                        i === idx ? { ...c, code: e.target.value } : c,
                      );
                      updateSite({ sources: next });
                    }}
                    className={styles.select}
                  >
                    {catalogue.sources.map((ref) => (
                      <option key={ref.code} value={ref.code}>
                        {ref.code} — {ref.citation.slice(0, 48)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    aria-label={`Citation ${idx + 1} page or note`}
                    value={citation.detail}
                    onChange={(e) => {
                      const next = selectedSite.sources.map((c, i) =>
                        i === idx ? { ...c, detail: e.target.value } : c,
                      );
                      updateSite({ sources: next });
                    }}
                    placeholder="Page / plate / figure (e.g. pp. 8–10)"
                    className={styles.input}
                  />
                  <button
                    type="button"
                    className={styles.dangerButton}
                    onClick={() =>
                      updateSite({
                        sources: selectedSite.sources.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {/* 7. Fact-Check & Disclaimers */}
            <div className={styles.card}>
              <h3 id="site-editor-fact-check" tabIndex={-1} className={styles.cardTitle}>
                7. Fact-Check Verdict &amp; Source Disclaimers
              </h3>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-verdict">
                    Audit verdict
                  </label>
                  <select
                    id="fc-verdict"
                    value={selectedSite.factCheck.verdict}
                    onChange={(e) =>
                      updateFactCheck({ verdict: e.target.value as FactCheckVerdict })
                    }
                    className={styles.select}
                  >
                    {VERDICT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-dating">
                    Dating &amp; context note
                  </label>
                  <input
                    id="fc-dating"
                    type="text"
                    value={selectedSite.factCheck.datingContextNote ?? ""}
                    onChange={(e) => updateFactCheck({ datingContextNote: e.target.value })}
                    className={styles.input}
                  />
                </div>
              </div>

              {/* Always expose commissionNote whenever present or Regional so no hidden disclaimer can persist (M16). */}
              {!isRegional && selectedSite.factCheck.commissionNote ? (
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-commission-note">
                    Attribution / commission note (still active on this Gupta-marked site)
                  </label>
                  <input
                    id="fc-commission-note"
                    type="text"
                    value={selectedSite.factCheck.commissionNote}
                    onChange={(e) =>
                      updateFactCheck({ commissionNote: e.target.value || undefined })
                    }
                    className={styles.input}
                  />
                </div>
              ) : null}

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-cat-says">
                    Error correction — Catalogue states
                  </label>
                  <textarea
                    id="fc-cat-says"
                    rows={2}
                    value={selectedSite.factCheck.errorCorrection?.catalogueSays ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      const other = selectedSite.factCheck.errorCorrection?.correction ?? "";
                      updateFactCheck({
                        errorCorrection:
                          val || other ? { catalogueSays: val, correction: other } : undefined,
                      });
                    }}
                    className={styles.textarea}
                    style={{ minHeight: 64 }}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-correction">
                    Error correction — Fact-check correction
                  </label>
                  <textarea
                    id="fc-correction"
                    rows={2}
                    value={selectedSite.factCheck.errorCorrection?.correction ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      const other = selectedSite.factCheck.errorCorrection?.catalogueSays ?? "";
                      updateFactCheck({
                        errorCorrection:
                          val || other ? { catalogueSays: other, correction: val } : undefined,
                      });
                    }}
                    className={styles.textarea}
                    style={{ minHeight: 64 }}
                  />
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-extra">
                    Extra curatorial note
                  </label>
                  <textarea
                    id="fc-extra"
                    rows={2}
                    value={selectedSite.factCheck.extraNote ?? ""}
                    onChange={(e) => updateFactCheck({ extraNote: e.target.value })}
                    className={styles.textarea}
                    style={{ minHeight: 64 }}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="fc-open">
                    Open verification question
                  </label>
                  <textarea
                    id="fc-open"
                    rows={2}
                    value={selectedSite.factCheck.openQuestion ?? ""}
                    onChange={(e) => updateFactCheck({ openQuestion: e.target.value })}
                    className={styles.textarea}
                    style={{ minHeight: 64 }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </section>

      {showPreview && selectedSite ? (
        <SitePreviewModal
          catalogue={catalogue}
          entryId={selectedSite.id}
          previewImageOverrides={previewImageOverrides}
          onSelectEntry={onSelectSite}
          onClose={() => setShowPreview(false)}
        />
      ) : null}

      {confirmDelete && selectedSite ? (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={styles.modalCard}>
            <h3 className={styles.modalTitle}>
              Delete #{selectedSite.id} {selectedSite.name || "Untitled Site"}?
            </h3>
            <p style={{ margin: 0 }}>
              This removes the site from your draft. When you click{" "}
              <strong>Save &amp; Publish</strong>, its pin and card will be removed from the live
              atlas (and can always be restored later from Revisions).
            </p>
            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
              <button type="button" className={styles.primaryButton} onClick={handleDeleteSite}>
                Delete site from draft
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
