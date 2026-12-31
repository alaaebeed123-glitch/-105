import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, CornerDownLeft, FileText, Hash, Search, Sparkles, X } from 'lucide-react';
import { toArabicDigits, type MushafDataset, type MushafSurahMeta } from '../utils/mushafData';
import {
  normalizeArabicForSearch,
  searchQuranIndex,
  type QuranSearchResult,
} from '../utils/quranIndexData';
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

const QUICK_SEARCH_CHIPS: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'آية الكرسي', query: 'الله لا اله الا هو الحي القيوم' },
  { label: 'سورة الكهف', query: 'الكهف' },
  { label: 'سورة يس', query: 'يس' },
  { label: 'سورة الرحمن', query: 'الرحمن' },
  { label: 'سورة الملك', query: 'الملك' },
  { label: 'سورة الواقعة', query: 'الواقعة' },
  { label: 'جزء ٣٠', query: 'جزء 30' },
];

function getResultKindLabel(kind: QuranSearchResult['kind']): string {
  switch (kind) {
    case 'direct-page':
      return 'صفحة';
    case 'direct-juz':
      return 'جزء';
    case 'direct-hizb':
      return 'حزب';
    default:
      return 'آية';
  }
}

function renderResultKindIcon(kind: QuranSearchResult['kind']): React.ReactNode {
  switch (kind) {
    case 'direct-page':
      return <FileText className="w-3 h-3" aria-hidden="true" />;
    case 'direct-juz':
      return <BookOpen className="w-3 h-3" aria-hidden="true" />;
    case 'direct-hizb':
      return <Hash className="w-3 h-3" aria-hidden="true" />;
    default:
      return <Sparkles className="w-3 h-3" aria-hidden="true" />;
  }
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
    chromeSelector: '.mushaf-search-header, .mushaf-search-sheet-handle-row',
    ignoreSelector: 'button, input, select, textarea',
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
      isPhone ? 160 : 20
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
        <div className="mushaf-search-sheet-handle-row" aria-hidden="true">
          <span className="mushaf-search-sheet-handle" />
        </div>

        <header className="mushaf-search-header">
          <div className="mushaf-search-input-wrap">
            <Search className="mushaf-search-icon w-4 h-4" aria-hidden="true" />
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
              placeholder="ابحث بكلمة من آية، أو سورة، أو رقم صفحة..."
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
                <X className="w-3.5 h-3.5" />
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

        {trimmedQuery === '' ? (
          <div className="mushaf-search-quick-section">
            <p className="mushaf-search-quick-caption">
              اكتب أي كلمة بدون تشكيل، أو اسم سورة، أو رقم صفحة (مثل ٢٥٥) أو جزء (مثل جزء ٣٠)
            </p>
            <div className="mushaf-search-quick-chips" role="group" aria-label="اختصارات بحث سريعة">
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className="mushaf-search-quick-chip"
                  onClick={() => {
                    setQuery(chip.query);
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : !dataset ? (
          <div className="mushaf-search-empty-state">
            <p className="mushaf-search-sub-hint">جارٍ تجهيز فهرس القرآن الكريم...</p>
          </div>
        ) : results.length === 0 ? (
          <div className="mushaf-search-empty-state">
            <p className="mushaf-search-hint-title">لا توجد نتائج مطابقة لـ «{trimmedQuery}»</p>
            <p className="mushaf-search-sub-hint">
              جرّب كتابة كلمة أبسط بدون تشكيل أو البحث باسم السورة أو رقم الصفحة
            </p>
          </div>
        ) : (
          <div ref={resultsRef} className="mushaf-search-results" role="listbox" aria-label="نتائج البحث">
            <div className="mushaf-search-count-bar">
              <span>{toArabicDigits(results.length)} نتيجة مطابقة</span>
              <span className="mushaf-search-kbd-hint" aria-hidden="true">
                <CornerDownLeft className="w-3 h-3" />
                <span>للانتقال</span>
              </span>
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
                  <div className="mushaf-search-result-title-group">
                    <span className={`mushaf-search-kind-badge is-${item.kind}`}>
                      {renderResultKindIcon(item.kind)}
                      <span>{getResultKindLabel(item.kind)}</span>
                    </span>
                    <span className="mushaf-search-result-title">{item.title}</span>
                  </div>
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
        )}
      </div>
    </div>,
    document.body
  );
};

export const MushafSearchModal = React.memo(MushafSearchModalInner);
