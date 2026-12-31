import { useEffect, useRef, type RefObject } from 'react';

const MOBILE_SHEET_MEDIA_QUERY =
  '(max-width: 640px), (orientation: landscape) and (max-height: 540px) and (max-width: 1024px)';

export function isMobileSheetViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOBILE_SHEET_MEDIA_QUERY).matches;
}

interface VelocitySample {
  y: number;
  t: number;
}

export interface UseMobileSheetDragOptions {
  isOpen: boolean;
  onClose: () => void;
  cardRef: RefObject<HTMLElement | null>;
  backdropRef?: RefObject<HTMLElement | null>;
  /** Optional dedicated overlay scrim behind the card so opacity never affects the opaque card. */
  scrimRef?: RefObject<HTMLElement | null>;
  /** Scrollable body inside the sheet. Pulling down only begins when scrolled to top. */
  scrollRef?: RefObject<HTMLElement | null>;
  /** CSS selector matching handle/header chrome regions that can always initiate a drag. */
  chromeSelector: string;
  /** CSS selector for controls that should never initiate a drag (inputs, selects, close btn). */
  ignoreSelector?: string;
}

const DEFAULT_IGNORE_SELECTOR =
  'button[aria-label*="إغلاق"], input, select, textarea, [data-no-sheet-drag]';

/**
 * Fluid iOS-like swipe/flick-to-close gesture for mobile bottom sheets.
 * - Uses rolling 110ms velocity sampling so a quick flick closes effortlessly without dragging far.
 * - Continues smoothly with momentum from the finger's release point (zero teleport snap).
 * - Adds subtle rubber-band give when nudging the handle upward past the resting position.
 * - Suppresses accidental button clicks on the handle/header after a completed drag.
 */
export function useMobileSheetDrag({
  isOpen,
  onClose,
  cardRef,
  backdropRef,
  scrimRef,
  scrollRef,
  chromeSelector,
  ignoreSelector = DEFAULT_IGNORE_SELECTOR,
}: UseMobileSheetDragOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const cardEl = cardRef.current;
    if (!cardEl) return;
    const backdropEl = backdropRef?.current ?? null;
    const scrimEl = scrimRef?.current ?? null;

    let active = false;
    let dragging = false;
    let fromChrome = false;
    let startedAtTop = false;
    let startX = 0;
    let startY = 0;
    let currentDy = 0;
    let samples: VelocitySample[] = [];
    let settleTimer: number | null = null;
    let closing = false;
    let suppressNextClick = false;
    let suppressTimer: number | null = null;

    const clearSettleTimer = () => {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    };

    const clearInlineStyles = () => {
      clearSettleTimer();
      cardEl.classList.remove('is-sheet-dragging');
      scrimEl?.classList.remove('is-sheet-dragging');
      cardEl.style.transform = '';
      cardEl.style.transition = '';
      if (scrimEl) {
        scrimEl.style.opacity = '';
        scrimEl.style.transition = '';
      }
    };

    const recordSample = (y: number, now: number) => {
      samples.push({ y, t: now });
      const cutoff = now - 110;
      while (samples.length > 2 && samples[0].t < cutoff) {
        samples.shift();
      }
    };

    const computeRecentVelocity = (now: number): number => {
      if (samples.length < 2) return 0;
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = Math.max(12, (last.t || now) - first.t);
      return (last.y - first.y) / dt;
    };

    const markSuppressClick = () => {
      suppressNextClick = true;
      if (suppressTimer !== null) window.clearTimeout(suppressTimer);
      suppressTimer = window.setTimeout(() => {
        suppressNextClick = false;
        suppressTimer = null;
      }, 280);
    };

    const onClickCapture = (e: MouseEvent) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      e.preventDefault();
      e.stopPropagation();
    };

    const onBackdropTouchMove = (e: TouchEvent) => {
      if (!isMobileSheetViewport()) return;
      const target = e.target;
      if ((target === backdropEl || target === scrimEl) && e.cancelable) {
        e.preventDefault();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (closing || !isMobileSheetViewport() || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest(ignoreSelector)) {
        active = false;
        return;
      }
      const inChrome = Boolean(target.closest(chromeSelector));
      const scrollEl = scrollRef?.current ?? null;
      const inScroll = Boolean(scrollEl && scrollEl.contains(target));
      if (!inChrome && !inScroll) {
        active = false;
        return;
      }

      clearSettleTimer();
      active = true;
      dragging = false;
      fromChrome = inChrome;
      startedAtTop = inScroll && scrollEl ? scrollEl.scrollTop <= 1 : false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      currentDy = 0;
      const now = performance.now();
      samples = [{ y: startY, t: now }];
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || closing || !isMobileSheetViewport() || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const now = performance.now();

      if (!dragging) {
        const canDragDown = fromChrome || startedAtTop;
        if (!canDragDown) {
          active = false;
          return;
        }
        // Let clearly horizontal swipes (e.g. tabs or carousels) behave naturally
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          active = false;
          return;
        }
        if (dy < -7) {
          if (!fromChrome) {
            active = false;
            return;
          }
          // Subtle rubber-band pull when nudging the handle/header slightly upward
          dragging = true;
          cardEl.classList.add('is-sheet-dragging');
          scrimEl?.classList.add('is-sheet-dragging');
          cardEl.style.transition = 'none';
          if (scrimEl) scrimEl.style.transition = 'none';
        } else if (dy > 7 && Math.abs(dy) >= Math.abs(dx) * 0.85) {
          dragging = true;
          cardEl.classList.add('is-sheet-dragging');
          scrimEl?.classList.add('is-sheet-dragging');
          cardEl.style.transition = 'none';
          if (scrimEl) scrimEl.style.transition = 'none';
        } else {
          if (fromChrome && e.cancelable && Math.abs(dy) > 3) {
            e.preventDefault();
          }
          return;
        }
      }

      if (e.cancelable) e.preventDefault();
      recordSample(touch.clientY, now);

      const visualDy =
        dy >= 0 ? dy : -Math.min(22, Math.pow(Math.abs(dy), 0.72) * 0.65);
      currentDy = visualDy;
      cardEl.style.transform = `translate3d(0, ${visualDy.toFixed(1)}px, 0)`;

      if (scrimEl && visualDy >= 0) {
        const sheetHeight = Math.max(240, cardEl.offsetHeight || window.innerHeight * 0.76);
        const fade = Math.max(0, 1 - visualDy / (sheetHeight * 0.95));
        scrimEl.style.opacity = fade.toFixed(3);
      }
    };

    const finishGesture = () => {
      if (!active) return;
      const wasDragging = dragging;
      const dy = currentDy;
      const velocity = computeRecentVelocity(performance.now());
      active = false;
      dragging = false;
      currentDy = 0;
      samples = [];

      if (!wasDragging) return;
      markSuppressClick();

      const sheetHeight = Math.max(240, cardEl.offsetHeight || window.innerHeight * 0.76);
      // Responsive iOS-like close rule: either a short drag (>105px) or a gentle flick downward
      const shouldClose = dy > 105 || (dy > 24 && velocity > 0.28);

      cardEl.classList.remove('is-sheet-dragging');
      scrimEl?.classList.remove('is-sheet-dragging');

      if (shouldClose) {
        closing = true;
        const remaining = Math.max(40, sheetHeight - Math.max(0, dy));
        const speedPxPerMs = Math.max(0.95, Math.min(2.6, Math.abs(velocity) * 1.15));
        const exitMs = Math.round(Math.max(145, Math.min(235, remaining / speedPxPerMs + 45)));

        cardEl.style.transition = `transform ${exitMs}ms cubic-bezier(0.32, 0.72, 0, 1)`;
        cardEl.style.transform = 'translate3d(0, 100%, 0)';
        if (scrimEl) {
          scrimEl.style.transition = `opacity ${exitMs}ms ease-out`;
          scrimEl.style.opacity = '0';
        }

        settleTimer = window.setTimeout(() => {
          settleTimer = null;
          onCloseRef.current();
          // Clear inline styles after React switches off .is-open so CSS resting closed state matches cleanly
          window.requestAnimationFrame(() => {
            clearInlineStyles();
            closing = false;
          });
        }, exitMs);
        return;
      }

      // Fluid spring-like return to resting open position
      const returnMs = dy > 80 ? 250 : 210;
      cardEl.style.transition = `transform ${returnMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      cardEl.style.transform = 'translate3d(0, 0, 0)';
      if (scrimEl) {
        scrimEl.style.transition = `opacity ${returnMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        scrimEl.style.opacity = '1';
      }
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        clearInlineStyles();
      }, returnMs + 20);
    };

    backdropEl?.addEventListener('touchmove', onBackdropTouchMove, { passive: false });
    scrimEl?.addEventListener('touchmove', onBackdropTouchMove, { passive: false });
    cardEl.addEventListener('click', onClickCapture, true);
    cardEl.addEventListener('touchstart', onTouchStart, { passive: true });
    cardEl.addEventListener('touchmove', onTouchMove, { passive: false });
    cardEl.addEventListener('touchend', finishGesture, { passive: true });
    cardEl.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      if (suppressTimer !== null) {
        window.clearTimeout(suppressTimer);
        suppressTimer = null;
      }
      clearInlineStyles();
      backdropEl?.removeEventListener('touchmove', onBackdropTouchMove);
      scrimEl?.removeEventListener('touchmove', onBackdropTouchMove);
      cardEl.removeEventListener('click', onClickCapture, true);
      cardEl.removeEventListener('touchstart', onTouchStart);
      cardEl.removeEventListener('touchmove', onTouchMove);
      cardEl.removeEventListener('touchend', finishGesture);
      cardEl.removeEventListener('touchcancel', finishGesture);
    };
  }, [isOpen, cardRef, backdropRef, scrimRef, scrollRef, chromeSelector, ignoreSelector]);
}
