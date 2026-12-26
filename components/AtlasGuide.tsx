"use client";

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import {
  TOUR_STEPS,
  computeTourPopoverPosition,
  computeVirtualMapCenterRect,
  type AtlasGuideMode,
  type GuideRect,
  type TourTargetId,
} from "@/lib/atlas-guide";
import styles from "./AtlasGuide.module.css";

type Props = {
  mode: AtlasGuideMode | null;
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onStartTour: () => void;
  onBackToOverview: () => void;
  onClose: () => void;
  returnFocusToRef?: RefObject<HTMLButtonElement | null>;
};

const SPOTLIGHT_PAD = 6;
const DEFAULT_CARD_SIZE = { width: 344, height: 196 };

function measureTourTarget(targetId: TourTargetId): {
  rect: GuideRect;
  viewport: { width: number; height: number };
} {
  const viewport = {
    width: window.innerWidth,
    height: window.innerHeight,
  };

  if (targetId === "map-center") {
    return { rect: computeVirtualMapCenterRect(viewport), viewport };
  }

  let el: Element | null = null;
  if (targetId === "reign-timeline") {
    const root = document.querySelector('[data-tour-target="reign-timeline"]');
    const expanded = root?.getAttribute("data-expanded") === "true";
    el = expanded
      ? document.querySelector('[data-tour-target="reign-timeline-plate"]') ?? root
      : document.querySelector('[data-tour-target="reign-timeline-pill"]') ?? root;
  } else {
    el = document.querySelector(`[data-tour-target="${targetId}"]`);
  }

  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return {
        rect: {
          left: Math.round(r.left),
          top: Math.round(r.top),
          width: Math.round(r.width),
          height: Math.round(r.height),
        },
        viewport,
      };
    }
  }

  return { rect: computeVirtualMapCenterRect(viewport), viewport };
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
}

export default function AtlasGuide({
  mode,
  stepIndex,
  onChangeStep,
  onStartTour,
  onBackToOverview,
  onClose,
  returnFocusToRef,
}: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const primaryBtnRef = useRef<HTMLButtonElement>(null);
  const [tourLayout, setTourLayout] = useState<{
    target: GuideRect;
    viewport: { width: number; height: number };
    cardSize: { width: number; height: number };
  } | null>(null);

  const clampedStep = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
  const activeStep = TOUR_STEPS[clampedStep] ?? TOUR_STEPS[0];

  const handleClose = useCallback(() => {
    onClose();
    const target = returnFocusToRef?.current;
    if (target) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, [onClose, returnFocusToRef]);

  // Move focus cleanly into the active dialog when opened or when switching modes.
  useEffect(() => {
    if (!mode) return;
    const frame = window.requestAnimationFrame(() => {
      primaryBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mode]);

  // Measure target rect and tour card size whenever in tour mode or viewport resizes.
  useEffect(() => {
    if (mode !== "tour") return;
    const update = () => {
      const { rect, viewport } = measureTourTarget(activeStep.id);
      const cardEl = dialogRef.current;
      const cardRect = cardEl?.getBoundingClientRect();
      const cardSize =
        cardRect && cardRect.width > 0 && cardRect.height > 0
          ? { width: Math.round(cardRect.width), height: Math.round(cardRect.height) }
          : {
              width: Math.min(352, viewport.width - 24),
              height: DEFAULT_CARD_SIZE.height,
            };
      setTourLayout({ target: rect, viewport, cardSize });
    };

    const frame = window.requestAnimationFrame(update);
    const secondFrame = window.setTimeout(update, 90);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(secondFrame);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, [mode, activeStep.id]);

  // Capture-phase keyboard handling: Esc closes, arrows step tour, Tab traps focus inside dialog.
  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
        return;
      }

      if (mode === "tour") {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          event.stopPropagation();
          if (clampedStep < TOUR_STEPS.length - 1) {
            onChangeStep(clampedStep + 1);
          } else {
            handleClose();
          }
          return;
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          event.stopPropagation();
          if (clampedStep > 0) {
            onChangeStep(clampedStep - 1);
          } else {
            onBackToOverview();
          }
          return;
        }
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !dialogRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialogRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [mode, clampedStep, handleClose, onChangeStep, onBackToOverview]);

  if (!mode) return null;

  if (mode === "overview") {
    return (
      <div
        className={styles.backdrop}
        onClick={(event) => {
          if (event.target === event.currentTarget) handleClose();
        }}
      >
        <div
          ref={dialogRef}
          className={styles.overviewPlate}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className={styles.overviewInner}>
            <div className={styles.overviewHeader}>
              <div>
                <p className={styles.eyebrow}>Reader’s Key · 130 Monuments · 319–675 CE</p>
                <h2 id={titleId} className={styles.overviewTitle}>
                  Navigating Gupta India
                </h2>
                <p className={styles.overviewSubtitle}>
                  Explore stone temples, rock-cut caves, stupas, and dated inscriptions across the
                  subcontinent.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeButton}
                aria-label="Close atlas guide"
                onClick={handleClose}
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                  <path
                    d="M5 5l10 10M15 5L5 15"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </button>
            </div>

            <div className={styles.guideGrid}>
              <article className={styles.guideCard}>
                <div className={styles.guideGlyph} aria-hidden="true">
                  <svg viewBox="0 0 36 36" width="32" height="32">
                    <circle
                      cx="12"
                      cy="14"
                      r="8.5"
                      fill="#fbf6ea"
                      stroke="#9e3223"
                      strokeWidth="1.6"
                    />
                    <text
                      x="12"
                      y="17.2"
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#1a1612"
                      fontFamily="Georgia, serif"
                    >
                      15
                    </text>
                    <path
                      d="M19 28h13v-2H19v2Zm1.5-2V19h10v7h-10Zm-1-7 6-5.5 6 5.5h-12Z"
                      fill="#c2905c"
                      stroke="#3b2c1e"
                      strokeWidth="1.1"
                      strokeLinejoin="round"
                    />
                    <rect x="24" y="21.5" width="3" height="4.5" fill="#3b2c1e" />
                  </svg>
                </div>
                <div className={styles.guideCardCopy}>
                  <h3 className={styles.guideCardTitle}>Clusters &amp; 3D Miniatures</h3>
                  <p className={styles.guideCardText}>
                    Click numbered seals to expand clusters. Click a monument to glide into its 3D
                    miniature, then click again for photos, dating, and Brahmi records.
                  </p>
                </div>
              </article>

              <article className={styles.guideCard}>
                <div className={styles.guideGlyph} aria-hidden="true">
                  <svg viewBox="0 0 36 36" width="32" height="32">
                    <circle
                      cx="18"
                      cy="18"
                      r="12"
                      fill="#efe0b7"
                      stroke="#b2832b"
                      strokeWidth="1.6"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="9.2"
                      fill="none"
                      stroke="#9e3223"
                      strokeWidth="0.9"
                      strokeDasharray="1.8 1.8"
                    />
                    <path
                      d="M18 11.5v13M11.5 18h13"
                      stroke="#8a5f19"
                      strokeWidth="1.15"
                      strokeLinecap="round"
                    />
                    <circle cx="18" cy="18" r="2.6" fill="#9e3223" />
                  </svg>
                </div>
                <div className={styles.guideCardCopy}>
                  <h3 className={styles.guideCardTitle}>Reigns &amp; Empire Extents</h3>
                  <p className={styles.guideCardText}>
                    Open <strong>Explore reigns</strong> along the bottom to step through ruler
                    gold coins from 319 to 675 CE and see approximate Gupta and neighbour realms.
                  </p>
                </div>
              </article>

              <article className={styles.guideCard}>
                <div className={styles.guideGlyph} aria-hidden="true">
                  <svg viewBox="0 0 36 36" width="32" height="32">
                    <circle cx="10" cy="18" r="4.6" fill="#9e3223" stroke="#f7f1e3" strokeWidth="1.2" />
                    <circle cx="18" cy="18" r="4.6" fill="#385266" stroke="#f7f1e3" strokeWidth="1.2" />
                    <circle cx="26" cy="18" r="4.6" fill="#6e3e5b" stroke="#f7f1e3" strokeWidth="1.2" />
                    <path
                      d="M8 27h20"
                      stroke="#9b835b"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                    />
                    <path
                      d="M11 10h14"
                      stroke="#d0bfa0"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div className={styles.guideCardCopy}>
                  <h3 className={styles.guideCardTitle}>Search, Filter &amp; Era Key</h3>
                  <p className={styles.guideCardText}>
                    Search any site or city (press <kbd className={styles.kbd}>/</kbd>) or open{" "}
                    <strong>Filter sites</strong>. Outlines mark{" "}
                    <span className={styles.eraGupta}>Imperial Gupta</span>,{" "}
                    <span className={styles.eraRegional}>Regional</span>, and{" "}
                    <span className={styles.eraLater}>Post-Gupta</span>.
                  </p>
                </div>
              </article>

              <article className={styles.guideCard}>
                <div className={styles.guideGlyph} aria-hidden="true">
                  <svg viewBox="0 0 36 36" width="32" height="32">
                    <path
                      d="M7 24.5 11.5 15h13L29 24.5H7Z"
                      fill="#ede3cf"
                      stroke="#52493d"
                      strokeWidth="1.4"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M18 7.5 22 13h-8l4-5.5Z"
                      fill="#9e3223"
                    />
                    <path
                      d="M18 13v7.5"
                      stroke="#9e3223"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div className={styles.guideCardCopy}>
                  <h3 className={styles.guideCardTitle}>Navigate &amp; Tilt in 3D</h3>
                  <p className={styles.guideCardText}>
                    Drag to pan; right-drag (or two-finger drag) to tilt and rotate. Toggle{" "}
                    <strong>3D / 2D</strong>, click <strong>Random</strong> to wander, or click{" "}
                    <strong>?</strong> anytime.
                  </p>
                </div>
              </article>
            </div>

            <div className={styles.overviewFooter}>
              <div className={styles.overviewActions}>
                <button
                  ref={primaryBtnRef}
                  type="button"
                  className={styles.primaryButton}
                  onClick={handleClose}
                >
                  Start exploring
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={onStartTour}
                >
                  Take a 4-step tour
                </button>
              </div>
              <p className={styles.shortcutHint}>
                <kbd className={styles.kbd}>/</kbd> Search · <kbd className={styles.kbd}>Esc</kbd>{" "}
                Close
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Interactive 4-step tour mode
  const fallbackViewport =
    typeof window !== "undefined"
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 800 };
  const activeLayout = tourLayout ?? {
    target: computeVirtualMapCenterRect(fallbackViewport),
    viewport: fallbackViewport,
    cardSize: {
      width: Math.min(352, fallbackViewport.width - 24),
      height: DEFAULT_CARD_SIZE.height,
    },
  };

  const holeLeft = Math.max(4, activeLayout.target.left - SPOTLIGHT_PAD);
  const holeTop = Math.max(4, activeLayout.target.top - SPOTLIGHT_PAD);
  const holeWidth = Math.min(
    activeLayout.viewport.width - holeLeft - 4,
    activeLayout.target.width + SPOTLIGHT_PAD * 2,
  );
  const holeHeight = Math.min(
    activeLayout.viewport.height - holeTop - 4,
    activeLayout.target.height + SPOTLIGHT_PAD * 2,
  );

  const popoverPos = computeTourPopoverPosition(
    { left: holeLeft, top: holeTop, width: holeWidth, height: holeHeight },
    activeLayout.cardSize,
    activeLayout.viewport,
    activeStep.preferredSide,
  );

  const vw = activeLayout.viewport.width;
  const vh = activeLayout.viewport.height;
  const veilPath = `M0 0H${vw}V${vh}H0ZM${holeLeft} ${holeTop}H${holeLeft + holeWidth}V${holeTop + holeHeight}H${holeLeft}Z`;
  const isLastStep = clampedStep === TOUR_STEPS.length - 1;

  return (
    <div
      className={styles.tourLayer}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <svg
        className={styles.tourVeil}
        viewBox={`0 0 ${vw} ${vh}`}
        width={vw}
        height={vh}
        aria-hidden="true"
      >
        <path d={veilPath} fill="rgba(22, 17, 11, 0.34)" fillRule="evenodd" />
      </svg>

      <div
        className={styles.spotlightRing}
        style={{
          left: `${holeLeft}px`,
          top: `${holeTop}px`,
          width: `${holeWidth}px`,
          height: `${holeHeight}px`,
        }}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        className={styles.tourCard}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          left: `${popoverPos.left}px`,
          top: `${popoverPos.top}px`,
        }}
      >
        <div className={styles.tourHeader}>
          <div className={styles.tourMeta}>
            <span className={styles.tourCounter}>
              Step {clampedStep + 1} of {TOUR_STEPS.length}
            </span>
            <span className={styles.tourPips} aria-hidden="true">
              {TOUR_STEPS.map((step, i) => (
                <span
                  key={step.id}
                  className={styles.tourPip}
                  data-state={
                    i === clampedStep ? "active" : i < clampedStep ? "done" : "upcoming"
                  }
                />
              ))}
            </span>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            aria-label="Close atlas tour"
            onClick={handleClose}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </button>
        </div>

        <h2 id={titleId} className={styles.tourTitle}>
          {activeStep.title}
        </h2>
        <p className={styles.tourBody}>{activeStep.body}</p>

        <div className={styles.tourFooter}>
          <div className={styles.tourFooterLeft}>
            {clampedStep === 0 ? (
              <button
                type="button"
                className={styles.textButton}
                onClick={onBackToOverview}
              >
                Overview
              </button>
            ) : (
              <button
                type="button"
                className={styles.textButton}
                onClick={() => onChangeStep(clampedStep - 1)}
              >
                Back
              </button>
            )}
            <button type="button" className={styles.skipButton} onClick={handleClose}>
              Skip
            </button>
          </div>
          <button
            ref={primaryBtnRef}
            type="button"
            className={styles.primaryButton}
            onClick={() => {
              if (isLastStep) handleClose();
              else onChangeStep(clampedStep + 1);
            }}
          >
            {isLastStep ? "Finish" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
