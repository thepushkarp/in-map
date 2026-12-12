/**
 * Extracts all 129 catalogue entries, 132 bibliography sources, hyperlinks,
 * and 112 freely-licensed monument photographs from:
 *   - docs/Gupta_Architecture_Master_Catalogue.docx.pdf
 *   - docs/Gupta Sites Guide.html
 *
 * Writes:
 *   - public/sites/<id>.jpg (112 freely-licensed JPEGs; entry 101 CC BY-NC-ND omitted)
 *   - data/sources.ts
 *   - data/sites.ts
 *
 * Requires poppler (`pdftotext`, `pdfimages`) and `qpdf` on PATH.
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const PDF_PATH = join(ROOT, "docs/Gupta_Architecture_Master_Catalogue.docx.pdf");
const HTML_PATH = join(ROOT, "docs/Gupta Sites Guide.html");
const PUBLIC_SITES_DIR = join(ROOT, "public/sites");
const TMP_IMG_DIR = join(ROOT, ".cache/pdf-images");

// Entry 101 (Paithan) uses a CC BY-NC-ND 4.0 photograph; omit it from bundled assets.
const EXCLUDED_IMAGE_IDS = new Set(["101"]);

/**
 * Researched approximate-locality coordinates for the two catalogue entries whose exact temple
 * coordinates are unresolved in the PDF. Marked `approximateLocation: true` on the map and
 * explained in each entry's disclaimer.
 */
const APPROXIMATE_COORDS: Record<
  string,
  { coordinates: [number, number]; coordinateDisplay: string; note: string }
> = {
  "113": {
    coordinates: [74.88, 24.6],
    coordinateDisplay: "24.60, 74.88",
    note: "Approximate locality (historical Mandasor / Jawad–Khor tract, MP); exact temple coordinates unresolved in catalogue",
  },
  "116": {
    coordinates: [80.779, 24.42],
    coordinateDisplay: "24.420, 80.779",
    note: "Approximate locality (Bihta / Khoh valley mouth near Unchehara, former Nagod State, Satna, MP); exact temple coordinates unresolved in catalogue",
  },
};

const SECTIONS = [
  { id: 1, label: "The twenty monuments in India’s UNESCO proposal", shortLabel: "UNESCO proposal" },
  { id: 2, label: "Malwa, Bundelkhand and the central Indian hills", shortLabel: "Central India" },
  { id: 3, label: "Rajasthan and the northern plains", shortLabel: "Northern plains" },
  { id: 4, label: "Magadha, Bengal and the eastern frontier", shortLabel: "Eastern India" },
  { id: 5, label: "Western India, the Himalayan foothills and the Deccan", shortLabel: "West, Himalaya & Deccan" },
  { id: 6, label: "Architectural continuity after the imperial period", shortLabel: "Post-imperial continuity" },
  { id: 7, label: "Buildings known chiefly through inscriptions", shortLabel: "Inscriptional records" },
] as const;

const GROUP_LABELS: Record<string, string> = {
  "23.53639,77.77222": "Udayagiri",
  "23.47944,77.73965": "Sanchi",
  "24.09385,78.1727": "Eran",
  "20.55333,75.70028": "Ajanta",
  "24.39923,80.4474": "Nachna",
  "28.3725,79.13444": "Ahichhatra",
  "26.014,85.109": "Kolhua",
  "21.39,79.27": "Mansar",
  "23.92544,78.21186": "Badoh–Pathari & Chhapara",
};

type Verdict = "ok" | "minor" | "questionable" | "error";

type PageLink = { y: number; x: number; uri: string };

type RawEntry = {
  id: string;
  page: number;
  slotOnPage: number;
  section: number;
  name: string;
  location: string;
  coordinates: [number, number] | null; // [lng, lat]
  coordinateDisplay: string | null; // "lat, lng" verbatim
  approximateLocation?: boolean;
  coordinateNote: string;
  coordinateSourceUrl?: string;
  dating: string;
  patron: string;
  description: string;
  sources: { code: string; detail: string }[];
  illustrationDoc?: { label: string; url?: string };
  image?: {
    src: string;
    caption: string;
    credit: string;
    creditUrl?: string;
    licence: string;
    licenceUrl?: string;
    width: number;
    height: number;
  };
  excludedImageNotice?: string;
};

type DisclaimerInfo = {
  verdict: Verdict;
  commissionLabel?: string;
  commissionNote?: string;
  errorCorrection?: { catalogueSays: string; correction: string };
  datingContextNote?: string;
  extraNote?: string;
  openQuestion?: string;
};

function runCmd(cmd: string[], allowedExitCodes = [0]): Uint8Array {
  const proc = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
  if (!allowedExitCodes.includes(proc.exitCode)) {
    throw new Error(`Command failed (${proc.exitCode}): ${cmd.join(" ")}\n${proc.stderr.toString()}`);
  }
  return proc.stdout;
}

/**
 * Parses a PDF literal string after `/URI (` while respecting backslash escapes (`\(`, `\)`, `\\`,
 * octal escapes, line continuations) and balanced nested parentheses (ISO 32000-1 §7.3.4.2).
 */
function extractPdfUri(body: string): string | null {
  const match = /\/URI\s*\(/.exec(body);
  if (!match) return null;

  let i = match.index + match[0].length;
  let depth = 1;
  let out = "";

  while (i < body.length) {
    const ch = body[i];
    if (ch === "\\") {
      i++;
      if (i >= body.length) break;
      const esc = body[i];
      if (esc === "\r") {
        if (body[i + 1] === "\n") i++;
      } else if (esc === "\n") {
        // Escaped line break: omit both backslash and newline.
      } else if (esc >= "0" && esc <= "7") {
        let oct = esc;
        if (i + 1 < body.length && body[i + 1] >= "0" && body[i + 1] <= "7") {
          oct += body[++i];
          if (i + 1 < body.length && body[i + 1] >= "0" && body[i + 1] <= "7") {
            oct += body[++i];
          }
        }
        out += String.fromCharCode(parseInt(oct, 8));
      } else {
        const map: Record<string, string> = {
          n: "\n",
          r: "\r",
          t: "\t",
          b: "\b",
          f: "\f",
          "(": "(",
          ")": ")",
          "\\": "\\",
        };
        out += map[esc] ?? esc;
      }
      i++;
      continue;
    }

    if (ch === "(") {
      depth++;
      out += ch;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) return out;
      out += ch;
    } else {
      out += ch;
    }
    i++;
  }

  return null;
}

function extractLinksByPage(): Map<number, PageLink[]> {
  const rawBytes = runCmd(["qpdf", "--qdf", "--object-streams=disable", PDF_PATH, "-"], [0, 3]);
  const raw = Buffer.from(rawBytes).toString("latin1");

  const objs = new Map<number, string>();
  const objRegex = /(\d+) 0 obj\n([\s\S]*?)\nendobj/g;
  let match: RegExpExecArray | null;
  while ((match = objRegex.exec(raw)) !== null) {
    objs.set(Number(match[1]), match[2]);
  }

  let catalogBody = "";
  for (const body of objs.values()) {
    if (body.includes("/Type /Catalog")) {
      catalogBody = body;
      break;
    }
  }
  const pagesRootMatch = catalogBody.match(/\/Pages (\d+) 0 R/);
  if (!pagesRootMatch) throw new Error("Could not find PDF /Pages root");

  const pageIds: number[] = [];
  const walk = (id: number) => {
    const body = objs.get(id) ?? "";
    if (body.includes("/Type /Pages")) {
      const kidsMatch = body.match(/\/Kids \[([\s\S]*?)\]/);
      if (kidsMatch) {
        for (const kid of kidsMatch[1].matchAll(/(\d+) 0 R/g)) {
          walk(Number(kid[1]));
        }
      }
    } else {
      pageIds.push(id);
    }
  };
  walk(Number(pagesRootMatch[1]));

  const linksByPage = new Map<number, PageLink[]>();
  pageIds.forEach((pid, idx) => {
    const pageNum = idx + 1;
    const body = objs.get(pid) ?? "";
    const annotsMatch = body.match(/\/Annots \[([\s\S]*?)\]/);
    if (!annotsMatch) {
      linksByPage.set(pageNum, []);
      return;
    }
    const links: PageLink[] = [];
    for (const am of annotsMatch[1].matchAll(/(\d+) 0 R/g)) {
      const ab = objs.get(Number(am[1])) ?? "";
      const uri = extractPdfUri(ab);
      if (!uri) continue;
      const rectMatch = ab.match(/\/Rect \[([^\]]+)\]/);
      const rect = rectMatch ? rectMatch[1].trim().split(/\s+/).map(Number) : [0, 0, 0, 0];
      links.push({ y: rect[1], x: rect[0], uri });
    }
    links.sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
    linksByPage.set(pageNum, links);
  });

  return linksByPage;
}

function extractImagesMeta(): { page: number; num: number; width: number; height: number }[] {
  const out = Buffer.from(runCmd(["pdfimages", "-list", PDF_PATH])).toString("utf8");
  const rows: { page: number; num: number; width: number; height: number }[] = [];
  for (const line of out.split("\n").slice(2)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 6) continue;
    rows.push({
      page: Number(parts[0]),
      num: Number(parts[1]),
      width: Number(parts[3]),
      height: Number(parts[4]),
    });
  }
  return rows;
}

function cleanText(s: string): string {
  return s
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseBibliography(linksByPage: Map<number, PageLink[]>): { code: string; citation: string; url?: string }[] {
  const txt = Buffer.from(runCmd(["pdftotext", "-f", "75", "-l", "83", PDF_PATH, "-"])).toString("utf8");
  const pages = txt.split("\f").slice(0, 9);

  const items: { code: string; citation: string; url?: string }[] = [];

  pages.forEach((pageText, i) => {
    const pageNum = 75 + i;
    const rawLines = pageText.split("\n").map((l) => l.trim());
    const contentLines: string[] = [];
    for (const line of rawLines) {
      if (!line) continue;
      if (line === "ARCHITECTURE OF THE GUPTA AGE") continue;
      if (line.startsWith("Sources and editions")) continue;
      if (line.startsWith("Codes in the catalogue lead here.")) continue;
      if (line === "have separate codes.") continue;
      if (line === "Research catalogue" || line === "/" || /^\d+$/.test(line)) continue;
      contentLines.push(line);
    }

    const pageEntries: { code: string; citation: string }[] = [];
    for (const line of contentLines) {
      const m = line.match(/^([A-Z][A-Z0-9]{0,7})\s+(.+)$/);
      const prevCode = pageEntries.length > 0 ? pageEntries[pageEntries.length - 1].code : "";
      const isNewCode =
        m !== null &&
        !/^(II|III|IV|V|VI|IX|X|XI|XII|XIII|XX|XXI|XXII|XXVI)[.,:;]?$/.test(m[1]) &&
        m[1] !== "AIIS" &&
        m[1] !== prevCode &&
        (prevCode === "" || m[1] > prevCode);
      if (isNewCode && m) {
        pageEntries.push({ code: m[1], citation: m[2] });
      } else if (pageEntries.length > 0) {
        pageEntries[pageEntries.length - 1].citation += " " + line;
      }
    }

    // Deduplicate consecutive identical URIs on the page (wrapped hyperlinks)
    const rawLinks = linksByPage.get(pageNum) ?? [];
    const dedupUris: string[] = [];
    for (const l of rawLinks) {
      if (dedupUris.length === 0 || dedupUris[dedupUris.length - 1] !== l.uri) {
        dedupUris.push(l.uri);
      }
    }

    if (dedupUris.length !== pageEntries.length) {
      console.warn(
        `[bib page ${pageNum}] entries=${pageEntries.length} vs unique-uris=${dedupUris.length}`,
      );
    }

    pageEntries.forEach((entry, idx) => {
      items.push({
        code: entry.code,
        citation: cleanText(entry.citation),
        url: dedupUris[idx],
      });
    });
  });

  return items;
}

type BboxLine = {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  text: string;
};

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function extractBboxPages(firstPage: number, lastPage: number): BboxLine[][] {
  const xml = Buffer.from(
    runCmd(["pdftotext", "-bbox-layout", "-f", String(firstPage), "-l", String(lastPage), PDF_PATH, "-"]),
  ).toString("utf8");

  const pages: BboxLine[][] = [];
  const pageRegex = /<page\b[^>]*>([\s\S]*?)<\/page>/g;
  let pm: RegExpExecArray | null;
  while ((pm = pageRegex.exec(xml)) !== null) {
    const lines: BboxLine[] = [];
    const lineRegex =
      /<line xMin="([^"]+)" yMin="([^"]+)" xMax="([^"]+)" yMax="([^"]+)">([\s\S]*?)<\/line>/g;
    let lm: RegExpExecArray | null;
    while ((lm = lineRegex.exec(pm[1])) !== null) {
      const words: string[] = [];
      const wordRegex = /<word\b[^>]*>([\s\S]*?)<\/word>/g;
      let wm: RegExpExecArray | null;
      while ((wm = wordRegex.exec(lm[5])) !== null) {
        words.push(decodeXmlEntities(wm[1]));
      }
      const text = cleanText(words.join(" "));
      if (!text) continue;
      lines.push({
        xMin: Number(lm[1]),
        yMin: Number(lm[2]),
        xMax: Number(lm[3]),
        yMax: Number(lm[4]),
        text,
      });
    }
    pages.push(lines);
  }
  return pages;
}

function parseAllEntries(
  linksByPage: Map<number, PageLink[]>,
  imageMeta: { page: number; num: number; width: number; height: number }[],
): { entries: RawEntry[]; imageAssignments: { entryId: string; pdfImageNum: number }[] } {
  const bboxPages = extractBboxPages(6, 71);
  if (bboxPages.length !== 66) {
    throw new Error(`Expected 66 entry pages, got ${bboxPages.length}`);
  }

  const entries: RawEntry[] = [];
  const imageAssignments: { entryId: string; pdfImageNum: number }[] = [];

  let expectedNum = 1;
  let currentSection = 1;

  for (let p = 0; p < bboxPages.length; p++) {
    const pageNum = 6 + p;
    // Drop running header (y < 35) and running footer (y > 800)
    const lines = bboxPages[p].filter((l) => l.yMin >= 35 && l.yMin <= 795);

    // Detect section header near top of page (y < 60)
    const secLine = lines.find((l) => l.yMin < 60 && l.xMin > 60 && SECTIONS.some((s) => s.label === l.text));
    if (secLine) {
      currentSection = SECTIONS.find((s) => s.label === secLine.text)!.id;
    }

    // Remove section header lines (y < 62)
    const bodyLines = lines.filter((l) => l.yMin >= 62);

    // Locate entry ID badges on this page (sequential expectedNum, xMin around 51, narrow badge)
    const badges: { num: number; yMin: number; line: BboxLine }[] = [];
    // Sort by yMin so we always find top entry before bottom entry
    const sortedByY = [...bodyLines].sort((a, b) => a.yMin - b.yMin || a.xMin - b.xMin);
    for (const l of sortedByY) {
      const expectedStr = String(expectedNum).padStart(3, "0");
      if (l.text === expectedStr && l.xMin >= 45 && l.xMin <= 58 && l.xMax <= 72) {
        badges.push({ num: expectedNum, yMin: l.yMin, line: l });
        expectedNum++;
      }
    }

    if (badges.length < 1 || badges.length > 2) {
      throw new Error(`Page ${pageNum}: expected 1 or 2 entries, found ${badges.length}`);
    }

    const pageLinks = linksByPage.get(pageNum) ?? [];
    const pageImgs = imageMeta.filter((im) => im.page === pageNum);
    let pageImgCursor = 0;

    // Split page vertically into 1 or 2 entry bands.
    // Note: title line 1 sits ~7pt ABOVE the entry badge yMin (e.g. title y=363.3, badge y=370.0),
    // so each entry band starts at `badge.yMin - 14`.
    const bands = badges.map((b, idx) => ({
      num: b.num,
      id: String(b.num).padStart(3, "0"),
      badge: b.line,
      yStart: idx === 0 ? 60 : b.yMin - 14,
      yEnd: idx + 1 < badges.length ? badges[idx + 1].yMin - 14 : 800,
    }));

    for (let s = 0; s < bands.length; s++) {
      const band = bands[s];
      const id = band.id;
      const bandLines = sortedByY.filter(
        (l) => l !== band.badge && l.yMin >= band.yStart && l.yMin < band.yEnd,
      );

      // Links in this band (PDF y = 842 - bbox y)
      const bandLinks = pageLinks.filter((lk) => {
        const bboxY = 842 - lk.y;
        return bboxY >= band.yStart - 5 && bboxY < band.yEnd + 5;
      });

      // Find coordinate line
      const coordIdx = bandLines.findIndex(
        (l) => /^-?\d+\.\d+,\s*-?\d+\.\d+\s*↗/.test(l.text) || l.text.startsWith("Coordinates unresolved"),
      );
      if (coordIdx === -1) {
        throw new Error(`Entry ${id} (page ${pageNum}): missing coordinate line`);
      }

      // Header lines before coordIdx: title (starts at xMin ~73, optional wrap at xMin ~51) + location (immediately before coordIdx).
      // Verify if location wrapped (location line always sits ~14pt above coordLine).
      const coordLine = bandLines[coordIdx];
      const preCoord = bandLines.slice(0, coordIdx);
      // Title lines have larger font (line height > 17pt) or sit at xMin > 68; location lines have smaller height (~11-13pt) at xMin ~51.
      const titleLines: BboxLine[] = [];
      const locLines: BboxLine[] = [];
      for (const l of preCoord) {
        const height = l.yMax - l.yMin;
        if (locLines.length === 0 && (l.xMin > 65 || height > 16)) {
          titleLines.push(l);
        } else {
          locLines.push(l);
        }
      }
      if (titleLines.length === 0 || locLines.length === 0) {
        throw new Error(
          `Entry ${id} (page ${pageNum}): could not split title/location from:\n${preCoord.map((l) => `${l.yMin}:${l.xMin}:${l.yMax - l.yMin}:${l.text}`).join("\n")}`,
        );
      }

      const name = cleanText(titleLines.map((l) => l.text).join(" "));
      const location = cleanText(locLines.map((l) => l.text).join(" "));

      let coordinates: [number, number] | null = null;
      let coordinateDisplay: string | null = null;
      let approximateLocation = false;
      let coordinateNote = "";
      const coordMatch = coordLine.text.match(/^(-?\d+\.\d+),\s*(-?\d+\.\d+)\s*↗\s*(.*)$/);
      if (coordMatch) {
        const lat = Number(coordMatch[1]);
        const lng = Number(coordMatch[2]);
        coordinates = [lng, lat];
        coordinateDisplay = `${coordMatch[1]}, ${coordMatch[2]}`;
        coordinateNote = cleanText(coordMatch[3].replace(/·\s*coordinate source$/i, ""));
      } else if (APPROXIMATE_COORDS[id]) {
        coordinates = APPROXIMATE_COORDS[id].coordinates;
        coordinateDisplay = APPROXIMATE_COORDS[id].coordinateDisplay;
        approximateLocation = true;
        coordinateNote = APPROXIMATE_COORDS[id].note;
      } else {
        coordinateNote = cleanText(coordLine.text);
      }

      // Lines after coordIdx: Dating, Patron, then either two-column (photo) or full-width (no photo)
      const afterCoord = bandLines.slice(coordIdx + 1);
      const datingIdx = afterCoord.findIndex((l) => l.text.startsWith("Dating "));
      const patronIdx = afterCoord.findIndex((l) => l.text.startsWith("Patron or builder "));
      if (datingIdx === -1 || patronIdx === -1) {
        throw new Error(`Entry ${id} (page ${pageNum}): missing Dating or Patron`);
      }

      // Detect whether this entry has a right-column body (xMin >= 250) -> photo entry!
      const hasRightCol = afterCoord.some((l, idx) => idx > patronIdx && l.xMin >= 250);

      // Find end of Patron (patron starts at patronIdx and may wrap onto 1 more full-width line before body/photo).
      // In photo entries, right-column body starts right after Patron (so any xMin < 200 line with yMin < firstRightCol.yMin is Patron continuation).
      // In non-photo entries, Patron continuation has smaller vertical gap (< 15pt) from patronIdx line and smaller font height (~10-12pt) than body prose (~13-14pt).
      let patronEndIdx = patronIdx + 1;
      if (hasRightCol) {
        const firstRightY = afterCoord.find((l, idx) => idx > patronIdx && l.xMin >= 250)!.yMin;
        while (
          patronEndIdx < afterCoord.length &&
          afterCoord[patronEndIdx].xMin < 200 &&
          afterCoord[patronEndIdx].yMin < firstRightY - 2
        ) {
          patronEndIdx++;
        }
      } else {
        while (
          patronEndIdx < afterCoord.length &&
          afterCoord[patronEndIdx].yMin - afterCoord[patronEndIdx - 1].yMin < 14.5 &&
          !afterCoord[patronEndIdx].text.startsWith("Illustration and documentation ") &&
          !afterCoord[patronEndIdx].text.startsWith("Sources ")
        ) {
          patronEndIdx++;
        }
      }

      const dating = cleanText(
        afterCoord
          .slice(datingIdx, patronIdx)
          .map((l) => l.text)
          .join(" ")
          .replace(/^Dating\s+/, ""),
      );
      const patron = cleanText(
        afterCoord
          .slice(patronIdx, patronEndIdx)
          .map((l) => l.text)
          .join(" ")
          .replace(/^Patron or builder\s+/, ""),
      );

      const contentLines = afterCoord.slice(patronEndIdx);

      // Extract coordinate source URL (near coordLine y)
      const osmLink = bandLinks.find((l) => l.uri.includes("openstreetmap.org"));
      const coordSrcLink = osmLink
        ? bandLinks.find(
            (l) => l !== osmLink && Math.abs(l.y - osmLink.y) < 12 && !l.uri.includes("openstreetmap.org"),
          )
        : undefined;

      let description = "";
      let sourcesText = "";
      let illustrationDoc: { label: string; url?: string } | undefined;
      let image: RawEntry["image"];
      let excludedImageNotice: string | undefined;

      if (hasRightCol) {
        // Two-column layout: right column = description + Sources; left column = caption + credit/licence
        const rightLines = contentLines.filter((l) => l.xMin >= 250).sort((a, b) => a.yMin - b.yMin);
        const leftLines = contentLines.filter((l) => l.xMin < 250).sort((a, b) => a.yMin - b.yMin);

        const sIdx = rightLines.findIndex((l) => l.text.startsWith("Sources "));
        if (sIdx === -1) {
          throw new Error(`Entry ${id} (page ${pageNum}): missing Sources in right column`);
        }
        description = cleanText(rightLines.slice(0, sIdx).map((l) => l.text).join(" "));
        sourcesText = cleanText(
          rightLines
            .slice(sIdx)
            .map((l) => l.text)
            .join(" ")
            .replace(/^Sources\s+/, ""),
        );

        // Left column: caption + credit/licence
        const licenceRegex =
          /\b(CC BY(?:-[A-Z]+)*\s*[\d.]+|CC0|Public domain(?:\s+in India \(government work\))?|GODL-India)\b/;
        let creditStart = -1;
        for (let i = leftLines.length - 1; i >= 0; i--) {
          const joined = leftLines.slice(i).map((l) => l.text).join(" ");
          if (joined.includes(" · ") && licenceRegex.test(joined)) {
            creditStart = i;
            break;
          }
        }
        if (creditStart === -1) {
          throw new Error(
            `Entry ${id} (page ${pageNum}): missing credit/licence in left column:\n${leftLines.map((l) => l.text).join("\n")}`,
          );
        }

        const caption = cleanText(leftLines.slice(0, creditStart).map((l) => l.text).join(" "));
        const creditFull = cleanText(leftLines.slice(creditStart).map((l) => l.text).join(" "));
        const sepIdx = creditFull.lastIndexOf(" · ");
        const credit = creditFull.slice(0, sepIdx).trim();
        const licence = creditFull.slice(sepIdx + 3).trim();

        const imgObj = pageImgs[pageImgCursor++];
        if (!imgObj) {
          throw new Error(`Entry ${id} (page ${pageNum}): expected PDF image at cursor ${pageImgCursor - 1}`);
        }

        // Photo credit & licence links sit in the left column (x < 250) below coordLine
        const leftLinks = bandLinks.filter((l) => l.x < 250 && (!osmLink || l.y < osmLink.y - 20));
        const licenceLink = leftLinks.find(
          (l) =>
            l.uri.includes("creativecommons.org") ||
            l.uri.includes("data.gov.in") ||
            l.uri.includes("publicdomain"),
        );
        const creditLink = leftLinks.find((l) => l !== licenceLink);

        if (EXCLUDED_IMAGE_IDS.has(id)) {
          excludedImageNotice = `Catalogue photograph (${credit}, ${licence}) is omitted here because of its non-commercial/no-derivatives licence.`;
        } else {
          imageAssignments.push({ entryId: id, pdfImageNum: imgObj.num });
          image = {
            src: `/sites/${id}.jpg`,
            caption,
            credit,
            ...(creditLink ? { creditUrl: creditLink.uri } : {}),
            licence,
            ...(licenceLink ? { licenceUrl: licenceLink.uri } : {}),
            width: imgObj.width,
            height: imgObj.height,
          };
        }
      } else {
        // Full-width layout (no photo): description + Illustration and documentation + Sources
        const fullLines = [...contentLines].sort((a, b) => a.yMin - b.yMin);
        const illustIdx = fullLines.findIndex((l) => l.text.startsWith("Illustration and documentation "));
        const sIdx = fullLines.findIndex((l) => l.text.startsWith("Sources "));
        if (sIdx === -1) {
          throw new Error(`Entry ${id} (page ${pageNum}): missing Sources in full-width entry`);
        }

        const descEnd = illustIdx !== -1 ? illustIdx : sIdx;
        description = cleanText(fullLines.slice(0, descEnd).map((l) => l.text).join(" "));
        sourcesText = cleanText(
          fullLines
            .slice(sIdx)
            .map((l) => l.text)
            .join(" ")
            .replace(/^Sources\s+/, ""),
        );

        if (illustIdx !== -1) {
          const label = cleanText(
            fullLines
              .slice(illustIdx, sIdx)
              .map((l) => l.text)
              .join(" ")
              .replace(/^Illustration and documentation\s+/, ""),
          );
          const docLink = bandLinks.find(
            (l) => l !== osmLink && l !== coordSrcLink && !l.uri.includes("openstreetmap.org"),
          );
          illustrationDoc = { label, ...(docLink ? { url: docLink.uri } : {}) };
        }
      }

      const sources = sourcesText.split(/\s*·\s*/).map((chunk) => {
        const m = chunk.match(/^([A-Z][A-Z0-9]{0,7})(?:\s+(.*))?$/);
        if (!m) {
          throw new Error(`Entry ${id}: could not parse source chunk "${chunk}" from "${sourcesText}"`);
        }
        return { code: m[1], detail: cleanText(m[2] ?? "") };
      });

      entries.push({
        id,
        page: pageNum,
        slotOnPage: s,
        section: currentSection,
        name,
        location,
        coordinates,
        coordinateDisplay,
        ...(approximateLocation ? { approximateLocation: true } : {}),
        coordinateNote,
        ...(coordSrcLink ? { coordinateSourceUrl: coordSrcLink.uri } : {}),
        dating,
        patron,
        description,
        sources,
        ...(illustrationDoc ? { illustrationDoc } : {}),
        ...(image ? { image } : {}),
        ...(excludedImageNotice ? { excludedImageNotice } : {}),
      });
    }

    if (pageImgCursor !== pageImgs.length) {
      throw new Error(`Page ${pageNum}: consumed ${pageImgCursor} images, PDF has ${pageImgs.length}`);
    }
  }

  if (entries.length !== 129) {
    throw new Error(`Expected 129 entries, parsed ${entries.length}`);
  }

  return { entries, imageAssignments };
}

function parseHtmlFactCheck(): Map<string, DisclaimerInfo> {
  const html = readFileSync(HTML_PATH, "utf8");

  // 1. Parse PTS array for verdicts
  const ptsMatch = html.match(/const PTS=(\[[\s\S]*?\]);/);
  if (!ptsMatch) throw new Error("Could not find PTS array in Gupta Sites Guide.html");
  const pts = JSON.parse(ptsMatch[1]) as [string, string, number | null, number | null, "O" | "M" | "Q" | "E"][];

  const verdictMap: Record<"O" | "M" | "Q" | "E", Verdict> = {
    O: "ok",
    M: "minor",
    Q: "questionable",
    E: "error",
  };

  const infoById = new Map<string, DisclaimerInfo>();
  for (const [id, , , , code] of pts) {
    infoById.set(id, { verdict: verdictMap[code] });
  }

  // 2. Parse ERR array (14 entries)
  const errMatch = html.match(/const ERR=(\[[\s\S]*?\]);/);
  if (!errMatch) throw new Error("Could not find ERR array in Gupta Sites Guide.html");
  const errs = JSON.parse(errMatch[1]) as [string, string, string][];
  for (const [entryLabel, catalogueSays, correction] of errs) {
    const id = entryLabel.slice(0, 3);
    const info = infoById.get(id);
    if (!info) throw new Error(`ERR references unknown entry ${id}`);
    info.errorCorrection = { catalogueSays, correction };
  }

  // 3. Dating & context (minor) table
  const datingNotes: Record<string, string> = {
    "086":
      "The reliquary casket's year 127 has two main era readings (about 204 CE or about 375 CE), and its historical context is Western Kshatrapa rather than imperial Gupta.",
    "097":
      "Regional scholarship places Tala around 525–550 CE or the late 6th century under the Sharabhapuriya dynasty.",
    "085":
      "Excavated by HNB Garhwal University. Art historians differ on the date: Nachiket Chanchani places it in the 7th century, whereas a review of his book favours the 6th.",
  };
  for (const [id, note] of Object.entries(datingNotes)) {
    const info = infoById.get(id)!;
    info.datingContextNote = note;
  }

  // 4. Entries to label as not Gupta commissions (from HTML guide table)
  const commissions: { label: string; note: string; ids: string[] }[] = [
    {
      label: "Pre-Gupta core",
      note: "Not a Gupta commission: pre-Gupta core or reused earlier shaft.",
      ids: ["012", "032"],
    },
    {
      label: "Later Gupta",
      note: "Later Gupta / post-imperial Magadha work (after the imperial Gupta period).",
      ids: ["015", "017", "018", "019"],
    },
    {
      label: "Vakataka",
      note: "Vakataka-period work (allied regional dynasty in the Deccan, not a direct Gupta commission).",
      ids: ["089", "090", "091", "092", "093", "094", "095", "096", "102"],
    },
    {
      label: "Aulikara",
      note: "Aulikara / Manavayani regional work in Malwa, not a direct imperial Gupta commission.",
      ids: ["038", "119", "120", "121", "122", "123", "124"],
    },
    {
      label: "Huna period",
      note: "Dated to the reign of the Huna ruler Mihirakula, after the retreat of Gupta authority in Malwa.",
      ids: ["128"],
    },
    {
      label: "Licchavi",
      note: "Licchavi royal commission in the Kathmandu Valley (Nepal), contemporary with the Guptas.",
      ids: ["081"],
    },
    {
      label: "Western Kshatrapa",
      note: "Western Kshatrapa cultural context rather than a Gupta commission.",
      ids: ["086"],
    },
    {
      label: "Dakshina Kosala",
      note: "Regional Dakshina Kosala work (Sharabhapuriya, Panduvamshi, or Nala dynasty), not a Gupta commission.",
      ids: ["097", "098", "099", "104"],
    },
    {
      label: "Shailodbhava",
      note: "Shailodbhava-period Odishan temple tradition, post-imperial continuity.",
      ids: ["117", "118"],
    },
    {
      label: "Gauda",
      note: "Gauda-period monastic site in Bengal (6th–7th century), not an imperial Gupta commission.",
      ids: ["115"],
    },
    {
      label: "Kalachuri",
      note: "Early Kalachuri patronage is a major proposal; not a Gupta imperial commission.",
      ids: ["103"],
    },
    {
      label: "Pala-period fabric",
      note: "Excavations indicate Pala-period standing fabric rather than Gupta construction.",
      ids: ["073", "074"],
    },
    {
      label: "Possibly Pala-period",
      note: "No confirmed Gupta phase; standing fabric extends to Devapala (9th century).",
      ids: ["070"],
    },
    {
      label: "Pratihara-era reuse",
      note: "Standing fabric reflects Pratihara-era rebuilding or later reuse of early members.",
      ids: ["106", "112", "114"],
    },
    {
      label: "Post-550 / later phase",
      note: "Dated to post-550 CE or extensively altered in later periods.",
      ids: ["043", "047", "058"],
    },
  ];
  for (const group of commissions) {
    for (const id of group.ids) {
      const info = infoById.get(id)!;
      info.commissionLabel = group.label;
      info.commissionNote = group.note;
    }
  }

  // 5. Additional specific pattern notes from the HTML guide
  const extraNotes: Record<string, string> = {
    "040":
      "The 1953 ASI notification lacks a confirmed field match and may duplicate nearby Nachna; treat as unconfirmed pending field identification.",
    "059":
      "Catalogue image credit says “Wikimedia Commons contributor”; the Commons uploader is Bpilgrim.",
    "069":
      "Catalogue image credit says “Wikimedia Commons contributor”; the Commons uploader is Bpilgrim.",
    "087":
      "The catalogue's Gujarat Tourism reference link (KHM) is no longer live.",
    "088":
      "In the catalogue bibliography, source code GUJ links to the same PDF as KD.",
    "103":
      "Comparison note: the Paithan excavators list Elephanta among their comparative sites rather than comparing Elephanta directly with Nachna.",
    "113":
      "Mapped to an approximate regional point in the historical Mandasor (Jawad–Khor) tract; exact coordinates of the two temples reported by Krishna Deva remain unresolved.",
    "116":
      "Mapped to an approximate locality at Bihta / the Khoh valley mouth near Unchehara (former Nagod State, Satna); exact coordinates of Banerji's excavated temple remain unresolved.",
  };
  for (const [id, note] of Object.entries(extraNotes)) {
    infoById.get(id)!.extraNote = note;
  }

  // 6. Open verification items from HTML guide OPEN array
  const openQuestions: Record<string, string> = {
    "018": "A second reported coordinate 1.1 km WNW of the mapped point needs field verification.",
    "026": "Whether Pillar 34's capital survives needs checking against Marshall's Guide to Sanchi.",
    "059": "The cited 1908–09 ASI report plinth comparison with Bhitargaon was not confirmed in the source audit.",
    "070": "Whether any Gupta phase exists at Bakraur remains unverified (IAR 1973–74 could not be accessed during the audit).",
    "075": "Mapped at Hili railway station per the catalogue; the mound itself lies roughly 3 km northeast (approx. 25.298, 89.030).",
    "092": "No separate published coordinate distinguishes Hidimba Tekdi (MNS III) from the lower Mansar complex (MNS II).",
    "114": "Mapped at Pawai town per the catalogue; OSM places Baraho about 12 km away and the source field map needs checking.",
  };
  for (const [id, q] of Object.entries(openQuestions)) {
    infoById.get(id)!.openQuestion = q;
  }

  return infoById;
}

function extractJpegs(imageAssignments: { entryId: string; pdfImageNum: number }[]): void {
  rmSync(TMP_IMG_DIR, { recursive: true, force: true });
  mkdirSync(TMP_IMG_DIR, { recursive: true });
  rmSync(PUBLIC_SITES_DIR, { recursive: true, force: true });
  mkdirSync(PUBLIC_SITES_DIR, { recursive: true });

  runCmd(["pdfimages", "-j", PDF_PATH, join(TMP_IMG_DIR, "img")]);

  for (const { entryId, pdfImageNum } of imageAssignments) {
    const srcName = `img-${String(pdfImageNum).padStart(3, "0")}.jpg`;
    const srcPath = join(TMP_IMG_DIR, srcName);
    const destPath = join(PUBLIC_SITES_DIR, `${entryId}.jpg`);
    const bytes = readFileSync(srcPath);
    writeFileSync(destPath, bytes);
  }

  rmSync(TMP_IMG_DIR, { recursive: true, force: true });
}

function shortTabLabel(entry: RawEntry, groupLabel: string): string {
  // Strip repeated site prefix for cleaner tabs inside co-located complexes
  let s = entry.name;
  for (const prefix of [
    "Udayagiri ",
    "Sanchi ",
    "Eran ",
    "Ajanta ",
    "Nachna ",
    "Ahichhatra ",
    "Kolhua ",
    "Mansar ",
    "Badoh–Pathari ",
  ]) {
    if (s.startsWith(prefix)) {
      s = s.slice(prefix.length);
      break;
    }
  }
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if (s.length > 34) {
    s = s.slice(0, 32).replace(/\s+\S*$/, "") + "…";
  }
  return s || groupLabel;
}

function main() {
  console.error(
    "scripts/extract-catalogue.ts is retired as a direct writer.\n" +
      "Curated sites, sources, motifs, and uploaded photos now live in data/catalogue.json and public/sites/,\n" +
      "and data/sites.ts / data/sources.ts are thin adapters over data/catalogue.json.\n" +
      "Use /admin (Curator Studio) for edits instead of overwriting the canonical catalogue from the legacy PDF.",
  );
  process.exit(1);
}

// Legacy extraction body retained for historical provenance reference only.
export function _legacyExtractFromPdf(): void {
  console.log("Extracting hyperlinks via qpdf...");
  const linksByPage = extractLinksByPage();

  console.log("Extracting image inventory via pdfimages...");
  const imageMeta = extractImagesMeta();

  console.log("Parsing bibliography (pages 75–83)...");
  const bibliography = parseBibliography(linksByPage);
  console.log(`Parsed ${bibliography.length} bibliography sources.`);

  console.log("Parsing 129 catalogue entries (pages 6–71)...");
  const { entries, imageAssignments } = parseAllEntries(linksByPage, imageMeta);
  console.log(`Parsed ${entries.length} entries, ${imageAssignments.length} freely-licensed images.`);

  console.log("Parsing fact-check verdicts & corrections from Gupta Sites Guide.html...");
  const factCheckById = parseHtmlFactCheck();

  // Verify every entry's source codes resolve in bibliography
  const bibCodes = new Set(bibliography.map((b) => b.code));
  const missingCodes = new Set<string>();
  for (const entry of entries) {
    for (const s of entry.sources) {
      if (!bibCodes.has(s.code)) missingCodes.add(`${entry.id}:${s.code}`);
    }
  }
  if (missingCodes.size > 0) {
    throw new Error(`Unresolved source codes: ${[...missingCodes].join(", ")}`);
  }

  console.log(`Extracting ${imageAssignments.length} JPEGs to public/sites/...`);
  extractJpegs(imageAssignments);

  // Merge entries + factCheck
  const merged = entries.map((entry) => {
    const fc = factCheckById.get(entry.id);
    if (!fc) throw new Error(`Missing fact-check entry for ${entry.id}`);
    return {
      id: entry.id,
      section: entry.section,
      name: entry.name,
      location: entry.location,
      coordinates: entry.coordinates,
      coordinateDisplay: entry.coordinateDisplay,
      ...(entry.approximateLocation ? { approximateLocation: true } : {}),
      coordinateNote: entry.coordinateNote,
      ...(entry.coordinateSourceUrl ? { coordinateSourceUrl: entry.coordinateSourceUrl } : {}),
      dating: entry.dating,
      patron: entry.patron,
      description: entry.description,
      sources: entry.sources,
      ...(entry.illustrationDoc ? { illustrationDoc: entry.illustrationDoc } : {}),
      ...(entry.image ? { image: entry.image } : {}),
      ...(entry.excludedImageNotice ? { excludedImageNotice: entry.excludedImageNotice } : {}),
      factCheck: fc,
    };
  });

  // Group located entries by exact verbatim coordinate
  const byCoord = new Map<string, typeof merged>();
  for (const item of merged) {
    if (!item.coordinates) continue;
    const key = `${item.coordinates[1]},${item.coordinates[0]}`;
    const list = byCoord.get(key) ?? [];
    list.push(item);
    byCoord.set(key, list);
  }

  const groups = [...byCoord.entries()].map(([key, items]) => {
    const primary = items[0];
    const label = GROUP_LABELS[key] ?? primary.name;
    return {
      id: `group-${primary.id}`,
      label,
      coordinates: primary.coordinates!,
      entryIds: items.map((i) => i.id),
      isNonGupta: items.every((i) => Boolean(i.factCheck.commissionLabel)),
      isApproximate: items.every((i) => Boolean(i.approximateLocation)),
      hasError: items.some((i) => i.factCheck.verdict === "error"),
      isUnesco: items.some((i) => i.section === 1),
    };
  });

  // Add short tab labels for multi-entry groups
  const tabLabels: Record<string, string> = {};
  for (const g of groups) {
    if (g.entryIds.length > 1) {
      for (const eid of g.entryIds) {
        const entry = entries.find((e) => e.id === eid)!;
        tabLabels[eid] = shortTabLabel(entry, g.label);
      }
    }
  }

  // Write data/sources.ts
  const sourcesTs = `// Generated by scripts/extract-catalogue.ts from docs/Gupta_Architecture_Master_Catalogue.docx.pdf.
// Do not edit by hand; re-run \`bun run build:sites\` to regenerate.

export type SourceReference = {
  code: string;
  citation: string;
  url?: string;
};

export const SOURCES: readonly SourceReference[] = ${JSON.stringify(bibliography, null, 2)};

export const SOURCES_BY_CODE: ReadonlyMap<string, SourceReference> = new Map(
  SOURCES.map((source) => [source.code, source]),
);
`;
  writeFileSync(join(ROOT, "data/sources.ts"), sourcesTs, "utf8");

  // Write data/sites.ts
  const sitesTs = `// Generated by scripts/extract-catalogue.ts from:
//   - docs/Gupta_Architecture_Master_Catalogue.docx.pdf (verbatim catalogue entries)
//   - docs/Gupta Sites Guide.html (fact-check verdicts, error corrections, and notes)
// Do not edit by hand; re-run \`bun run build:sites\` to regenerate.

export type SectionInfo = {
  id: number;
  label: string;
  shortLabel: string;
};

export const SECTIONS: readonly SectionInfo[] = ${JSON.stringify(SECTIONS, null, 2)};

export const SECTIONS_BY_ID: ReadonlyMap<number, SectionInfo> = new Map(
  SECTIONS.map((section) => [section.id, section]),
);

export type FactCheckVerdict = "ok" | "minor" | "questionable" | "error";

export type FactCheckInfo = {
  verdict: FactCheckVerdict;
  commissionLabel?: string;
  commissionNote?: string;
  errorCorrection?: {
    catalogueSays: string;
    correction: string;
  };
  datingContextNote?: string;
  extraNote?: string;
  openQuestion?: string;
};

export type SiteImage = {
  src: string;
  caption: string;
  credit: string;
  creditUrl?: string;
  licence: string;
  licenceUrl?: string;
  width: number;
  height: number;
};

export type CatalogueEntry = {
  id: string;
  section: number;
  name: string;
  location: string;
  /** Verbatim [longitude, latitude] from the catalogue PDF, or null if unresolved. */
  coordinates: [number, number] | null;
  /** Verbatim "lat, lng" string as printed in the catalogue PDF (or researched regional point when approximateLocation is true). */
  coordinateDisplay: string | null;
  /** True when the PDF listed coordinates as unresolved and an approximate locality pin is shown. */
  approximateLocation?: boolean;
  coordinateNote: string;
  coordinateSourceUrl?: string;
  dating: string;
  patron: string;
  description: string;
  sources: { code: string; detail: string }[];
  illustrationDoc?: { label: string; url?: string };
  image?: SiteImage;
  excludedImageNotice?: string;
  factCheck: FactCheckInfo;
};

export type SiteGroup = {
  id: string;
  label: string;
  /** [longitude, latitude] */
  coordinates: [number, number];
  entryIds: string[];
  /** True when every entry at this point is flagged as a non-Gupta commission. */
  isNonGupta: boolean;
  /** True when this pin marks a researched approximate locality for an unresolved catalogue entry. */
  isApproximate: boolean;
  hasError: boolean;
  isUnesco: boolean;
};

export const SITES: readonly CatalogueEntry[] = ${JSON.stringify(merged, null, 2)};

export const SITES_BY_ID: ReadonlyMap<string, CatalogueEntry> = new Map(
  SITES.map((site) => [site.id, site]),
);

export const UNLOCATED_SITES: readonly CatalogueEntry[] = SITES.filter(
  (site) => site.coordinates === null,
);

export const SITE_GROUPS: readonly SiteGroup[] = ${JSON.stringify(groups, null, 2)};

export const GROUP_BY_ID: ReadonlyMap<string, SiteGroup> = new Map(
  SITE_GROUPS.map((group) => [group.id, group]),
);

export const GROUP_BY_ENTRY_ID: ReadonlyMap<string, SiteGroup> = new Map(
  SITE_GROUPS.flatMap((group) => group.entryIds.map((entryId) => [entryId, group] as const)),
);

export const GROUP_TAB_LABELS: Readonly<Record<string, string>> = ${JSON.stringify(tabLabels, null, 2)};

export function hasDisclaimer(entry: CatalogueEntry): boolean {
  const fc = entry.factCheck;
  return Boolean(
    fc.verdict !== "ok" ||
      fc.commissionNote ||
      fc.errorCorrection ||
      fc.datingContextNote ||
      fc.extraNote ||
      fc.openQuestion,
  );
}
`;
  writeFileSync(join(ROOT, "data/sites.ts"), sitesTs, "utf8");

  console.log(`Done! Wrote data/sources.ts (${bibliography.length} sources), data/sites.ts (${merged.length} entries, ${groups.length} map groups), and ${imageAssignments.length} images.`);
}

main();
