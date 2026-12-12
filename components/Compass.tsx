import styles from "./AtlasMap.module.css";

const CARDINALS = [
  { angle: 0, letter: "N", x: 50, y: 11 },
  { angle: 90, letter: "E", x: 89, y: 50.5 },
  { angle: 180, letter: "S", x: 50, y: 89.5 },
  { angle: 270, letter: "W", x: 11, y: 50.5 },
] as const;

const DEGREE_TICKS = Array.from({ length: 16 }, (_, i) => i * 22.5);

/**
 * Engraved 16-tick brass-rimmed compass rose on desktop and a compact 44px paper north arrow on mobile.
 * Both follow `--bearing` on the map root so north stays aligned during rotation.
 */
export default function Compass({ onReset }: { onReset: () => void }) {
  return (
    <button
      type="button"
      className={styles.compass}
      onClick={onReset}
      aria-label="Reset rotation to north"
      title="Reset rotation to north"
    >
      <svg className={styles.compassRose} viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">
        {/* Warm paper instrument disc with antique-brass outer circumference & fine inner ink ring */}
        <circle cx="50" cy="50" r="47" fill="var(--paper)" stroke="var(--brass)" strokeWidth="1.4" />
        <circle cx="50" cy="50" r="43.5" fill="none" stroke="var(--rule)" strokeWidth="0.7" />
        <circle cx="50" cy="50" r="32.5" fill="none" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="0.65" />

        {/* 16 radial graduation marks, slightly longer at intercardinal bearings */}
        {DEGREE_TICKS.map((angle) => {
          const isCardinal = angle % 90 === 0;
          if (isCardinal) return null;
          const isIntercardinal = angle % 45 === 0;
          return (
            <line
              key={angle}
              x1="50"
              y1={isIntercardinal ? "10.5" : "12.5"}
              x2="50"
              y2="16.5"
              transform={`rotate(${angle} 50 50)`}
              stroke={isIntercardinal ? "var(--brass)" : "var(--ink-secondary)"}
              strokeWidth={isIntercardinal ? "1.0" : "0.65"}
            />
          );
        })}

        {/* Intercardinal points in muted brass & warm paper */}
        {[45, 135, 225, 315].map((angle) => (
          <path
            key={angle}
            transform={`rotate(${angle} 50 50)`}
            d="M50 27 L46.6 45.8 L50 50 L53.4 45.8 Z"
            fill="var(--rule-strong)"
            stroke="var(--ink)"
            strokeOpacity="0.55"
            strokeWidth="0.5"
          />
        ))}

        {/* Cardinal points split into solid and open halves; North is burnt vermilion */}
        {CARDINALS.map(({ angle }) => {
          const colour = angle === 0 ? "var(--geru)" : "var(--ink)";
          return (
            <g key={angle} transform={`rotate(${angle} 50 50)`}>
              <path d="M50 18.5 L44.2 44.2 L50 50 Z" fill={colour} />
              <path d="M50 18.5 L55.8 44.2 L50 50 Z" fill="var(--paper)" stroke={colour} strokeWidth="0.8" />
            </g>
          );
        })}

        <circle cx="50" cy="50" r="2.6" fill="var(--brass)" stroke="var(--ink)" strokeWidth="0.6" />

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

      <svg className={styles.compassCompact} viewBox="0 0 44 44" width="100%" height="100%" aria-hidden="true">
        <circle cx="22" cy="22" r="20.6" fill="var(--paper)" stroke="var(--brass)" strokeWidth="1.2" />
        <circle cx="22" cy="22" r="18.2" fill="none" stroke="var(--rule)" strokeWidth="0.6" />
        <text
          x="22"
          y="11.5"
          textAnchor="middle"
          dominantBaseline="central"
          className={styles.compassCompactNorth}
        >
          N
        </text>
        <path d="M22 17.5 L17.4 33 L22 29.8 Z" fill="var(--geru)" />
        <path
          d="M22 17.5 L26.6 33 L22 29.8 Z"
          fill="var(--paper)"
          stroke="var(--geru)"
          strokeWidth="0.95"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
