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
      {/* First in the DOM so the page title is read before the map; its position is fixed in CSS. */}
      <header className={styles.title}>
        {/* Guptakālaḥ ("the Gupta Age") in Unicode Brahmi script. */}
        <p className={styles.brahmi} lang="sa-Brah" aria-hidden="true">
          {"\u{11015}\u{1103C}\u{11027}\u{11046}\u{11022}\u{11013}\u{11038}\u{1102E}\u{11002}"}
        </p>
        <h1>Atlas of the Gupta Age</h1>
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
