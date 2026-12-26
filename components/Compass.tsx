import styles from "./AtlasMap.module.css";

const CARDINALS = [
  { angle: 0, letter: "N", x: 56, y: 12.2 },
  { angle: 90, letter: "E", x: 99.8, y: 56.4 },
  { angle: 180, letter: "S", x: 56, y: 100.2 },
  { angle: 270, letter: "W", x: 12.2, y: 56.4 },
] as const;

const INTERCARDINALS = [45, 135, 225, 315] as const;
const COIN_PEARLS = Array.from({ length: 36 }, (_, i) => i * 10);
const LOTUS_PETALS = Array.from({ length: 8 }, (_, i) => i * 45);

/**
 * Beaded Gupta gold-dinar medallion compass on desktop paired with a slim 44px north medallion
 * on mobile. Both follow `--bearing` on the map root so north stays aligned during rotation.
 */
export default function Compass({ onReset }: { onReset: () => void }) {
  return (
    <button
      type="button"
      className={styles.compass}
      onClick={onReset}
      aria-label="Reset rotation to north"
      data-tooltip="Reset map rotation to north"
    >
      <svg className={styles.compassRose} viewBox="0 0 112 112" width="100%" height="100%" aria-hidden="true">
        {/* Warm parchment medallion with double carved sandstone & gold dinar rim */}
        <circle cx="56" cy="56" r="53.5" fill="var(--paper)" stroke="var(--rule-strong)" strokeWidth="1.2" />
        <circle cx="56" cy="56" r="50.4" fill="none" stroke="var(--brass)" strokeWidth="1.15" />
        <circle cx="56" cy="56" r="36.5" fill="none" stroke="var(--rule)" strokeWidth="0.8" />

        {/* Beaded Gupta gold-dinar pearl border along the chapter ring */}
        {COIN_PEARLS.map((angle) => {
          if (angle % 90 === 0) return null;
          return (
            <circle
              key={`pearl-${angle}`}
              cx="56"
              cy="17.8"
              r="0.95"
              fill="var(--brass)"
              fillOpacity="0.82"
              transform={`rotate(${angle} 56 56)`}
            />
          );
        })}

        {/* Four subtle intercardinal dikpala markers */}
        {INTERCARDINALS.map((angle) => (
          <line
            key={`tick-${angle}`}
            x1="56"
            y1="14.2"
            x2="56"
            y2="21.5"
            transform={`rotate(${angle} 56 56)`}
            stroke="var(--brass)"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
        ))}

        {/* Slender intercardinal points in carved sandstone */}
        {INTERCARDINALS.map((angle) => (
          <g key={`inter-${angle}`} transform={`rotate(${angle} 56 56)`}>
            <path d="M56 30.5 L53 52 L56 56 Z" fill="var(--sandstone-deep)" />
            <path
              d="M56 30.5 L59 52 L56 56 Z"
              fill="var(--paper-inset)"
              stroke="var(--ink)"
              strokeOpacity="0.5"
              strokeWidth="0.55"
            />
          </g>
        ))}

        {/* Faceted cardinal wind-rose points; North rendered in cinnabar vermilion */}
        {CARDINALS.map(({ angle }) => {
          const colour = angle === 0 ? "var(--geru)" : "var(--ink)";
          return (
            <g key={`cardinal-${angle}`} transform={`rotate(${angle} 56 56)`}>
              <path d="M56 21.5 L49.8 49.8 L56 56 Z" fill={colour} />
              <path
                d="M56 21.5 L62.2 49.8 L56 56 Z"
                fill="var(--paper)"
                stroke={colour}
                strokeWidth="0.85"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* 8-petal Gupta gold lotus rosette hub at center pivot */}
        <circle cx="56" cy="56" r="8.2" fill="var(--paper)" stroke="var(--brass)" strokeWidth="0.85" />
        <g>
          {LOTUS_PETALS.map((angle) => (
            <ellipse
              key={`petal-${angle}`}
              cx="56"
              cy="51.1"
              rx="1.35"
              ry="2.6"
              fill="var(--gold-rosette)"
              transform={`rotate(${angle} 56 56)`}
            />
          ))}
        </g>
        <circle cx="56" cy="56" r="2.6" fill="var(--geru)" stroke="var(--paper)" strokeWidth="0.7" />
        <circle cx="56" cy="56" r="0.9" fill="var(--paper)" />

        {/* Engraved Spectral cardinal initials */}
        {CARDINALS.map(({ letter, x, y }) => (
          <text
            key={letter}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            className={letter === "N" ? styles.compassNorth : styles.compassLetter}
          >
            {letter}
          </text>
        ))}
      </svg>

      {/* Compact 44px north medallion for narrow mobile viewports */}
      <svg className={styles.compassCompact} viewBox="0 0 44 44" width="100%" height="100%" aria-hidden="true">
        <circle cx="22" cy="22" r="20.6" fill="var(--paper)" stroke="var(--rule-strong)" strokeWidth="1.15" />
        <circle cx="22" cy="22" r="18.6" fill="none" stroke="var(--brass)" strokeWidth="0.85" />
        <text
          x="22"
          y="10.8"
          textAnchor="middle"
          dominantBaseline="central"
          className={styles.compassCompactNorth}
        >
          N
        </text>
        <path d="M22 16.2 L17.3 33 L22 29.4 Z" fill="var(--geru)" />
        <path
          d="M22 16.2 L26.7 33 L22 29.4 Z"
          fill="var(--paper)"
          stroke="var(--geru)"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <circle cx="22" cy="26.2" r="2.1" fill="var(--gold-rosette)" stroke="var(--paper)" strokeWidth="0.65" />
      </svg>
    </button>
  );
}
