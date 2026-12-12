import { CATEGORY_GLYPH_PATHS, CATEGORY_LABEL, type SiteCategory } from "@/lib/site-icons";

type Props = {
  category: SiteCategory;
  variant?: "gupta" | "regional";
  size?: number;
  className?: string;
  decorative?: boolean;
};

/**
 * Renders the Ajanta architectural icon badge matching the map markers:
 * - Standing sites: filled disc (`--geru` or `--lapis-river`) with `--kaolin` silhouette.
 * - Inscriptional records: hollow `--kaolin` disc with colored border and tablet lines.
 */
export default function SiteCategoryIcon({
  category,
  variant = "gupta",
  size = 24,
  className,
  decorative = true,
}: Props) {
  const glyph = CATEGORY_GLYPH_PATHS[category];
  const isHollow = category === "inscription";
  const accent = variant === "regional" ? "var(--regional)" : "var(--geru)";
  const discFill = isHollow ? "var(--paper)" : accent;
  const discStroke = isHollow ? accent : "var(--paper)";
  const glyphColor = isHollow ? accent : "var(--paper)";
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
      <circle
        cx="12"
        cy="12"
        r="10.4"
        fill={discFill}
        stroke={discStroke}
        strokeWidth={isHollow ? "1.8" : "1.15"}
      />
      {variant === "regional" && !isHollow ? (
        <path
          d="M 5.6 18.2 A 9 9 0 0 0 18.4 18.2"
          fill="none"
          stroke="var(--paper)"
          strokeOpacity="0.78"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      ) : null}
      <g transform="translate(3.84 3.84) scale(0.68)">
        {glyph.fillPaths.map((d, idx) => (
          <path key={`f-${idx}`} d={d} fill={glyphColor} />
        ))}
        {glyph.cutoutPaths?.map((d, idx) => (
          <path key={`c-${idx}`} d={d} fill={discFill} />
        ))}
        {glyph.strokePaths?.map((d, idx) => (
          <path
            key={`s-${idx}`}
            d={d}
            fill="none"
            stroke={glyphColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </g>
    </svg>
  );
}
