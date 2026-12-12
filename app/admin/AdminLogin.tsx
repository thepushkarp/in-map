"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import styles from "./AdminStudio.module.css";

type Props = {
  configured: boolean;
  configMessage: string | null;
};

export default function AdminLogin({ configured, configMessage }: Props) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!configured || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Unable to sign in.");
        setSubmitting(false);
        return;
      }
      // Full document reload ensures a clean server render and fresh Activity state.
      window.location.reload();
    } catch {
      setError("Network error while signing in. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.loginShell}>
      <div className={styles.loginCard}>
        <p className={styles.loginEyebrow}>Atlas of the Gupta Age</p>
        <h1 className={styles.loginTitle}>Curator Studio</h1>
        <p className={styles.loginHint}>
          Edit sites, map placements, architectural motifs, motives, photos, and bibliography — changes
          commit to GitHub and update the live atlas automatically.
        </p>

        {!configured ? (
          <div className={styles.alertError} role="alert">
            <strong>Server configuration required:</strong> {configMessage}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.loginForm}>
            <label className={styles.fieldLabel} htmlFor="admin-passcode">
              Curator passcode
            </label>
            <input
              id="admin-passcode"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter shared passcode"
              className={styles.input}
            />
            {error ? (
              <p className={styles.alertError} role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className={styles.primaryButton} disabled={submitting}>
              {submitting ? "Signing in…" : "Enter Curator Studio"}
            </button>
          </form>
        )}

        <div className={styles.loginFooter}>
          <Link href="/" className={styles.textLink}>
            ← Back to Atlas of the Gupta Age
          </Link>
        </div>
      </div>
    </div>
  );
}
