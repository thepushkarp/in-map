import {
  FAMILY_SINGULAR_LABEL,
  familyForLegacyCategory,
  type MotifFamily,
} from "@/lib/motif-families";
import type { SiteCategory } from "@/lib/site-icons";

type Props = (
  | { family: MotifFamily; category?: never }
  | { category: SiteCategory; family?: never }
) & {
  variant?: "gupta" | "regional" | "later";
  size?: number;
  className?: string;
  decorative?: boolean;
};

/**
 * Seven crisp Gupta archaeological symbols framed as carved museum medallions,
 * aligned 1-to-1 with the 7 filter families:
 * - temples: stepped shikhara sanctuary with amalaka finial and sanctum portal.
 * - caves: sculpted cliff brow pierced by a horseshoe chaitya-gavaksa arch.
 * - stupas: hemispherical stupa dome with harmika, chattravali spire, and stepped terraces.
 * - monasteries: vihara courtyard facade with central gateway pavilion and flanking cell arches.
 * - pillars: free-standing Gupta stambha shaft with stepped pedestal, lotus capital, and abacus.
 * - inscriptions: parchment-faced arched prashasti stele with royal seal dot and incised lines.
 * - remains: excavated stepped brick ruin courses and terraced archaeological mound.
 */
export default function SiteCategoryIcon({
  family,
  category,
  variant = "gupta",
  size = 24,
  className,
  decorative = true,
}: Props) {
  const resolvedFamily: MotifFamily = family ?? familyForLegacyCategory(category);
  const isInscription = resolvedFamily === "inscriptions";
  const accent =
    variant === "regional"
      ? "var(--regional)"
      : variant === "later"
        ? "var(--later)"
        : "var(--geru)";
  const discFill = isInscription ? "var(--paper)" : accent;
  const discStroke = isInscription ? accent : "var(--paper)";
  const fg = isInscription ? accent : "var(--paper)";
  const label = FAMILY_SINGULAR_LABEL[resolvedFamily];

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? "true" : undefined}
      aria-label={decorative ? undefined : label}
    >
      {!decorative ? <title>{label}</title> : null}

      {/* Carved museum medallion disc */}
      <circle
        cx="12"
        cy="12"
        r="10.7"
        fill={discFill}
        stroke={discStroke}
        strokeWidth={isInscription ? "1.6" : "1.1"}
      />
      <circle
        cx="12"
        cy="12"
        r="9.1"
        fill="none"
        stroke={isInscription ? accent : "var(--paper)"}
        strokeOpacity={isInscription ? "0.34" : "0.28"}
        strokeWidth="0.55"
      />

      {/* Non-colour era cues (solid arc for regional, dashed arc for later) so all 3 eras remain clear in monochrome */}
      {variant === "regional" && !isInscription ? (
        <path
          d="M 5.8 18.2 A 8.8 8.8 0 0 0 18.2 18.2"
          fill="none"
          stroke="var(--paper)"
          strokeOpacity="0.86"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      ) : null}
      {variant === "later" && !isInscription ? (
        <path
          d="M 5.8 18.2 A 8.8 8.8 0 0 0 18.2 18.2"
          fill="none"
          stroke="var(--paper)"
          strokeOpacity="0.9"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeDasharray="1.6 2.6"
        />
      ) : null}

      {resolvedFamily === "temples" ? (
        <g>
          {/* Amalaka lotus finial & kalasha crown */}
          <circle cx="12" cy="5.4" r="1.05" fill={fg} />
          {/* Stepped Gupta shikhara sanctuary */}
          <path
            d="M12 6.5 L14.3 8.3 H13.5 L15.7 10.4 H14.8 L16.9 12.7 V17.1 H7.1 V12.7 L9.2 10.4 H8.3 L10.5 8.3 H9.7 Z"
            fill={fg}
          />
          {/* Moulded jagati stone plinth */}
          <path d="M5.7 17.1 H18.3 V18.5 H5.7 Z" fill={fg} />
          {/* Recessed garbhagriha sanctum doorway */}
          <path
            d="M10.45 17.1 V13.9 C10.45 13 11.15 12.35 12 12.35 C12.85 12.35 13.55 13 13.55 13.9 V17.1 Z"
            fill={discFill}
          />
        </g>
      ) : null}

      {resolvedFamily === "caves" ? (
        <g>
          {/* Sculpted rock-cut cliff escarpment */}
          <path
            d="M5.4 18.2 V11.7 C5.4 8.6 7.4 6.7 9.6 6 L12 4.9 L14.4 6 C16.6 6.7 18.6 8.6 18.6 11.7 V18.2 Z"
            fill={fg}
          />
          {/* Iconic horseshoe chaitya-gavaksa arch opening */}
          <path
            d="M8.5 18.2 V13.5 C8.5 10.7 10.1 8.8 12 7.8 C13.9 8.8 15.5 10.7 15.5 13.5 V18.2 Z"
            fill={discFill}
          />
          {/* Recessed vaulted shrine depth & carved cliff threshold */}
          <path
            d="M10.4 18.2 V14.7 C10.4 13.6 11.1 12.9 12 12.9 C12.9 12.9 13.6 13.6 13.6 14.7 V18.2 Z"
            fill={fg}
            fillOpacity="0.46"
          />
          <path d="M5.2 18.2 H18.8 V19.1 H5.2 Z" fill={fg} />
        </g>
      ) : null}

      {resolvedFamily === "stupas" ? (
        <g>
          {/* Tiered chattravali umbrella spire */}
          <path
            d="M12 4.6 V7.4 M10.3 5.4 H13.7 M10.8 6.5 H13.2"
            fill="none"
            stroke={fg}
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          {/* Square harmika crowning pavilion */}
          <rect x="10.2" y="7.4" width="3.6" height="1.7" rx="0.2" fill={fg} />
          {/* Hemispherical stupa anda dome */}
          <path
            d="M6.9 15.5 C6.9 11.4 9.1 9.1 12 9.1 C14.9 9.1 17.1 11.4 17.1 15.5 Z"
            fill={fg}
          />
          {/* Carved medhi drum frieze band */}
          <path d="M7.2 14.1 H16.8" stroke={discFill} strokeWidth="0.9" />
          {/* Double-stepped excavated terrace plinth */}
          <path d="M5.7 15.5 H18.3 V16.9 H5.7 Z" fill={fg} />
          <path d="M4.8 17.3 H19.2 V18.5 H4.8 Z" fill={fg} />
        </g>
      ) : null}

      {resolvedFamily === "monasteries" ? (
        <g>
          {/* Elevated central monastic gateway pavilion + cornice */}
          <path d="M8.6 7.4 H15.4 V8.8 H8.6 Z" fill={fg} />
          <path d="M9.4 8.8 H14.6 V17.1 H9.4 Z" fill={fg} />
          {/* Flanking cloister cell wings */}
          <path d="M5.6 10.6 H18.4 V17.1 H5.6 Z" fill={fg} />
          <path d="M5.1 10.2 H9.4 V11.2 H5.1 Z M14.6 10.2 H18.9 V11.2 H14.6 Z" fill={fg} />
          {/* Central arched courtyard portal & flanking monastic cell openings */}
          <path
            d="M10.85 17.1 V13.1 C10.85 12.35 11.35 11.85 12 11.85 C12.65 11.85 13.15 12.35 13.15 13.1 V17.1 Z"
            fill={discFill}
          />
          <rect x="6.7" y="13.2" width="1.9" height="3.1" rx="0.7" fill={discFill} />
          <rect x="15.4" y="13.2" width="1.9" height="3.1" rx="0.7" fill={discFill} />
          {/* Courtyard terrace plinth */}
          <path d="M4.8 17.1 H19.2 V18.4 H4.8 Z" fill={fg} />
        </g>
      ) : null}

      {resolvedFamily === "pillars" ? (
        <g>
          {/* Crowning finial emblem */}
          <circle cx="12" cy="5.2" r="1.05" fill={fg} />
          {/* Broad square sandstone abacus */}
          <rect x="8.3" y="6.6" width="7.4" height="1.5" rx="0.25" fill={fg} />
          {/* Flared inverted lotus-bell capital */}
          <path d="M9.3 8.1 H14.7 L13.4 10.1 H10.6 Z" fill={fg} />
          {/* Tapered monolithic stambha shaft */}
          <path d="M10.95 10.1 H13.05 L13.45 15.8 H10.55 Z" fill={fg} />
          {/* Two-tier moulded stone pedestal */}
          <rect x="8.8" y="15.8" width="6.4" height="1.3" rx="0.2" fill={fg} />
          <rect x="6.9" y="17.1" width="10.2" height="1.4" rx="0.2" fill={fg} />
        </g>
      ) : null}

      {resolvedFamily === "inscriptions" ? (
        <g>
          {/* Upright arched prashasti stele / royal edict plaque */}
          <path
            d="M7.3 17.8 V8.7 C7.3 6.5 9.3 5.1 12 5.1 C14.7 5.1 16.7 6.5 16.7 8.7 V17.8 Z"
            fill="none"
            stroke={fg}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Stele pediment seal rosette */}
          <circle cx="12" cy="7.9" r="1.05" fill="var(--brass)" />
          {/* Incised horizontal Brahmi-inspired epigraphic lines */}
          <path
            d="M9.4 10.7 H14.6 M9.4 13 H14.6 M9.4 15.3 H13.2"
            fill="none"
            stroke={fg}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Stele pedestal base */}
          <path d="M6.4 17.9 H17.6" fill="none" stroke={fg} strokeWidth="1.35" strokeLinecap="round" />
        </g>
      ) : null}

      {resolvedFamily === "remains" ? (
        <g>
          {/* Excavated archaeological mound / stepped broken brick wall courses */}
          <path
            d="M5.6 16.6 V11.4 H8.3 V9.2 H11.4 V11.4 H13.8 V12.9 H16.3 V14.4 H18.4 V16.6 Z"
            fill={fg}
          />
          {/* Crisp excavated masonry course & doorway notch cutouts */}
          <path d="M5.6 13.8 H13.8 M11.4 11.4 V16.6" stroke={discFill} strokeWidth="0.85" />
          <rect x="7.5" y="14.5" width="2.2" height="2.1" fill={discFill} />
          {/* Cleared foundation terrace plinth */}
          <path d="M4.8 16.9 H19.2 V18.3 H4.8 Z" fill={fg} />
        </g>
      ) : null}
    </svg>
  );
}
