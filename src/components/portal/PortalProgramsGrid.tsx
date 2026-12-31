import React from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import {
  PROGRAM_CATALOG,
  PROGRAM_CATEGORIES,
  type AcademyProgramView,
} from '../../data/programCatalog';
import { prefetchProgram } from '../../utils/programPrefetch';
import { ProgramEmblem } from '../ProgramEmblem';

interface PortalProgramsGridProps {
  allowedViews?: ReadonlyArray<AcademyProgramView>;
  subtitleMap?: Partial<Record<AcademyProgramView, string>>;
  locked?: boolean;
  onLockedClick?: (view: AcademyProgramView) => void;
  onOpenProgram: (view: AcademyProgramView) => void;
  onPrewarmView?: (view: AcademyProgramView) => void;
}

const DEFAULT_CLASSROOM_VIEWS: ReadonlyArray<AcademyProgramView> = [
  'mushaf',
  'tajweed',
  'reading',
  'books',
  'whiteboard',
  'games',
  'lab',
];

export const PortalProgramsGrid: React.FC<PortalProgramsGridProps> = ({
  allowedViews = DEFAULT_CLASSROOM_VIEWS,
  subtitleMap,
  locked = false,
  onLockedClick,
  onOpenProgram,
  onPrewarmView,
}) => {
  const allowedSet = new Set(allowedViews);

  const prewarm = (view: AcademyProgramView) => {
    if (locked) return;
    prefetchProgram(view);
    onPrewarmView?.(view);
  };

  const sections = React.useMemo(() => {
    const learningItems = PROGRAM_CATALOG.filter(
      (item) => item.category === 'learning' && allowedSet.has(item.id)
    );
    const spaceItems = PROGRAM_CATALOG.filter(
      (item) => item.category === 'spaces' && allowedSet.has(item.id)
    );
    const managementItems = PROGRAM_CATALOG.filter(
      (item) => item.category === 'management' && allowedSet.has(item.id)
    );

    const groups: Array<{
      id: string;
      label: string;
      items: typeof PROGRAM_CATALOG;
    }> = [];

    if (learningItems.length > 0) {
      const meta = PROGRAM_CATEGORIES.find((c) => c.id === 'learning');
      groups.push({
        id: 'learning',
        label: meta?.label || 'التعليم والمكتبة',
        items: learningItems,
      });
    }

    // Merge Spaces (Whiteboard, Games) + Reports into one balanced 3-card row instead of an orphan card
    const supportingItems = [...spaceItems, ...managementItems];
    if (supportingItems.length > 0) {
      const hasManagement = managementItems.length > 0;
      groups.push({
        id: 'supporting',
        label: hasManagement ? 'التفاعل والأدوات المساندة' : 'الأنشطة والألعاب والمختبر',
        items: supportingItems,
      });
    }

    return groups;
  }, [allowedViews]);

  return (
    <div className="space-y-6">
      {/* Compact Authentic Platform Header */}
      <div className="flex flex-col items-center text-center">
        <h2
          className="text-[22px] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.4)] sm:text-[25px]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {allowedViews.length === 1 && allowedViews[0] === 'mushaf'
            ? 'المصحف الشريف'
            : locked
              ? 'برامج الشرح (تُفعَّل داخل الحصة)'
              : 'اختر البرنامج للبدء'}
        </h2>
        <div className="lesson-title-deco-line mt-0.5" aria-hidden="true">
          <span className="deco-line-half" />
          <span className="deco-rosette">✦</span>
          <span className="deco-line-half deco-line-r" />
        </div>
      </div>

      {sections.map((category) => {
        const { items } = category;
        const gridColsClass =
          items.length >= 4
            ? 'sm:grid-cols-2 xl:grid-cols-4'
            : items.length === 3
              ? 'sm:grid-cols-2 lg:grid-cols-3'
              : items.length === 2
                ? 'sm:grid-cols-2'
                : 'max-w-md mx-auto w-full';

        return (
          <section key={category.id} aria-labelledby={`portal-cat-${category.id}`} className="space-y-3">
            <header className="px-1">
              <h3
                id={`portal-cat-${category.id}`}
                className="text-[17px] font-extrabold text-white drop-shadow-[0_1px_10px_rgba(0,12,64,0.35)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {category.label}
              </h3>
            </header>

            <div className={`grid gap-4 ${gridColsClass}`}>
              {items.map((item) => {
                const customSub = locked
                  ? 'ابدأ حصة طالب لفتح البرنامج'
                  : subtitleMap?.[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    id={`portal-${item.cardDomId}`}
                    title={locked ? 'ابدأ حصة طالب أولاً لفتح هذا البرنامج' : item.description}
                    aria-label={`${item.label} — ${customSub || item.description}`}
                    aria-disabled={locked || undefined}
                    className={`home-card ${item.cardThemeClass} is-emblem-poster-card ${
                      locked ? 'opacity-80 saturate-[0.7]' : ''
                    }`}
                    onMouseEnter={() => prewarm(item.id)}
                    onFocus={() => prewarm(item.id)}
                    onPointerDown={() => prewarm(item.id)}
                    onClick={() => {
                      if (locked) {
                        onLockedClick?.(item.id);
                        return;
                      }
                      onOpenProgram(item.id);
                    }}
                  >
                    {locked && (
                      <span
                        aria-hidden="true"
                        className="absolute left-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900/65 text-amber-200 shadow-sm backdrop-blur-sm"
                      >
                        <Lock className="h-4 w-4" strokeWidth={2.2} />
                      </span>
                    )}

                    <div className="home-card-emblem-stage" aria-hidden="true">
                      <ProgramEmblem programId={item.id} size={94} variant="glyph" />
                    </div>

                    <div className="home-card-title-bar">
                      <div className="min-w-0 flex-1 text-right">
                        <span className="home-card-title block">{item.label}</span>
                        {customSub && (
                          <span className="mt-0.5 block truncate text-[11.5px] font-bold text-amber-200/95">
                            {customSub}
                          </span>
                        )}
                      </div>
                      {locked ? (
                        <Lock
                          className="home-card-arrow h-4 w-4 opacity-90"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowLeft
                          className="home-card-arrow"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default PortalProgramsGrid;
