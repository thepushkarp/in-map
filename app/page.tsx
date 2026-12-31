import type { Metadata } from "next";
import { Suspense } from "react";
import AtlasClient from "@/components/AtlasClient";
import BrahmiExplorer from "@/components/BrahmiExplorer";
import { loadPublishedCatalogue } from "@/lib/catalogue-store";
import styles from "./page.module.css";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

async function AtlasLoader() {
  const { catalogue, versionHash } = await loadPublishedCatalogue();
  return <AtlasClient initialCatalogue={catalogue} versionHash={versionHash} />;
}

export default function Page() {
  return (
    <main>
      {/* First in the DOM so the page title is read before the map. A slim ivory title bar:
          name and scope on the left, the Brahmi excerpt in the centre (a click reads it letter by letter and leads to the cave);
          the search, site-type selector and menu are placed over its right side by the atlas itself. */}
      <header className={styles.siteHeader}>
        <div className={styles.brand}>
          <h1>Remnants of the Gupta Age</h1>
          <p className={styles.atlasPeriod}>Monuments and inscriptions · 319–675 CE</p>
        </div>
        {/* Sourced Gupta Brahmi excerpt: "Śrī-Candragupta" from the Udayagiri Cave 6 inscription, GE 82 (401 CE), Fleet CII III no. 3, line 2. */}
        <BrahmiExplorer
          triggerClassName={styles.brahmiLink}
          brahmiClassName={styles.brahmi}
          captionClassName={styles.brahmiCaption}
        />
        <div className={styles.toolsSpace} aria-hidden="true" />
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
