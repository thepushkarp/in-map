import { CATEGORY_LABEL, type SiteCategory } from "@/lib/site-icons";

type Props = {
  category: SiteCategory;
  variant?: "gupta" | "regional";
  size?: number;
  className?: string;
  decorative?: boolean;
};

/**
 * Crisp illustrative Gupta archaeological symbols framed as carved museum medallions:
 * - Temple: stepped shikhara sanctuary with amalaka finial, cornice tiers, and sanctum portal.
 * - Cave: sculpted cliff brow pierced by a horseshoe chaitya-gavaksa arch.
 * - Inscription: parchment-faced arched prashasti stele with royal seal dot and incised lines.
 * - Archaeological site: hemispherical stupa dome with harmika, chattravali spire, and stepped terraces.
 */
export default function SiteCategoryIcon({
  category,
  variant = "gupta",
  size = 24,
  className,
  decorative = true,
}: Props) {
  const isInscription = category === "inscription";
  const accent = variant === "regional" ? "var(--regional)" : "var(--geru)";
  const discFill = isInscription ? "var(--paper)" : accent;
  const discStroke = isInscription ? accent : "var(--paper)";
  const fg = isInscription ? accent : "var(--paper)";
  const label = CATEGORY_LABEL[category];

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

      {/* Non-colour regional cue arc so Gupta vs. regional remains clear in all vision modes */}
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

      {category === "temple" ? (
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

      {category === "cave" ? (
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

      {category === "inscription" ? (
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

      {category === "archaeological_site" ? (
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
    </svg>
  );
}
