"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useState, useSyncExternalStore } from "react";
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
  const [audioUnlockSignal, setAudioUnlockSignal] = useState(0);

  const handleMapDrawn = useCallback(() => setMapDrawn(true), []);
  const handleReveal = useCallback((fromUserGesture: boolean) => {
    setOpeningRevealed(true);
    if (fromUserGesture) setAudioUnlockSignal((n) => n + 1);
  }, []);
  const handleGone = useCallback(() => setOpeningGone(true), []);

  return (
    <>
      {/* The opening is part of the first HTML, so it is on screen while the map's code loads. */}
      {!introSkipped && !openingGone ? (
        <OpeningScreen
          siteCount={initialCatalogue.sites.length}
          ready={mapDrawn}
          onReveal={handleReveal}
          onGone={handleGone}
        />
      ) : null}
      {/* AtlasMap reads the URL (`?site=`); during prerender that suspends up to this boundary. */}
      <Suspense fallback={<MapLoading />}>
        <AtlasMap
          catalogue={initialCatalogue}
          versionHash={versionHash}
          openingRevealed={openingRevealed}
          audioUnlockSignal={audioUnlockSignal}
          onMapDrawn={handleMapDrawn}
        />
      </Suspense>
    </>
  );
}
