"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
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

function resolveTourTargetElement(targetId: TourTargetId): Element | null {
  if (targetId === "map-center") return null;
  if (targetId === "reign-timeline") {
    const root = document.querySelector('[data-tour-target="reign-timeline"]');
    const expanded = root?.getAttribute("data-expanded") === "true";
    return expanded
      ? (document.querySelector('[data-tour-target="reign-timeline-plate"]') ?? root)
      : (document.querySelector('[data-tour-target="reign-timeline-pill"]') ?? root);
  }
  return document.querySelector(`[data-tour-target="${targetId}"]`);
}

type MeasuredTourLayout = {
  dialogRect: GuideRect;
  safeRect: GuideRect;
  targetInDialog: GuideRect;
  cardSize: { width: number; height: number };
};

function measureTourLayout(
  targetId: TourTargetId,
  modalEl: HTMLDialogElement | null,
  safeBoxEl: HTMLDivElement | null,
  cardEl: HTMLDivElement | null,
): MeasuredTourLayout {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const mRect = modalEl?.getBoundingClientRect();
  const dialogRect: GuideRect =
    mRect && mRect.width > 0 && mRect.height > 0
      ? { left: mRect.left, top: mRect.top, width: mRect.width, height: mRect.height }
      : { left: 0, top: 0, width: vw, height: vh };

  const sRect = safeBoxEl?.getBoundingClientRect();
  const safeRect: GuideRect =
    sRect && sRect.width > 0 && sRect.height > 0
      ? { left: sRect.left, top: sRect.top, width: sRect.width, height: sRect.height }
      : dialogRect;

  let targetInDialog: GuideRect;
  const el = resolveTourTargetElement(targetId);
  const elRect = el?.getBoundingClientRect();
  if (elRect && elRect.width > 0 && elRect.height > 0) {
    targetInDialog = {
      left: Math.round(elRect.left - dialogRect.left),
      top: Math.round(elRect.top - dialogRect.top),
      width: Math.round(elRect.width),
      height: Math.round(elRect.height),
    };
  } else {
    targetInDialog = computeVirtualMapCenterRect({
      width: Math.round(dialogRect.width),
      height: Math.round(dialogRect.height),
    });
  }

  const cRect = cardEl?.getBoundingClientRect();
  const cardSize =
    cRect && cRect.width > 0 && cRect.height > 0
      ? { width: Math.round(cRect.width), height: Math.round(cRect.height) }
      : {
          width: Math.min(352, Math.max(200, Math.round(safeRect.width - 24))),
          height: DEFAULT_CARD_SIZE.height,
        };

  return { dialogRect, safeRect, targetInDialog, cardSize };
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
  const modalRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const overviewBodyRef = useRef<HTMLDivElement>(null);
  const tourSafeBoxRef = useRef<HTMLDivElement>(null);
  const tourCardRef = useRef<HTMLDivElement>(null);
  const backdropPointerDownRef = useRef(false);
  const [tourLayout, setTourLayout] = useState<MeasuredTourLayout | null>(null);

  const clampedStep = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
  const activeStep = TOUR_STEPS[clampedStep] ?? TOUR_STEPS[0];

  // Open/close one persistent native <dialog>, reset scroll to top, and focus heading without scrolling.
  useLayoutEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;

    if (!mode) {
      if (modal.open) {
        modal.close();
        const trigger = returnFocusToRef?.current;
        if (trigger?.isConnected && !trigger.disabled && !trigger.closest("[inert]")) {
          trigger.focus({ preventScroll: true });
        }
      }
      return;
    }

    if (overviewBodyRef.current) overviewBodyRef.current.scrollTop = 0;
    if (tourCardRef.current) tourCardRef.current.scrollTop = 0;

    const heading = headingRef.current;
    if (!modal.open && typeof modal.showModal === "function") {
      if (heading) heading.autofocus = true;
      modal.showModal();
    }
    heading?.focus({ preventScroll: true });
  }, [mode, clampedStep, returnFocusToRef]);

  // Measure target rect, safe-area box, and tour card dynamically across layout & iOS visualViewport shifts.
  useEffect(() => {
    if (mode !== "tour") return;
    const update = () => {
      setTourLayout(
        measureTourLayout(
          activeStep.id,
          modalRef.current,
          tourSafeBoxRef.current,
          tourCardRef.current,
        ),
      );
    };

    const frame = window.requestAnimationFrame(update);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (resizeObserver) {
      if (modalRef.current) resizeObserver.observe(modalRef.current);
      if (tourCardRef.current) resizeObserver.observe(tourCardRef.current);
      const targetEl = resolveTourTargetElement(activeStep.id);
      if (targetEl) resizeObserver.observe(targetEl);
    }

    const vv = window.visualViewport;
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);

    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
    };
  }, [mode, activeStep.id]);

  // Arrow-key stepping while in tour mode (native <dialog> handles Esc via onCancel and modal focus).
  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (mode !== "tour") return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      if (clampedStep < TOUR_STEPS.length - 1) {
        onChangeStep(clampedStep + 1);
      } else {
        onClose();
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      event.stopPropagation();
      if (clampedStep > 0) {
        onChangeStep(clampedStep - 1);
      } else {
        onBackToOverview();
      }
    }
  };

  // Compute tour geometry when mode === "tour"
  const fallbackViewport =
    typeof window !== "undefined"
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 800 };

  const activeTourLayout: MeasuredTourLayout = tourLayout ?? {
    dialogRect: { left: 0, top: 0, width: fallbackViewport.width, height: fallbackViewport.height },
    safeRect: { left: 0, top: 0, width: fallbackViewport.width, height: fallbackViewport.height },
    targetInDialog: computeVirtualMapCenterRect(fallbackViewport),
    cardSize: {
      width: Math.min(352, Math.max(200, fallbackViewport.width - 24)),
      height: DEFAULT_CARD_SIZE.height,
    },
  };

  const vw = Math.max(1, Math.round(activeTourLayout.dialogRect.width));
  const vh = Math.max(1, Math.round(activeTourLayout.dialogRect.height));
  const holeLeft = Math.max(4, activeTourLayout.targetInDialog.left - SPOTLIGHT_PAD);
  const holeTop = Math.max(4, activeTourLayout.targetInDialog.top - SPOTLIGHT_PAD);
  const holeWidth = Math.max(
    0,
    Math.min(vw - holeLeft - 4, activeTourLayout.targetInDialog.width + SPOTLIGHT_PAD * 2),
  );
  const holeHeight = Math.max(
    0,
    Math.min(vh - holeTop - 4, activeTourLayout.targetInDialog.height + SPOTLIGHT_PAD * 2),
  );

  // Convert spotlight rect into safe-box coordinates for clamped card placement.
  const safeOffsetX = activeTourLayout.safeRect.left - activeTourLayout.dialogRect.left;
  const safeOffsetY = activeTourLayout.safeRect.top - activeTourLayout.dialogRect.top;
  const popoverPos = computeTourPopoverPosition(
    {
      left: holeLeft - safeOffsetX,
      top: holeTop - safeOffsetY,
      width: holeWidth,
      height: holeHeight,
    },
    activeTourLayout.cardSize,
    {
      width: Math.max(1, Math.round(activeTourLayout.safeRect.width)),
      height: Math.max(1, Math.round(activeTourLayout.safeRect.height)),
    },
    activeStep.preferredSide,
  );

  const veilPath = `M0 0H${vw}V${vh}H0ZM${holeLeft} ${holeTop}H${holeLeft + holeWidth}V${holeTop + holeHeight}H${holeLeft}Z`;
  const isLastStep = clampedStep === TOUR_STEPS.length - 1;

  return (
    <dialog
      ref={modalRef}
      className={styles.guideDialog}
      data-atlas-guide={mode ?? undefined}
      aria-labelledby={mode ? titleId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={handleDialogKeyDown}
    >
      {mode === "overview" ? (
        <div
          className={styles.backdrop}
          onPointerDown={(event) => {
            backdropPointerDownRef.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (backdropPointerDownRef.current && event.target === event.currentTarget) {
              onClose();
            }
            backdropPointerDownRef.current = false;
          }}
        >
          <div className={styles.overviewPlate}>
            <div className={styles.overviewInner}>
              <div className={styles.overviewHeader}>
                <div>
                  <p className={styles.eyebrow}>Reader’s key</p>
                  <h2 ref={headingRef} id={titleId} tabIndex={-1} className={styles.overviewTitle}>
                    Finding your way
                  </h2>
                </div>
                <button
                  type="button"
                  className={styles.closeButton}
                  aria-label="Close atlas guide"
                  onClick={onClose}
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

              <div
                ref={overviewBodyRef}
                className={styles.overviewBody}
                role="region"
                aria-label="Guide topics"
                tabIndex={0}
              >
                <p className={styles.overviewSubtitle}>
                  Monuments and inscriptions, 319–675 CE — temples, caves, stupas, and dated inscriptions.
                </p>

                <div className={styles.guideGrid}>
                  <article className={styles.guideCard}>
                    <div className={styles.guideGlyph} aria-hidden="true">
                      <svg viewBox="0 0 36 36" width="30" height="30">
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
                        Select a numbered seal to zoom in. Select a monument to inspect its symbolic
                        3D miniature (not to geographic scale), then open{" "}
                        <strong>View photos &amp; history</strong> for photos, dates, and
                        inscriptions.
                      </p>
                    </div>
                  </article>

                  <article className={styles.guideCard}>
                    <div className={styles.guideGlyph} aria-hidden="true">
                      <svg viewBox="0 0 36 36" width="30" height="30">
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
                      <h3 className={styles.guideCardTitle}>Reigns &amp; Borders</h3>
                      <p className={styles.guideCardText}>
                        Open <strong>Explore reigns</strong> along the bottom (or{" "}
                        <strong>India at the peak of Gupta Empire</strong> on the left) to jump to
                        Chandragupta II’s peak and toggle <strong>Political boundaries</strong> or{" "}
                        <strong>Contemporary kingdoms</strong>.
                      </p>
                    </div>
                  </article>

                  <article className={styles.guideCard}>
                    <div className={styles.guideGlyph} aria-hidden="true">
                      <svg viewBox="0 0 36 36" width="30" height="30">
                        <circle
                          cx="10"
                          cy="18"
                          r="4.6"
                          fill="#9e3223"
                          stroke="#f7f1e3"
                          strokeWidth="1.2"
                        />
                        <circle
                          cx="18"
                          cy="18"
                          r="4.6"
                          fill="#385266"
                          stroke="#f7f1e3"
                          strokeWidth="1.2"
                        />
                        <circle
                          cx="26"
                          cy="18"
                          r="4.6"
                          fill="#6e3e5b"
                          stroke="#f7f1e3"
                          strokeWidth="1.2"
                        />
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
                      <h3 className={styles.guideCardTitle}>Search &amp; Site Type</h3>
                      <p className={styles.guideCardText}>
                        Search for a site or city, or open <strong>Site type</strong> in the top
                        bar. Outlines mark <span className={styles.eraGupta}>Imperial Gupta</span>,{" "}
                        <span className={styles.eraRegional}>Regional</span>, and{" "}
                        <span className={styles.eraLater}>Post-Gupta</span> sites.
                      </p>
                    </div>
                  </article>

                  <article className={styles.guideCard}>
                    <div className={styles.guideGlyph} aria-hidden="true">
                      <svg viewBox="0 0 36 36" width="30" height="30">
                        <path
                          d="M7 24.5 11.5 15h13L29 24.5H7Z"
                          fill="#ede3cf"
                          stroke="#52493d"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                        />
                        <path d="M18 7.5 22 13h-8l4-5.5Z" fill="#9e3223" />
                        <path
                          d="M18 13v7.5"
                          stroke="#9e3223"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                    <div className={styles.guideCardCopy}>
                      <h3 className={styles.guideCardTitle}>Sound, Random &amp; 3D</h3>
                      <p className={styles.guideCardText}>
                        Controls at the bottom left let you toggle{" "}
                        <strong>Tunes before war</strong>, adjust volume, jump to a{" "}
                        <strong>Random</strong> site, or switch <strong>3D / 2D view</strong>. Drag
                        to pan; right-drag or use two fingers to tilt and rotate.
                      </p>
                    </div>
                  </article>
                </div>
              </div>

              <div className={styles.overviewFooter}>
                <div className={styles.overviewActions}>
                  <button type="button" className={styles.primaryButton} onClick={onClose}>
                    Start exploring
                  </button>
                  <button type="button" className={styles.secondaryButton} onClick={onStartTour}>
                    Take the tour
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
      ) : mode === "tour" ? (
        <div
          className={styles.tourLayer}
          onPointerDown={(event) => {
            backdropPointerDownRef.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (backdropPointerDownRef.current && event.target === event.currentTarget) {
              onClose();
            }
            backdropPointerDownRef.current = false;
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

          <div ref={tourSafeBoxRef} className={styles.tourSafeBox}>
            <div
              ref={tourCardRef}
              className={styles.tourCard}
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
                  onClick={onClose}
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

              <h2 ref={headingRef} id={titleId} tabIndex={-1} className={styles.tourTitle}>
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
                  <button type="button" className={styles.skipButton} onClick={onClose}>
                    Skip
                  </button>
                </div>
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => {
                    if (isLastStep) onClose();
                    else onChangeStep(clampedStep + 1);
                  }}
                >
                  {isLastStep ? "Finish" : "Next"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
