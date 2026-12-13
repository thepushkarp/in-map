"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { SiteImage } from "@/lib/catalogue";
import styles from "./PhotoLightbox.module.css";

export type LightboxPhoto = {
  id: "main" | "detail";
  label: string;
  image: SiteImage;
};

type Props = {
  siteName: string;
  photos: readonly LightboxPhoto[];
  activeId: "main" | "detail";
  onSelectId: (id: "main" | "detail") => void;
  onClose: () => void;
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function PhotoLightbox({
  siteName,
  photos,
  activeId,
  onSelectId,
  onClose,
}: Props) {
  const [zoomedSize, setZoomedSize] = useState<{ width: number; height: number } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const current = photos.find((p) => p.id === activeId) ?? photos[0];
  const zoomed = zoomedSize !== null;

  // Focus the close button only once on initial mount so switching photos never yanks focus.
  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  const toggleZoom = useCallback(() => {
    if (zoomedSize !== null) {
      setZoomedSize(null);
      return;
    }
    const img = imgRef.current;
    if (!img || !img.clientWidth || !img.clientHeight) {
      setZoomedSize({ width: 1200, height: 900 });
      return;
    }
    const nextWidth = Math.round(img.clientWidth * 2);
    const nextHeight = Math.round(img.clientHeight * 2);
    setZoomedSize({ width: nextWidth, height: nextHeight });

    window.requestAnimationFrame(() => {
      const wrap = canvasWrapRef.current;
      if (!wrap) return;
      wrap.scrollLeft = Math.max(0, Math.round((wrap.scrollWidth - wrap.clientWidth) / 2));
      wrap.scrollTop = Math.max(0, Math.round((wrap.scrollHeight - wrap.clientHeight) / 2));
    });
  }, [zoomedSize]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
        return;
      }

      if (event.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !dialog.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialog.contains(active)) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (!zoomed && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        if (photos.length <= 1) return;
        event.preventDefault();
        const delta = event.key === "ArrowLeft" ? -1 : 1;
        const idx = photos.findIndex((p) => p.id === activeId);
        const next = photos[(idx + delta + photos.length) % photos.length];
        if (next) {
          setZoomedSize(null);
          onSelectId(next.id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activeId, onClose, onSelectId, photos, zoomed]);

  if (!current || typeof document === "undefined") return null;

  const { image } = current;

  return createPortal(
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className={styles.dialog}>
        <div className={styles.stage} data-zoomed={zoomed || undefined}>
          <div className={styles.stageToolbar}>
            <div className={styles.switcher} role="group" aria-label="Photograph view">
              {photos.length > 1
                ? photos.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.switchBtn}
                      aria-pressed={item.id === current.id}
                      data-tooltip={
                        item.id === current.id
                          ? `Showing ${item.label.toLowerCase()}`
                          : `Switch to ${item.label.toLowerCase()} (← / →)`
                      }
                      onClick={() => {
                        setZoomedSize(null);
                        onSelectId(item.id);
                      }}
                    >
                      {item.label}
                    </button>
                  ))
                : <span className={styles.viewTag}>{current.label}</span>}
            </div>
            <div className={styles.toolbarActions}>
              <button
                type="button"
                className={styles.toolBtn}
                aria-pressed={zoomed}
                data-tooltip={zoomed ? "Fit photograph to frame" : "Zoom photograph to 2× detail"}
                onClick={toggleZoom}
              >
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M10.6 10.6 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  {zoomed ? (
                    <path d="M5 7h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                  ) : (
                    <path d="M7 5v4M5 7h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                  )}
                </svg>
                {zoomed ? "Fit (1×)" : "Zoom (2×)"}
              </button>
              <button
                ref={closeButtonRef}
                type="button"
                className={styles.closeBtn}
                onClick={onClose}
                aria-label="Close photograph viewer"
                data-tooltip="Close photograph viewer (Esc)"
              >
                <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
                  <path
                    d="M5 5l10 10M15 5L5 15"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </button>
            </div>
          </div>

          <div ref={canvasWrapRef} className={styles.canvasWrap} data-zoomed={zoomed || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={image.src}
              alt={image.caption || siteName}
              width={image.width}
              height={image.height}
              className={styles.image}
              data-zoomed={zoomed || undefined}
              data-tooltip={zoomed ? "Click to fit photograph to frame" : "Click to zoom to 2× detail"}
              style={
                zoomedSize
                  ? { width: `${zoomedSize.width}px`, height: `${zoomedSize.height}px` }
                  : undefined
              }
              onClick={toggleZoom}
            />
          </div>
        </div>

        <aside className={styles.metaRail} aria-label="Photograph caption and credits">
          <p className={styles.siteLabel}>{siteName}</p>
          <h2 id={titleId} className={styles.metaHeading}>
            {current.label}
          </h2>

          {image.caption ? <p className={styles.caption}>{image.caption}</p> : null}

          <dl className={styles.metaList}>
            {image.date ? (
              <div>
                <dt>Date</dt>
                <dd>{image.date}</dd>
              </div>
            ) : null}
            <div>
              <dt>Credit</dt>
              <dd>
                {image.creditUrl ? (
                  <a
                    href={image.creditUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip="Open photograph source and attribution in a new tab"
                  >
                    {image.credit} ↗
                  </a>
                ) : (
                  image.credit
                )}
              </dd>
            </div>
            <div>
              <dt>Licence</dt>
              <dd>
                {image.licenceUrl ? (
                  <a
                    href={image.licenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip={`Read ${image.licence} licence terms in a new tab`}
                  >
                    {image.licence} ↗
                  </a>
                ) : (
                  image.licence
                )}
              </dd>
            </div>
          </dl>

          <p className={styles.hint}>
            {photos.length > 1
              ? "Click the photograph for 2× detail zoom. Use ← / → to switch plates, or Esc to close."
              : "Click the photograph to toggle 2× detail zoom. Press Esc to close."}
          </p>
        </aside>
      </div>
    </div>,
    document.body,
  );
}
