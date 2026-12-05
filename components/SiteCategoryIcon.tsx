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
  const accent = variant === "regional" ? "var(--lapis-river)" : "var(--geru)";
  const discFill = isHollow ? "var(--kaolin)" : accent;
  const discStroke = isHollow ? accent : "var(--kaolin)";
  const glyphColor = isHollow ? accent : "var(--kaolin)";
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
      <g transform="translate(4.56 4.56) scale(0.62)">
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
