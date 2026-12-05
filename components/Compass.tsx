import styles from "./AtlasMap.module.css";

const CARDINALS = [
  { angle: 0, letter: "N", x: 50, y: 9.5 },
  { angle: 90, letter: "E", x: 90.5, y: 51 },
  { angle: 180, letter: "S", x: 50, y: 91 },
  { angle: 270, letter: "W", x: 9.5, y: 51 },
] as const;

/**
 * Compass rose on wide viewports and a compact 44px north-arrow button on mobile.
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
        <circle cx="50" cy="50" r="47" fill="var(--kaolin)" stroke="var(--lamp-black)" strokeWidth="1.5" />
        <circle cx="50" cy="50" r="35" fill="none" stroke="var(--lamp-black)" strokeWidth="0.6" />

        {/* Intercardinal points: shorter, in green earth. */}
        {[45, 135, 225, 315].map((angle) => (
          <path
            key={angle}
            transform={`rotate(${angle} 50 50)`}
            d="M50 27 L46.5 46 L50 50 L53.5 46 Z"
            fill="var(--green-earth)"
            stroke="var(--lamp-black)"
            strokeWidth="0.5"
          />
        ))}

        {/* Cardinal points, each split into a solid half and an open half; north is geru. */}
        {CARDINALS.map(({ angle }) => {
          const colour = angle === 0 ? "var(--geru)" : "var(--lamp-black)";
          return (
            <g key={angle} transform={`rotate(${angle} 50 50)`}>
              <path d="M50 17 L43.5 43.5 L50 50 Z" fill={colour} />
              <path d="M50 17 L56.5 43.5 L50 50 Z" fill="var(--kaolin)" stroke={colour} strokeWidth="0.8" />
            </g>
          );
        })}

        <circle cx="50" cy="50" r="2.2" fill="var(--hartal)" stroke="var(--lamp-black)" strokeWidth="0.5" />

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
        <circle cx="22" cy="22" r="20.75" fill="var(--kaolin)" stroke="var(--lamp-black)" strokeWidth="1.2" />
        <text
          x="22"
          y="11.5"
          textAnchor="middle"
          dominantBaseline="central"
          className={styles.compassCompactNorth}
        >
          N
        </text>
        <path d="M22 17.5 L17 33.5 L22 30 Z" fill="var(--geru)" />
        <path
          d="M22 17.5 L27 33.5 L22 30 Z"
          fill="var(--kaolin)"
          stroke="var(--geru)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
