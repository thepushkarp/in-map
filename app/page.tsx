import { Suspense } from "react";
import AtlasClient from "@/components/AtlasClient";
import { loadPublishedCatalogue } from "@/lib/catalogue-store";
import styles from "./page.module.css";

async function AtlasLoader() {
  const { catalogue, versionHash } = await loadPublishedCatalogue();
  return <AtlasClient initialCatalogue={catalogue} versionHash={versionHash} />;
}

export default function Page() {
  return (
    <main>
      {/* First in the DOM so the page title is read before the map; rendered as a freestanding engraved cartouche. */}
      <header className={styles.cartouche}>
        <div className={styles.cartoucheInner}>
          <h1>Atlas of the Gupta Age</h1>
          <p className={styles.atlasMeta}>130 monuments · 319–675 CE</p>
          {/* Sourced Gupta Brahmi excerpt: "Śrī-Candragupta" from the Udayagiri Cave 6 inscription, GE 82 (401 CE), Fleet CII III no. 3, line 2. */}
          <p className={styles.brahmiBanner} aria-hidden="true">
            <span className={styles.brassRule} />
            <span className={styles.brahmi} lang="sa-Brah">
              {"\u{11030}\u{11046}\u{1102D}\u{1103B}\u{11018}\u{11026}\u{11046}\u{11024}\u{11046}\u{1102D}\u{11015}\u{1103C}\u{11027}\u{11046}\u{11022}"}
            </span>
            <span className={styles.brassRule} />
          </p>
          <p className={styles.brahmiCaption}>
            “Śrī-Candragupta” · Udayagiri Cave 6, GE 82 (401 CE)
          </p>
          <span className={styles.cartoucheDiamond} aria-hidden="true" />
        </div>
      </header>
      <Suspense
        fallback={
          <div className="map-loading" role="status">
            Drawing the map
          </div>
        }
      >
        <AtlasLoader />
      </Suspense>
    </main>
  );
}
