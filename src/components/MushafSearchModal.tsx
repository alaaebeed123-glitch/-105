import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { toArabicDigits, type MushafDataset, type MushafSurahMeta } from '../utils/mushafData';
import {
  normalizeArabicForSearch,
  searchQuranIndex,
  type QuranSearchResult,
} from '../utils/quranIndexData';

type SearchPaperTheme = 'cream' | 'white' | 'sepia' | 'night';

interface MushafSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  dataset: MushafDataset | null;
  surahs: MushafSurahMeta[];
  paperTheme?: SearchPaperTheme;
  onSelectResult: (result: QuranSearchResult) => void;
}

/**
 * Highlights matching words inside an Uthmani Quran snippet without breaking
 * Arabic diacritics or ligatures by comparing normalized word tokens.
 */
function renderHighlightedSnippet(snippet: string, rawQuery: string): React.ReactNode {
  const normQuery = normalizeArabicForSearch(rawQuery, true);
  if (!normQuery) return snippet;

  const queryTokens = normQuery
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (queryTokens.length === 0) return snippet;

  const parts = snippet.split(/(\s+)/);
  return parts.map((part, idx) => {
    if (!part || /^\s+$/.test(part)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    const normWord = normalizeArabicForSearch(part, false);
    const expandedWord = normalizeArabicForSearch(part, true);
    const isMatch = queryTokens.some(
      (tok) =>
        (normWord && normWord.includes(tok)) ||
        (expandedWord && expandedWord.includes(tok))
    );
    if (isMatch) {
      return (
        <mark key={idx} className="mushaf-search-highlight">
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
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
  const scrimRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      inputRef.current?.blur();
      return;
    }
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
      isPhone ? 90 : 25
    );
    return () => window.clearTimeout(t);
  }, [isOpen]);

  // Keep results computed while closing so the search bar never collapses its height mid-exit animation
  const results = useMemo(() => {
    if (!dataset || !query.trim()) return [];
    return searchQuranIndex(query, dataset, surahs, 40);
  }, [dataset, surahs, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen || !resultsRef.current) return;
    const activeEl = resultsRef.current.querySelector<HTMLElement>(
      `[data-result-index="${activeIdx}"]`
    );
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIdx, isOpen]);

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

  const trimmedQuery = query.trim();
  const hasDropdownBody = trimmedQuery !== '';

  return createPortal(
    <div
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
        className={`mushaf-search-card ${isOpen ? 'is-open' : ''} ${
          hasDropdownBody ? 'has-results-body' : 'is-bar-only'
        }`}
        data-mushaf-theme={paperTheme}
        role="dialog"
        aria-modal={isOpen || undefined}
        aria-label="البحث في القرآن الكريم"
      >
        <header className="mushaf-search-header">
          <div className="mushaf-search-input-wrap">
            <Search className="mushaf-search-icon w-[18px] h-[18px]" strokeWidth={2.1} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="mushaf-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن سورة أو آية أو صفحة..."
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
                <X className="w-3.5 h-3.5" strokeWidth={2.3} />
              </button>
            )}
          </div>
          <span className="mushaf-search-header-divider" aria-hidden="true" />
          <button
            type="button"
            className="mushaf-modal-close-btn"
            onClick={onClose}
            aria-label="إغلاق البحث"
            title="إغلاق (Esc)"
          >
            <X className="w-[17px] h-[17px]" strokeWidth={2.1} />
          </button>
        </header>

        {hasDropdownBody && (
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
                  data-result-index={idx}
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
                    <p className="mushaf-search-result-snippet">
                      {renderHighlightedSnippet(item.snippet, trimmedQuery)}
                    </p>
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
