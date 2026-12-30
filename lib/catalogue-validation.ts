import {
  VALID_SITE_CATEGORY_SET,
  VALID_VERDICT_SET,
  type CatalogueDocument,
  type CatalogueEntry,
  type SectionInfo,
  type SiteCategory,
  type SiteImage,
  type SourceReference,
} from "./catalogue";
import { VALID_MOTIF_FAMILY_SET, type MotifFamily } from "./motif-families";
import { isBespokeMotifId, isReusableMotifId, LEGACY_MOTIF_MAP, type ReusableMotifId } from "./motifs";

const LEGACY_CATEGORY_MAP: Readonly<Record<string, SiteCategory>> = {
  stupa_monastery: "archaeological_site",
  pillar: "archaeological_site",
  urban_fort: "archaeological_site",
};

/**
 * Narrow read-boundary migration for persisted historical catalogue revisions that still store
 * retired 6-category IDs (`stupa_monastery`, `pillar`, `urban_fort`), retired sub-motifs
 * (`brick_temple`, `terraced_temple`, `shelter`, `terraced_stupa`, `rock_inscription`, `gateway`,
 * `foundations`, `fort`), or legacy complex-level `groupOverrides[coordKey].category` pin
 * overrides. Never used on raw incoming admin save payloads so newly authored documents strictly
 * conform to the current schema.
 */
export function migrateLegacyCatalogueDocument(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const doc = input as Record<string, unknown>;
  const mapCat = (val: unknown): unknown =>
    typeof val === "string" && Object.prototype.hasOwnProperty.call(LEGACY_CATEGORY_MAP, val)
      ? LEGACY_CATEGORY_MAP[val]
      : val;
  const mapMotif = (val: unknown): unknown =>
    typeof val === "string" && Object.prototype.hasOwnProperty.call(LEGACY_MOTIF_MAP, val)
      ? LEGACY_MOTIF_MAP[val]
      : val;

  let changed = false;
  let nextSites = doc.sites;
  if (Array.isArray(doc.sites)) {
    nextSites = doc.sites.map((site) => {
      if (!site || typeof site !== "object" || Array.isArray(site)) return site;
      const s = site as Record<string, unknown>;
      const mappedCat = mapCat(s.category);
      const mappedMotif = mapMotif(s.motif);
      if (mappedCat !== s.category || mappedMotif !== s.motif) {
        changed = true;
        return {
          ...s,
          ...(mappedCat !== s.category ? { category: mappedCat } : {}),
          ...(mappedMotif !== s.motif ? { motif: mappedMotif } : {}),
        };
      }
      return site;
    });
  }

  let nextOverrides = doc.groupOverrides;
  if (doc.groupOverrides && typeof doc.groupOverrides === "object" && !Array.isArray(doc.groupOverrides)) {
    const entries = Object.entries(doc.groupOverrides as Record<string, unknown>);
    let overridesChanged = false;
    const rebuilt: Record<string, unknown> = {};
    for (const [key, val] of entries) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const ov = val as Record<string, unknown>;
        if ("category" in ov) {
          overridesChanged = true;
          const rest = { ...ov };
          delete rest.category;
          const hasLabel = typeof rest.label === "string" && rest.label.trim().length > 0;
          if (hasLabel || Object.keys(rest).length > 0) {
            rebuilt[key] = rest;
          }
          continue;
        }
      }
      rebuilt[key] = val;
    }
    if (overridesChanged) {
      changed = true;
      nextOverrides = rebuilt;
    }
  }

  if (!changed) return input;
  return {
    ...doc,
    sites: nextSites,
    groupOverrides: nextOverrides,
  };
}

export type ValidationIssue = {
  path: string;
  message: string;
};

export const SAFE_SITE_IMAGE_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}\.(jpg|jpeg|png|webp)$/;
export const SAFE_SITE_IMAGE_SRC_RE = /^\/sites\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}\.(jpg|jpeg|png|webp)$/;
export const SITE_ID_RE = /^\d{3,6}$/;
export const SOURCE_CODE_RE = /^[A-Z][A-Z0-9_-]{0,15}$/;
export const COORD_KEY_RE = /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/;

const MAX_SHORT_TEXT = 300;
const MAX_LONG_TEXT = 8000;
const MAX_IMAGE_DIM = 8000;

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function extractSiteImageFilename(src: string): string | null {
  if (!SAFE_SITE_IMAGE_SRC_RE.test(src)) return null;
  const filename = src.slice("/sites/".length);
  return SAFE_SITE_IMAGE_FILENAME_RE.test(filename) ? filename : null;
}

function checkUrl(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  required = false,
): void {
  if (value === undefined || value === null || value === "") {
    if (required) issues.push({ path, message: "URL is required." });
    return;
  }
  if (typeof value !== "string" || value.length > 2048 || !isSafeHttpUrl(value)) {
    issues.push({ path, message: "Must be a valid http:// or https:// URL." });
  }
}

function checkNonEmptyString(
  value: unknown,
  path: string,
  label: string,
  maxLen: number,
  issues: ValidationIssue[],
): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    issues.push({ path, message: `${label} is required.` });
    return;
  }
  if (value.length > maxLen) {
    issues.push({ path, message: `${label} exceeds ${maxLen} characters.` });
  }
}

function checkOptionalString(
  value: unknown,
  path: string,
  label: string,
  maxLen: number,
  issues: ValidationIssue[],
): void {
  if (value === undefined) return;
  if (typeof value !== "string") {
    issues.push({ path, message: `${label} must be text.` });
    return;
  }
  if (value.length > maxLen) {
    issues.push({ path, message: `${label} exceeds ${maxLen} characters.` });
  }
}

function validateSection(
  section: SectionInfo,
  index: number,
  seenIds: Set<number>,
  issues: ValidationIssue[],
): void {
  const base = `sections[${index}]`;
  if (typeof section.id !== "number" || !Number.isInteger(section.id) || section.id < 1) {
    issues.push({ path: `${base}.id`, message: "Section ID must be a positive integer." });
  } else if (seenIds.has(section.id)) {
    issues.push({ path: `${base}.id`, message: `Duplicate section ID ${section.id}.` });
  } else {
    seenIds.add(section.id);
  }
  checkNonEmptyString(section.label, `${base}.label`, "Section label", MAX_SHORT_TEXT, issues);
  checkNonEmptyString(section.shortLabel, `${base}.shortLabel`, "Short label", 120, issues);
}

function validateSource(
  source: SourceReference,
  index: number,
  seenCodes: Set<string>,
  issues: ValidationIssue[],
): void {
  const base = `sources[${index}]`;
  if (typeof source.code !== "string" || !SOURCE_CODE_RE.test(source.code)) {
    issues.push({
      path: `${base}.code`,
      message: "Source code must start with A-Z and use 1–16 uppercase letters, digits, _ or -.",
    });
  } else if (seenCodes.has(source.code)) {
    issues.push({ path: `${base}.code`, message: `Duplicate source code "${source.code}".` });
  } else {
    seenCodes.add(source.code);
  }
  checkNonEmptyString(source.citation, `${base}.citation`, "Citation", 2000, issues);
  checkUrl(source.url, `${base}.url`, issues, false);
}

function validateSiteImage(
  img: SiteImage,
  basePath: string,
  issues: ValidationIssue[],
): void {
  if (!img || typeof img !== "object" || Array.isArray(img)) {
    issues.push({ path: basePath, message: "Image metadata must be an object." });
    return;
  }
  if (typeof img.src !== "string" || !SAFE_SITE_IMAGE_SRC_RE.test(img.src)) {
    issues.push({
      path: `${basePath}.src`,
      message: "Image path must be a safe /sites/<filename>.(jpg|jpeg|png|webp) path.",
    });
  }
  checkOptionalString(img.caption, `${basePath}.caption`, "Image caption", 500, issues);
  checkOptionalString(img.date, `${basePath}.date`, "Image date", 120, issues);
  checkNonEmptyString(img.credit, `${basePath}.credit`, "Image credit", 300, issues);
  checkUrl(img.creditUrl, `${basePath}.creditUrl`, issues, false);
  checkNonEmptyString(img.licence, `${basePath}.licence`, "Image licence", 200, issues);
  checkUrl(img.licenceUrl, `${basePath}.licenceUrl`, issues, false);
  if (
    typeof img.width !== "number" ||
    !Number.isInteger(img.width) ||
    img.width < 1 ||
    img.width > MAX_IMAGE_DIM
  ) {
    issues.push({ path: `${basePath}.width`, message: `Image width must be 1–${MAX_IMAGE_DIM}px.` });
  }
  if (
    typeof img.height !== "number" ||
    !Number.isInteger(img.height) ||
    img.height < 1 ||
    img.height > MAX_IMAGE_DIM
  ) {
    issues.push({ path: `${basePath}.height`, message: `Image height must be 1–${MAX_IMAGE_DIM}px.` });
  }
}

export function validateSiteEntry(
  site: CatalogueEntry,
  index: number,
  validSectionIds: ReadonlySet<number>,
  validSourceCodes: ReadonlySet<string>,
  seenSiteIds: Set<string>,
  issues: ValidationIssue[],
): void {
  const base = `sites[${index}]`;

  if (typeof site.id !== "string" || !SITE_ID_RE.test(site.id)) {
    issues.push({ path: `${base}.id`, message: "Site ID must be a 3–6 digit numeric string (e.g. 001, 130)." });
  } else if (seenSiteIds.has(site.id)) {
    issues.push({ path: `${base}.id`, message: `Duplicate site ID "${site.id}".` });
  } else {
    seenSiteIds.add(site.id);
  }

  if (typeof site.section !== "number" || !validSectionIds.has(site.section)) {
    issues.push({ path: `${base}.section`, message: `Unknown section ID "${site.section}".` });
  }

  if (typeof site.category !== "string" || !VALID_SITE_CATEGORY_SET.has(site.category)) {
    issues.push({ path: `${base}.category`, message: `Invalid site category "${site.category}".` });
  }

  if (site.motif !== undefined) {
    if (typeof site.motif !== "string") {
      issues.push({ path: `${base}.motif`, message: "Site motif must be a valid reusable motif ID." });
    } else if (isBespokeMotifId(site.motif)) {
      issues.push({
        path: `${base}.motif`,
        message: `Bespoke motif "${site.motif}" is assigned automatically by site ID and cannot be chosen manually.`,
      });
    } else if (!isReusableMotifId(site.motif)) {
      issues.push({ path: `${base}.motif`, message: `Invalid architectural motif "${site.motif}".` });
    }
  }

  checkNonEmptyString(site.name, `${base}.name`, "Site name", MAX_SHORT_TEXT, issues);
  checkNonEmptyString(site.location, `${base}.location`, "Location", 500, issues);
  checkOptionalString(site.state, `${base}.state`, "Modern state or territory", 120, issues);
  if (site.tags !== undefined) {
    if (!Array.isArray(site.tags)) {
      issues.push({ path: `${base}.tags`, message: "Site tags must be a list of motif families." });
    } else {
      site.tags.forEach((tag, tIdx) => {
        if (typeof tag !== "string" || !VALID_MOTIF_FAMILY_SET.has(tag)) {
          issues.push({
            path: `${base}.tags[${tIdx}]`,
            message: `Invalid site tag "${String(tag)}".`,
          });
        }
      });
    }
  }
  checkNonEmptyString(site.dating, `${base}.dating`, "Dating", 500, issues);
  checkNonEmptyString(site.patron, `${base}.patron`, "Patron or builder", 500, issues);
  checkOptionalString(site.motive, `${base}.motive`, "Historical motive", 1500, issues);
  checkNonEmptyString(site.description, `${base}.description`, "Description", MAX_LONG_TEXT, issues);
  checkOptionalString(site.tabLabel, `${base}.tabLabel`, "Complex tab label", 120, issues);

  if (site.coordinates !== null) {
    if (
      !Array.isArray(site.coordinates) ||
      site.coordinates.length !== 2 ||
      typeof site.coordinates[0] !== "number" ||
      typeof site.coordinates[1] !== "number" ||
      !Number.isFinite(site.coordinates[0]) ||
      !Number.isFinite(site.coordinates[1]) ||
      site.coordinates[0] < -180 ||
      site.coordinates[0] > 180 ||
      site.coordinates[1] < -90 ||
      site.coordinates[1] > 90
    ) {
      issues.push({
        path: `${base}.coordinates`,
        message: "Coordinates must be null or valid [longitude, latitude] numbers.",
      });
    }
  }

  if (site.coordinateDisplay !== null && typeof site.coordinateDisplay !== "string") {
    issues.push({ path: `${base}.coordinateDisplay`, message: "Coordinate display must be text or null." });
  } else if (typeof site.coordinateDisplay === "string" && site.coordinateDisplay.length > 120) {
    issues.push({ path: `${base}.coordinateDisplay`, message: "Coordinate display is too long." });
  }

  checkOptionalString(site.coordinateNote, `${base}.coordinateNote`, "Coordinate note", 600, issues);
  checkUrl(site.coordinateSourceUrl, `${base}.coordinateSourceUrl`, issues, false);

  if (!Array.isArray(site.sources)) {
    issues.push({ path: `${base}.sources`, message: "Sources must be a list." });
  } else {
    site.sources.forEach((citation, cIdx) => {
      if (!citation || typeof citation.code !== "string" || !validSourceCodes.has(citation.code)) {
        issues.push({
          path: `${base}.sources[${cIdx}].code`,
          message: `Unknown bibliography source code "${citation?.code ?? ""}".`,
        });
      }
      if (typeof citation?.detail !== "string" || citation.detail.length > 300) {
        issues.push({
          path: `${base}.sources[${cIdx}].detail`,
          message: "Citation detail must be text under 300 characters.",
        });
      }
    });
  }

  if (site.illustrationDoc !== undefined) {
    checkNonEmptyString(
      site.illustrationDoc.label,
      `${base}.illustrationDoc.label`,
      "Documentation label",
      500,
      issues,
    );
    checkUrl(site.illustrationDoc.url, `${base}.illustrationDoc.url`, issues, false);
  }

  checkOptionalString(site.excludedImageNotice, `${base}.excludedImageNotice`, "Excluded image notice", 1000, issues);

  if (site.image !== undefined) {
    validateSiteImage(site.image, `${base}.image`, issues);
  }

  if (site.detailImage !== undefined) {
    validateSiteImage(site.detailImage, `${base}.detailImage`, issues);
  }
  if (site.extraImages !== undefined) {
    if (!Array.isArray(site.extraImages) || site.extraImages.length > 6) {
      issues.push({ path: `${base}.extraImages`, message: "Extra photographs must be a list of at most six." });
    } else {
      site.extraImages.forEach((image, index) =>
        validateSiteImage(image, `${base}.extraImages[${index}]`, issues),
      );
    }
  }

  if (site.inscription !== undefined) {
    const insc = site.inscription;
    if (!insc || typeof insc !== "object" || Array.isArray(insc)) {
      issues.push({ path: `${base}.inscription`, message: "Inscription must be an object." });
    } else {
      checkOptionalString(insc.script, `${base}.inscription.script`, "Inscription script", 160, issues);
      checkOptionalString(insc.date, `${base}.inscription.date`, "Inscription date", 160, issues);
      checkOptionalString(
        insc.brahmiText,
        `${base}.inscription.brahmiText`,
        "Brahmi script excerpt",
        1000,
        issues,
      );
      if (typeof insc.brahmiText === "string" && insc.brahmiText.trim().length > 0) {
        const invalidChar = Array.from(insc.brahmiText).find((ch) => {
          const cp = ch.codePointAt(0) ?? 0;
          const isBrahmi = cp >= 0x11000 && cp <= 0x1107f;
          const isAllowedSep = /\s/.test(ch) || ch === "·" || ch === "…" || ch === "-" || ch === "–";
          return !isBrahmi && !isAllowedSep;
        });
        if (invalidChar) {
          issues.push({
            path: `${base}.inscription.brahmiText`,
            message: "Brahmi script excerpt must use Unicode Brahmi characters (U+11000–U+1107F).",
          });
        }
      }
      checkNonEmptyString(
        insc.originalText,
        `${base}.inscription.originalText`,
        "Original inscription text",
        4000,
        issues,
      );
      checkNonEmptyString(
        insc.translation,
        `${base}.inscription.translation`,
        "Inscription translation",
        4000,
        issues,
      );
      checkOptionalString(insc.source, `${base}.inscription.source`, "Inscription source", 400, issues);
    }
  }

  if (!site.factCheck || typeof site.factCheck !== "object") {
    issues.push({ path: `${base}.factCheck`, message: "Fact-check object is required." });
  } else {
    const fc = site.factCheck;
    if (typeof fc.verdict !== "string" || !VALID_VERDICT_SET.has(fc.verdict)) {
      issues.push({ path: `${base}.factCheck.verdict`, message: `Invalid fact-check verdict "${fc.verdict}".` });
    }
    checkOptionalString(fc.commissionLabel, `${base}.factCheck.commissionLabel`, "Commission label", 120, issues);
    checkOptionalString(fc.commissionNote, `${base}.factCheck.commissionNote`, "Commission note", 1500, issues);
    checkOptionalString(fc.datingContextNote, `${base}.factCheck.datingContextNote`, "Dating note", 1500, issues);
    checkOptionalString(fc.extraNote, `${base}.factCheck.extraNote`, "Extra note", 1500, issues);
    checkOptionalString(fc.openQuestion, `${base}.factCheck.openQuestion`, "Open question", 1500, issues);
    if (fc.errorCorrection !== undefined) {
      checkNonEmptyString(
        fc.errorCorrection.catalogueSays,
        `${base}.factCheck.errorCorrection.catalogueSays`,
        "Catalogue states",
        1500,
        issues,
      );
      checkNonEmptyString(
        fc.errorCorrection.correction,
        `${base}.factCheck.errorCorrection.correction`,
        "Fact-check correction",
        1500,
        issues,
      );
    }
  }
}

export function validateCatalogueDocument(input: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!input || typeof input !== "object") {
    return [{ path: "", message: "Catalogue document must be a JSON object." }];
  }
  const doc = input as CatalogueDocument;

  if (doc.version !== 1) {
    issues.push({ path: "version", message: "Catalogue version must be 1." });
  }
  if (
    doc.nextSiteNumber !== undefined &&
    (typeof doc.nextSiteNumber !== "number" ||
      !Number.isInteger(doc.nextSiteNumber) ||
      doc.nextSiteNumber < 1)
  ) {
    issues.push({ path: "nextSiteNumber", message: "nextSiteNumber must be a positive integer." });
  }
  if (!Array.isArray(doc.sections) || doc.sections.length === 0) {
    issues.push({ path: "sections", message: "At least one section is required." });
  }
  if (!Array.isArray(doc.sources)) {
    issues.push({ path: "sources", message: "Sources must be an array." });
  }
  if (!Array.isArray(doc.sites) || doc.sites.length === 0) {
    issues.push({ path: "sites", message: "At least one site is required." });
  }
  if (issues.length > 0) return issues;

  const seenSectionIds = new Set<number>();
  doc.sections.forEach((section, idx) => validateSection(section, idx, seenSectionIds, issues));

  const seenSourceCodes = new Set<string>();
  doc.sources.forEach((source, idx) => validateSource(source, idx, seenSourceCodes, issues));

  const seenSiteIds = new Set<string>();
  doc.sites.forEach((site, idx) =>
    validateSiteEntry(site, idx, seenSectionIds, seenSourceCodes, seenSiteIds, issues),
  );

  if (doc.groupOverrides !== undefined) {
    if (typeof doc.groupOverrides !== "object" || doc.groupOverrides === null || Array.isArray(doc.groupOverrides)) {
      issues.push({ path: "groupOverrides", message: "groupOverrides must be an object." });
    } else {
      for (const [key, override] of Object.entries(doc.groupOverrides)) {
        if (!COORD_KEY_RE.test(key)) {
          issues.push({ path: `groupOverrides.${key}`, message: `Invalid coordinate key "${key}".` });
        }
        if (!override || typeof override !== "object") {
          issues.push({ path: `groupOverrides.${key}`, message: "Group override must be an object." });
          continue;
        }
        checkOptionalString(override.label, `groupOverrides.${key}.label`, "Group label", MAX_SHORT_TEXT, issues);
        if ((override as Record<string, unknown>).category !== undefined) {
          issues.push({
            path: `groupOverrides.${key}.category`,
            message: "Shared complex pin overrides are no longer supported; set motif per site instead.",
          });
        }
      }
    }
  }

  return issues;
}

/** Normalizes optional blank strings to undefined so serialized JSON stays clean. */
export function normalizeCatalogueDocument(doc: CatalogueDocument): CatalogueDocument {
  const cleanOpt = (s?: string): string | undefined => {
    if (s === undefined) return undefined;
    const t = s.trim();
    return t.length > 0 ? t : undefined;
  };

  const sites: CatalogueEntry[] = doc.sites.map((site) => {
    const fc = site.factCheck ?? { verdict: "ok" as const };
    const normalizedFc: CatalogueEntry["factCheck"] = {
      verdict: fc.verdict,
      ...(cleanOpt(fc.commissionLabel) ? { commissionLabel: cleanOpt(fc.commissionLabel) } : {}),
      ...(cleanOpt(fc.commissionNote) ? { commissionNote: cleanOpt(fc.commissionNote) } : {}),
      ...(fc.errorCorrection &&
      ((fc.errorCorrection.catalogueSays ?? "").trim() || (fc.errorCorrection.correction ?? "").trim())
        ? {
            errorCorrection: {
              catalogueSays: (fc.errorCorrection.catalogueSays ?? "").trim(),
              correction: (fc.errorCorrection.correction ?? "").trim(),
            },
          }
        : {}),
      ...(cleanOpt(fc.datingContextNote) ? { datingContextNote: cleanOpt(fc.datingContextNote) } : {}),
      ...(cleanOpt(fc.extraNote) ? { extraNote: cleanOpt(fc.extraNote) } : {}),
      ...(cleanOpt(fc.openQuestion) ? { openQuestion: cleanOpt(fc.openQuestion) } : {}),
    };

    const normalizeImage = (img?: SiteImage): SiteImage | undefined =>
      img
        ? {
            src: (img.src ?? "").trim(),
            caption: (img.caption ?? "").trim(),
            ...(cleanOpt(img.date) ? { date: cleanOpt(img.date) } : {}),
            credit: (img.credit ?? "").trim(),
            ...(cleanOpt(img.creditUrl) ? { creditUrl: cleanOpt(img.creditUrl) } : {}),
            licence: (img.licence ?? "").trim(),
            ...(cleanOpt(img.licenceUrl) ? { licenceUrl: cleanOpt(img.licenceUrl) } : {}),
            width: img.width,
            height: img.height,
          }
        : undefined;

    const normalizedImage = normalizeImage(site.image);
    const normalizedDetailImage = normalizeImage(site.detailImage);
    const normalizedExtraImages = (Array.isArray(site.extraImages) ? site.extraImages : [])
      .map((image) => normalizeImage(image))
      .filter((image): image is NonNullable<typeof image> => Boolean(image));

    const normalizedInscription =
      site.inscription &&
      (cleanOpt(site.inscription.brahmiText) ||
        cleanOpt(site.inscription.originalText) ||
        cleanOpt(site.inscription.translation) ||
        cleanOpt(site.inscription.script) ||
        cleanOpt(site.inscription.date) ||
        cleanOpt(site.inscription.source))
        ? {
            ...(cleanOpt(site.inscription.script) ? { script: cleanOpt(site.inscription.script) } : {}),
            ...(cleanOpt(site.inscription.date) ? { date: cleanOpt(site.inscription.date) } : {}),
            ...(cleanOpt(site.inscription.brahmiText)
              ? { brahmiText: cleanOpt(site.inscription.brahmiText) }
              : {}),
            originalText: (site.inscription.originalText ?? "").trim(),
            translation: (site.inscription.translation ?? "").trim(),
            ...(cleanOpt(site.inscription.source) ? { source: cleanOpt(site.inscription.source) } : {}),
          }
        : undefined;

    const normalizedDoc =
      site.illustrationDoc && (site.illustrationDoc.label ?? "").trim()
        ? {
            label: site.illustrationDoc.label.trim(),
            ...(cleanOpt(site.illustrationDoc.url) ? { url: cleanOpt(site.illustrationDoc.url) } : {}),
          }
        : undefined;

    const normalizedMotif = cleanOpt(site.motif);
    const normalizedState = cleanOpt(site.state);
    const normalizedTags = Array.isArray(site.tags)
      ? Array.from(
          new Set(
            site.tags.filter(
              (tag): tag is MotifFamily =>
                typeof tag === "string" && VALID_MOTIF_FAMILY_SET.has(tag),
            ),
          ),
        )
      : [];

    return {
      id: (site.id ?? "").trim(),
      section: site.section,
      name: (site.name ?? "").trim(),
      location: (site.location ?? "").trim(),
      ...(normalizedState ? { state: normalizedState } : {}),
      category: site.category,
      ...(normalizedMotif ? { motif: normalizedMotif as ReusableMotifId } : {}),
      ...(normalizedTags.length > 0 ? { tags: normalizedTags } : {}),
      coordinates: site.coordinates,
      coordinateDisplay: site.coordinateDisplay ? site.coordinateDisplay.trim() : null,
      ...(site.approximateLocation ? { approximateLocation: true } : {}),
      coordinateNote: (site.coordinateNote ?? "").trim(),
      ...(cleanOpt(site.coordinateSourceUrl) ? { coordinateSourceUrl: cleanOpt(site.coordinateSourceUrl) } : {}),
      dating: (site.dating ?? "").trim(),
      patron: (site.patron ?? "").trim(),
      ...(cleanOpt(site.motive) ? { motive: cleanOpt(site.motive) } : {}),
      description: (site.description ?? "").trim(),
      sources: (site.sources ?? []).map((c) => ({
        code: (c.code ?? "").trim(),
        detail: (c.detail ?? "").trim(),
      })),
      ...(normalizedDoc ? { illustrationDoc: normalizedDoc } : {}),
      ...(normalizedImage ? { image: normalizedImage } : {}),
      ...(normalizedDetailImage ? { detailImage: normalizedDetailImage } : {}),
      ...(normalizedExtraImages.length > 0 ? { extraImages: normalizedExtraImages } : {}),
      ...(normalizedInscription ? { inscription: normalizedInscription } : {}),
      ...(cleanOpt(site.excludedImageNotice) ? { excludedImageNotice: cleanOpt(site.excludedImageNotice) } : {}),
      ...(cleanOpt(site.tabLabel) ? { tabLabel: cleanOpt(site.tabLabel) } : {}),
      factCheck: normalizedFc,
    };
  });

  const sections = doc.sections.map((s) => ({
    id: s.id,
    label: (s.label ?? "").trim(),
    shortLabel: (s.shortLabel ?? "").trim(),
  }));

  const sources = doc.sources.map((s) => ({
    code: (s.code ?? "").trim(),
    citation: (s.citation ?? "").trim(),
    ...(cleanOpt(s.url) ? { url: cleanOpt(s.url) } : {}),
  }));

  const groupOverrides: CatalogueDocument["groupOverrides"] = {};
  for (const [key, override] of Object.entries(doc.groupOverrides ?? {})) {
    const label = cleanOpt(override?.label);
    if (label) {
      groupOverrides[key] = { label };
    }
  }

  return {
    version: 1,
    ...(typeof doc.nextSiteNumber === "number" ? { nextSiteNumber: doc.nextSiteNumber } : {}),
    sections,
    sources,
    sites,
    groupOverrides,
  };
}
