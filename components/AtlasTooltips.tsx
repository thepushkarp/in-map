"use client";

import { useEffect, useRef } from "react";
import styles from "./AtlasTooltips.module.css";

const EDGE = 10;
const GAP = 8;
const HOVER_DELAY_MS = 150;
const TOUCH_GUARD_MS = 700;
const SELECTOR =
  '[data-tooltip],a[href],button:not(:disabled),summary,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="switch"],img[data-zoomed]';
const NAV_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "Enter",
  " ",
]);
const LINK_VERBS =
  /^(open|view|go|return|back|retry|browse|edit|download|close|visit|show|read|explore|inspect)\b/i;

type EventMap = WindowEventMap & DocumentEventMap;
type Mode = "pointer" | "focus" | "canvas";

const clean = (s: string | null | undefined) => (s ? s.replace(/\s+/g, " ").trim() : "");
const strip = (s: string) => s.replace(/^[\s↗↘→←✓✔×✕⋯]+|[\s↗↘→←✓✔×✕⋯]+$/g, "").trim();
const clamp = (v: number, lo: number, hi: number) => (hi < lo ? lo : Math.min(Math.max(v, lo), hi));
const isCanvas = (n: EventTarget | null): n is HTMLCanvasElement =>
  n instanceof HTMLCanvasElement && n.classList.contains("maplibregl-canvas");
const isFormInput = (el: Element) =>
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement ||
  (el instanceof HTMLInputElement && !["button", "submit", "reset"].includes(el.type));
const truncate = (s: string, max = 110) =>
  s.length <= max
    ? s
    : `${s.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[,.;:·\-\s]+$/, "") || s.slice(0, max - 1)}…`;

function collectSpacedText(el: HTMLElement): string {
  const parts: string[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const text = clean(node.textContent);
    if (text) parts.push(text);
    node = walker.nextNode();
  }
  return clean(parts.join(" "));
}

function findTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element) || isCanvas(node)) return null;
  if (node.closest('[role="listbox"],[data-no-tooltip="true"]')) return null;
  if (isFormInput(node)) {
    return (node.hasAttribute("data-tooltip") || node.hasAttribute("title")) && !node.closest("[inert]")
      ? (node as HTMLElement)
      : null;
  }
  const el = node.closest<HTMLElement>(SELECTOR);
  if (el) {
    if (
      isCanvas(el) ||
      el.closest('[inert],[role="listbox"],[data-no-tooltip="true"]') ||
      (el instanceof HTMLButtonElement && el.disabled)
    ) {
      return null;
    }
    return isFormInput(el) && !el.hasAttribute("data-tooltip") && !el.hasAttribute("title") ? null : el;
  }
  return node instanceof HTMLImageElement && !node.closest("[inert]") && getComputedStyle(node).cursor.startsWith("zoom-")
    ? node
    : null;
}

function getTooltipText(el: HTMLElement, titles: ReadonlyMap<HTMLElement, string>): string {
  if (el.hasAttribute("data-tooltip")) return clean(el.getAttribute("data-tooltip"));
  const title = clean(titles.get(el) ?? el.getAttribute("title"));
  const labelledBy = clean(el.getAttribute("aria-labelledby"))
    .split(" ")
    .map((id) => (id ? clean(document.getElementById(id)?.textContent) : ""))
    .join(" ");
  const aria = clean(el.getAttribute("aria-label")) || clean(labelledBy);
  const labels =
    "labels" in el && el.labels instanceof NodeList
      ? clean(Array.from(el.labels, (l) => clean(l.textContent)).join(" "))
      : "";

  if (el instanceof HTMLImageElement) {
    const tip = title || aria || clean(el.alt);
    if (tip) return truncate(tip);
    return el.getAttribute("data-zoomed") === "true" || getComputedStyle(el).cursor === "zoom-out"
      ? "Fit photograph to view"
      : "Zoom photograph (2×)";
  }

  const base =
    title ||
    aria ||
    labels ||
    strip(collectSpacedText(el)) ||
    clean(el.querySelector<HTMLImageElement>("img[alt]")?.alt);

  if (el.tagName === "A" || el.getAttribute("role") === "link") {
    const blank = (el instanceof HTMLAnchorElement ? el.target : el.getAttribute("target"))?.toLowerCase() === "_blank";
    const label = truncate(strip(base), 72);
    if (!label) return blank ? "Open link in a new tab" : "Open link";
    if (/new\s+tab/i.test(label)) return label;
    if (LINK_VERBS.test(label)) return blank ? `${label} in a new tab` : label;
    return blank ? `Open ${label} in a new tab` : `Open ${label}`;
  }

  if (el.tagName === "SUMMARY" && !title && !aria) {
    const open = el.closest("details")?.open;
    const head = truncate(strip(clean(el.firstElementChild?.textContent) || base), 40);
    if (!head) return open ? "Collapse section" : "Expand section";
    return /^(show|hide|expand|collapse|toggle)\b/i.test(head) ? head : `${open ? "Collapse" : "Expand"} ${head}`;
  }

  return base ? truncate(base) : "";
}

function positionTooltip(
  tip: HTMLDivElement,
  el: HTMLElement | null,
  nearCursor: boolean,
  px: number,
  py: number,
): boolean {
  const { offsetWidth: w, offsetHeight: h } = tip;
  const { innerWidth: vw, innerHeight: vh } = window;

  if (nearCursor || !el) {
    const x = clamp(px + 14 + w > vw - EDGE ? px - w - 14 : px + 14, EDGE, vw - w - EDGE);
    const y = clamp(py - h - 12 < EDGE ? py + 18 : py - h - 12, EDGE, vh - h - EDGE);
    tip.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
    return true;
  }

  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return false;
  if (r.width > vw * 0.6 && r.height > vh * 0.55 && (px > 0 || py > 0)) {
    return positionTooltip(tip, null, true, px, py);
  }

  const midY = clamp(r.top + (r.height - h) / 2, EDGE, vh - h - EDGE);
  let x = clamp(r.left + (r.width - w) / 2, EDGE, vw - w - EDGE);
  let y = r.top - h - GAP;

  if (y < EDGE) {
    if (r.bottom + GAP + h <= vh - EDGE) {
      y = r.bottom + GAP;
    } else if (r.left - GAP - w >= EDGE) {
      x = r.left - GAP - w;
      y = midY;
    } else if (r.right + GAP + w <= vw - EDGE) {
      x = r.right + GAP;
      y = midY;
    } else {
      y = clamp(r.bottom + GAP, EDGE, vh - h - EDGE);
    }
  }

  tip.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
  return true;
}

export default function AtlasTooltips() {
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tip = tipRef.current;
    if (!tip) return;

    const titles = new Map<HTMLElement, string>();
    let visible = false;
    let kbNav = false;
    let lastTouch = 0;
    let px = 0;
    let py = 0;
    let active: HTMLElement | null = null;
    let pending: HTMLElement | null = null;
    let dismissed: HTMLElement | null = null;
    let mode: Mode | null = null;
    let timer: number | null = null;

    const clearTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      pending = null;
    };

    const suppressTitles = (start: Element | null) => {
      for (let c = start; c && c !== document.body; c = c.parentElement) {
        if (c instanceof HTMLElement && c.hasAttribute("title")) {
          titles.set(c, c.getAttribute("title") ?? "");
          c.removeAttribute("title");
        }
      }
    };

    const restoreTitles = (keep: Element | null = null) => {
      for (const [node, saved] of titles) {
        if (keep && (node === keep || node.contains(keep))) continue;
        titles.delete(node);
        if (node.isConnected && !node.hasAttribute("title")) {
          node.setAttribute("title", saved);
        }
      }
    };

    const hide = () => {
      clearTimer();
      if (visible) {
        visible = false;
        tip.dataset.visible = "false";
      }
      if (tip.isConnected && typeof tip.hidePopover === "function" && tip.matches(":popover-open")) {
        tip.hidePopover();
      }
      active = null;
      mode = null;
    };

    const show = (el: HTMLElement, nextMode: Mode, text: string) => {
      if (!tip.isConnected || !el.isConnected || !text) {
        hide();
        return;
      }
      if (tip.textContent !== text) {
        tip.textContent = text;
      }
      if (typeof tip.showPopover === "function" && !tip.matches(":popover-open")) {
        tip.showPopover();
      }
      if (!positionTooltip(tip, el, nextMode === "canvas", px, py)) {
        hide();
        return;
      }
      active = el;
      mode = nextMode;
      visible = true;
      tip.dataset.visible = "true";
    };

    const disposers: (() => void)[] = [];
    const bind = <K extends keyof EventMap>(
      target: EventTarget,
      type: K,
      fn: (e: EventMap[K]) => void,
      capture = false,
    ) => {
      target.addEventListener(type, fn as EventListener, { capture, passive: true });
      disposers.push(() => target.removeEventListener(type, fn as EventListener, capture));
    };

    bind(document, "pointerover", (e) => {
      if (e.pointerType === "touch") {
        lastTouch = Date.now();
        hide();
        restoreTitles();
        return;
      }
      px = e.clientX;
      py = e.clientY;
      const raw = e.target instanceof Element ? e.target : null;
      const el = findTarget(raw);
      if (!el) {
        dismissed = null;
        restoreTitles();
        if (mode === "pointer" || pending || (mode === "canvas" && !isCanvas(raw))) {
          hide();
        }
        return;
      }
      suppressTitles(raw);
      restoreTitles(raw);
      if (dismissed && dismissed !== el) dismissed = null;
      if (dismissed === el || (active === el && mode === "pointer" && visible) || pending === el) return;

      clearTimer();
      const open = () => {
        pending = null;
        if (el.isConnected && dismissed !== el) {
          show(el, "pointer", getTooltipText(el, titles));
        }
      };
      if (visible) {
        open();
      } else {
        pending = el;
        timer = window.setTimeout(open, HOVER_DELAY_MS);
      }
    });

    bind(document, "pointerout", (e) => {
      if (e.pointerType === "touch") return;
      const rel = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (!rel) {
        dismissed = null;
        restoreTitles();
        if (mode !== "focus") hide();
        return;
      }
      if (mode === "canvas" && rel !== active) {
        hide();
      } else if (active && mode === "pointer" && !active.contains(rel)) {
        hide();
      } else if (pending && !pending.contains(rel)) {
        clearTimer();
      }
      if (dismissed && !dismissed.contains(rel)) dismissed = null;
      restoreTitles(rel instanceof Element ? rel : null);
    });

    bind(
      document,
      "pointerdown",
      (e) => {
        kbNav = false;
        if (e.pointerType === "touch") {
          lastTouch = Date.now();
          restoreTitles();
        }
        dismissed = isCanvas(e.target) ? null : (findTarget(e.target) ?? active);
        hide();
      },
      true,
    );

    bind(window, "mousemove", (e) => {
      if (Date.now() - lastTouch < TOUCH_GUARD_MS) return;
      px = e.clientX;
      py = e.clientY;
      if (!isCanvas(e.target)) {
        if (active && !active.isConnected) {
          hide();
          restoreTitles();
        }
        return;
      }
      if (e.buttons !== 0) {
        if (mode === "canvas") hide();
        return;
      }
      const text = clean(e.target.getAttribute("data-tooltip"));
      if (!text) {
        if (mode === "canvas") hide();
        return;
      }
      clearTimer();
      show(e.target, "canvas", text);
    });

    bind(document, "focusin", (e) => {
      if (!kbNav) return;
      const el = findTarget(e.target);
      if (!el || !el.matches(":focus-visible")) return;
      clearTimer();
      show(el, "focus", getTooltipText(el, titles));
    });

    bind(document, "focusout", () => {
      if (mode === "focus") hide();
    });

    bind(
      window,
      "keydown",
      (e) => {
        if (e.key === "Escape") {
          if (mode === "pointer" && active) dismissed = active;
          hide();
          return;
        }
        if (NAV_KEYS.has(e.key)) {
          kbNav = true;
          if ((e.key === "Enter" || e.key === " ") && mode === "focus") hide();
        }
      },
      true,
    );

    const onHide = () => {
      if (visible || timer !== null) hide();
    };
    const onBlur = () => {
      dismissed = null;
      restoreTitles();
      hide();
    };

    bind(window, "scroll", onHide, true);
    bind(window, "wheel", onHide);
    bind(window, "resize", onHide);
    bind(window, "blur", onBlur);
    bind(document, "visibilitychange", () => {
      if (document.visibilityState !== "visible") onBlur();
    });

    return () => {
      clearTimer();
      hide();
      restoreTitles();
      for (const dispose of disposers) dispose();
    };
  }, []);

  return (
    <div
      ref={tipRef}
      className={styles.tooltip}
      role="tooltip"
      aria-hidden="true"
      popover="manual"
      data-atlas-tooltip="true"
      data-visible="false"
      style={{ margin: 0, right: "auto", bottom: "auto", overflow: "visible" }}
    />
  );
}
