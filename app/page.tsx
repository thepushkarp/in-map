import AtlasClient from "@/components/AtlasClient";
import styles from "./page.module.css";

export default function Page() {
  return (
    <main>
      <AtlasClient />
      <header className={styles.title}>
        <h1>Gupta Atlas</h1>
        <p>Base map prototype. Cities now, Gupta-period sites next.</p>
      </header>
    </main>
  );
}
