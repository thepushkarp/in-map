"use client";

import styles from "./OpeningScreen.module.css";

/**
 * Six crisp architectural elevations of Gupta-age monuments authored on a shared ground line
 * (`y = 184`) with exact fill-to-stroke contours, `shapeRendering="geometricPrecision"`,
 * `vectorEffect="non-scaling-stroke"`, and subtle tracked captions tucked beneath the plinths.
 */

function SanchiTemple({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      {/* Exact interior wash matching the flat-roofed sanctum and pillared portico */}
      <path
        className={styles.monumentFill}
        d="M6 184H186V176H176V168H170V100H88V110H24V168H16V176H6Z"
      />
      {/* Primary architectural silhouette */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          // Two-step jagatī plinth
          "M4 184H188V177H4Z",
          "M14 177V170H178V177",
          // Sanctum walls & double-tier flat cornice
          "M92 170V100H170V170",
          "M85 100H177V94H85Z",
          "M89 94H173V89H89Z",
          // Portico architrave & lower eave
          "M20 112H92V106H20Z",
          "M24 106H92V101H24Z",
          // Four evenly spaced portico columns
          "M30 170V122 M36 170V122",
          "M49 170V122 M55 170V122",
          "M68 170V122 M74 170V122",
          "M87 170V122",
          // Recessed sanctum doorway & extended lintel
          "M113 170V122H149V170",
          "M107 122H155",
        ].join(" ")}
      />
      {/* Fine engraved ornament: lotus bell capitals, brackets, śākhā jambs & cornice medallions */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          // Bell-lotus capitals & abacus blocks
          "M27 122C27 117 30 114 33 114C36 114 39 117 39 122Z",
          "M46 122C46 117 49 114 52 114C55 114 58 117 58 122Z",
          "M65 122C65 117 68 114 71 114C74 114 77 117 77 122Z",
          "M26 114H40 M45 114H59 M64 114H78",
          "M27 166H39 M46 166H58 M65 166H77",
          // Stepped doorway frames & central lalāṭabimba crest
          "M119 170V128H143V170 M124 170V133H138V170",
          "M127 122Q131 117 135 122",
          // Masonry string courses & cornice gavākṣas
          "M92 140H113 M149 140H170 M92 158H113 M149 158H170",
          "M102 100Q106 96 110 100 M127 100Q131 96 135 100 M152 100Q156 96 160 100",
        ].join(" ")}
      />
      <text className={styles.monumentCaption} x={96} y={204} style={{ animationDelay: delay }}>
        Sāñcī
      </text>
    </g>
  );
}

function MehrauliPillar({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M12 184V177H18L22 58H34L38 177H44V184Z"
      />
      {/* Monolithic tapered iron shaft, inverted lotus bell, ribbed āmalaka, stepped abacus & finial */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M8 184H48 M12 184V177H44V184 M16 177V171H40V177",
          "M20 171L23 60 M36 171L33 60",
          // Bell-shaped lotus capital
          "M17 60C18 48 22 43 28 43C34 43 38 48 39 60Z",
          // Necking ring & ribbed āmalaka cushion
          "M21 43H35V39H21Z",
          "M18 39C18 34 22 32 28 32C34 32 38 34 38 39Z",
          // Stepped abacus & cakra emblem
          "M19 32H37V26H19Z",
          "M22 26V22H34V26",
          "M28 22V14 M23.5 18A4.5 4.5 0 1 1 32.5 18A4.5 4.5 0 1 1 23.5 18",
        ].join(" ")}
      />
      {/* Carved lotus flutes, rope moulding & Sanskrit praśasti band */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M22 59V47 M25 59V45 M28 59V44 M31 59V45 M34 59V47",
          "M21 63H35 M22 114H34 M22 120H34 M22 126H34",
          "M23 38V33 M28 38V32 M33 38V33",
        ].join(" ")}
      />
      <text className={styles.monumentCaption} x={28} y={204} style={{ animationDelay: delay }}>
        Mehraulī
      </text>
    </g>
  );
}

function DeogarhShikhara({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      {/* Exact match to sanctum + curvilinear rekha spire */}
      <path
        className={styles.monumentFill}
        d="M6 184H166V175H156V166H136V112C131 76 115 44 98 28H74C57 44 41 76 36 112V166H16V175H6Z"
      />
      {/* Terraced jagatī, sanctum, parabolic rekha spire, ribbed āmalaka & kalaśa */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M4 184H168V175H4Z",
          "M16 175V166H156V175",
          "M36 166V112H136V166",
          "M67 166V124H105V166 M61 124H111",
          "M36 112C41 76 57 44 74 28H98C115 44 131 76 136 112",
          "M70 23C70 18 77 15 86 15C95 15 102 18 102 23C102 27 95 29 86 29C77 29 70 27 70 23Z",
          "M81 15C80 10 83 6 86 2C89 6 92 10 91 15Z",
        ].join(" ")}
      />
      {/* Bhūmi tiers, corner āmalakas, central gavākṣa spine, ribbed crown & rathikā niches */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M41 94H131 M47 76H125 M55 59H117 M64 43H108",
          "M76 112Q86 98 96 112 M77 94Q86 82 95 94 M78 76Q86 65 94 76 M79 59Q86 49 93 59 M80 43Q86 35 92 43",
          "M40 91A3.2 2.4 0 1 0 40 97 M132 91A3.2 2.4 0 1 1 132 97",
          "M46 73A3 2.3 0 1 0 46 79 M126 73A3 2.3 0 1 1 126 79",
          "M54 56A2.8 2.1 0 1 0 54 62 M118 56A2.8 2.1 0 1 1 118 62",
          "M77 27V17 M82 28V16 M86 29V15 M90 28V16 M95 27V17",
          "M73 166V131H99V166 M78 166V136H94V166",
          "M45 160V133Q53 125 61 133V160 M111 160V133Q119 125 127 133V160",
          "M70 184V175 M102 184V175 M74 179.5H98",
        ].join(" ")}
      />
      <text className={styles.monumentCaption} x={86} y={204} style={{ animationDelay: delay }}>
        Deogarh
      </text>
    </g>
  );
}

function DhamekhStupa({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      {/* Exact fill curve matching the cubic dome `C28 52 55 36 86 36C117 36 144 52 144 86` — zero seam */}
      <path
        className={styles.monumentFill}
        d="M6 184H166V173H154V118H144V86C144 52 117 36 86 36C55 36 28 52 28 86V118H18V173H6Z"
      />
      {/* Plinth, carved stone drum, hemispherical brick aṇḍa, harmikā & 3-tier chattrāvalī */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M4 184H168V173H4Z",
          "M18 173V118H154V173",
          "M28 118V86C28 52 55 36 86 36C117 36 144 52 144 86V118",
          "M70 37H102V27H70Z",
          "M86 27V7",
          "M73 21H99 M77 15H95 M81 10H91",
        ].join(" ")}
      />
      {/* Geometric diamond/chevron frieze, three recessed Buddha niches, brick courses & harmikā bars */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M18 142H154 M18 130H154 M18 124H154",
          "M22 136L30 131L38 136L46 131L54 136L62 131L70 136L78 131L86 136L94 131L102 136L110 131L118 136L126 131L134 136L142 131L150 136",
          "M31 173V152Q42 142 53 152V173",
          "M75 173V152Q86 142 97 152V173",
          "M119 173V152Q130 142 141 152V173",
          "M37 173V156Q42 150 47 156V173 M81 173V156Q86 150 91 156V173 M125 173V156Q130 150 135 156V173",
          "M28 100H144 M33 82H139",
          "M76 37V27 M86 37V27 M96 37V27",
        ].join(" ")}
      />
      <text className={styles.monumentCaption} x={86} y={204} style={{ animationDelay: delay }}>
        Dhāmekh
      </text>
    </g>
  );
}

function AjantaCaitya({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      {/* Exact fill matching the ogee kūḍu façade */}
      <path
        className={styles.monumentFill}
        d="M8 184V114C8 82 36 66 68 60C75 58 78 55 80 48C82 55 85 58 92 60C124 66 152 82 152 114V184Z"
      />
      {/* Bilaterally symmetric ogee façade, portico cornice, horseshoe gavākṣa & arched sanctuary */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M8 184V114C8 82 36 66 68 60C75 58 78 55 80 48C82 55 85 58 92 60C124 66 152 82 152 114V184",
          "M14 132H146V124H14Z",
          "M22 184V132 M138 184V132",
          "M48 184V132 M112 184V132",
          // Horseshoe gavākṣa window & sill
          "M52 112C48 82 62 68 80 66C98 68 112 82 108 112",
          "M44 112H116",
          // Central sanctuary portal
          "M65 184V149Q80 137 95 149V184",
        ].join(" ")}
      />
      {/* Inner arch, radiating timber barrel-vault ribs, flanking niches & votive stūpa */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M60 112C58 91 68 80 80 78C92 80 102 91 100 112",
          "M80 66V78 M63 86L71 92 M97 86L89 92 M55 100L66 102 M105 100L94 102",
          "M28 179V150Q35 143 42 150V179 M118 179V150Q125 143 132 150V179",
          "M72 184V168Q80 156 88 168V184 M76 160H84V156H76Z M80 156V150",
          "M44 137H52 M108 137H116",
          "M20 124H140",
        ].join(" ")}
      />
      <text className={styles.monumentCaption} x={80} y={204} style={{ animationDelay: delay }}>
        Ajaṇṭā
      </text>
    </g>
  );
}

function MahabodhiTower({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M6 184H110V170H98L72 36H44L18 170H6Z"
      />
      {/* Plinth, straight-edged pyramidal tower, corner śikharas, āmalaka & stūpa finial */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M4 184H112V170H4Z",
          "M18 170L44 36H72L98 170",
          "M43 32C43 28 49 25 58 25C67 25 73 28 73 32C73 35 67 37 58 37C49 37 43 35 43 32Z",
          "M51 25C51 17 54 12 58 7C62 12 65 17 65 25Z",
          "M46 170V142Q58 132 70 142V170",
          "M9 170L13 139H20L24 170",
          "M92 170L96 139H103L107 170",
        ].join(" ")}
      />
      {/* Five tiered niche courses, central arched Buddha bays & corner finials */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: delay }}
        d={[
          "M23 146H93 M27 122H89 M31 99H85 M35 77H81 M39 56H77",
          "M50 122V104Q58 98 66 104V122 M52 77V62Q58 57 64 62V77",
          "M34 146V128 M82 146V128 M38 99V83 M78 99V83",
          "M54 36V26 M58 37V25 M62 36V26",
          "M16.5 139V132 M99.5 139V132",
        ].join(" ")}
      />
      <text className={styles.monumentCaption} x={58} y={204} style={{ animationDelay: delay }}>
        Mahābodhi
      </text>
    </g>
  );
}

function HorizonDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      {/* Even, luminous architectural gold from finial down to plinth (no washed-out bases) */}
      <linearGradient id={`${idPrefix}-stroke`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f8e8be" stopOpacity="0.95" />
        <stop offset="55%" stopColor="#dfc07f" stopOpacity="0.86" />
        <stop offset="100%" stopColor="#c59c56" stopOpacity="0.76" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-detail`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f1daa4" stopOpacity="0.76" />
        <stop offset="100%" stopColor="#c29a56" stopOpacity="0.58" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-fill`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e5c17b" stopOpacity="0.065" />
        <stop offset="100%" stopColor="#9b7334" stopOpacity="0.015" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-ground`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#d5b06b" stopOpacity="0" />
        <stop offset="8%" stopColor="#d5b06b" stopOpacity="0.48" />
        <stop offset="50%" stopColor="#f4dfa9" stopOpacity="0.68" />
        <stop offset="92%" stopColor="#d5b06b" stopOpacity="0.48" />
        <stop offset="100%" stopColor="#d5b06b" stopOpacity="0" />
      </linearGradient>
    </defs>
  );
}

/**
 * Responsive Gupta architectural monument frieze rendered in flow between the opening copy and the
 * reverse-chronology coin slider so motifs never collide with typography or clip on mobile edges.
 */
export default function OpeningHorizon() {
  return (
    <div className={styles.horizonWrap} aria-hidden="true">
      {/* Desktop & tablet panorama: all six Gupta monuments spaced evenly across the horizon */}
      <svg
        className={`${styles.horizon} ${styles.horizonDesktop}`}
        viewBox="0 0 1036 214"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="geometricPrecision"
        style={
          {
            "--horizon-stroke": "url(#op-desk-stroke)",
            "--horizon-detail": "url(#op-desk-detail)",
            "--horizon-fill": "url(#op-desk-fill)",
            "--horizon-ground": "url(#op-desk-ground)",
          } as React.CSSProperties
        }
      >
        <HorizonDefs idPrefix="op-desk" />
        <SanchiTemple x={16} delay="0.16s" />
        <MehrauliPillar x={232} delay="0.28s" />
        <DeogarhShikhara x={306} delay="0.40s" />
        <DhamekhStupa x={516} delay="0.52s" />
        <AjantaCaitya x={718} delay="0.64s" />
        <MahabodhiTower x={904} delay="0.76s" />
        <path
          className={styles.ground}
          pathLength={1}
          vectorEffect="non-scaling-stroke"
          d="M0 185H1036"
        />
      </svg>

      {/* Mobile frieze: four complete, uncropped hero monuments evenly framed inside the brass border */}
      <svg
        className={`${styles.horizon} ${styles.horizonMobile}`}
        viewBox="0 0 624 214"
        preserveAspectRatio="xMidYMax meet"
        shapeRendering="geometricPrecision"
        style={
          {
            "--horizon-stroke": "url(#op-mob-stroke)",
            "--horizon-detail": "url(#op-mob-detail)",
            "--horizon-fill": "url(#op-mob-fill)",
            "--horizon-ground": "url(#op-mob-ground)",
          } as React.CSSProperties
        }
      >
        <HorizonDefs idPrefix="op-mob" />
        <MehrauliPillar x={10} delay="0.18s" />
        <DeogarhShikhara x={70} delay="0.32s" />
        <DhamekhStupa x={266} delay="0.46s" />
        <AjantaCaitya x={452} delay="0.60s" />
        <path
          className={styles.ground}
          pathLength={1}
          vectorEffect="non-scaling-stroke"
          d="M0 185H624"
        />
      </svg>
    </div>
  );
}
