"use client";

import type { CSSProperties } from "react";

export type GuptaAksharaId = "sri" | "ca" | "ndra" | "gu" | "pta";

export type GuptaAksharaDef = {
  id: GuptaAksharaId;
  roman: string;
  note: string;
  /** ViewBox width for the individual glyph in a shared 44-unit tall calligraphic coordinate frame. */
  width: number;
};

/**
 * Śrī-Candragupta in authentic Northern Gupta Brahmi (c. 401 CE, Udayagiri Cave 6 / Allahabad Pillar
 * calligraphic style): characterized by small triangular nail-head serifs (mātrā), arched śa with
 * twin curved ī-scrolls, looped Gupta na, curved hooked ca, rounded-shoulder ga with basal u-hook,
 * and stacked conjuncts (ndra, pta) — distinct from geometric 3rd-c. BCE Ashokan Brahmi.
 */
export const GUPTA_AKSHARAS: readonly GuptaAksharaDef[] = [
  { id: "sri", roman: "śrī", note: "Gupta śa (arched dome with inner bar) + subscript ra + twin curved ī-scrolls", width: 34 },
  { id: "ca", roman: "ca", note: "Gupta ca with triangular nail-head serif and hooked basal bowl", width: 26 },
  { id: "ndra", roman: "ndra", note: "stacked Gupta conjunct: looped na + curved da + subscript ra", width: 28 },
  { id: "gu", roman: "gu", note: "rounded-shoulder Gupta ga with curved basal u-hook", width: 30 },
  { id: "pta", roman: "pta", note: "stacked Gupta conjunct: nail-headed pa + subscript curved ta", width: 28 },
];

/** Renders the calligraphic SVG paths for a single Gupta Brahmi akṣara inside a 44px-tall frame. */
function AksharaPaths({ id }: { id: GuptaAksharaId }) {
  switch (id) {
    case "sri":
      return (
        <g>
          {/* Twin curved Gupta ī-kāra scrolls rising from the crown */}
          <path d="M13 11.5 C12.5 5.8, 7.2 4.2, 6.2 7.8 C5.6 9.8, 8.2 10.6, 9.6 9.2" />
          <path d="M19.5 11.5 C20 5.5, 25.8 3.8, 27.4 7.6 C28.1 9.4, 25.8 10.8, 24 9.5" />
          {/* Nail-head crown serif */}
          <path d="M13.5 11.8 L19.8 11.8" strokeWidth="2.8" />
          {/* Gupta arched śa dome with slight inward feet + inner crossbar */}
          <path d="M7.5 31 C7.5 19.5, 10.5 12.2, 16.8 12.2 C23.2 12.2, 26.2 19.5, 26.2 31.2" />
          <path d="M10.8 22.2 C14.5 21.2, 19.2 21.2, 22.8 22.2" />
          {/* Subscript rakāra sweeping hook beneath right leg */}
          <path d="M26.2 30.8 C26.2 36.8, 20.6 39.2, 13.4 37.8" />
        </g>
      );
    case "ca":
      return (
        <g>
          {/* Triangular nail-head serif on right stem */}
          <path d="M13.6 12.2 L19.8 12.2" strokeWidth="2.8" />
          {/* Vertical stem descending into Gupta hooked basal bowl extending left */}
          <path d="M16.8 12.4 L16.8 28.8 C16.8 32.6, 13.2 34.4, 9.2 33.4 C5.4 32.4, 4.6 28.4, 6.8 25.8 C8.8 23.4, 13.2 23.8, 16.8 25.6" />
        </g>
      );
    case "ndra":
      return (
        <g>
          {/* Top Gupta looped na with nail-head */}
          <path d="M11 10.4 L17 10.4" strokeWidth="2.6" />
          <path d="M14 10.6 L14 17.5 C10.6 17.2, 7.6 18.8, 7.6 20.8 C7.6 22.5, 10.5 23.2, 14 21.6 C17.5 20, 20.8 20.4, 21.2 22.2" />
          {/* Middle subscript Gupta da (open rightward curve) */}
          <path d="M13.5 22.2 C10.4 23.8, 9.6 27.6, 13 29.2 C16.4 30.8, 19.4 29.2, 19.6 32.4" />
          {/* Bottom subscript rakāra tail sweeping left */}
          <path d="M19.4 31.8 C19.4 36.8, 14.5 39.2, 8.2 38" />
        </g>
      );
    case "gu":
      return (
        <g>
          {/* Nail-head shoulder accent + rounded-arch Gupta ga */}
          <path d="M11.6 12.4 L16.8 12.4" strokeWidth="2.6" />
          <path d="M6.6 32.2 C6.6 20.5, 8.8 12.6, 14.4 12.6 C20.2 12.6, 22.2 20.5, 22.2 32.2" />
          {/* Basal Gupta u-kāra curving outward to the right */}
          <path d="M22.2 31.8 C22.4 35.8, 25.8 36.8, 28 33.4" />
        </g>
      );
    case "pta":
      return (
        <g>
          {/* Nail-head serifs on both upper tips of Gupta pa */}
          <path d="M5.6 11.4 L10.6 11.4" strokeWidth="2.6" />
          <path d="M17.4 11.4 L22.4 11.4" strokeWidth="2.6" />
          {/* Broad curved-base Gupta pa */}
          <path d="M8.1 11.6 L8.1 21.2 C8.1 24.4, 10.8 25.6, 14 25.6 C17.2 25.6, 19.9 24.4, 19.9 21.2 L19.9 11.6" />
          {/* Subscript Gupta ta: curved double-legged arch hanging beneath pa */}
          <path d="M14 25.6 L14 29.6" />
          <path d="M8.4 37.6 C9 32.2, 11.4 29.4, 14.2 29.4 C17.4 29.4, 20.2 32.8, 21.4 38.2" />
        </g>
      );
  }
}

export function GuptaBrahmiGlyph({
  id,
  className,
  style,
}: {
  id: GuptaAksharaId;
  className?: string;
  style?: CSSProperties;
}) {
  const def = GUPTA_AKSHARAS.find((a) => a.id === id) ?? GUPTA_AKSHARAS[0];
  return (
    <svg
      className={className}
      style={style}
      viewBox={`0 0 ${def.width} 44`}
      height="1.45em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <AksharaPaths id={id} />
    </svg>
  );
}

const WORD_GAP = 4;
const WORD_PLACEMENTS = GUPTA_AKSHARAS.reduce<
  { items: { id: GuptaAksharaId; x: number }[]; nextX: number }
>(
  (acc, a) => ({
    items: [...acc.items, { id: a.id, x: acc.nextX }],
    nextX: acc.nextX + a.width + WORD_GAP,
  }),
  { items: [], nextX: 2 },
);
const WORD_TOTAL_WIDTH = WORD_PLACEMENTS.nextX - WORD_GAP + 2;

/** Renders the full Śrī-Candragupta inscription in Northern Gupta Brahmi calligraphy. */
export function GuptaBrahmiWord({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      className={className}
      style={style}
      viewBox={`0 0 ${WORD_TOTAL_WIDTH} 44`}
      height="1.42em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {WORD_PLACEMENTS.items.map(({ id, x }) => (
        <g key={id} transform={`translate(${x}, 0)`}>
          <AksharaPaths id={id} />
        </g>
      ))}
    </svg>
  );
}
