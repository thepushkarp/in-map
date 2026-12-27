"use client";

import styles from "./OpeningScreen.module.css";

/**
 * Six copperplate-engraved Gupta-age architectural elevations, rendered with a warm gilt gradient
 * stroke, soft vertical interior shading, and fine inner carvings. Each monument is authored in
 * its own local coordinate box (baseline y = 190) so desktop shows all six across a wide panorama
 * while mobile composes four complete hero monuments cleanly with zero edge-chopping.
 */

function SanchiTemple({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      {/* Grounding wash */}
      <path
        className={styles.monumentFill}
        d="M8 190H188V176H172V104H90V116H24V176H8Z"
      />
      {/* Primary architectural silhouette: stepped plinth, flat sanctum, double cornice, 4 porch pillars */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M4 190H192V182H4Z",
          "M14 182V174H182V182",
          "M92 174V104H172V174",
          "M84 104H180V97H84Z",
          "M88 97H176V91H88Z",
          "M22 117H92V110H22Z",
          "M18 110H94V104H18Z",
          "M30 174V124 M36 174V124",
          "M50 174V124 M56 174V124",
          "M70 174V124 M76 174V124",
          "M88 174V124",
          "M114 174V126H150V174",
          "M108 126H156",
        ].join(" ")}
      />
      {/* Fine details: lotus bell capitals, bracket corbels, frieze medallions, stepped śākhā doorway */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M27 124C27 119 30 117 33 117C36 117 39 119 39 124Z",
          "M47 124C47 119 50 117 53 117C56 117 59 119 59 124Z",
          "M67 124C67 119 70 117 73 117C76 117 79 119 79 124Z",
          "M27 170H39 M47 170H59 M67 170H79",
          "M120 174V132H144V174 M125 174V137H139V174",
          "M128 126Q132 121 136 126",
          "M92 142H114 M150 142H172 M92 162H114 M150 162H172",
          "M102 104Q106 99 110 104 M128 104Q132 99 136 104 M154 104Q158 99 162 104",
        ].join(" ")}
      />
    </g>
  );
}

function MehrauliPillar({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M12 190L19 58L33 58L40 190Z"
      />
      {/* Tapered monolithic shaft, inverted lotus bell capital, āmalaka cushion, abacus & cakra crest */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M6 190H46 M10 190V182H42V190 M14 182V176H38V182",
          "M18 176L21.5 62 M34 176L30.5 62",
          "M15 62C16 49 21 43 26 43C31 43 36 49 37 62Z",
          "M18 43H34V38H18Z",
          "M15 38C15 33 20 31 26 31C32 31 37 33 37 38Z",
          "M17 31H35V24H17Z",
          "M26 24V15 M21 19A5 5 0 1 1 31 19A5 5 0 1 1 21 19",
        ].join(" ")}
      />
      {/* Lotus petal flutes, rope collar & Sanskrit praśasti inscription band */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M20 61V48 M26 61V45 M32 61V48",
          "M19 65H33 M20 120H32 M20 126H32 M20 132H32",
          "M22 37V32 M26 37V32 M30 37V32",
        ].join(" ")}
      />
    </g>
  );
}

function DeogarhShikhara({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M8 190H168V168H138V114C133 74 117 42 88 26C59 42 43 74 38 114V168H8Z"
      />
      {/* Terraced jagatī, ascending steps, sanctum, curvilinear rekha spire, ribbed āmalaka & kalaśa */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M4 190H172V180H4Z",
          "M16 180V170H160V180",
          "M36 170V114H140V170",
          "M68 170V128H108V170 M62 128H114",
          "M36 114C41 78 57 44 76 26H100C119 44 135 78 140 114",
          "M72 22C72 17 79 14 88 14C97 14 104 17 104 22C104 26 97 28 88 28C79 28 72 26 72 22Z",
          "M83 14C82 9 85 5 88 1C91 5 94 9 93 14Z",
        ].join(" ")}
      />
      {/* Bhūmi tiers, miniature corner bhūmi-āmalakas, central gavākṣa spine, āmalaka ribs & niches */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M41 96H135 M47 78H129 M55 60H121 M64 43H112",
          "M78 114Q88 100 98 114 M79 96Q88 83 97 96 M80 78Q88 66 96 78 M81 60Q88 50 95 60 M82 43Q88 35 94 43",
          "M40 93A3.5 2.5 0 1 0 40 99 M136 93A3.5 2.5 0 1 1 136 99",
          "M46 75A3 2.5 0 1 0 46 81 M130 75A3 2.5 0 1 1 130 81",
          "M54 57A3 2.2 0 1 0 54 63 M122 57A3 2.2 0 1 1 122 63",
          "M79 26V16 M84 27V15 M88 28V14 M92 27V15 M97 26V16",
          "M74 170V135H102V170 M80 170V141H96V170",
          "M46 164V136Q54 128 62 136V164 M114 164V136Q122 128 130 136V164",
          "M72 190V180 M104 190V180 M76 185H100",
        ].join(" ")}
      />
    </g>
  );
}

function DhamekhStupa({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M8 190H168V178H154V120V86Q88 32 22 86V120V178H8Z"
      />
      {/* Cylindrical plinth, carved stone drum, tall hemispherical brick aṇḍa, harmikā & 3-tier chattrāvalī */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M4 190H172V178H4Z",
          "M18 178V120H158V178",
          "M28 120V88C28 54 55 38 88 38C121 38 148 54 148 88V120",
          "M72 39H104V28H72Z",
          "M88 28V7",
          "M75 21H101 M79 15H97 M83 10H93",
        ].join(" ")}
      />
      {/* Iconic geometric floral scroll frieze, 3 recessed Buddha niches, dome courses & vedikā railing */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M18 145H158 M18 133H158 M18 126H158",
          "M24 139L32 134L40 139L48 134L56 139L64 134L72 139L80 134L88 139L96 134L104 139L112 134L120 139L128 134L136 139L144 134L152 139",
          "M32 178V156Q43 145 54 156V178",
          "M77 178V156Q88 145 99 156V178",
          "M122 178V156Q133 145 144 156V178",
          "M38 178V160Q43 154 48 160V178 M83 178V160Q88 154 93 160V178 M128 178V160Q133 154 138 160V178",
          "M28 102H148 M33 84H143",
          "M78 39V28 M88 39V28 M98 39V28",
        ].join(" ")}
      />
    </g>
  );
}

function AjantaCaitya({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M10 190V116C10 82 44 66 80 56C116 66 150 82 150 116V190Z"
      />
      {/* Ogee kūḍu rock-cut façade, four-pillar portico, horseshoe gavākṣa window & arched sanctuary */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M8 190V116C8 84 36 68 68 62C75 60 78 57 80 51C82 57 85 60 92 62C124 68 152 84 152 116V190",
          "M22 190V134H138V190",
          "M16 134H144V126H16Z",
          "M48 190V134 M112 190V134",
          "M52 114C48 84 62 70 80 68C98 70 112 84 108 114",
          "M44 114H116",
          "M66 190V152Q80 140 94 152V190",
        ].join(" ")}
      />
      {/* Timber barrel-vault ribs, flanking bodhisattva niches & inner rock-cut votive stūpa */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M61 114C59 93 68 82 80 80C92 82 101 93 99 114",
          "M80 68V80 M62 88L71 94 M98 88L89 94 M55 102L66 104 M105 102L94 104",
          "M28 184V154Q35 147 42 154V184 M118 184V154Q125 147 132 154V184",
          "M72 190V172Q80 160 88 172V190 M76 164H84V160H76Z M80 160V154",
          "M44 140H52 M108 140H116",
        ].join(" ")}
      />
    </g>
  );
}

function MahabodhiTower({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x}, 0)`}>
      <path
        className={styles.monumentFill}
        d="M8 190H108V172H94L72 34H44L22 172H8Z"
      />
      {/* Terraced plinth, corner miniature śikharas, straight-edged pyramidal spire, āmalaka & stūpa finial */}
      <path
        className={styles.monumentLine}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M4 190H112V174H4Z",
          "M18 174L44 36H72L98 174",
          "M43 32C43 28 49 25 58 25C67 25 73 28 73 32C73 35 67 37 58 37C49 37 43 35 43 32Z",
          "M51 25C51 17 54 12 58 7C62 12 65 17 65 25Z",
          "M46 174V146Q58 136 70 146V174",
          "M10 174L14 142H20L24 174",
          "M92 174L96 142H102L106 174",
        ].join(" ")}
      />
      {/* Horizontal niche stories, arched Buddha bays & corner finials */}
      <path
        className={styles.monumentDetail}
        pathLength={1}
        style={{ animationDelay: delay }}
        d={[
          "M23 148H93 M27 124H89 M31 100H85 M35 78H81 M39 56H77",
          "M50 124V106Q58 100 66 106V124 M52 78V62Q58 57 64 62V78",
          "M34 148V130 M82 148V130 M38 100V84 M78 100V84",
          "M54 36V26 M58 37V25 M62 36V26",
          "M17 142V135 M99 142V135",
        ].join(" ")}
      />
    </g>
  );
}

function HorizonDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      <linearGradient id={`${idPrefix}-stroke`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f6e3b4" stopOpacity="0.92" />
        <stop offset="52%" stopColor="#d5b06b" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#9b7334" stopOpacity="0.46" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-detail`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#efd8a1" stopOpacity="0.68" />
        <stop offset="100%" stopColor="#b08742" stopOpacity="0.34" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-fill`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e5c17b" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#9b7334" stopOpacity="0.02" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-ground`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#d5b06b" stopOpacity="0" />
        <stop offset="10%" stopColor="#d5b06b" stopOpacity="0.45" />
        <stop offset="50%" stopColor="#f3dca7" stopOpacity="0.58" />
        <stop offset="90%" stopColor="#d5b06b" stopOpacity="0.45" />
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
        viewBox="0 0 1036 196"
        preserveAspectRatio="xMidYMax meet"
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
        <SanchiTemple x={16} delay="0.2s" />
        <MehrauliPillar x={234} delay="0.35s" />
        <DeogarhShikhara x={308} delay="0.5s" />
        <DhamekhStupa x={520} delay="0.65s" />
        <AjantaCaitya x={720} delay="0.8s" />
        <MahabodhiTower x={904} delay="0.95s" />
        <path className={styles.ground} pathLength={1} d="M0 191H1036" />
      </svg>

      {/* Mobile frieze: four complete, uncropped hero monuments evenly framed inside the brass border */}
      <svg
        className={`${styles.horizon} ${styles.horizonMobile}`}
        viewBox="0 0 624 196"
        preserveAspectRatio="xMidYMax meet"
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
        <MehrauliPillar x={12} delay="0.25s" />
        <DeogarhShikhara x={72} delay="0.4s" />
        <DhamekhStupa x={266} delay="0.55s" />
        <AjantaCaitya x={452} delay="0.7s" />
        <path className={styles.ground} pathLength={1} d="M0 191H624" />
      </svg>
    </div>
  );
}
