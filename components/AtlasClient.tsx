"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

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

export default function AtlasClient() {
  // AtlasMap reads the URL (`?place=`); during prerender that suspends up to this boundary.
  return (
    <Suspense fallback={<MapLoading />}>
      <AtlasMap />
    </Suspense>
  );
}
