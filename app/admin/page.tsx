import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { isAdminAuthConfigured, isAdminAuthenticated } from "@/lib/admin-auth";
import { loadAdminCatalogue, type AdminCatalogueResult } from "@/lib/catalogue-store";
import AdminLogin from "./AdminLogin";
import AdminStudio from "./AdminStudio";
import styles from "./AdminStudio.module.css";

async function AdminGate() {
  // Ensure auth config & cookies are always evaluated at request time, never frozen at build time.
  await connection();
  const authConfig = isAdminAuthConfigured();
  const authed = authConfig.ok ? await isAdminAuthenticated() : false;

  if (!authed) {
    return (
      <AdminLogin
        configured={authConfig.ok}
        configMessage={authConfig.ok ? null : authConfig.reason}
      />
    );
  }

  let initialData: AdminCatalogueResult | null = null;
  let loadError: string | null = null;
  try {
    initialData = await loadAdminCatalogue();
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "Could not load the live catalogue from storage.";
  }

  if (initialData) {
    return <AdminStudio key={initialData.headSha} initialData={initialData} />;
  }

  return (
    <div className={styles.loginShell}>
      <div className={styles.loginCard}>
        <p className={styles.loginEyebrow}>Curator Studio · Connection Error</p>
        <h1 className={styles.loginTitle}>Unable to load live catalogue</h1>
        <p className={styles.loginHint}>{loadError}</p>
        <p className={styles.loginHint}>
          Editing is disabled until the live repository state can be read, preventing stale overwrites.
        </p>
        <div className={styles.loginActions}>
          <a href="/admin" className={styles.primaryButton}>
            Retry connection
          </a>
          <Link href="/" className={styles.ghostButton}>
            Return to Atlas
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.loginShell}>
          <p className={styles.loadingText}>Opening Curator Studio…</p>
        </div>
      }
    >
      <AdminGate />
    </Suspense>
  );
}
