import AtlasClient from "@/components/AtlasClient";
import styles from "./page.module.css";

export default function Page() {
  return (
    <main>
      {/* First in the DOM so the page title is read before the map; its position is fixed in CSS. */}
      <header className={styles.title}>
        <h1>Gupta Atlas</h1>
        <p>Base map prototype. Cities now, Gupta-period sites next.</p>
      </header>
      <AtlasClient />
    </main>
  );
}
