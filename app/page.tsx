import Link from "next/link";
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
      {/* First in the DOM so the page title is read before the map. A slim ivory title bar:
          name and scope on the left, the Brahmi excerpt in the centre (it opens the cave it comes from);
          the search, site-type selector and menu are placed over its right side by the atlas itself. */}
      <header className={styles.siteHeader}>
        <div className={styles.brand}>
          <h1>Gupta India</h1>
          <p className={styles.atlasPeriod}>Archaeological remains · 319–675 CE</p>
        </div>
        {/* Sourced Gupta Brahmi excerpt: "Śrī-Candragupta" from the Udayagiri Cave 6 inscription, GE 82 (401 CE), Fleet CII III no. 3, line 2. */}
        <Link
          className={styles.brahmiLink}
          href="/?site=022"
          aria-label="Śrī-Candragupta, from the inscription of Udayagiri Cave 6. Open the cave’s entry"
        >
          <span className={styles.brahmi} lang="sa-Brah" aria-hidden="true">
            {"\u{11030}\u{11046}\u{1102D}\u{1103B}\u{11018}\u{11026}\u{11046}\u{11024}\u{11046}\u{1102D}\u{11015}\u{1103C}\u{11027}\u{11046}\u{11022}"}
          </span>
          <span className={styles.brahmiCaption} aria-hidden="true">
            Śrī-Candragupta · Udayagiri, Cave 6
          </span>
        </Link>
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
