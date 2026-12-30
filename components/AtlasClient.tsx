"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { startAmbientAutoPlay } from "@/lib/ambient-audio";
import { afterAtlasPaint, measureAtlasTiming } from "@/lib/atlas-performance";
import type { CatalogueDocument } from "@/lib/catalogue";
import OpeningScreen from "./OpeningScreen";

function MapLoading() {
  return (
    <div className="map-loading" role="status">
      Drawing the map
    </div>
  );
}

// MapLibre needs WebGL and `window`, so the map is client-only and its bundle stays out of the
// initial page. `ssr: false` is only allowed in a Client Component, hence this wrapper.
const AtlasMap = dynamic(() => import("./AtlasMap"), { ssr: false, loading: MapLoading });

type Props = {
  initialCatalogue: CatalogueDocument;
  versionHash: string;
};

const subscribeNever = () => () => {};
/**
 * True when the reader followed a direct link to one site (`?site=`).
 * The page head sets the attribute before the first paint (see app/layout.tsx).
 */
const introSkippedOnClient = () => document.documentElement.dataset.intro === "skip";
const introSkippedOnServer = () => false;

export default function AtlasClient({ initialCatalogue, versionHash }: Props) {
  const introSkipped = useSyncExternalStore(subscribeNever, introSkippedOnClient, introSkippedOnServer);
  const [mapDrawn, setMapDrawn] = useState(false);
  const [openingRevealed, setOpeningRevealed] = useState(false);
  const [openingGone, setOpeningGone] = useState(false);

  // Attempt unmuted looped audio immediately on mount and arm synchronous gesture listeners
  // from the very first paint (even while AtlasMap is still loading its dynamic chunk).
  useEffect(() => {
    startAmbientAutoPlay();
  }, []);

  useEffect(() => {
    if (!introSkipped && mapDrawn && openingGone) {
      return afterAtlasPaint(() => measureAtlasTiming("atlas.map_ready"));
    }
  }, [introSkipped, mapDrawn, openingGone]);

  const handleMapDrawn = useCallback(() => setMapDrawn(true), []);
  const handleReveal = useCallback(() => {
    setOpeningRevealed(true);
  }, []);
  const handleGone = useCallback(() => setOpeningGone(true), []);

  return (
    <>
      {/* The opening is part of the first HTML, so it is on screen while the map's code loads. */}
      {!introSkipped && !openingGone ? (
        <OpeningScreen ready={mapDrawn} onReveal={handleReveal} onGone={handleGone} />
      ) : null}
      {/* AtlasMap reads the URL (`?site=`); during prerender that suspends up to this boundary. */}
      <Suspense fallback={<MapLoading />}>
        <AtlasMap
          catalogue={initialCatalogue}
          versionHash={versionHash}
          openingRevealed={openingRevealed}
          onMapDrawn={handleMapDrawn}
        />
      </Suspense>
    </>
  );
}
