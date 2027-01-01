import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Clock,
  ExternalLink,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  Play,
  Target,
  UserCheck,
  Video,
} from 'lucide-react';
import type { AcademyProgramView } from '../../data/programCatalog';
import { getReadingUnitById } from '../../data/platformCurriculum';
import type {
  AcademyReportRecord,
  AcademyScheduleRecord,
  AcademyStudentRecord,
} from '../../firebase/academyStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { RATING_LABELS, requestJumpToMushafAyah } from '../reports/reportStore';
import { STUDENT_LEVEL_LABELS } from '../students/studentStore';
import { TAJWEED_TOPICS, type TajweedTabId } from '../tajweed/tajweedConfig';
import { ProgramEmblem } from '../ProgramEmblem';
import { toArabicDigits } from '../../utils/mushafData';
import { playTabSwitch } from '../../utils/feedbackEffects';
import {
  AcademyPortalShell,
  type PortalNavItem,
  type PortalNotificationItem,
} from './AcademyPortalShell';
import { AcademyReportsArchive } from './AcademyReportsArchive';
import { AcademyScheduleBoard } from './AcademyScheduleBoard';
import {
  findNextUpcomingSession,
  formatArabicShortSessionDate,
  formatTimeArabic12,
  getTimeGreeting,
  SUBJECT_LABEL_MAP,
} from './portalScheduleUtils';
import { PortalProgramsGrid } from './PortalProgramsGrid';

export type StudentPortalSection = 'overview' | 'schedule' | 'reports' | 'homework' | 'programs';
export type StudentAllowedProgram = 'mushaf' | 'tajweed' | 'reading' | 'books' | 'games' | 'lab';

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRatingBadgeClasses(rating?: string): string {
  if (rating === 'excellent') return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80';
  if (rating === 'very_good') return 'bg-sky-50 text-[#0032C4] ring-1 ring-sky-200/80';
  if (rating === 'good') return 'bg-amber-50 text-amber-900 ring-1 ring-amber-200/80';
  return 'bg-rose-50 text-rose-800 ring-1 ring-rose-200/80';
}

// Student/Parent portal currently shows Mushaf only.
// Paused until further notice: 'tajweed', 'reading', 'books', 'games', 'lab'.
const STUDENT_PROGRAMS: ReadonlyArray<StudentAllowedProgram> = [
  'mushaf',
];

interface StudentPortalProps {
  headerAction?: React.ReactNode;
  activeSection: StudentPortalSection;
  onNavigatePortal: (section: StudentPortalSection) => void;
  previewStudent?: AcademyStudentRecord | null;
  previewReportsOverride?: AcademyReportRecord[];
  previewSchedulesOverride?: AcademyScheduleRecord[];
  onOpenView: (
    view: StudentAllowedProgram,
    options?: {
      tajweedTopic?: string;
      tajweedTab?: TajweedTabId;
      readingTarget?: { mainCat: string; subTab: string; pageNum?: number };
      bookTarget?: { bookId: string; pageNum?: number };
    }
  ) => void;
  onPrewarmView?: (view: AcademyProgramView) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  headerAction,
  activeSection: section,
  onNavigatePortal,
  previewStudent,
  previewReportsOverride,
  previewSchedulesOverride,
  onOpenView,
  onPrewarmView,
}) => {
  const { user, identity, academyReports, academySchedules } = useFirebaseAuth();
  const [pendingReportId, setPendingReportId] = useState<string | null>(null);

  const student = previewStudent !== undefined ? previewStudent : (identity?.studentProfile ?? null);
  const effectiveReports = previewReportsOverride ?? academyReports;
  const effectiveSchedules = previewSchedulesOverride ?? academySchedules;
  const studentDisplayName = student?.name || user?.displayName || 'طالبنا الكريم';
  const levelLabel = student ? STUDENT_LEVEL_LABELS[student.level] : 'قرآن';
  const greeting = getTimeGreeting();

  const tajweedTopicMeta = student?.tajweed?.topicId
    ? TAJWEED_TOPICS.find((t) => t.id === student.tajweed?.topicId)
    : undefined;
  const readingUnitMeta = student?.reading?.unitId
    ? getReadingUnitById(student.reading.unitId)
    : undefined;

  const nextMatch = useMemo(
    () => findNextUpcomingSession(effectiveSchedules),
    [effectiveSchedules]
  );

  const allowedPrograms = useMemo<StudentAllowedProgram[]>(() => {
    if (student?.enabledPrograms && student.enabledPrograms.length > 0) {
      const filtered = STUDENT_PROGRAMS.filter((p) => student.enabledPrograms!.includes(p));
      return filtered.length > 0 ? filtered : [...STUDENT_PROGRAMS];
    }
    return [...STUDENT_PROGRAMS];
  }, [student?.enabledPrograms]);

  const todayIso = useMemo(() => getTodayLocalIso(), []);

  const orderedReports = useMemo(() => {
    const todayItems: AcademyReportRecord[] = [];
    const olderItems: AcademyReportRecord[] = [];
    for (const rep of effectiveReports) {
      const dateKey = (rep.sessionDate || '').trim().slice(0, 10);
      if (dateKey === todayIso) {
        todayItems.push(rep);
      } else {
        olderItems.push(rep);
      }
    }
    return { todayItems, olderItems };
  }, [effectiveReports, todayIso]);

  const latestReport = orderedReports.todayItems[0] ?? orderedReports.olderItems[0] ?? null;
  const directHomework = student?.whiteboard?.nextAssignment?.trim() || '';

  const allFocusAyahs = useMemo(() => {
    const items: Array<{
      id: string;
      surahId: number;
      surahName: string;
      ayahNum: number;
      endAyahNum?: number;
      isFullSurah?: boolean;
      pageNum: number;
      note?: string;
      sessionDate: string;
    }> = [];
    const seen = new Set<string>();
    for (const rep of effectiveReports) {
      for (const m of rep.mistakesMeta) {
        const key = `${m.surahId}:${m.ayahNum}:${m.endAyahNum ?? ''}:${m.isFullSurah ? '1' : '0'}:${m.note || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ ...m, sessionDate: rep.sessionDate });
      }
    }
    return items;
  }, [effectiveReports]);

  const studentNotifications = useMemo<PortalNotificationItem[]>(() => {
    const list: PortalNotificationItem[] = [];
    if (nextMatch) {
      list.push({
        id: `stu_next_${nextMatch.session.id}_${nextMatch.session.day}`,
        title: 'حصتك القادمة',
        description: `${nextMatch.countdownLabel} · ${formatTimeArabic12(nextMatch.session.startTime)}`,
        tone: 'info',
        targetSectionId: 'schedule',
        meta: 'جدول حصصي',
      });
    }
    for (const rep of effectiveReports.slice(0, 3)) {
      list.push({
        id: `stu_rep_${rep.id}_${rep.updatedAt || ''}`,
        title: 'تقرير حصة معتمد جديد',
        description: rep.surahSummary || 'تم اعتماد تقرير حصتك وإتاحته للمعاينة وتنزيل PDF.',
        tone: 'success',
        targetSectionId: 'reports',
        meta: formatArabicShortSessionDate(rep.sessionDate),
      });
    }
    return list;
  }, [nextMatch, effectiveReports]);

  const navItems: PortalNavItem[] = [
    { id: 'overview', label: 'الرئيسية', icon: LayoutDashboard },
    { id: 'schedule', label: 'جدول حصصي', icon: CalendarDays, badge: effectiveSchedules.length },
    { id: 'reports', label: 'تقاريري', icon: ClipboardCheck, badge: effectiveReports.length },
    {
      id: 'homework',
      label: 'واجباتي وملاحظاتي',
      icon: ListChecks,
      badge: allFocusAyahs.length,
    },
    {
      id: 'programs',
      label: allowedPrograms.length === 1 && allowedPrograms[0] === 'mushaf' ? 'المصحف الشريف' : 'المصحف والدروس',
      icon: allowedPrograms.length === 1 && allowedPrograms[0] === 'mushaf' ? BookOpen : LayoutGrid,
      group: 'classroom',
    },
  ];

  const goToSection = (next: StudentPortalSection) => {
    playTabSwitch();
    if (next !== 'reports') {
      setPendingReportId(null);
    }
    onNavigatePortal(next);
  };

  const openReportPreview = (reportId: string) => {
    playTabSwitch();
    setPendingReportId(reportId);
    onNavigatePortal('reports');
  };

  const openProgramWithCheckpoint = (view: AcademyProgramView) => {
    if (view === 'mushaf') {
      if (student?.mushafSurahId && student?.mushafAyahNum) {
        requestJumpToMushafAyah(
          student.mushafPage || 1,
          student.mushafSurahId,
          student.mushafAyahNum
        );
      }
      onOpenView('mushaf');
      return;
    }
    if (view === 'tajweed') {
      onOpenView('tajweed', {
        tajweedTopic: student?.tajweed?.topicId,
        tajweedTab: student?.tajweed?.tabId,
      });
      return;
    }
    if (view === 'reading') {
      onOpenView(
        'reading',
        student?.reading
          ? {
              readingTarget: {
                mainCat: student.reading.unitId,
                subTab: student.reading.subTab,
                pageNum: student.reading.pageNum,
              },
            }
          : undefined
      );
      return;
    }
    if (view === 'books') {
      onOpenView(
        'books',
        student?.book
          ? { bookTarget: { bookId: student.book.bookId, pageNum: student.book.pageNum } }
          : undefined
      );
      return;
    }
    if (view === 'games') {
      onOpenView('games');
      return;
    }
    if (view === 'lab') {
      onOpenView('lab');
    }
  };

  const programSubtitles: Partial<Record<AcademyProgramView, string>> = {
    mushaf: student?.mushafSurahName
      ? `توقفت عند: سورة ${student.mushafSurahName}${
          student.mushafAyahNum ? ` — آية ${toArabicDigits(student.mushafAyahNum)}` : ''
        }`
      : undefined,
    tajweed: tajweedTopicMeta ? `الدرس الحالي: ${tajweedTopicMeta.title}` : undefined,
    reading: readingUnitMeta ? `الوحدة الحالية: ${readingUnitMeta.title}` : undefined,
    books: student?.book?.bookTitle
      ? `${student.book.bookTitle} — صفحة ${toArabicDigits(student.book.pageNum)}`
      : undefined,
  };

  return (
    <AcademyPortalShell
      portalTitle="بوابة الطالب"
      portalSubtitle={`مسار ${levelLabel}`}
      role="student"
      navItems={navItems}
      activeSectionId={section}
      onSelectSection={(id) => onNavigatePortal(id as StudentPortalSection)}
      headerAction={headerAction}
      notifications={studentNotifications}
    >
      {section === 'overview' && (
        <div className="space-y-6">
          {/* Two-Zone Hero: Airy Direct-on-Silk Welcome + ONE Crisp White Porcelain Focal Next-Class Card */}
          <section className="grid items-stretch gap-5 lg:grid-cols-12">
            <div className="flex flex-col justify-between px-1 py-2 text-white lg:col-span-7">
              <div>
                <div className="text-[13px] font-bold text-emerald-200">
                  {greeting} · مسار {levelLabel}
                </div>
                <h2
                  className="mt-1 text-[28px] font-extrabold text-white drop-shadow-[0_2px_14px_rgba(0,12,64,0.38)] sm:text-[33px]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  أهلاً بك يا {studentDisplayName}
                </h2>
                {student?.goal && (
                  <p className="mt-2.5 flex items-center gap-2 text-[14.5px] font-semibold text-blue-50/92">
                    <Target className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span>هدفك: {student.goal}</span>
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/16 pt-4">
                {student?.teacherName && (
                  <div className="inline-flex items-center gap-2 text-[13.5px] font-bold text-white">
                    <UserCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    <span>معلمك: {student.teacherName}</span>
                  </div>
                )}
                <span
                  className="text-[16px] font-bold text-amber-200/90"
                  style={{ fontFamily: 'var(--font-quran)' }}
                >
                  ﴿ وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا ﴾
                </span>
              </div>
            </div>

            {/* Dominant Focal Card: Next Class with Live Countdown */}
            <div className="flex flex-col justify-between rounded-[22px] bg-white p-6 shadow-[0_18px_40px_-14px_rgba(0,16,74,0.42)] lg:col-span-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#0032C4]">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>ميعاد حصتك القادمة</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => goToSection('schedule')}
                    className="text-[12.5px] font-bold text-slate-500 hover:text-[#0032C4]"
                  >
                    كل الجدول
                  </button>
                </div>

                {nextMatch ? (
                  <>
                    <div
                      className="text-[22px] font-extrabold text-[#00238F]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {nextMatch.relativeDayLabel} · {formatTimeArabic12(nextMatch.session.startTime)}
                    </div>
                    {nextMatch.countdownLabel && (
                      <div className="mt-1 text-[13px] font-extrabold text-emerald-700">
                        {nextMatch.countdownLabel}
                      </div>
                    )}
                    <div className="mt-1.5 text-[13.5px] font-bold text-slate-600">
                      {nextMatch.session.subjectKind === 'custom' && nextMatch.session.customSubject
                        ? nextMatch.session.customSubject
                        : SUBJECT_LABEL_MAP[nextMatch.session.subjectKind]}{' '}
                      · {toArabicDigits(nextMatch.session.durationMin)} دقيقة
                    </div>
                    {nextMatch.session.note && (
                      <p className="mt-1 text-[12.5px] text-slate-500">{nextMatch.session.note}</p>
                    )}
                  </>
                ) : (
                  <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
                    لم يحدّد معلمك جدول الحصص الأسبوعي بعد. سيظهر هنا تلقائياً فور إضافته.
                  </p>
                )}
              </div>

              <div className="mt-5 space-y-2">
                {student?.meetingUrl ? (
                  <a
                    href={student.meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
                  >
                    <Video className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>دخول الحصة الآن</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-85" aria-hidden="true" />
                  </a>
                ) : nextMatch ? (
                  <button
                    type="button"
                    onClick={() =>
                      openProgramWithCheckpoint(
                        nextMatch.session.subjectKind === 'custom' ||
                          nextMatch.session.subjectKind === 'whiteboard'
                          ? 'mushaf'
                          : nextMatch.session.subjectKind
                      )
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
                  >
                    <Play className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>افتح برنامج الحصة</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      allowedPrograms.length === 1
                        ? openProgramWithCheckpoint(allowedPrograms[0])
                        : goToSection('programs')
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#C9DBFA] bg-[#F5F9FF] px-4 py-2.5 text-[13.5px] font-extrabold text-[#0032C4] transition hover:bg-[#E7F0FF]"
                  >
                    <span>
                      {allowedPrograms.length === 1 && allowedPrograms[0] === 'mushaf'
                        ? 'افتح المصحف الشريف'
                        : 'تصفّح المصحف والدروس'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Resume Checkpoints featuring Authentic Platform ProgramEmblems */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3
                className="text-[17.5px] font-extrabold text-white drop-shadow-[0_1px_10px_rgba(0,12,64,0.35)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                استكمل من حيث توقفت
              </h3>
              {allowedPrograms.length > 1 && (
                <button
                  type="button"
                  onClick={() => goToSection('programs')}
                  className="text-[13px] font-extrabold text-amber-200 hover:underline"
                >
                  كل البرامج ←
                </button>
              )}
            </div>

            <div
              className={
                allowedPrograms.length === 1
                  ? 'grid gap-3.5'
                  : 'grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4'
              }
            >
              {/* Mushaf Checkpoint */}
              {allowedPrograms.includes('mushaf') && (
                <button
                  type="button"
                  onClick={() => openProgramWithCheckpoint('mushaf')}
                  className={
                    allowedPrograms.length === 1
                      ? 'group flex w-full flex-col justify-between gap-4 rounded-[22px] bg-white p-5 text-right shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] transition hover:-translate-y-0.5 sm:flex-row sm:items-center sm:px-6 sm:py-5'
                      : 'group flex flex-col justify-between rounded-[22px] bg-white p-5 text-right shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] transition hover:-translate-y-1'
                  }
                >
                  <div
                    className={
                      allowedPrograms.length === 1
                        ? 'flex min-w-0 items-center gap-4'
                        : ''
                    }
                  >
                    <div
                      className={
                        allowedPrograms.length === 1
                          ? 'shrink-0'
                          : 'mb-3 flex items-center justify-between'
                      }
                    >
                      <ProgramEmblem programId="mushaf" size={allowedPrograms.length === 1 ? 52 : 44} />
                      {allowedPrograms.length > 1 && (
                        <ArrowLeft className="h-4 w-4 text-slate-400 transition group-hover:-translate-x-1 group-hover:text-[#0032C4]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-[16.5px] font-extrabold text-[#00238F]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        المصحف الشريف
                      </div>
                      <div
                        className="mt-1 truncate text-[15.5px] font-bold text-[#0A192F]"
                        style={{ fontFamily: 'var(--font-quran)' }}
                      >
                        {student?.mushafSurahName
                          ? `سورة ${student.mushafSurahName}${
                              student.mushafAyahNum
                                ? ` — آية ${toArabicDigits(student.mushafAyahNum)}`
                                : ''
                            }`
                          : 'ابدأ القراءة الآن'}
                      </div>
                    </div>
                  </div>
                  <div
                    className={
                      allowedPrograms.length === 1
                        ? 'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#FDF4E3] px-4 py-2.5 text-[13px] font-extrabold text-[#8E5B07] transition group-hover:bg-[#FCE8C2]'
                        : 'mt-4 text-[12px] font-extrabold text-[#8E5B07]'
                    }
                  >
                    <span>متابعة التلاوة</span>
                    <ArrowLeft className="h-3.5 w-3.5 transition group-hover:-translate-x-0.5" aria-hidden="true" />
                  </div>
                </button>
              )}

              {/* Tajweed Checkpoint */}
              {allowedPrograms.includes('tajweed') && (
              <button
                type="button"
                onClick={() => openProgramWithCheckpoint('tajweed')}
                className="group flex flex-col justify-between rounded-[22px] bg-white p-5 text-right shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] transition hover:-translate-y-1"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <ProgramEmblem programId="tajweed" size={44} />
                    <ArrowLeft className="h-4 w-4 text-slate-400 transition group-hover:-translate-x-1 group-hover:text-[#0032C4]" />
                  </div>
                  <div className="text-[15.5px] font-extrabold text-[#00238F]">برنامج التجويد</div>
                  <div className="mt-1 text-[13.5px] font-bold text-slate-700">
                    {tajweedTopicMeta ? tajweedTopicMeta.title : 'أحكام التلاوة والتجويد'}
                  </div>
                </div>
                <div className="mt-4 text-[12px] font-extrabold text-[#0032C4]">
                  متابعة الدرس ←
                </div>
              </button>
              )}

              {/* Reading Checkpoint */}
              {allowedPrograms.includes('reading') && (
              <button
                type="button"
                onClick={() => openProgramWithCheckpoint('reading')}
                className="group flex flex-col justify-between rounded-[22px] bg-white p-5 text-right shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] transition hover:-translate-y-1"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <ProgramEmblem programId="reading" size={44} />
                    <ArrowLeft className="h-4 w-4 text-slate-400 transition group-hover:-translate-x-1 group-hover:text-[#0032C4]" />
                  </div>
                  <div className="text-[15.5px] font-extrabold text-[#00238F]">التدريب القرائي</div>
                  <div className="mt-1 text-[13.5px] font-bold text-slate-700">
                    {readingUnitMeta ? readingUnitMeta.title : 'التأسيس القرائي'}
                  </div>
                </div>
                <div className="mt-4 text-[12px] font-extrabold text-[#057D56]">
                  متابعة التدريب ←
                </div>
              </button>
              )}

              {/* Books Checkpoint */}
              {allowedPrograms.includes('books') && (
              <button
                type="button"
                onClick={() => openProgramWithCheckpoint('books')}
                className="group flex flex-col justify-between rounded-[22px] bg-white p-5 text-right shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] transition hover:-translate-y-1"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <ProgramEmblem programId="books" size={44} />
                    <ArrowLeft className="h-4 w-4 text-slate-400 transition group-hover:-translate-x-1 group-hover:text-[#0032C4]" />
                  </div>
                  <div className="text-[15.5px] font-extrabold text-[#00238F]">المكتبة والكتب</div>
                  <div className="mt-1 text-[13.5px] font-bold text-slate-700">
                    {student?.book?.bookTitle
                      ? `${student.book.bookTitle} · ص ${toArabicDigits(student.book.pageNum)}`
                      : 'تصفّح الكتب المقررة'}
                  </div>
                </div>
                <div className="mt-4 text-[12px] font-extrabold text-[#07718B]">
                  فتح الكتاب ←
                </div>
              </button>
              )}
            </div>
          </section>

          {/* Latest Homework + Reports Quick Preview */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <header className="flex items-center justify-between border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-4">
                <h3
                  className="text-[16px] font-extrabold text-[#00238F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  واجب الحصة القادمة
                </h3>
                <button
                  type="button"
                  onClick={() => goToSection('homework')}
                  className="text-[12.5px] font-extrabold text-[#0032C4] hover:underline"
                >
                  كل الواجبات والملاحظات
                </button>
              </header>
              <div className="p-5">
                {directHomework || (latestReport && (latestReport.nextHifz || latestReport.nextReview || latestReport.teacherNote)) ? (
                  <div className="space-y-3 text-[13.5px]">
                    {directHomework && (
                      <div className="rounded-xl bg-emerald-50/90 px-4 py-3">
                        <div className="text-[12px] font-extrabold text-emerald-800">المطلوب للحصة القادمة</div>
                        <div className="mt-0.5 whitespace-pre-line font-bold text-[#0A192F]">
                          {directHomework}
                        </div>
                      </div>
                    )}
                    {latestReport?.nextHifz && (
                      <div className="rounded-xl bg-amber-50/90 px-4 py-3">
                        <div className="text-[12px] font-extrabold text-amber-800">الحفظ الجديد</div>
                        <div
                          className="mt-0.5 text-[15.5px] font-bold text-[#0A192F]"
                          style={{ fontFamily: 'var(--font-quran)' }}
                        >
                          {latestReport.nextHifz}
                        </div>
                      </div>
                    )}
                    {latestReport?.nextReview && (
                      <div className="rounded-xl bg-[#F5F9FF] px-4 py-3">
                        <div className="text-[12px] font-extrabold text-[#0032C4]">المراجعة</div>
                        <div
                          className="mt-0.5 text-[15.5px] font-bold text-[#0A192F]"
                          style={{ fontFamily: 'var(--font-quran)' }}
                        >
                          {latestReport.nextReview}
                        </div>
                      </div>
                    )}
                    {(latestReport?.teacherNote || student?.notes) && (
                      <p className="text-[13px] leading-relaxed text-slate-600">
                        <span className="font-extrabold text-[#00238F]">توجيه المعلم: </span>
                        {latestReport?.teacherNote || student?.notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="py-6 text-center text-[13.5px] text-slate-500">
                    لا يوجد واجب مسجّل بعد. سيظهر هنا فور تحديث معلمك أو حفظ أول تقرير حصة.
                  </p>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <header className="flex items-center justify-between gap-2 border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-4">
                <h3
                  className="truncate text-[16px] font-extrabold text-[#00238F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  أحدث تقاريري ({toArabicDigits(effectiveReports.length)})
                </h3>
                  <button
                  type="button"
                  onClick={() => {
                    setPendingReportId(null);
                    goToSection('reports');
                  }}
                  className="shrink-0 text-[12.5px] font-extrabold text-[#0032C4] hover:underline"
                >
                  أرشيف التقارير
                </button>
              </header>
              {effectiveReports.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13.5px] text-slate-500">
                  ستظهر هنا تقارير حصصك تلقائياً بعد كل حصة.
                </p>
              ) : (
                <div className="space-y-3 p-4">
                  {orderedReports.todayItems.length > 0 && (
                    <div>
                      <div className="mb-2 flex items-center gap-2.5 px-1 text-[13px] font-bold text-[#0032C4]">
                        <span style={{ fontFamily: 'var(--font-display)' }}>تقارير اليوم</span>
                        <span className="h-px flex-1 bg-[#D6E4FB]" aria-hidden="true" />
                      </div>
                      <div className="space-y-2.5">
                        {orderedReports.todayItems.map((rep) => (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => openReportPreview(rep.id)}
                            className="group relative w-full overflow-hidden rounded-[18px] border border-[#BFD4FB] bg-gradient-to-l from-[#EAF2FF] via-[#F4F8FF] to-white p-4 text-right shadow-[0_10px_24px_-12px_rgba(0,50,196,0.35)] transition hover:border-[#0047FF] hover:shadow-[0_12px_28px_-12px_rgba(0,50,196,0.45)]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
                                <CalendarDays className="h-3.5 w-3.5 text-[#0032C4]" aria-hidden="true" />
                                <span>{formatArabicShortSessionDate(rep.sessionDate)}</span>
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${getRatingBadgeClasses(rep.overallRating)}`}
                              >
                                {RATING_LABELS[rep.overallRating] || 'ممتاز'}
                              </span>
                            </div>
                            <div
                              className="mt-2 truncate text-[16.5px] font-extrabold text-[#00238F]"
                              style={{ fontFamily: 'var(--font-quran)' }}
                            >
                              {rep.surahSummary || 'تقرير حصة اليوم'}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold text-slate-600">
                                <span className="truncate">{rep.teacherName || 'المعلم'}</span>
                                {rep.mistakesMeta.length > 0 && (
                                  <>
                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                    <span className="font-bold text-rose-700">
                                      {toArabicDigits(rep.mistakesMeta.length)} موضع للمراجعة
                                    </span>
                                  </>
                                )}
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0032C4] px-3 py-1.5 text-[11.5px] font-extrabold text-white transition group-hover:bg-[#00238F]">
                                <span>فتح التقرير</span>
                                <ArrowLeft className="h-3.5 w-3.5 transition group-hover:-translate-x-0.5" aria-hidden="true" />
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {orderedReports.olderItems.length > 0 && (
                    <div>
                      {orderedReports.todayItems.length > 0 && (
                        <div className="mb-2 flex items-center gap-2.5 px-1 pt-1 text-[13px] font-bold text-slate-500">
                          <span style={{ fontFamily: 'var(--font-display)' }}>التقارير السابقة</span>
                          <span className="h-px flex-1 bg-[#E8F0FC]" aria-hidden="true" />
                        </div>
                      )}
                      <div className="divide-y divide-[#EFF4FC] rounded-2xl border border-[#EEF3FC] bg-white">
                        {orderedReports.olderItems
                          .slice(0, orderedReports.todayItems.length > 0 ? 3 : 4)
                          .map((rep) => (
                            <button
                              key={rep.id}
                              type="button"
                              onClick={() => openReportPreview(rep.id)}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-right transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-[#F5F9FF]"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-[13.5px] font-extrabold text-[#0A192F]">
                                  {rep.surahSummary || 'تقرير حصة دراسية'}
                                </div>
                                <div className="mt-0.5 text-[12px] font-semibold text-slate-500">
                                  {formatArabicShortSessionDate(rep.sessionDate)} · {rep.teacherName || 'المعلم'}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`hidden rounded-md px-2 py-0.5 text-[10.5px] font-extrabold sm:inline-flex ${getRatingBadgeClasses(rep.overallRating)}`}
                                >
                                  {RATING_LABELS[rep.overallRating] || 'ممتاز'}
                                </span>
                                <ArrowLeft className="h-4 w-4 text-slate-400" aria-hidden="true" />
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {section === 'schedule' && (
        <AcademyScheduleBoard
          mode="student"
          schedulesOverride={previewSchedulesOverride}
          onLaunchProgram={(view) => openProgramWithCheckpoint(view)}
        />
      )}

      {section === 'reports' && (
        <AcademyReportsArchive
          mode="student"
          reportsOverride={previewReportsOverride}
          onOpenMushaf={() => onOpenView('mushaf')}
          initialReportId={pendingReportId}
          onConsumeInitialReportId={() => setPendingReportId(null)}
        />
      )}

      {section === 'homework' && (
        <div className="space-y-5">
          {/* Homework from latest report */}
          <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
            <header className="border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-4">
              <h2
                className="text-[17px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                المطلوب للحصة القادمة
              </h2>
            </header>
            <div className="p-5">
              {directHomework ||
              (latestReport && (latestReport.nextHifz || latestReport.nextReview || latestReport.teacherNote)) ||
              student?.notes ? (
                <div className="space-y-3.5">
                  {directHomework && (
                    <div className="rounded-xl bg-emerald-50/90 p-4">
                      <div className="text-[12.5px] font-extrabold text-emerald-800">
                        المطلوب المباشر للحصة القادمة
                      </div>
                      <div className="mt-1 whitespace-pre-line text-[14.5px] font-bold text-[#0A192F]">
                        {directHomework}
                      </div>
                    </div>
                  )}
                  {(latestReport?.nextHifz || latestReport?.nextReview) && (
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {latestReport.nextHifz && (
                        <div className="rounded-xl bg-amber-50/90 p-4">
                          <div className="text-[12.5px] font-extrabold text-amber-800">
                            واجب الحفظ الجديد
                          </div>
                          <div
                            className="mt-1 text-[16.5px] font-bold text-[#0A192F]"
                            style={{ fontFamily: 'var(--font-quran)' }}
                          >
                            {latestReport.nextHifz}
                          </div>
                        </div>
                      )}
                      {latestReport.nextReview && (
                        <div className="rounded-xl bg-[#F5F9FF] p-4">
                          <div className="text-[12.5px] font-extrabold text-[#0032C4]">
                            واجب المراجعة
                          </div>
                          <div
                            className="mt-1 text-[16.5px] font-bold text-[#0A192F]"
                            style={{ fontFamily: 'var(--font-quran)' }}
                          >
                            {latestReport.nextReview}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {(latestReport?.teacherNote || student?.notes) && (
                    <div className="rounded-xl border border-[#E6EFFC] bg-[#F8FBFF] p-4 text-[13.5px] leading-relaxed text-slate-700">
                      <span className="font-extrabold text-[#00238F]">توجيه المعلم: </span>
                      <span className="whitespace-pre-line">
                        {latestReport?.teacherNote || student?.notes}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="py-4 text-[13.5px] text-slate-500">
                  لا توجد واجبات محدّدة حتى الآن. ستظهر هنا فور تحديث معلمك أو اعتماد أول تقرير حصة.
                </p>
              )}
            </div>
          </section>

          {/* Focus Ayahs List */}
          <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
            <header className="flex items-center justify-between border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-4">
              <div>
                <h2
                  className="text-[17px] font-extrabold text-[#00238F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  مواضع التركيز والمراجعة في المصحف ({toArabicDigits(allFocusAyahs.length)})
                </h2>
                <p className="text-[12.5px] font-medium text-slate-500">
                  اضغط على أي موضع لفتح الآية مباشرة في مصحفك والتدرّب عليها.
                </p>
              </div>
            </header>
            <div className="p-5">
              {allFocusAyahs.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-slate-500">
                  لا توجد مواضع ملاحظات مسجّلة حتى الآن — أحسنت!
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {allFocusAyahs.map((m) => (
                    <button
                      key={`${m.id}-${m.sessionDate}`}
                      type="button"
                      onClick={() => {
                        requestJumpToMushafAyah(m.pageNum || 1, m.surahId, m.ayahNum);
                        onOpenView('mushaf');
                      }}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E2FA] bg-[#F7FAFF] p-3.5 text-right transition hover:border-[#0047FF] hover:bg-[#ECF3FF]"
                    >
                      <div className="min-w-0">
                        <div
                          className="truncate text-[15px] font-bold text-[#00238F]"
                          style={{ fontFamily: 'var(--font-quran)' }}
                        >
                          سورة {m.surahName}
                          {m.isFullSurah
                            ? ' — السورة كاملة'
                            : m.endAyahNum && m.endAyahNum > m.ayahNum
                              ? ` — الآيات ${toArabicDigits(m.ayahNum)} – ${toArabicDigits(m.endAyahNum)}`
                              : m.ayahNum
                                ? ` — آية ${toArabicDigits(m.ayahNum)}`
                                : ''}
                        </div>
                        {m.note && (
                          <div className="mt-0.5 truncate text-[12.5px] font-bold text-[#0032C4]">
                            {m.note}
                          </div>
                        )}
                        <div className="mt-0.5 text-[11.5px] font-semibold text-slate-500">
                          {formatArabicShortSessionDate(m.sessionDate)}
                        </div>
                      </div>
                      <BookOpen className="h-4 w-4 shrink-0 text-[#0032C4]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {section === 'programs' && (
        <PortalProgramsGrid
          allowedViews={allowedPrograms}
          subtitleMap={programSubtitles}
          onOpenProgram={(view) => openProgramWithCheckpoint(view)}
          onPrewarmView={onPrewarmView}
        />
      )}
    </AcademyPortalShell>
  );
};

export default StudentPortal;
