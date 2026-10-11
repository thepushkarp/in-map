import AtlasClient from "@/components/AtlasClient";
import styles from "./page.module.css";

export default function Page() {
  return (
    <main>
      {/* First in the DOM so the page title is read before the map; its position is fixed in CSS. */}
      <header className={styles.title}>
        <h1>Indian Subcontinent Atlas</h1>
      </header>
      <AtlasClient />
    </main>
  );
}
