"use client";

import { Marker } from "@vis.gl/react-maplibre";
import { memo } from "react";
import type { City } from "@/data/cities";
import styles from "./AtlasMap.module.css";

type Props = {
  city: City;
  selected: boolean;
  onSelect: (id: string) => void;
};

// Memoised so a selection change re-renders only the two markers whose `selected` flips.
export default memo(function CityMarker({ city, selected, onSelect }: Props) {
  return (
    <Marker longitude={city.coordinates[0]} latitude={city.coordinates[1]} anchor="center">
      <button
        type="button"
        className={styles.city}
        data-city-marker
        data-tier={city.tier}
        data-label-side={city.labelSide}
        data-selected={selected}
        aria-label={`${city.name}, ${city.state}`}
        aria-pressed={selected}
        onClick={() => onSelect(city.id)}
      >
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.cityName} aria-hidden="true">
          {city.name}
        </span>
      </button>
    </Marker>
  );
});
