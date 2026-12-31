import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Play,
  RefreshCw,
  Share2,
  Type,
  X,
} from 'lucide-react';
import { AyahRosette } from './MushafLineRow';
import { useMobileSheetDrag } from '../hooks/useMobileSheetDrag';
import { toArabicDigits, type MushafDataset, type MushafSurahMeta } from '../utils/mushafData';
import {
  extractAyahTextFromDataset,
  fetchSurahTafsir,
  getCachedSurahTafsir,
  loadSavedTafsirEdition,
  loadSavedTafsirFontSize,
  prefetchSurahTafsir,
  saveTafsirEdition,
  saveTafsirFontSize,
  TAFSIR_EDITIONS,
  type TafsirEditionId,
} from '../utils/tafsirData';
import {
  computeBottomDockOverlayClearance,
  useBottomDockCoordinatorState,
} from '../utils/bottomDockCoordinator';

export interface TafsirAyahTarget {
  surahId: number;
  ayahNum: number;
}

export type TafsirPaperTheme = 'cream' | 'white' | 'sepia' | 'night';

interface TafsirModalProps {
  target: TafsirAyahTarget | null;
  onClose: () => void;
  onChangeTarget: (next: TafsirAyahTarget) => void;
  mushafDataset: MushafDataset | null;
  surahMetaMap: Map<number, MushafSurahMeta>;
  paperTheme?: TafsirPaperTheme;
  onPlayAyah?: (surahId: number, ayahNum: number) => void;
}

const SECTION_HEADER_LABELS = new Set([
  'تسمية السورة',
  'من مقاصد السورة',
  '[التفسير]',
  'التفسير',
  '[الآية]',
  'وهي مكية',
  'وهي مدنية',
  'مكية',
  'مدنية',
]);

const BASMALAH_RE =
  /^بِ?سْ?مِ?\s+الل[هَِّ]*\s+الر[حَِّ]*م[نَِٰ]*\s+الر[حَِّ]*ي[مِ]*$/;

function normalizeSectionLabel(line: string): string | null {
  if (SECTION_HEADER_LABELS.has(line)) {
    return line.replace(/^\[|\]$/g, '');
  }
  return null;
}

function splitTafsirParagraphs(text: string): string[] {
  if (!text) return [];
  const rawBlocks = text.split(/\n{2,}/);
  const result: string[] = [];

  for (const block of rawBlocks) {
    const trimmedBlock = block.trim();
    if (!trimmedBlock) continue;

    const lines = trimmedBlock
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    let buffer = '';
    for (const line of lines) {
      const isBas = BASMALAH_RE.test(line);
      const isSection = SECTION_HEADER_LABELS.has(line) || isBas;
      const startsNewItem =
        line.startsWith('•') ||
        line.startsWith('{') ||
        line.startsWith('﴿') ||
        isSection;

      const hasUnclosedQuote =
        (buffer.match(/﴿/g)?.length ?? 0) > (buffer.match(/﴾/g)?.length ?? 0) ||
        (buffer.match(/\{/g)?.length ?? 0) > (buffer.match(/\}/g)?.length ?? 0);

      if (!buffer) {
        buffer = line;
      } else if (isSection && !hasUnclosedQuote) {
        result.push(buffer);
        buffer = line;
      } else if (startsNewItem && !hasUnclosedQuote && buffer.length > 48) {
        result.push(buffer);
        buffer = line;
      } else {
        buffer = `${buffer} ${line}`;
      }
    }
    if (buffer) {
      result.push(buffer);
    }
  }

  return result;
}

function renderQuranPhrase(inner: string, key: React.Key): React.ReactNode {
  return (
    <span key={key} className="tafsir-inline-quran">
      <span className="tafsir-quran-bracket" aria-hidden="true">﴿</span>
      <span className="tafsir-quran-words">{inner}</span>
      <span className="tafsir-quran-bracket" aria-hidden="true">﴾</span>
    </span>
  );
}

function renderInlineQuranQuotes(text: string): React.ReactNode {
  const parts = text.split(/(﴿[^﴾]+﴾|\{[^}]+\}|\[[^\]\n]{2,48}\])/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (part.startsWith('﴿') && part.endsWith('﴾')) {
      return renderQuranPhrase(part.slice(1, -1).trim(), idx);
    }
    if (part.startsWith('{') && part.endsWith('}')) {
      const inner = part.slice(1, -1).trim();
      if (/^[0-9٠-٩\sـ\-–,،]+$/.test(inner)) {
        return (
          <span key={idx} className="tafsir-inline-ayah-ref">
            ({toArabicDigits(inner)})
          </span>
        );
      }
      return renderQuranPhrase(inner, idx);
    }
    if (part.startsWith('[') && part.endsWith(']')) {
      const inner = part.slice(1, -1).trim();
      if (/^[^\d:]+:\s*[0-9٠-٩\s,\-–ـ،]+$/.test(inner)) {
        return (
          <span key={idx} className="tafsir-inline-citation">
            [{toArabicDigits(inner)}]
          </span>
        );
      }
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const EXIT_ANIM_MS = 180;

export const TafsirModal: React.FC<TafsirModalProps> = ({
  target,
  onClose,
  onChangeTarget,
  mushafDataset,
  surahMetaMap,
  paperTheme = 'cream',
  onPlayAyah,
}) => {
  const [editionId, setEditionId] = useState<TafsirEditionId>(() => loadSavedTafsirEdition());
  const [fontSize, setFontSize] = useState<number>(() => loadSavedTafsirFontSize());
  const [loadedData, setLoadedData] = useState<{
    key: string;
    map: Map<number, string>;
  } | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [copiedAyah, setCopiedAyah] = useState(false);
  const [copiedTafsir, setCopiedTafsir] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);
  const [showDelayedSkeleton, setShowDelayedSkeleton] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const [showMobileFontPopover, setShowMobileFontPopover] = useState(false);
  const [stepDirection, setStepDirection] = useState<'none' | 'next' | 'prev'>('none');
  const [ayahScrollFade, setAyahScrollFade] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const [isDraggingAyah, setIsDraggingAyah] = useState(false);

  const lastTargetRef = useRef<TafsirAyahTarget | null>(target);
  if (target) {
    lastTargetRef.current = target;
  }
  const isModalOpen = Boolean(target);
  const displayTarget = target ?? lastTargetRef.current;

  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const ayahWrapRef = useRef<HTMLDivElement>(null);
  const ayahTextRef = useRef<HTMLParagraphElement>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const feedbackTimersRef = useRef<number[]>([]);
  const modalCardRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const bottomDockState = useBottomDockCoordinatorState();

  const [viewportDims, setViewportDims] = useState<{ vw: number; vh: number }>(() => {
    if (typeof window === 'undefined') return { vw: 1280, vh: 800 };
    const docEl = document.documentElement;
    return {
      vw: docEl && docEl.clientWidth > 0 ? docEl.clientWidth : window.innerWidth,
      vh: docEl && docEl.clientHeight > 0 ? docEl.clientHeight : window.innerHeight,
    };
  });

  const scheduleFeedbackReset = useCallback((fn: () => void, ms = 1800) => {
    const id = window.setTimeout(() => {
      feedbackTimersRef.current = feedbackTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    feedbackTimersRef.current.push(id);
  }, []);

  useEffect(() => {
    return () => {
      feedbackTimersRef.current.forEach((id) => window.clearTimeout(id));
      feedbackTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!isModalOpen) {
      setShowMobileFontPopover(false);
    }
  }, [isModalOpen]);

  const requestClose = useCallback(() => {
    setShowMobileFontPopover(false);
    onClose();
  }, [onClose]);

  useMobileSheetDrag({
    isOpen: isModalOpen,
    onClose: requestClose,
    cardRef: modalCardRef,
    backdropRef,
    scrimRef,
    scrollRef: bodyScrollRef,
    chromeSelector:
      '.tafsir-mobile-grabber, .tafsir-modal-header, .tafsir-editions-bar, .tafsir-mobile-action-strip',
    ignoreSelector: 'button.tafsir-close-btn, input, select, textarea',
  });

  const surahMeta = displayTarget ? surahMetaMap.get(displayTarget.surahId) : undefined;
  const totalAyat = surahMeta?.totalAyat ?? 1;
  const surahName = surahMeta?.name ?? '';
  const activeDataKey = displayTarget ? `${editionId}:${displayTarget.surahId}` : null;

  const activeEdition = useMemo(
    () => TAFSIR_EDITIONS.find((ed) => ed.id === editionId) ?? TAFSIR_EDITIONS[0],
    [editionId]
  );

  const extractedAyah = useMemo(() => {
    if (!displayTarget) return { text: '', pageNum: null };
    return extractAyahTextFromDataset(mushafDataset, displayTarget.surahId, displayTarget.ayahNum);
  }, [mushafDataset, displayTarget]);

  const cachedSyncMap = displayTarget ? getCachedSurahTafsir(editionId, displayTarget.surahId) : null;

  useEffect(() => {
    if (!target || !activeDataKey) return;
    if (getCachedSurahTafsir(editionId, target.surahId)) {
      setErrorState(null);
      return;
    }

    let cancelled = false;
    setErrorState(null);

    fetchSurahTafsir(editionId, target.surahId)
      .then((map) => {
        if (!cancelled) {
          setLoadedData({ key: activeDataKey, map });
          setErrorState(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorState({
            key: activeDataKey,
            message: 'تعذّر تحميل التفسير حالياً. تأكد من الاتصال بالإنترنت ثم حاول مرة أخرى.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [editionId, target?.surahId, activeDataKey, retryToken]);

  useEffect(() => {
    if (target && bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
    setCopiedAyah(false);
    setCopiedTafsir(false);
    setSharedFeedback(false);
  }, [target?.surahId, target?.ayahNum, editionId]);

  const updateAyahScrollFade = useCallback(() => {
    const wrap = ayahWrapRef.current;
    const textEl = ayahTextRef.current;
    if (!wrap || !textEl) {
      setAyahScrollFade((prev) => (prev.left || prev.right ? { left: false, right: false } : prev));
      return;
    }
    const wrapRect = wrap.getBoundingClientRect();
    const textRect = textEl.getBoundingClientRect();
    const nextLeft = textRect.left < wrapRect.left - 2;
    const nextRight = textRect.right > wrapRect.right + 2;
    setAyahScrollFade((prev) =>
      prev.left === nextLeft && prev.right === nextRight ? prev : { left: nextLeft, right: nextRight }
    );
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia(
        '(max-width: 640px), (orientation: landscape) and (max-height: 540px) and (max-width: 1024px)'
      ).matches
    ) {
      return;
    }
    const wrap = ayahWrapRef.current;
    const textEl = ayahTextRef.current;
    if (!wrap || !textEl || !extractedAyah.text) {
      setAyahScrollFade({ left: false, right: false });
      return;
    }

    wrap.scrollLeft = 0;
    const wrapRect = wrap.getBoundingClientRect();
    const textRect = textEl.getBoundingClientRect();
    if (textRect.right > wrapRect.right + 2) {
      wrap.scrollLeft = wrap.scrollWidth;
    }

    let rafId = window.requestAnimationFrame(updateAyahScrollFade);
    const scheduleFadeUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateAyahScrollFade();
      });
    };
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleFadeUpdate);
      ro.observe(wrap);
      ro.observe(textEl);
    }
    window.addEventListener('resize', scheduleFadeUpdate);
    let cancelled = false;
    document.fonts?.ready?.then(() => {
      if (!cancelled) scheduleFadeUpdate();
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleFadeUpdate);
    };
  }, [isModalOpen, displayTarget?.surahId, displayTarget?.ayahNum, extractedAyah.text, updateAyahScrollFade]);

  const handleAyahPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const wrap = ayahWrapRef.current;
    if (!wrap || wrap.scrollWidth <= wrap.clientWidth + 2) return;

    const startX = e.clientX;
    const startScrollLeft = wrap.scrollLeft;
    setIsDraggingAyah(true);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      wrap.scrollLeft = startScrollLeft - dx;
    };

    const handlePointerEnd = () => {
      setIsDraggingAyah(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = handlePointerEnd;

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
  }, []);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const canStepPrev = Boolean(displayTarget && displayTarget.ayahNum > 1);
  const canStepNext = Boolean(displayTarget && displayTarget.ayahNum < totalAyat);

  const handleStepAyah = useCallback(
    (delta: -1 | 1) => {
      if (!target) return;
      const nextNum = target.ayahNum + delta;
      if (nextNum < 1 || nextNum > totalAyat) return;
      setStepDirection(delta > 0 ? 'next' : 'prev');
      onChangeTarget({ surahId: target.surahId, ayahNum: nextNum });
    },
    [target, totalAyat, onChangeTarget]
  );

  useEffect(() => {
    if (!isModalOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalCardRef.current?.focus({ preventScroll: true });

    return () => {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [isModalOpen]);

  useEffect(() => {
    if (!isModalOpen || typeof window === 'undefined') return;
    let rafId = 0;
    let vvTimer: number | null = null;
    const syncDims = () => {
      const docEl = document.documentElement;
      const vw = docEl && docEl.clientWidth > 0 ? docEl.clientWidth : window.innerWidth;
      const vh = docEl && docEl.clientHeight > 0 ? docEl.clientHeight : window.innerHeight;
      setViewportDims((prev) => (prev.vw === vw && prev.vh === vh ? prev : { vw, vh }));
    };
    const scheduleWinResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncDims();
      });
    };
    const scheduleVvResize = () => {
      if (vvTimer !== null) window.clearTimeout(vvTimer);
      vvTimer = window.setTimeout(() => {
        vvTimer = null;
        syncDims();
      }, 140);
    };
    syncDims();
    window.addEventListener('resize', scheduleWinResize, { passive: true });
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleVvResize, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (vvTimer !== null) window.clearTimeout(vvTimer);
      window.removeEventListener('resize', scheduleWinResize);
      vv?.removeEventListener('resize', scheduleVvResize);
    };
  }, [isModalOpen]);

  const bottomDockClearance = useMemo(
    () =>
      isModalOpen
        ? computeBottomDockOverlayClearance(viewportDims.vw, viewportDims.vh, 660, bottomDockState)
        : 0,
    [isModalOpen, viewportDims.vw, viewportDims.vh, bottomDockState]
  );

  useEffect(() => {
    if (!target) return;
    // Skip body overflow lock on mobile to avoid a full-page reflow when opening the bottom sheet
    const lockBodyOverflow =
      typeof window !== 'undefined' &&
      !window.matchMedia(
        '(max-width: 640px), (orientation: landscape) and (max-height: 540px) and (max-width: 1024px)'
      ).matches;
    const prevOverflow = lockBodyOverflow ? document.body.style.overflow : '';
    if (lockBodyOverflow) {
      document.body.style.overflow = 'hidden';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      } else if (e.key === 'ArrowRight' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        handleStepAyah(-1);
      } else if (e.key === 'ArrowLeft' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        handleStepAyah(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      if (lockBodyOverflow) {
        document.body.style.overflow = prevOverflow;
      }
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [target, requestClose, handleStepAyah]);

  const handleSelectEdition = (nextId: TafsirEditionId) => {
    setStepDirection('none');
    setEditionId(nextId);
    saveTafsirEdition(nextId);
  };

  const handleAdjustFontSize = (delta: number) => {
    setFontSize((prev) => {
      const next = Math.max(14, Math.min(24, prev + delta));
      saveTafsirFontSize(next);
      return next;
    });
  };

  const activeMap =
    cachedSyncMap ?? (activeDataKey && loadedData?.key === activeDataKey ? loadedData.map : null);
  const hasCurrentData = activeMap !== null;
  const activeErrorMsg =
    !hasCurrentData && activeDataKey && errorState?.key === activeDataKey ? errorState.message : null;
  const showLoading = Boolean(activeDataKey && !hasCurrentData && !activeErrorMsg);

  useEffect(() => {
    if (!showLoading) {
      setShowDelayedSkeleton(false);
      return;
    }
    const timer = window.setTimeout(() => setShowDelayedSkeleton(true), 140);
    return () => window.clearTimeout(timer);
  }, [showLoading, activeDataKey]);

  const currentTafsirText =
    displayTarget && activeMap ? activeMap.get(displayTarget.ayahNum) ?? '' : '';
  const paragraphs = useMemo(() => splitTafsirParagraphs(currentTafsirText), [currentTafsirText]);

  const buildShareText = useCallback(
    (includeTafsir: boolean) => {
      if (!displayTarget) return '';
      const lines: string[] = [];
      if (extractedAyah.text) {
        lines.push(`﴿${extractedAyah.text}﴾ [سورة ${surahName}: ${toArabicDigits(displayTarget.ayahNum)}]`);
      } else {
        lines.push(`[سورة ${surahName}: ${toArabicDigits(displayTarget.ayahNum)}]`);
      }
      if (includeTafsir && currentTafsirText) {
        lines.push('');
        lines.push(`${activeEdition.title}:`);
        lines.push(currentTafsirText);
      }
      return lines.join('\n');
    },
    [displayTarget, extractedAyah.text, currentTafsirText, surahName, activeEdition.title]
  );

  const handleCopyAyah = useCallback(() => {
    if (!target || !extractedAyah.text) return;
    navigator.clipboard
      ?.writeText(buildShareText(false))
      .then(() => {
        setCopiedAyah(true);
        scheduleFeedbackReset(() => setCopiedAyah(false));
      })
      .catch(() => {});
  }, [target, extractedAyah.text, buildShareText, scheduleFeedbackReset]);

  const handleCopyTafsir = useCallback(() => {
    if (!target || (!extractedAyah.text && !currentTafsirText)) return;
    navigator.clipboard
      ?.writeText(buildShareText(true))
      .then(() => {
        setCopiedTafsir(true);
        scheduleFeedbackReset(() => setCopiedTafsir(false));
      })
      .catch(() => {});
  }, [target, extractedAyah.text, currentTafsirText, buildShareText, scheduleFeedbackReset]);

  const handleShare = useCallback(
    (includeTafsir: boolean) => {
      if (!target) return;
      const text = buildShareText(includeTafsir);
      if (!text) return;
      const title = `سورة ${surahName} · الآية ${toArabicDigits(target.ayahNum)}`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        navigator
          .share({ title, text })
          .then(() => {
            setSharedFeedback(true);
            scheduleFeedbackReset(() => setSharedFeedback(false));
          })
          .catch(() => {});
      } else {
        navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setSharedFeedback(true);
            scheduleFeedbackReset(() => setSharedFeedback(false));
          })
          .catch(() => {});
      }
    },
    [target, buildShareText, surahName, scheduleFeedbackReset]
  );

  if (typeof document === 'undefined') return null;

  const shownTarget = displayTarget ?? { surahId: 1, ayahNum: 1 };
  const contentSwapKey = `${editionId}:${shownTarget.surahId}:${shownTarget.ayahNum}`;
  const swapClass =
    stepDirection === 'next'
      ? 'is-step-next'
      : stepDirection === 'prev'
      ? 'is-step-prev'
      : 'is-edition-swap';

  return createPortal(
    <div
      ref={backdropRef}
      className={`tafsir-modal-backdrop ${isModalOpen ? 'is-open' : ''} ${
        bottomDockClearance > 0 ? 'has-bottom-dock-clearance' : ''
      } ${isMobileExpanded ? 'is-mobile-expanded' : ''}`}
      data-mushaf-theme={paperTheme}
      style={
        bottomDockClearance > 0
          ? ({ '--tafsir-dock-clearance': `${bottomDockClearance}px` } as React.CSSProperties)
          : undefined
      }
      role="dialog"
      aria-modal={isModalOpen || undefined}
      aria-hidden={!isModalOpen}
      inert={!isModalOpen}
      aria-label={`تفسير سورة ${surahName} الآية ${toArabicDigits(shownTarget.ayahNum)}`}
      dir="rtl"
      onClick={(e) => {
        if (isModalOpen && (e.target === e.currentTarget || e.target === scrimRef.current)) {
          requestClose();
        }
      }}
    >
      <div
        ref={scrimRef}
        className={`tafsir-modal-scrim ${isModalOpen ? 'is-open' : ''}`}
        data-mushaf-theme={paperTheme}
        aria-hidden="true"
      />
      <div
        ref={modalCardRef}
        tabIndex={-1}
        className={`tafsir-sheet-stack ${isModalOpen ? 'is-open' : ''} ${
          isMobileExpanded ? 'is-mobile-expanded' : ''
        }`}
        data-mushaf-theme={paperTheme}
        style={{ '--tafsir-fs': `${fontSize}px` } as React.CSSProperties}
        data-annotation-ui="true"
      >
        {/* Mobile sleek floating quick-action bar sitting directly above the Tafsir sheet */}
        <div className="tafsir-mobile-action-strip" role="toolbar" aria-label="إجراءات سريعة للآية">
          {onPlayAyah && (
            <button
              type="button"
              className="tafsir-mobile-action-item"
              onClick={() => {
                onPlayAyah(shownTarget.surahId, shownTarget.ayahNum);
                requestClose();
              }}
              aria-label="تلاوة الآية"
            >
              <Play className="w-[17px] h-[17px]" fill="currentColor" strokeWidth={1.6} aria-hidden="true" />
              <span>تلاوة</span>
            </button>
          )}
          <button
            type="button"
            className={`tafsir-mobile-action-item ${copiedAyah ? 'is-done' : ''}`}
            disabled={!extractedAyah.text}
            onClick={handleCopyAyah}
            aria-label="نسخ الآية"
          >
            {copiedAyah ? (
              <Check className="w-[17px] h-[17px]" strokeWidth={2.3} aria-hidden="true" />
            ) : (
              <Copy className="w-[17px] h-[17px]" strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>{copiedAyah ? 'تم النسخ' : 'نسخ'}</span>
          </button>
          <button
            type="button"
            className={`tafsir-mobile-action-item ${sharedFeedback ? 'is-done' : ''}`}
            disabled={!extractedAyah.text && !currentTafsirText}
            onClick={() => handleShare(false)}
            aria-label="مشاركة الآية"
          >
            {sharedFeedback ? (
              <Check className="w-[17px] h-[17px]" strokeWidth={2.3} aria-hidden="true" />
            ) : (
              <Share2 className="w-[17px] h-[17px]" strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>{sharedFeedback ? 'تمت' : 'مشاركة'}</span>
          </button>
          <button
            type="button"
            className="tafsir-mobile-action-item"
            onClick={() => setIsMobileExpanded((prev) => !prev)}
            aria-label={isMobileExpanded ? 'إظهار الآية في الصفحة' : 'توسيع التفسير'}
          >
            {isMobileExpanded ? (
              <ChevronDown className="w-[18px] h-[18px]" strokeWidth={2.1} aria-hidden="true" />
            ) : (
              <ChevronUp className="w-[18px] h-[18px]" strokeWidth={2.1} aria-hidden="true" />
            )}
            <span>{isMobileExpanded ? 'تصغير' : 'توسيع'}</span>
          </button>
        </div>

        {/* Desktop Floating Card: Selected Ayah + Copy Action (hidden on mobile so the actual Mushaf ayah stays visible) */}
        <section className="ayah-spot-card" aria-label="الآية المختارة">
          {extractedAyah.text && (
            <div
              ref={ayahWrapRef}
              className={`ayah-spot-text-wrap ${ayahScrollFade.left ? 'is-fade-left' : ''} ${
                ayahScrollFade.right ? 'is-fade-right' : ''
              } ${ayahScrollFade.left || ayahScrollFade.right ? 'is-scrollable' : ''} ${
                isDraggingAyah ? 'is-dragging' : ''
              }`}
              onScroll={updateAyahScrollFade}
              onPointerDown={handleAyahPointerDown}
            >
              <p ref={ayahTextRef} className="ayah-spot-uthmani">
                {extractedAyah.text}{' '}
                <AyahRosette
                  ayahNum={shownTarget.ayahNum}
                  toArabicDigits={toArabicDigits}
                  isFocused={true}
                />
              </p>
            </div>
          )}

          {extractedAyah.text && <div className="ayah-spot-divider" aria-hidden="true" />}

          <div className="ayah-spot-actions">
            {onPlayAyah && (
              <button
                type="button"
                className="ayah-spot-action-btn"
                onClick={() => {
                  onPlayAyah(shownTarget.surahId, shownTarget.ayahNum);
                  requestClose();
                }}
                title="تلاوة هذه الآية"
              >
                <span className="ayah-spot-action-icon" aria-hidden="true">
                  <Play className="w-4 h-4" fill="currentColor" strokeWidth={1.6} />
                </span>
                <span className="ayah-spot-action-label">تلاوة الآية</span>
              </button>
            )}
            <button
              type="button"
              className={`ayah-spot-action-btn ${copiedAyah ? 'is-copied' : ''}`}
              disabled={!extractedAyah.text}
              onClick={handleCopyAyah}
              title="نسخ نص الآية الكريمة"
            >
              <span className="ayah-spot-action-icon" aria-hidden="true">
                {copiedAyah ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </span>
              <span className="ayah-spot-action-label">{copiedAyah ? 'تم النسخ' : 'نسخ الآية'}</span>
            </button>
            <button
              type="button"
              className={`ayah-spot-action-btn ${sharedFeedback ? 'is-copied' : ''}`}
              disabled={!extractedAyah.text && !currentTafsirText}
              onClick={() => handleShare(true)}
              title="مشاركة الآية والتفسير"
            >
              <span className="ayah-spot-action-icon" aria-hidden="true">
                {sharedFeedback ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              </span>
              <span className="ayah-spot-action-label">{sharedFeedback ? 'تمت المشاركة' : 'مشاركة'}</span>
            </button>
          </div>
        </section>

        {/* Tafsir Reader Card (Frosted Glass Sheet on Mobile, Crisp Card on Desktop) */}
        <section className="tafsir-modal-card" aria-label="تفسير الآية">
          <button
            type="button"
            className="tafsir-mobile-grabber"
            aria-label={isMobileExpanded ? 'تصغير نافذة التفسير' : 'توسيع نافذة التفسير'}
            onClick={() => setIsMobileExpanded((prev) => !prev)}
          >
            <span className="tafsir-mobile-grabber-bar" aria-hidden="true" />
          </button>

          <header className="tafsir-modal-header">
            <button
              type="button"
              className="tafsir-mobile-expand-btn"
              onClick={() => setIsMobileExpanded((prev) => !prev)}
              title={isMobileExpanded ? 'تصغير' : 'توسيع'}
              aria-label={isMobileExpanded ? 'تصغير التفسير لإظهار الصفحة' : 'توسيع التفسير'}
            >
              {isMobileExpanded ? (
                <ChevronDown className="w-4 h-4" strokeWidth={2.2} />
              ) : (
                <ChevronUp className="w-4 h-4" strokeWidth={2.2} />
              )}
            </button>

            <button
              type="button"
              className="tafsir-close-btn tafsir-close-desktop"
              onClick={requestClose}
              title="إغلاق (Esc)"
              aria-label="إغلاق نافذة الآية والتفسير"
            >
              <X className="w-4 h-4" strokeWidth={2.2} />
            </button>

            <div className="tafsir-modal-title-text">
              <h2 className="tafsir-modal-heading">
                سورة {surahName}
                <span className="tafsir-modal-dot" aria-hidden="true">·</span>
                <span>الآية {toArabicDigits(shownTarget.ayahNum)}</span>
              </h2>
            </div>

            <button
              type="button"
              className="tafsir-close-btn tafsir-close-mobile"
              onClick={requestClose}
              title="إغلاق"
              aria-label="إغلاق نافذة التفسير"
            >
              <X className="w-4 h-4" strokeWidth={2.2} />
            </button>

            <div className="tafsir-font-ctrl tafsir-font-ctrl-desktop" role="group" aria-label="حجم خط التفسير">
              <button
                type="button"
                className="tafsir-icon-btn"
                onClick={() => handleAdjustFontSize(-1)}
                disabled={fontSize <= 14}
                title="تصغير خط التفسير"
                aria-label="تصغير خط التفسير"
              >
                <span className="tafsir-icon-btn-dec" aria-hidden="true">أ−</span>
              </button>
              <button
                type="button"
                className={`tafsir-font-label ${fontSize !== 17 ? 'is-modified' : ''}`}
                onClick={() => {
                  setFontSize(17);
                  saveTafsirFontSize(17);
                }}
                disabled={fontSize === 17}
                title={fontSize === 17 ? 'الحجم الافتراضي للخط' : 'إعادة الخط للحجم الافتراضي'}
                aria-label={`حجم الخط ${toArabicDigits(fontSize)}، اضغط لإعادة الضبط`}
              >
                {toArabicDigits(fontSize)}
              </button>
              <button
                type="button"
                className="tafsir-icon-btn"
                onClick={() => handleAdjustFontSize(1)}
                disabled={fontSize >= 24}
                title="تكبير خط التفسير"
                aria-label="تكبير خط التفسير"
              >
                <span className="tafsir-icon-btn-inc" aria-hidden="true">أ+</span>
              </button>
            </div>
          </header>

          <div className="tafsir-editions-bar" role="tablist" aria-label="اختيار كتاب التفسير">
            {TAFSIR_EDITIONS.map((ed) => {
              const isSelected = ed.id === editionId;
              return (
                <button
                  key={ed.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`tafsir-edition-tab ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleSelectEdition(ed.id)}
                  onPointerEnter={() => prefetchSurahTafsir(ed.id, shownTarget.surahId)}
                  onTouchStart={() => prefetchSurahTafsir(ed.id, shownTarget.surahId)}
                  onFocus={() => prefetchSurahTafsir(ed.id, shownTarget.surahId)}
                  title={ed.description}
                >
                  <span className="tafsir-edition-tab-name">{ed.shortTitle}</span>
                </button>
              );
            })}
          </div>

          <div ref={bodyScrollRef} className="tafsir-modal-scroll">
            <div className="tafsir-content-card" style={{ fontSize: `${fontSize}px` }}>
              {showLoading ? (
                showDelayedSkeleton ? (
                  <div className="tafsir-loading-state" aria-live="polite">
                    <div className="tafsir-skeleton-line is-wide" />
                    <div className="tafsir-skeleton-line" />
                    <div className="tafsir-skeleton-line is-short" />
                    <span className="tafsir-loading-caption">جارٍ تحميل {activeEdition.title}...</span>
                  </div>
                ) : (
                  <div className="tafsir-loading-state" aria-live="polite" aria-busy="true" />
                )
              ) : activeErrorMsg ? (
                <div className="tafsir-error-state" role="alert">
                  <p>{activeErrorMsg}</p>
                  <button
                    type="button"
                    className="tafsir-retry-btn"
                    onClick={() => {
                      setErrorState(null);
                      setRetryToken((t) => t + 1);
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>إعادة المحاولة</span>
                  </button>
                </div>
              ) : paragraphs.length > 0 ? (
                <div
                  key={contentSwapKey}
                  className={`tafsir-paragraphs tafsir-content-swap ${swapClass} ${
                    editionId === 'al-muyassar-fi-al-gharib' ? 'is-gharib-list' : ''
                  }`}
                >
                  {paragraphs.map((para, idx) => {
                    const headingText = normalizeSectionLabel(para);
                    if (headingText) {
                      return (
                        <h3 key={idx} className="tafsir-section-heading">
                          {headingText}
                        </h3>
                      );
                    }
                    if (BASMALAH_RE.test(para)) {
                      return (
                        <p key={idx} className="tafsir-basmalah-line">
                          {para}
                        </p>
                      );
                    }
                    return (
                      <p key={idx} className="tafsir-paragraph">
                        {renderInlineQuranQuotes(para)}
                      </p>
                    );
                  })}
                </div>
              ) : editionId === 'al-muyassar-fi-al-gharib' ? (
                <div key={contentSwapKey} className={`tafsir-empty-gharib tafsir-content-swap ${swapClass}`}>
                  ألفاظ هذه الآية الكريمة واضحة وميسّرة، ولا توجد فيها مفردات غريبة في كتاب «الميسّر في غريب القرآن».
                </div>
              ) : (
                <div key={contentSwapKey} className={`tafsir-empty-gharib tafsir-content-swap ${swapClass}`}>
                  لا يتوفر نص تفسير لهذه الآية في الكتاب المختار حالياً.
                </div>
              )}
            </div>
          </div>

          {showMobileFontPopover && (
            <div className="tafsir-mobile-font-popover" role="group" aria-label="حجم خط التفسير">
              <span className="tafsir-mobile-font-popover-label">حجم الخط</span>
              <div className="tafsir-font-ctrl">
                <button
                  type="button"
                  className="tafsir-icon-btn"
                  onClick={() => handleAdjustFontSize(-1)}
                  disabled={fontSize <= 14}
                  aria-label="تصغير خط التفسير"
                >
                  <span className="tafsir-icon-btn-dec" aria-hidden="true">أ−</span>
                </button>
                <button
                  type="button"
                  className={`tafsir-font-label ${fontSize !== 17 ? 'is-modified' : ''}`}
                  onClick={() => {
                    setFontSize(17);
                    saveTafsirFontSize(17);
                  }}
                  disabled={fontSize === 17}
                  aria-label={`حجم الخط ${toArabicDigits(fontSize)}`}
                >
                  {toArabicDigits(fontSize)}
                </button>
                <button
                  type="button"
                  className="tafsir-icon-btn"
                  onClick={() => handleAdjustFontSize(1)}
                  disabled={fontSize >= 24}
                  aria-label="تكبير خط التفسير"
                >
                  <span className="tafsir-icon-btn-inc" aria-hidden="true">أ+</span>
                </button>
              </div>
            </div>
          )}

          <footer className="tafsir-modal-footer">
            {/* Desktop copy button */}
            {(extractedAyah.text || currentTafsirText) ? (
              <button
                type="button"
                className={`tafsir-copy-btn tafsir-copy-desktop ${copiedTafsir ? 'is-copied' : ''}`}
                onClick={handleCopyTafsir}
                title="نسخ الآية والتفسير"
              >
                {copiedTafsir ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>نسخ التفسير</span>
                  </>
                )}
              </button>
            ) : (
              <span className="tafsir-copy-desktop" />
            )}

            {/* Mobile bottom-right circular font button (inspired by reference screenshot) */}
            <button
              type="button"
              className={`tafsir-mobile-circle-btn ${showMobileFontPopover ? 'is-active' : ''}`}
              aria-expanded={showMobileFontPopover}
              aria-label="ضبط حجم خط التفسير"
              onClick={() => setShowMobileFontPopover((prev) => !prev)}
            >
              <Type className="w-[16px] h-[16px]" strokeWidth={2.1} aria-hidden="true" />
            </button>

            {/* Center Prev/Next Floating Pill */}
            <div className="tafsir-nav-pill">
              <button
                type="button"
                className="tafsir-nav-btn"
                disabled={!canStepPrev}
                onClick={() => handleStepAyah(-1)}
              >
                <ChevronRight className="w-4 h-4 tafsir-nav-chev-desktop" strokeWidth={2.2} />
                <ChevronUp className="w-4 h-4 tafsir-nav-chev-mobile" strokeWidth={2.2} />
                <span>السابق</span>
              </button>

              <span className="tafsir-footer-counter">
                {toArabicDigits(shownTarget.ayahNum)} / {toArabicDigits(totalAyat)}
              </span>

              <button
                type="button"
                className="tafsir-nav-btn"
                disabled={!canStepNext}
                onClick={() => handleStepAyah(1)}
              >
                <span>التالي</span>
                <ChevronLeft className="w-4 h-4 tafsir-nav-chev-desktop" strokeWidth={2.2} />
                <ChevronDown className="w-4 h-4 tafsir-nav-chev-mobile" strokeWidth={2.2} />
              </button>
            </div>

            {/* Mobile bottom-left Copy + Share capsule (matches reference screenshot!) */}
            <div className="tafsir-mobile-footer-capsule" role="group" aria-label="نسخ ومشاركة التفسير">
              <button
                type="button"
                className={`tafsir-mobile-capsule-btn ${copiedTafsir ? 'is-done' : ''}`}
                disabled={!extractedAyah.text && !currentTafsirText}
                onClick={handleCopyTafsir}
                aria-label="نسخ الآية والتفسير"
                title="نسخ التفسير"
              >
                {copiedTafsir ? (
                  <Check className="w-[16px] h-[16px]" strokeWidth={2.3} aria-hidden="true" />
                ) : (
                  <Copy className="w-[16px] h-[16px]" strokeWidth={2} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                className={`tafsir-mobile-capsule-btn ${sharedFeedback ? 'is-done' : ''}`}
                disabled={!extractedAyah.text && !currentTafsirText}
                onClick={() => handleShare(true)}
                aria-label="مشاركة الآية والتفسير"
                title="مشاركة"
              >
                {sharedFeedback ? (
                  <Check className="w-[16px] h-[16px]" strokeWidth={2.3} aria-hidden="true" />
                ) : (
                  <Share2 className="w-[16px] h-[16px]" strokeWidth={2} aria-hidden="true" />
                )}
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>,
    document.body
  );
};
