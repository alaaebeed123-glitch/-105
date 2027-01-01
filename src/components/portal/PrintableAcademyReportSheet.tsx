import React from 'react';
import { BookOpen, ZoomIn } from 'lucide-react';
import type {
  AcademyReportAssetsRecord,
  AcademyReportMistakeAsset,
  AcademyReportMistakeMeta,
  AcademyReportRecord,
} from '../../firebase/academyStore';
import {
  scoreToSurahRating,
  SURAH_RATING_LABELS,
  type ReportOverallRating,
  type SurahProgressEntry,
} from '../reports/reportStore';
import { SafaraTypographyLogo } from '../SafaraTypographyLogo';
import {
  ReportGoldSlantedLines,
  ReportMastheadWatermarks,
} from '../reports/reportDecor';
import { toArabicDigits } from '../../utils/mushafData';

interface PrintableAcademyReportSheetProps {
  report: AcademyReportRecord;
  assets: AcademyReportAssetsRecord | null;
  loadingAssets?: boolean;
  onZoomImage?: (src: string, caption: string) => void;
  onJumpToMushaf?: (pageNum: number, surahId: number, ayahNum: number) => void;
  forPdfExport?: boolean;
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function formatArabicReportDate(isoDate: string): string {
  if (!isoDate) return '—';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return toArabicDigits(isoDate);
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = ARABIC_MONTHS[monthIdx];
  if (!monthName) return toArabicDigits(isoDate);
  return `${toArabicDigits(day)} ${monthName} ${toArabicDigits(year)}`;
}

function splitNonEmptyLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[•\-*▪▫·]+\s*/, '').trim())
    .filter((line) => line.length > 0);
}

function buildEffectiveSurahEntries(
  structured: SurahProgressEntry[] | undefined,
  fallbackText: string
): SurahProgressEntry[] {
  const filled = (structured ?? []).filter((e) => e.text.trim().length > 0);
  if (filled.length > 0) return filled;
  return splitNonEmptyLines(fallbackText).map((line, idx) => ({
    id: `fallback_${idx}`,
    text: line,
  }));
}

function getEntryTone(entry: SurahProgressEntry): ReportOverallRating | undefined {
  if (typeof entry.score === 'number') return scoreToSurahRating(entry.score);
  return entry.rating;
}

function getEntryEvalDisplay(
  entry: SurahProgressEntry
): { scorePart: string | null; labelPart: string | null } {
  if (typeof entry.score === 'number') {
    return {
      scorePart: `${toArabicDigits(entry.score)}/١٠`,
      labelPart: SURAH_RATING_LABELS[scoreToSurahRating(entry.score)],
    };
  }
  if (entry.rating) {
    return {
      scorePart: null,
      labelPart: SURAH_RATING_LABELS[entry.rating],
    };
  }
  return { scorePart: null, labelPart: null };
}

function formatMistakeAyahRangeLabel(m: AcademyReportMistakeMeta): string {
  if (m.isFullSurah) return 'السورة كاملة';
  if (m.endAyahNum && m.endAyahNum > m.ayahNum) {
    return `الآيات ${toArabicDigits(m.ayahNum)} – ${toArabicDigits(m.endAyahNum)}`;
  }
  return `آية ${toArabicDigits(m.ayahNum)}`;
}

interface SurahMistakeGroup {
  surahId: number;
  surahName: string;
  mistakes: AcademyReportMistakeMeta[];
}

export const PrintableAcademyReportSheet = React.forwardRef<
  HTMLDivElement,
  PrintableAcademyReportSheetProps
>(({ report, assets, loadingAssets = false, onZoomImage, onJumpToMushaf, forPdfExport = false }, ref) => {
  const { assetByMistakeId, assetBySurahAyahKey } = React.useMemo(() => {
    const byId = new Map<string, AcademyReportMistakeAsset>();
    const byKey = new Map<string, AcademyReportMistakeAsset>();
    if (assets?.mistakes) {
      for (const m of assets.mistakes) {
        if (m.id) byId.set(m.id, m);
        const key = `${m.surahId}:${m.ayahNum}:${m.endAyahNum ?? ''}`;
        if (!byKey.has(key)) byKey.set(key, m);
      }
    }
    return { assetByMistakeId: byId, assetBySurahAyahKey: byKey };
  }, [assets]);

  const resolveMistakeAsset = (mistake: AcademyReportMistakeMeta): AcademyReportMistakeAsset | undefined => {
    const byId = assetByMistakeId.get(mistake.id);
    if (byId) return byId;
    const key = `${mistake.surahId}:${mistake.ayahNum}:${mistake.endAyahNum ?? ''}`;
    return assetBySurahAyahKey.get(key);
  };

  const surahMistakeGroups = React.useMemo<SurahMistakeGroup[]>(() => {
    const order: SurahMistakeGroup[] = [];
    const byId = new Map<number, SurahMistakeGroup>();
    for (const m of report.mistakesMeta) {
      let group = byId.get(m.surahId);
      if (!group) {
        group = { surahId: m.surahId, surahName: m.surahName, mistakes: [] };
        byId.set(m.surahId, group);
        order.push(group);
      }
      group.mistakes.push(m);
    }
    return order;
  }, [report.mistakesMeta]);

  const attachments = assets?.attachments ?? [];
  const newHifzEntries = buildEffectiveSurahEntries(report.newHifzEntries, report.newHifzToday || '');
  const reviewEntries = buildEffectiveSurahEntries(report.reviewEntries, report.reviewToday || '');
  const nextHifzLines = splitNonEmptyLines(report.nextHifz || '');
  const nextReviewLines = splitNonEmptyLines(report.nextReview || '');
  const teacherNoteLines = splitNonEmptyLines(report.teacherNote || '');
  const tajweedText = (report.tajweedLesson || '').trim();
  const islamicText = (report.islamicLesson || '').trim();
  const readingText = (report.readingLesson || '').trim();

  const hasNewHifzToday = newHifzEntries.length > 0;
  const hasReviewToday = reviewEntries.length > 0;
  const hasQuranToday = hasNewHifzToday || hasReviewToday;
  const hasTajweedToday = tajweedText.length > 0;
  const hasIslamicToday = islamicText.length > 0;
  const hasReadingToday = readingText.length > 0;
  const hasLessonsToday = hasTajweedToday || hasIslamicToday || hasReadingToday;

  const hasNextHifz = nextHifzLines.length > 0;
  const hasNextReview = nextReviewLines.length > 0;
  const showSec2 = hasNextHifz || hasNextReview;
  const showSecMemo = teacherNoteLines.length > 0;
  const hasMistakes = report.mistakesMeta.length > 0;
  const hasAttachments = attachments.length > 0;
  const hasAnyOtherSection = showSec2 || showSecMemo || hasMistakes || hasAttachments;

  const showSec1 = hasQuranToday || hasLessonsToday || !hasAnyOtherSection;
  const sec1FallbackEmpty = !hasQuranToday && !hasLessonsToday;
  const showSec1Hifz = hasNewHifzToday || sec1FallbackEmpty;
  const showSec1Review = hasReviewToday || sec1FallbackEmpty;
  const mergedLessonCount = (hasTajweedToday ? 1 : 0) + (hasIslamicToday ? 1 : 0);
  const hasMergedLessons = mergedLessonCount > 0;
  const showSec1UnifiedCard = showSec1Hifz || showSec1Review || hasMergedLessons;

  const anyFilledSurahHasScore = [...newHifzEntries, ...reviewEntries].some(
    (e) => typeof e.score === 'number' || Boolean(e.rating)
  );
  const showEvalCol = (showSec1Hifz || showSec1Review) && anyFilledSurahHasScore;

  const showTeacherInCover = Boolean(report.teacherName && report.teacherName.trim().length > 0);
  const stuLen = (report.studentName.trim() || 'اسم الطالب').length;
  const stuSizeClass = stuLen > 34 ? 'is-name-xs' : stuLen > 24 ? 'is-name-sm' : '';
  const teaLen = (report.teacherName?.trim() || '').length;
  const teaSizeClass = teaLen > 30 ? 'is-meta-sm' : '';

  // Sequential editorial chapter numbers matching the original report (٠١، ٠٢، ٠٣، ٠٤)
  let chapterCounter = 0;
  const nextChapterNum = () => {
    chapterCounter += 1;
    return toArabicDigits(String(chapterCounter).padStart(2, '0'));
  };
  const sec1Num = showSec1 ? nextChapterNum() : '';
  const sec2Num = showSec2 ? nextChapterNum() : '';
  const secMistakesNum = hasMistakes ? nextChapterNum() : '';
  const secBoardNum = hasAttachments ? nextChapterNum() : '';

  const bodyUnits =
    0.6 +
    (showSecMemo ? 0.18 : 0) +
    report.mistakesMeta.length * 0.35 +
    attachments.length * 0.45;
  const estimatedTotalPages = Math.max(2, 1 + Math.ceil(bodyUnits));

  const renderQuranRowTable = (
    entries: SurahProgressEntry[],
    label: string,
    toneClass: 'is-tone-hifz' | 'is-tone-review',
    showEvalHeaderLabel: boolean
  ) => (
    <div
      className={`report-inst-table is-solo-card ${showEvalCol ? 'has-eval-col' : 'is-no-eval-col'}`}
      data-report-block="true"
    >
      <div className={`report-inst-row is-quran-row ${toneClass}`}>
        <div className={`report-inst-track-cell ${showEvalCol ? 'has-eval' : ''}`}>
          <div className="report-inst-track-main-col">
            <span className="report-inst-track-label">{label}</span>
          </div>
          {showEvalCol && (
            <div className="report-inst-track-eval-head">
              {showEvalHeaderLabel && (
                <span className="report-inst-track-eval-label">التقييم</span>
              )}
            </div>
          )}
        </div>
        <div className="report-inst-surah-stack">
          {entries.length === 0 ? (
            <div className={`report-inst-surah-line ${showEvalCol ? 'has-eval' : ''}`}>
              <div className="report-inst-surah-main">
                <span className="report-ledger-value is-placeholder">—</span>
              </div>
              {showEvalCol && (
                <div className="report-inst-surah-eval">
                  <span className="report-inst-eval-empty">—</span>
                </div>
              )}
            </div>
          ) : (
            entries.map((entry, idx) => {
              const showIdx = entries.length > 1;
              const tone = getEntryTone(entry);
              const { scorePart, labelPart } = getEntryEvalDisplay(entry);
              return (
                <div
                  key={entry.id || idx}
                  className={`report-inst-surah-line ${showIdx ? 'has-idx' : ''} ${showEvalCol ? 'has-eval' : ''}`}
                >
                  {showIdx && (
                    <span className="report-inst-surah-idx" aria-hidden="true">
                      {toArabicDigits(idx + 1)}
                    </span>
                  )}
                  <div className="report-inst-surah-main">
                    <span className="report-ledger-value report-surah-entry-text">
                      {entry.text.trim()}
                    </span>
                  </div>
                  {showEvalCol && (
                    <div className="report-inst-surah-eval">
                      {scorePart || labelPart ? (
                        <span
                          className={`report-inst-eval-chip ${tone ? `is-rating-${tone}` : ''}`}
                        >
                          {labelPart && <span className="report-inst-eval-word">{labelPart}</span>}
                          {scorePart &&
                            (typeof entry.score === 'number' ? (
                              <strong className="report-inst-eval-num is-export-score" dir="rtl">
                                <span>{toArabicDigits(entry.score)}</span>
                                <span aria-hidden="true">/</span>
                                <span>١٠</span>
                              </strong>
                            ) : (
                              <strong className="report-inst-eval-num">{scorePart}</strong>
                            ))}
                        </span>
                      ) : (
                        <span className="report-inst-eval-empty">—</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  const sheetNode = (
    <div
      ref={ref}
      dir="rtl"
      className={`report-sheet-paper is-direct-edit is-institutional-sheet ${
        forPdfExport
          ? 'is-exporting'
          : '!rounded-2xl !border !border-[#D6E4FA] !shadow-[0_18px_42px_-16px_rgba(0,18,86,0.3)]'
      }`}
    >
      {/* Page 1: Full-Page Editorial Royal Cobalt Cover Page (100% Exact Original Design) */}
      <header className="report-sheet-header is-cover-header" data-report-block="true">
        <div className="report-sheet-masthead is-hero-student is-full-cover">
          <ReportMastheadWatermarks tone="ice" />

          <div className="report-cover-top">
            <span className="report-cover-brand-kicker">أكاديمية</span>
            <SafaraTypographyLogo
              size="lg"
              diacriticsFill="gradient"
              showEmblem
              showTagline={false}
              interactive={false}
              className="report-masthead-brand-logo"
              instanceId={forPdfExport ? 'safara-pdf-report-logo' : 'safara-preview-report-logo'}
            />
          </div>

          <div className="report-cover-center">
            <div className="report-hero-focus-title is-cover-title">
              <h1 className="report-sheet-masthead-motto">تقرير الحصة</h1>
              <ReportGoldSlantedLines tone="ice" />
            </div>

            <div className="report-cover-identity-card">
              <span className="report-cover-field-label">الطالب</span>
              <h2 className={`report-hero-student-name is-inline-edit-row is-cover-student ${stuSizeClass}`}>
                <span>{report.studentName.trim() || 'اسم الطالب'}</span>
              </h2>
            </div>
          </div>

          <div className="report-cover-bottom">
            <div className={`report-cover-meta-bar ${showTeacherInCover ? '' : 'is-date-only'}`}>
              {showTeacherInCover && (
                <div className="report-cover-meta-cell is-teacher-cell">
                  <span className="report-cover-meta-label">المعلم</span>
                  <div className={`report-cover-meta-val ${teaSizeClass}`}>
                    <span>{report.teacherName.trim()}</span>
                  </div>
                </div>
              )}

              {showTeacherInCover && (
                <span className="report-cover-meta-sep" aria-hidden="true" />
              )}

              <div className="report-cover-meta-cell is-date-cell">
                <span className="report-cover-meta-label">تاريخ الحصة</span>
                <span className="report-cover-meta-val">
                  {formatArabicReportDate(report.sessionDate)}
                </span>
              </div>
            </div>

            <div className="report-cover-footer">
              <span>{report.academyTitle || 'أكاديمية حَقَّ تِلَاوَتِهِ لتعليم القرآن الكريم'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Page 2+: Official Institutional Report Body */}
      <div className="report-sheet-body" data-report-page-break-before="true">
        {/* Section 1: Session Accomplishments */}
        {showSec1 && (
          <section className="report-sheet-section is-inst-section">
            <div
              className="report-inst-chap-head"
              data-report-block="true"
              data-report-keep-next="true"
            >
              <div className="report-inst-chap-head-main">
                <span className="report-inst-chap-num" aria-hidden="true">
                  {sec1Num}
                </span>
                <h3 className="report-inst-chap-title">ما تم إنجازه في الحصة</h3>
              </div>
            </div>

            {showSec1UnifiedCard && (
              <div
                className="report-inst-sec1-stack"
                role="region"
                aria-label="جدول إنجاز الحصة"
              >
                {showSec1Hifz &&
                  renderQuranRowTable(newHifzEntries, 'الحفظ الجديد', 'is-tone-hifz', true)}

                {showSec1Review &&
                  renderQuranRowTable(reviewEntries, 'المراجعة', 'is-tone-review', !showSec1Hifz)}

                {hasMergedLessons && (
                  <div
                    className={`report-inst-merged-lessons ${
                      showSec1Hifz || showSec1Review ? 'has-quran-above' : ''
                    }`}
                    data-report-block="true"
                  >
                    <div className={`report-inst-merged-lessons-grid is-cols-${mergedLessonCount}`}>
                      {hasTajweedToday && (
                        <div className="report-inst-merged-lesson-col is-lesson-tajweed">
                          <div className="report-inst-merged-lesson-head">
                            <span className="report-inst-track-label">التجويد</span>
                          </div>
                          <div className="report-inst-merged-lesson-body">
                            <p className="report-ledger-value">{tajweedText}</p>
                          </div>
                        </div>
                      )}

                      {hasIslamicToday && (
                        <div className="report-inst-merged-lesson-col is-lesson-islamic">
                          <div className="report-inst-merged-lesson-head">
                            <span className="report-inst-track-label">التربية الإسلامية</span>
                          </div>
                          <div className="report-inst-merged-lesson-body">
                            <p className="report-ledger-value">{islamicText}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {hasReadingToday && (
              <div
                className="report-inst-table is-lessons-grid-card"
                data-report-block="true"
              >
                <div className="report-inst-lessons-grid is-cols-1">
                  <div className="report-inst-lesson-col">
                    <div className="report-inst-lesson-col-head is-with-tools">
                      <span className="report-inst-track-label">التأسيس القرائي</span>
                    </div>
                    <div className="report-inst-lesson-col-body">
                      <p className="report-ledger-value">{readingText}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Section 2: Next-Session Plan */}
        {showSec2 && (
          <section className="report-sheet-section is-inst-section">
            <div
              className="report-inst-chap-head"
              data-report-block="true"
              data-report-keep-next="true"
            >
              <div className="report-inst-chap-head-main">
                <span className="report-inst-chap-num" aria-hidden="true">
                  {sec2Num}
                </span>
                <h3 className="report-inst-chap-title">المطلوب للحصة القادمة</h3>
              </div>
            </div>

            <div
              className="report-inst-table is-plan-card is-plan-grid-card"
              role="region"
              aria-label="خطة الحصة القادمة"
              data-report-block="true"
            >
              <div
                className={`report-inst-plan-grid is-cols-${
                  (hasNextHifz ? 1 : 0) + (hasNextReview ? 1 : 0)
                }`}
              >
                {hasNextHifz && (
                  <div className="report-inst-plan-col">
                    <div className="report-inst-row is-plan-row">
                      <div className="report-inst-track-cell">
                        <span className="report-inst-track-label">الحفظ الجديد</span>
                      </div>
                      <div className="report-inst-surah-stack">
                        {nextHifzLines.map((line, idx) => (
                          <div
                            key={idx}
                            className={`report-inst-surah-line ${nextHifzLines.length > 1 ? 'has-idx' : ''}`}
                          >
                            {nextHifzLines.length > 1 && (
                              <span
                                className="report-inst-surah-idx is-plan-num-cell"
                                aria-hidden="true"
                              >
                                {toArabicDigits(idx + 1)}
                              </span>
                            )}
                            <div className="report-inst-surah-main">
                              <span className="report-ledger-value report-surah-entry-text">
                                {line}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {hasNextReview && (
                  <div className="report-inst-plan-col">
                    <div className="report-inst-row is-plan-row">
                      <div className="report-inst-track-cell">
                        <span className="report-inst-track-label">المراجعة</span>
                      </div>
                      <div className="report-inst-surah-stack">
                        {nextReviewLines.map((line, idx) => (
                          <div
                            key={idx}
                            className={`report-inst-surah-line ${nextReviewLines.length > 1 ? 'has-idx' : ''}`}
                          >
                            {nextReviewLines.length > 1 && (
                              <span
                                className="report-inst-surah-idx is-plan-num-cell"
                                aria-hidden="true"
                              >
                                {toArabicDigits(idx + 1)}
                              </span>
                            )}
                            <div className="report-inst-surah-main">
                              <span className="report-ledger-value report-surah-entry-text">
                                {line}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Teacher Guidance & Notes */}
        {showSecMemo && (
          <section className="report-sheet-section is-inst-section is-inst-memo-section">
            <div className="report-inst-memo-card">
              <div
                className="report-inst-memo-card-head"
                data-report-block="true"
                data-report-keep-next="true"
              >
                <div className="report-inst-memo-card-head-title-group">
                  <h4 className="report-inst-memo-card-title">ملاحظات المعلم</h4>
                </div>
              </div>
              <div className="report-inst-memo-body" data-report-block="true">
                <ol className="report-inst-memo-bullets">
                  {teacherNoteLines.map((line, lineIdx) => (
                    <li key={lineIdx} className="report-inst-memo-bullet-item">
                      {teacherNoteLines.length > 1 && (
                        <span className="report-inst-memo-num" aria-hidden="true">
                          {toArabicDigits(lineIdx + 1)}
                        </span>
                      )}
                      <span className="report-inst-memo-bullet-text">{line}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>
        )}

        {/* Section 3: Visual Ayah Mistakes — Sky-Blue Surah Banner + 2-Column Ayah Cards */}
        {hasMistakes && (
          <section className="report-sheet-section is-featured-mistakes is-inst-section">
            <div
              className="report-inst-chap-head is-with-meta"
              data-report-block="true"
              data-report-keep-next="true"
            >
              <div className="report-inst-chap-head-main">
                <span className="report-inst-chap-num" aria-hidden="true">
                  {secMistakesNum}
                </span>
                <h3 className="report-inst-chap-title">مواضع تحتاج إلى تركيز ومراجعة</h3>
              </div>
              {loadingAssets && !forPdfExport && (
                <div className="report-inst-chap-submeta">
                  <span className="report-sheet-count-inline">
                    جاري تحميل صور الآيات المعلّمة...
                  </span>
                </div>
              )}
            </div>

            <div className="report-sheet-surah-groups">
              {surahMistakeGroups.map((group) => (
                <div key={group.surahId} className="report-inst-surah-cluster">
                  <div
                    className="report-inst-surah-banner"
                    data-report-block="true"
                    data-report-keep-next="true"
                  >
                    <span className="report-inst-surah-banner-title">
                      سورة {group.surahName}
                    </span>
                  </div>

                  <div
                    className={`report-inst-ayah-grid ${
                      group.mistakes.length === 1 ? 'is-single' : 'is-multi'
                    }`}
                  >
                    {group.mistakes.map((mistake) => {
                      const asset = resolveMistakeAsset(mistake);
                      const isFullSpanCard = Boolean(mistake.isFullSurah);
                      const refLabel = formatMistakeAyahRangeLabel(mistake);
                      const caption = `سورة ${mistake.surahName} — ${refLabel}`;

                      return (
                        <article
                          key={mistake.id}
                          className={`report-inst-ayah-card is-editable-mistake ${
                            isFullSpanCard ? 'is-full-span' : ''
                          }`}
                          data-report-block="true"
                        >
                          <div className="report-inst-ayah-head">
                            <span className="report-inst-ayah-ref">{refLabel}</span>

                            {!forPdfExport && (onZoomImage || onJumpToMushaf) && (
                              <div className="report-mistake-head-actions">
                                <div className="flex items-center gap-1.5">
                                  {asset?.imageDataUrl && onZoomImage && (
                                    <button
                                      type="button"
                                      onClick={() => onZoomImage(asset.imageDataUrl, caption)}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-bold text-[#0032C4] ring-1 ring-[#D4E2FA] transition hover:bg-white"
                                      title="تكبير صورة الآية"
                                    >
                                      <ZoomIn className="h-3 w-3" aria-hidden="true" />
                                      <span>تكبير</span>
                                    </button>
                                  )}
                                  {onJumpToMushaf && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onJumpToMushaf(
                                          mistake.pageNum || 1,
                                          mistake.surahId,
                                          mistake.ayahNum
                                        )
                                      }
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-bold text-[#0032C4] ring-1 ring-[#D4E2FA] transition hover:bg-white"
                                      title="فتح الآية في المصحف"
                                    >
                                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                                      <span>بالمصحف</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="report-inst-ayah-body">
                            {asset?.imageDataUrl ? (
                              <div className="report-sheet-mistake-visual">
                                <img
                                  src={asset.imageDataUrl}
                                  alt={caption}
                                  className={!forPdfExport && onZoomImage ? 'cursor-zoom-in' : ''}
                                  onClick={
                                    !forPdfExport && onZoomImage
                                      ? () => onZoomImage(asset.imageDataUrl, caption)
                                      : undefined
                                  }
                                />
                              </div>
                            ) : (
                              mistake.ayahText && (
                                <div className="px-4 py-3 text-center">
                                  <p
                                    className="text-[20px] leading-[2.1] text-[#1A1610]"
                                    style={{ fontFamily: 'var(--font-quran)' }}
                                  >
                                    {mistake.ayahText}
                                  </p>
                                  {!loadingAssets && !forPdfExport && (
                                    <p className="mt-1 text-[11px] font-semibold text-slate-400">
                                      تقرير قديم محفوظ بنص الآية (التقارير الجديدة تُرفق بصورة الآية مع علامات القلم تلقائياً).
                                    </p>
                                  )}
                                </div>
                              )
                            )}
                          </div>

                          {mistake.note.trim() && (
                            <p className="report-inst-ayah-note-strip">
                              <strong className="report-inst-ayah-note-label">
                                ملاحظة المعلم:
                              </strong>{' '}
                              {mistake.note.trim()}
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section 4: Explanation Images & Whiteboard Snapshots */}
        {hasAttachments && (
          <section className="report-sheet-section is-inst-section">
            <div
              className="report-inst-chap-head"
              data-report-block="true"
              data-report-keep-next="true"
            >
              <div className="report-inst-chap-head-main">
                <span className="report-inst-chap-num" aria-hidden="true">
                  {secBoardNum}
                </span>
                <h3 className="report-inst-chap-title">صور ولقطات الشرح</h3>
              </div>
            </div>

            <div className="report-sheet-surah-groups">
              {attachments.map((att) => (
                <article
                  key={att.id}
                  className="report-inst-ayah-card is-board-rail-card"
                  data-report-block="true"
                >
                  <div className="report-inst-ayah-head">
                    <span className="report-inst-ayah-ref is-rail-wrap">
                      {att.title.trim() || 'لقطة شرح'}
                    </span>
                    {!forPdfExport && onZoomImage && (
                      <button
                        type="button"
                        onClick={() => onZoomImage(att.imageDataUrl, att.title || 'لقطة شرح')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-bold text-[#0032C4] ring-1 ring-[#D4E2FA] transition hover:bg-white"
                      >
                        <ZoomIn className="h-3 w-3" aria-hidden="true" />
                        <span>تكبير</span>
                      </button>
                    )}
                  </div>
                  <div className="report-inst-ayah-body is-board-panel">
                    <div className="report-sheet-mistake-visual is-board">
                      <img
                        src={att.imageDataUrl}
                        alt={att.title}
                        className={!forPdfExport && onZoomImage ? 'cursor-zoom-in' : ''}
                        onClick={
                          !forPdfExport && onZoomImage
                            ? () => onZoomImage(att.imageDataUrl, att.title || 'لقطة شرح')
                            : undefined
                        }
                      />
                    </div>
                  </div>
                  {att.note.trim() && (
                    <p className="report-inst-ayah-note-strip">
                      <strong className="report-inst-ayah-note-label">
                        ملاحظة المعلم:
                      </strong>{' '}
                      {att.note.trim()}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Minimal Original Footer */}
      <footer
        className="report-sheet-footer is-minimal-footer"
        data-report-block="true"
        data-report-dom-footer="true"
      >
        <span className="report-sheet-footer-page-hint">
          {`صفحة ٢ من ${toArabicDigits(estimatedTotalPages)}`}
        </span>
        <span className="report-footer-brand-name">
          {report.academyTitle || 'أكاديمية حَقَّ تِلَاوَتِهِ'}
        </span>
      </footer>
    </div>
  );

  if (forPdfExport) {
    return sheetNode;
  }

  return (
    <div className="w-full overflow-x-clip pb-3">
      <div className="mx-auto w-full max-w-[794px]">{sheetNode}</div>
    </div>
  );
});

PrintableAcademyReportSheet.displayName = 'PrintableAcademyReportSheet';

export default PrintableAcademyReportSheet;
