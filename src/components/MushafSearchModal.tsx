import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { toArabicDigits, type MushafDataset, type MushafSurahMeta } from '../utils/mushafData';
import { searchQuranIndex, type QuranSearchResult } from '../utils/quranIndexData';
import { useMobileSheetDrag } from '../hooks/useMobileSheetDrag';

type SearchPaperTheme = 'cream' | 'white' | 'sepia' | 'night';

interface MushafSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  dataset: MushafDataset | null;
  surahs: MushafSurahMeta[];
  paperTheme?: SearchPaperTheme;
  onSelectResult: (result: QuranSearchResult) => void;
}

const MushafSearchModalInner: React.FC<MushafSearchModalProps> = ({
  isOpen,
  onClose,
  dataset,
  surahs,
  paperTheme = 'cream',
  onSelectResult,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useMobileSheetDrag({
    isOpen,
    onClose,
    cardRef,
    backdropRef,
    scrimRef,
    scrollRef: resultsRef,
    chromeSelector: '.mushaf-search-header',
    ignoreSelector: 'button.mushaf-modal-close-btn, input, select, textarea',
  });

  useEffect(() => {
    if (!isOpen) return;
    setActiveIdx(0);
    const isPhone =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(max-width: 640px)').matches;
    const t = window.setTimeout(
      () => {
        inputRef.current?.focus({ preventScroll: true });
        if (!isPhone) {
          inputRef.current?.select();
        }
      },
      isPhone ? 180 : 20
    );
    return () => window.clearTimeout(t);
  }, [isOpen]);

  const results = useMemo(() => {
    if (!isOpen || !dataset || !query.trim()) return [];
    return searchQuranIndex(query, dataset, surahs, 40);
  }, [isOpen, dataset, surahs, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown' && results.length > 0) {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % results.length);
      } else if (e.key === 'ArrowUp' && results.length > 0) {
        e.preventDefault();
        setActiveIdx((prev) => (prev - 1 + results.length) % results.length);
      } else if (e.key === 'Enter' && results.length > 0) {
        e.preventDefault();
        const chosen = results[activeIdx] ?? results[0];
        if (chosen) {
          onSelectResult(chosen);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, results, activeIdx, onSelectResult, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={backdropRef}
      className={`mushaf-modal-backdrop is-search-backdrop ${isOpen ? 'is-open' : ''}`}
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
        className={`mushaf-search-scrim ${isOpen ? 'is-open' : ''}`}
        data-mushaf-theme={paperTheme}
        aria-hidden="true"
      />
      <div
        ref={cardRef}
        className={`mushaf-search-card ${isOpen ? 'is-open' : ''}`}
        data-mushaf-theme={paperTheme}
        role="dialog"
        aria-modal={isOpen || undefined}
        aria-label="البحث في القرآن الكريم"
      >
        <header className="mushaf-search-header">
          <div className="mushaf-search-input-wrap">
            <Search className="mushaf-search-icon w-3.5 h-3.5" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              className="mushaf-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بكلمة أو سورة أو صفحة..."
              aria-label="عبارة البحث في القرآن الكريم"
            />
            {query && (
              <button
                type="button"
                className="mushaf-search-clear-btn"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus({ preventScroll: true });
                }}
                aria-label="مسح البحث"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            className="mushaf-modal-close-btn"
            onClick={onClose}
            aria-label="إغلاق البحث"
            title="إغلاق (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {query.trim() !== '' && (
          !dataset ? (
            <div className="mushaf-search-empty-state">
              <p className="mushaf-search-sub-hint">جارٍ تجهيز الفهرس...</p>
            </div>
          ) : results.length === 0 ? (
            <div className="mushaf-search-empty-state">
              <p className="mushaf-search-hint-title">لا توجد نتائج مطابقة</p>
            </div>
          ) : (
            <div ref={resultsRef} className="mushaf-search-results" role="listbox" aria-label="نتائج البحث">
              <div className="mushaf-search-count-bar">
                <span>{toArabicDigits(results.length)} نتيجة</span>
              </div>
              {results.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIdx}
                  className={`mushaf-search-result-row ${idx === activeIdx ? 'is-active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onSelectResult(item);
                    onClose();
                  }}
                >
                  <div className="mushaf-search-result-top">
                    <span className="mushaf-search-result-title">{item.title}</span>
                    <span className="mushaf-search-result-meta">{item.subtitle}</span>
                  </div>
                  {item.snippet && (
                    <p className="mushaf-search-result-snippet">{item.snippet}</p>
                  )}
                </button>
              ))}
            </div>
          )
        )}
      </div>
    </div>,
    document.body
  );
};

export const MushafSearchModal = React.memo(MushafSearchModalInner);
