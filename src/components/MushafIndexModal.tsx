import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { toArabicDigits, type MushafDataset, type MushafSurahMeta } from '../utils/mushafData';
import { getOrBuildQuranStructureIndex, normalizeSurahNameForMatch } from '../utils/quranIndexData';

type IndexTab = 'surahs' | 'juz' | 'hizb' | 'sajdah';
type IndexPaperTheme = 'cream' | 'white' | 'sepia' | 'night';

interface MushafIndexModalProps {
  isOpen: boolean;
  onClose: () => void;
  dataset: MushafDataset | null;
  surahs: MushafSurahMeta[];
  currentPage: number;
  currentJozz: number;
  currentSurahId: number;
  paperTheme?: IndexPaperTheme;
  onJumpToLocation: (pageNum: number, ayahKey?: string) => void;
}

function getOffsetTopWithin(el: HTMLElement, ancestor: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

const MushafIndexModalInner: React.FC<MushafIndexModalProps> = ({
  isOpen,
  onClose,
  dataset,
  surahs,
  currentPage,
  currentJozz,
  currentSurahId,
  paperTheme = 'cream',
  onJumpToLocation,
}) => {
  const [activeTab, setActiveTab] = useState<IndexTab>('surahs');
  const [surahQuery, setSurahQuery] = useState('');
  const [selectedJuzFilter, setSelectedJuzFilter] = useState<number>(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onClose]);

  // Native mobile pull-down-to-close & background scroll-lock (<= 640px)
  useEffect(() => {
    if (!isOpen) return;
    const backdropEl = backdropRef.current;
    const scrimEl = scrimRef.current;
    const cardEl = cardRef.current;
    if (!backdropEl || !scrimEl || !cardEl) return;

    let active = false;
    let dragging = false;
    let fromChrome = false;
    let startedAtTop = false;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastDy = 0;

    const resetVisuals = () => {
      cardEl.classList.remove('is-sheet-dragging');
      scrimEl.classList.remove('is-sheet-dragging');
      cardEl.style.transform = '';
      scrimEl.style.opacity = '';
    };

    const isMobileSheet = () =>
      window.matchMedia(
        '(max-width: 640px), (orientation: landscape) and (max-height: 540px) and (max-width: 1024px)'
      ).matches;

    const onBackdropTouchMove = (e: TouchEvent) => {
      if (!isMobileSheet()) return;
      if ((e.target === backdropEl || e.target === scrimEl) && e.cancelable) {
        e.preventDefault();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (!isMobileSheet() || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Ignore interactive controls inside chrome (close button, inputs, selects)
      if (target.closest('button.mushaf-modal-close-btn, input, select, textarea')) {
        active = false;
        return;
      }
      const inChrome = Boolean(
        target.closest('.mushaf-index-sheet-handle, .mushaf-index-header, .mushaf-index-tabs-wrap')
      );
      const bodyEl = bodyRef.current;
      const inBody = Boolean(bodyEl && bodyEl.contains(target));
      if (!inChrome && !inBody) {
        active = false;
        return;
      }
      active = true;
      dragging = false;
      fromChrome = inChrome;
      startedAtTop = inBody && bodyEl ? bodyEl.scrollTop <= 1 : false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = performance.now();
      lastDy = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || !isMobileSheet() || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (!dragging) {
        // Vertical chrome drag or pulling down while already at top of list
        const canDragDown = fromChrome || startedAtTop;
        if (!canDragDown) {
          // If scrolling upward hits top mid-gesture, don't abruptly yank sheet
          active = false;
          return;
        }
        // Let horizontal gestures pass through if clearly horizontal
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
          active = false;
          return;
        }
        // Dragging UP inside the list scrolls normally (never drag sheet upward)
        if (dy < -6) {
          if (!fromChrome) {
            active = false;
            return;
          }
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (dy > 8 && Math.abs(dy) >= Math.abs(dx)) {
          dragging = true;
          cardEl.classList.add('is-sheet-dragging');
          scrimEl.classList.add('is-sheet-dragging');
        } else {
          if (fromChrome && e.cancelable) e.preventDefault();
          return;
        }
      }

      if (e.cancelable) e.preventDefault();
      const clampedDy = Math.max(0, dy);
      lastDy = clampedDy;
      const sheetHeight = Math.max(240, cardEl.offsetHeight || window.innerHeight * 0.76);
      const fade = Math.max(0, 1 - clampedDy / sheetHeight);
      cardEl.style.transform = `translate3d(0, ${clampedDy}px, 0)`;
      scrimEl.style.opacity = String(fade);
    };

    const onTouchEnd = () => {
      if (!active) return;
      const wasDragging = dragging;
      const dy = lastDy;
      const elapsed = Math.max(16, performance.now() - startTime);
      const velocity = dy / elapsed;
      active = false;
      dragging = false;
      lastDy = 0;

      if (!wasDragging) return;
      const shouldClose = dy > 90 || (dy > 45 && velocity > 0.45);
      resetVisuals();
      if (shouldClose) {
        onCloseRef.current();
      }
    };

    backdropEl.addEventListener('touchmove', onBackdropTouchMove, { passive: false });
    cardEl.addEventListener('touchstart', onTouchStart, { passive: true });
    cardEl.addEventListener('touchmove', onTouchMove, { passive: false });
    cardEl.addEventListener('touchend', onTouchEnd, { passive: true });
    cardEl.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      resetVisuals();
      backdropEl.removeEventListener('touchmove', onBackdropTouchMove);
      cardEl.removeEventListener('touchstart', onTouchStart);
      cardEl.removeEventListener('touchmove', onTouchMove);
      cardEl.removeEventListener('touchend', onTouchEnd);
      cardEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [isOpen]);

  // Center the active row via pure offsetTop math (zero scrollIntoView / getBoundingClientRect)
  useLayoutEffect(() => {
    if (!isOpen) return;
    if (activeTab === 'surahs' && surahQuery.trim() !== '') return;
    const container = bodyRef.current;
    if (!container) return;
    const currentEl = container.querySelector<HTMLElement>('.is-current');
    if (!currentEl) {
      container.scrollTop = 0;
      return;
    }
    const stickyBar = container.querySelector<HTMLElement>('.mushaf-index-filters');
    const stickyOffset = stickyBar ? stickyBar.offsetHeight : 0;
    const visibleHeight = Math.max(0, container.clientHeight - stickyOffset);
    const elTop = getOffsetTopWithin(currentEl, container);
    const targetTop = elTop - stickyOffset - Math.max(0, (visibleHeight - currentEl.offsetHeight) / 2);
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    container.scrollTop = Math.min(maxScroll, Math.max(0, targetTop));
  }, [isOpen, activeTab, surahQuery, currentPage, currentJozz, currentSurahId]);

  const indexData = useMemo(() => {
    if (!dataset || activeTab === 'surahs') return null;
    return getOrBuildQuranStructureIndex(dataset);
  }, [dataset, activeTab]);

  const filteredSurahs = useMemo(() => {
    const normQ = normalizeSurahNameForMatch(surahQuery);
    const trimmed = surahQuery.trim();
    if (!normQ && !trimmed) return surahs;
    return surahs.filter((s) => {
      const sNorm = normalizeSurahNameForMatch(s.name);
      return (
        sNorm.includes(normQ) ||
        String(s.id) === trimmed ||
        toArabicDigits(s.id) === trimmed
      );
    });
  }, [surahs, surahQuery]);

  const filteredQuarters = useMemo(() => {
    if (!indexData) return [];
    if (!selectedJuzFilter) return indexData.quarters;
    return indexData.quarters.filter((q) => q.jozz === selectedJuzFilter);
  }, [indexData, selectedJuzFilter]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={backdropRef}
      className={`mushaf-modal-backdrop is-index-backdrop ${isOpen ? 'is-open' : ''}`}
      dir="rtl"
      data-annotation-ui="true"
      data-mushaf-theme={paperTheme}
      aria-hidden={!isOpen}
      inert={!isOpen}
      onClick={(e) => {
        if (isOpen && (e.target === e.currentTarget || e.target === scrimRef.current)) onClose();
      }}
    >
      <div
        ref={scrimRef}
        className={`mushaf-index-scrim ${isOpen ? 'is-open' : ''}`}
        data-mushaf-theme={paperTheme}
        aria-hidden="true"
      />
      <div
        ref={cardRef}
        className={`mushaf-index-card ${isOpen ? 'is-open' : ''}`}
        data-mushaf-theme={paperTheme}
        role="dialog"
        aria-modal={isOpen || undefined}
        aria-label="فهرس المصحف"
      >
        <div className="mushaf-index-sheet-handle" aria-hidden="true">
          <span className="mushaf-index-sheet-handle-bar" />
        </div>

        <header className="mushaf-index-header">
          <div className="mushaf-index-title-stack">
            <h2 className="mushaf-index-title">فهرس المصحف</h2>
            <span className="mushaf-index-current-meta">
              ج {toArabicDigits(currentJozz)} · ص {toArabicDigits(currentPage)}
            </span>
          </div>
          <button
            type="button"
            className="mushaf-modal-close-btn"
            onClick={onClose}
            aria-label="إغلاق الفهرس"
            title="إغلاق (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="mushaf-index-tabs-wrap">
          <div className="mushaf-index-tabs" role="tablist" aria-label="أقسام الفهرس">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'surahs'}
              className={`mushaf-index-tab ${activeTab === 'surahs' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('surahs')}
            >
              السور
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'juz'}
              className={`mushaf-index-tab ${activeTab === 'juz' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('juz')}
            >
              الأجزاء
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'hizb'}
              className={`mushaf-index-tab ${activeTab === 'hizb' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('hizb')}
            >
              الأرباع
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sajdah'}
              className={`mushaf-index-tab ${activeTab === 'sajdah' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('sajdah')}
            >
              السجدات
            </button>
          </div>
        </div>

        <div className="mushaf-index-body" ref={bodyRef}>
          {activeTab === 'surahs' && (
            <div className="mushaf-index-pane">
              <div className="mushaf-index-filters">
                <div className="mushaf-index-search-box">
                  <Search className="mushaf-index-search-icon w-3.5 h-3.5" aria-hidden="true" />
                  <input
                    type="text"
                    inputMode="search"
                    enterKeyHint="search"
                    className="mushaf-index-filter-input"
                    value={surahQuery}
                    onChange={(e) => setSurahQuery(e.target.value)}
                    placeholder="ابحث عن سورة أو رقمها..."
                    aria-label="تصفية السور"
                  />
                  {surahQuery && (
                    <button
                      type="button"
                      className="mushaf-index-search-clear"
                      onClick={() => setSurahQuery('')}
                      aria-label="مسح البحث"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {filteredSurahs.length > 0 ? (
                <div className="mushaf-index-grid is-surahs">
                  {filteredSurahs.map((s) => {
                    const isCurrent = s.id === currentSurahId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={`mushaf-index-item-card ${isCurrent ? 'is-current' : ''}`}
                        onClick={() => {
                          onJumpToLocation(s.startPage);
                          onClose();
                        }}
                      >
                        <span className="mushaf-index-num-badge">{toArabicDigits(s.id)}</span>
                        <div className="mushaf-index-item-info">
                          <span className="mushaf-index-item-name">{s.name}</span>
                          <span className="mushaf-index-item-sub">
                            {s.rev} · {toArabicDigits(s.totalAyat)} آية
                          </span>
                        </div>
                        <span className="mushaf-index-page-tag">
                          <span className="mushaf-index-page-prefix">ص</span>
                          {toArabicDigits(s.startPage)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mushaf-index-empty">لا توجد سورة مطابقة</p>
              )}
            </div>
          )}

          {activeTab === 'juz' && (
            <div className="mushaf-index-pane">
              {indexData ? (
                <div className="mushaf-index-grid is-juz">
                  {indexData.juzSummaries.map((j) => {
                    const isCurrent = j.jozz === currentJozz;
                    return (
                      <button
                        key={j.jozz}
                        type="button"
                        className={`mushaf-index-item-card ${isCurrent ? 'is-current' : ''}`}
                        onClick={() => {
                          onJumpToLocation(j.pageNum, j.ayahKey);
                          onClose();
                        }}
                      >
                        <span className="mushaf-index-num-badge">{toArabicDigits(j.jozz)}</span>
                        <div className="mushaf-index-item-info">
                          <span className="mushaf-index-item-name">
                            {j.surahName} · آية {toArabicDigits(j.ayahNum)}
                          </span>
                          <span className="mushaf-index-item-snippet">{j.snippet}</span>
                        </div>
                        <span className="mushaf-index-page-tag">
                          <span className="mushaf-index-page-prefix">ص</span>
                          {toArabicDigits(j.pageNum)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mushaf-index-loading">جارٍ التحميل...</p>
              )}
            </div>
          )}

          {activeTab === 'hizb' && (
            <div className="mushaf-index-pane">
              {indexData ? (
                <>
                  <div className="mushaf-index-filters is-juz-select-bar">
                    <label className="mushaf-index-juz-filter">
                      <span>الجزء:</span>
                      <select
                        value={selectedJuzFilter}
                        onChange={(e) => setSelectedJuzFilter(Number(e.target.value))}
                      >
                        <option value={0}>الكل ({toArabicDigits(30)})</option>
                        {Array.from({ length: 30 }, (_, idx) => idx + 1).map((j) => (
                          <option key={j} value={j}>
                            الجزء {toArabicDigits(j)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="mushaf-index-list">
                    {filteredQuarters.map((q) => {
                      const isCurrent = q.pageNum === currentPage;
                      return (
                        <button
                          key={q.quarterNumber}
                          type="button"
                          className={`mushaf-index-row-card ${isCurrent ? 'is-current' : ''} ${
                            q.kind === 'hizb' ? 'is-hizb-head' : ''
                          }`}
                          onClick={() => {
                            onJumpToLocation(q.pageNum, q.ayahKey);
                            onClose();
                          }}
                        >
                          <span className="mushaf-index-ornament-symbol" aria-hidden="true">۞</span>
                          <div className="mushaf-index-item-info">
                            <span className="mushaf-index-item-name">
                              {q.kindLabel} {toArabicDigits(q.hizbNum)} · {q.surahName} ({toArabicDigits(q.ayahNum)})
                            </span>
                            <span className="mushaf-index-item-snippet">{q.snippet}</span>
                          </div>
                          <span className="mushaf-index-page-tag">
                            <span className="mushaf-index-page-prefix">ص</span>
                            {toArabicDigits(q.pageNum)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="mushaf-index-loading">جارٍ التحميل...</p>
              )}
            </div>
          )}

          {activeTab === 'sajdah' && (
            <div className="mushaf-index-pane">
              {indexData ? (
                <div className="mushaf-index-list">
                  {indexData.sajdahs.map((s) => {
                    const isCurrent = s.pageNum === currentPage;
                    return (
                      <button
                        key={s.ayahKey}
                        type="button"
                        className={`mushaf-index-row-card ${isCurrent ? 'is-current' : ''}`}
                        onClick={() => {
                          onJumpToLocation(s.pageNum, s.ayahKey);
                          onClose();
                        }}
                      >
                        <span className="mushaf-index-sajdah-symbol" aria-hidden="true">۩</span>
                        <div className="mushaf-index-item-info">
                          <span className="mushaf-index-item-name">
                            {s.surahName} · آية {toArabicDigits(s.ayahNum)}
                          </span>
                          <span className="mushaf-index-item-snippet">{s.snippet}</span>
                        </div>
                        <span className="mushaf-index-page-tag is-sajdah-tag">
                          <span className="mushaf-index-sajdah-juz">ج {toArabicDigits(s.jozz)}</span>
                          <span>
                            <span className="mushaf-index-page-prefix">ص</span>
                            {toArabicDigits(s.pageNum)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mushaf-index-loading">جارٍ التحميل...</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const MushafIndexModal = React.memo(MushafIndexModalInner);
