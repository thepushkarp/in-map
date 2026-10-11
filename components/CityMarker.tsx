"use client";

import { Marker } from "@vis.gl/react-maplibre";
import { memo } from "react";
import type { City } from "@/data/cities";
import styles from "./AtlasMap.module.css";

type Props = {
  city: City;
  selected: boolean;
  /** Called with the city's id to select it, or null to close it again. */
  onSelect: (id: string | null) => void;
};

// Memoised so a selection change re-renders only the two markers whose `selected` flips.
export default memo(function CityMarker({ city, selected, onSelect }: Props) {
  return (
    <Marker longitude={city.coordinates[0]} latitude={city.coordinates[1]} anchor="center">
      <button
        type="button"
        className={styles.city}
        data-city-marker
        data-city-id={city.id}
        data-tier={city.tier}
        data-label-side={city.labelSide}
        data-selected={selected}
        aria-label={city.state === city.name ? city.name : `${city.name}, ${city.state}`}
        aria-pressed={selected}
        onClick={() => onSelect(selected ? null : city.id)}
      >
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.cityName} data-map-label aria-hidden="true">
          {city.name}
        </span>
      </button>
    </Marker>
  );
});
