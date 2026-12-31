import React, { useMemo, useState } from 'react';
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  ExternalLink,
  FolderOpen,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import type { AcademyProgramView } from '../../data/programCatalog';
import {
  getLocalTodayDateIso,
  type AcademyScheduleRecord,
  type AcademySessionLogRecord,
  type AcademyStudentRecord,
} from '../../firebase/academyStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { toArabicDigits } from '../../utils/mushafData';
import { playTabSwitch } from '../../utils/feedbackEffects';
import { STUDENT_LEVEL_LABELS } from '../students/studentStore';
import { type TajweedTabId } from '../tajweed/tajweedConfig';
import {
  AcademyPortalShell,
  type PortalNavItem,
  type PortalNotificationItem,
} from './AcademyPortalShell';
import { AcademyScheduleBoard } from './AcademyScheduleBoard';
import {
  findNextUpcomingSession,
  formatTimeArabic12,
  getTimeGreeting,
  getTodayDayId,
  SUBJECT_LABEL_MAP,
} from './portalScheduleUtils';
import { PortalProgramsGrid } from './PortalProgramsGrid';
import { StudentStandaloneProfile } from './StudentStandaloneProfile';
import {
  clearActiveTeachingStudent,
  prepareReportDraftForAcademyStudent,
  setActiveTeachingStudent,
  useActiveTeachingStudent,
} from '../students/activeStudentSession';
import {
  computeTeacherMonthlyPayroll,
  formatMoneyArabic,
  formatMonthArabic,
  getCurrentMonthIso,
  listAvailableMonths,
} from './teacherPayrollUtils';
import {
  deleteDemoStudentsAndSchedules,
  hasAnyDemoStudents,
  hasMissingDemoWeeklySchedules,
  isDemoStudentId,
  seedDemoStudentsWithTodaySchedule,
} from './demoStudentsSeeder';

export type TeacherPortalSection = 'overview' | 'earnings' | 'programs' | 'students' | 'schedule';

export interface TeacherLaunchOptions {
  tajweedTopic?: string;
  tajweedTab?: TajweedTabId;
  readingTarget?: { mainCat: string; subTab: string; pageNum?: number };
  bookTarget?: { bookId: string; pageNum?: number };
}

interface TeacherPortalProps {
  headerAction?: React.ReactNode;
  initialStudentId?: string | null;
  onClearInitialStudent?: () => void;
  onOpenProgram: (view: AcademyProgramView, options?: TeacherLaunchOptions) => void;
  onPrewarmView?: (view: AcademyProgramView) => void;
}

const TEACHER_CLASSROOM_VIEWS: ReadonlyArray<AcademyProgramView> = [
  'mushaf',
  'tajweed',
  'reading',
  'books',
  'whiteboard',
  'games',
  'lab',
];

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  headerAction,
  initialStudentId,
  onClearInitialStudent,
  onOpenProgram,
  onPrewarmView,
}) => {
  const {
    user,
    identity,
    role,
    academyStudents,
    academyReports,
    academySchedules,
    academySessionLogs,
  } = useFirebaseAuth();

  const [section, setSection] = useState<TeacherPortalSection>(() =>
    initialStudentId ? 'students' : 'overview'
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    initialStudentId ?? null
  );

  // Students search & filter
  const [studentQuery, setStudentQuery] = useState('');
  const [studentFilter, setStudentFilter] = useState<
    'all' | 'today' | 'completed' | 'absent' | 'cancelled'
  >('all');
  const activeTeachingStudent = useActiveTeachingStudent();
  const [lockedPromptPulse, setLockedPromptPulse] = useState(false);
  const [earningsMonth, setEarningsMonth] = useState(() => getCurrentMonthIso());
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoFeedback, setDemoFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const teacherName =
    identity?.teacherProfile?.name || user?.displayName || user?.email?.split('@')[0] || 'المعلم';
  const teacherDefaultMeetingUrl = identity?.teacherProfile?.meetingUrl || '';
  const greeting = getTimeGreeting();
  const todayIso = getLocalTodayDateIso();
  const todayId = getTodayDayId();
  const currentMonthIso = getCurrentMonthIso();

  const availableMonths = useMemo(
    () => listAvailableMonths(academySessionLogs),
    [academySessionLogs]
  );

  const currentMonthPayroll = useMemo(
    () =>
      computeTeacherMonthlyPayroll(
        academySessionLogs,
        identity?.teacherProfile,
        currentMonthIso
      ),
    [academySessionLogs, identity?.teacherProfile, currentMonthIso]
  );

  const selectedMonthPayroll = useMemo(
    () =>
      computeTeacherMonthlyPayroll(
        academySessionLogs,
        identity?.teacherProfile,
        earningsMonth
      ),
    [academySessionLogs, identity?.teacherProfile, earningsMonth]
  );

  const activeStudents = useMemo(
    () => academyStudents.filter((s) => s.status === 'active'),
    [academyStudents]
  );

  const studentById = useMemo(() => {
    const map = new Map<string, AcademyStudentRecord>();
    for (const s of academyStudents) map.set(s.id, s);
    return map;
  }, [academyStudents]);

  const todaySessions = useMemo(
    () =>
      academySchedules
        .filter((s) => s.day === todayId)
        .slice()
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [academySchedules, todayId]
  );

  const nextMatch = useMemo(
    () => findNextUpcomingSession(academySchedules),
    [academySchedules]
  );

  // Map today's attendance / report status per studentId
  const todayLogByStudentId = useMemo(() => {
    const map = new Map<string, AcademySessionLogRecord>();
    for (const log of academySessionLogs) {
      if (log.sessionDate === todayIso && !map.has(log.studentId)) {
        map.set(log.studentId, log);
      }
    }
    return map;
  }, [academySessionLogs, todayIso]);

  const todayReportedStudentIds = useMemo(() => {
    const set = new Set<string>();
    for (const rep of academyReports) {
      if (rep.sessionDate === todayIso) {
        set.add(rep.studentId);
      }
    }
    return set;
  }, [academyReports, todayIso]);

  const getTodayStatus = (
    studentId: string
  ): {
    status: 'completed' | 'absent' | 'excused' | 'cancelled' | 'pending';
    log?: AcademySessionLogRecord;
  } => {
    const log = todayLogByStudentId.get(studentId);
    if (log) return { status: log.status, log };
    if (todayReportedStudentIds.has(studentId)) return { status: 'completed' };
    return { status: 'pending' };
  };

  // Order today's sessions so the next upcoming session (if today) floats first
  const orderedTodaySessions = useMemo(() => {
    if (!nextMatch || nextMatch.session.day !== todayId) return todaySessions;
    const targetId = nextMatch.session.id;
    const first = todaySessions.find((s) => s.id === targetId);
    if (!first) return todaySessions;
    return [first, ...todaySessions.filter((s) => s.id !== targetId)];
  }, [todaySessions, nextMatch, todayId]);

  const spotlightSchedule = useMemo(() => {
    if (!nextMatch || nextMatch.session.day !== todayId) return null;
    return todaySessions.find((s) => s.id === nextMatch.session.id) ?? null;
  }, [todaySessions, nextMatch, todayId]);

  const remainingTodaySessions = useMemo(() => {
    if (!spotlightSchedule) return orderedTodaySessions;
    return orderedTodaySessions.filter((s) => s.id !== spotlightSchedule.id);
  }, [orderedTodaySessions, spotlightSchedule]);

  const todayScheduleByStudentId = useMemo(() => {
    const map = new Map<string, AcademyScheduleRecord>();
    for (const s of todaySessions) {
      if (!map.has(s.studentId)) map.set(s.studentId, s);
    }
    return map;
  }, [todaySessions]);

  const scheduledTodayStudentIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of todaySessions) set.add(s.studentId);
    return set;
  }, [todaySessions]);

  const hasDemoStudents = useMemo(
    () => hasAnyDemoStudents(academyStudents),
    [academyStudents]
  );

  const needsDemoWeeklyFill = useMemo(
    () => hasMissingDemoWeeklySchedules(academyStudents, academySchedules),
    [academyStudents, academySchedules]
  );

  const handleSeedDemo = async () => {
    if (!user?.email || !user?.uid) return;
    setDemoBusy(true);
    setDemoFeedback(null);
    try {
      const result = await seedDemoStudentsWithTodaySchedule({
        teacherEmail: user.email,
        teacherName,
        teacherUid: user.uid,
        actorEmail: user.email,
        existingStudents: academyStudents,
        existingSchedules: academySchedules,
      });
      setDemoFeedback({
        type: 'success',
        text:
          result.studentsCreated === 0 && result.schedulesCreated > 0
            ? `تم تكميل مواعيد الأسبوع للطلاب التجريبيين (${toArabicDigits(result.schedulesCreated)} موعداً جديداً).`
            : result.studentsCreated > 0 || result.schedulesCreated > 0
              ? `تم تجهيز ${toArabicDigits(result.studentsCreated)} طلاب تجريبيين (${toArabicDigits(result.schedulesCreated)} موعداً أسبوعياً).`
              : 'مواعيد الأسبوع للطلاب التجريبيين مكتملة بالفعل.',
      });
    } catch (err) {
      setDemoFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذّر تجهيز الطلاب التجريبيين.',
      });
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setDemoBusy(true);
    setDemoFeedback(null);
    try {
      await deleteDemoStudentsAndSchedules({
        role: role === 'admin' ? 'admin' : 'teacher',
        existingStudents: academyStudents,
        existingSchedules: academySchedules,
        existingSessionLogs: academySessionLogs,
      });
      setDemoFeedback({
        type: 'success',
        text: 'تم حذف الطلاب التجريبيين ومواعيدهم.',
      });
    } catch {
      setDemoFeedback({
        type: 'error',
        text: 'تعذّر حذف البيانات التجريبية.',
      });
    } finally {
      setDemoBusy(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return activeStudents.filter((s) => {
      const status = getTodayStatus(s.id).status;
      if (studentFilter === 'today' && !scheduledTodayStudentIds.has(s.id)) return false;
      if (studentFilter === 'completed' && status !== 'completed') return false;
      if (studentFilter === 'absent' && status !== 'absent' && status !== 'excused') return false;
      if (studentFilter === 'cancelled' && status !== 'cancelled') return false;
      if (!q) return true;
      const haystack = `${s.name} ${s.mushafSurahName || ''} ${s.goal || ''} ${STUDENT_LEVEL_LABELS[s.level]}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [
    activeStudents,
    studentFilter,
    studentQuery,
    scheduledTodayStudentIds,
    todayLogByStudentId,
    todayReportedStudentIds,
  ]);

  const todayCompletedCount = useMemo(() => {
    const doneIds = new Set<string>();
    for (const log of academySessionLogs) {
      if (log.sessionDate === todayIso && log.status === 'completed') doneIds.add(log.studentId);
    }
    for (const sid of todayReportedStudentIds) doneIds.add(sid);
    return doneIds.size;
  }, [academySessionLogs, todayIso, todayReportedStudentIds]);

  const todayAbsentCount = useMemo(() => {
    let count = 0;
    for (const log of academySessionLogs) {
      if (log.sessionDate === todayIso && (log.status === 'absent' || log.status === 'excused')) {
        count += 1;
      }
    }
    return count;
  }, [academySessionLogs, todayIso]);

  const todayCancelledCount = useMemo(() => {
    let count = 0;
    for (const log of academySessionLogs) {
      if (log.sessionDate === todayIso && log.status === 'cancelled') {
        count += 1;
      }
    }
    return count;
  }, [academySessionLogs, todayIso]);

  const revisionReportsCount = useMemo(
    () => academyReports.filter((r) => r.approvalStatus === 'needs_revision').length,
    [academyReports]
  );

  const teacherNotifications = useMemo<PortalNotificationItem[]>(() => {
    const list: PortalNotificationItem[] = [];
    if (revisionReportsCount > 0) {
      const firstRev = academyReports.find((r) => r.approvalStatus === 'needs_revision');
      const revStu = firstRev ? studentById.get(firstRev.studentId) : undefined;
      list.push({
        id: `tch_rev_${revisionReportsCount}_${firstRev?.id || ''}`,
        title: `${toArabicDigits(revisionReportsCount)} تقرير مطلوب تعديله من الإدارة`,
        description: firstRev
          ? `الطالب: ${firstRev.studentName} — افتح الملف لمراجعة ملاحظة الإدارة.`
          : 'افتح قسم الطلاب لمراجعة ملاحظات الإدارة.',
        tone: 'warning',
        onClick: revStu
          ? () => {
              setSelectedStudentId(revStu.id);
              setSection('students');
            }
          : () => goToSection('students'),
        meta: 'مطلوب مراجعة',
      });
    }
    if (nextMatch && nextMatch.session.day === todayId) {
      list.push({
        id: `tch_next_${todayIso}_${nextMatch.session.id}`,
        title: `الحصة القادمة: ${nextMatch.session.studentName}`,
        description: `${formatTimeArabic12(nextMatch.session.startTime)} · ${nextMatch.countdownLabel}`,
        tone: 'info',
        targetSectionId: 'overview',
        meta: 'حصص اليوم',
      });
    }
    if (todaySessions.length > 0 && todayCompletedCount < todaySessions.length) {
      const remaining = Math.max(0, todaySessions.length - todayCompletedCount);
      list.push({
        id: `tch_rem_${todayIso}_${remaining}`,
        title: `متبقي ${toArabicDigits(remaining)} حصة اليوم`,
        description: `أُنجز ${toArabicDigits(todayCompletedCount)} من أصل ${toArabicDigits(todaySessions.length)} حصة.`,
        tone: 'info',
        targetSectionId: 'overview',
      });
    }
    return list;
  }, [
    revisionReportsCount,
    academyReports,
    studentById,
    nextMatch,
    todayId,
    todayIso,
    todaySessions.length,
    todayCompletedCount,
  ]);

  const navItems: PortalNavItem[] = [
    { id: 'overview', label: 'حصص اليوم', icon: LayoutDashboard, badge: todaySessions.length },
    { id: 'students', label: 'طلابي', icon: Users, badge: activeStudents.length },
    { id: 'schedule', label: 'جدول حصصي', icon: CalendarDays },
    { id: 'earnings', label: 'الراتب والحصص', icon: Wallet, badge: currentMonthPayroll.countedCount },
    { id: 'programs', label: 'أدوات الشرح', icon: LayoutGrid, group: 'classroom' },
  ];

  React.useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
      setSection('students');
      onClearInitialStudent?.();
    }
  }, [initialStudentId, onClearInitialStudent]);

  const selectedStudent = selectedStudentId ? studentById.get(selectedStudentId) ?? null : null;

  const goToSection = (next: TeacherPortalSection) => {
    playTabSwitch();
    setSection(next);
    if (next !== 'students') {
      setSelectedStudentId(null);
    }
  };

  const openStudentProfile = (student: AcademyStudentRecord) => {
    playTabSwitch();
    setSelectedStudentId(student.id);
    setSection('students');
  };

  const startStudentSession = (student: AcademyStudentRecord) => {
    const latestCloudReport =
      academyReports
        .filter((rep) => rep.studentId === student.id)
        .sort(
          (a, b) =>
            (b.sessionDate || '').localeCompare(a.sessionDate || '') ||
            (b.updatedAt || 0) - (a.updatedAt || 0)
        )[0] ?? null;
    prepareReportDraftForAcademyStudent(student, {
      fallbackTeacherName: student.teacherName || teacherName,
      forceSessionDateToday: true,
      latestAcademyReport: latestCloudReport,
    });
  };

  const getEffectiveMeetingUrl = (student?: AcademyStudentRecord | null): string => {
    return student?.meetingUrl || teacherDefaultMeetingUrl || '';
  };

  const handleOpenReportForStudent = (student: AcademyStudentRecord) => {
    startStudentSession(student);
    onOpenProgram('reports');
  };

  const renderSessionRow = (opts: {
    keyId: string;
    student: AcademyStudentRecord;
    schedule?: AcademyScheduleRecord;
    isSpotlight?: boolean;
    countdownLabel?: string;
  }) => {
    const { keyId, student, schedule, isSpotlight = false, countdownLabel } = opts;
    const meetingUrl = getEffectiveMeetingUrl(student);
    const todayState = getTodayStatus(student.id);
    const isAbsent = todayState.status === 'absent' || todayState.status === 'excused';
    const isCancelled = todayState.status === 'cancelled';
    const isCompleted = todayState.status === 'completed';
    const subjectLabel = schedule
      ? schedule.subjectKind === 'custom' && schedule.customSubject
        ? schedule.customSubject
        : SUBJECT_LABEL_MAP[schedule.subjectKind]
      : STUDENT_LEVEL_LABELS[student.level];

    return (
      <article
        key={keyId}
        className={`flex flex-col gap-3.5 px-5 py-4 transition sm:flex-row sm:items-center sm:justify-between ${
          isSpotlight
            ? 'bg-gradient-to-l from-[#F3F8FF] via-white to-[#FFFBEB]/60'
            : 'bg-white hover:bg-[#F7FAFF]'
        }`}
      >
        {/* Student Identity & Session Meta */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openStudentProfile(student)}
              className="cursor-pointer text-right text-[16.5px] font-extrabold text-[#0A192F] transition hover:text-[#0032C4] hover:underline"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {student.name}
            </button>

            {isSpotlight && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                <Clock className="h-3 w-3 text-amber-700" aria-hidden="true" />
                <span>{countdownLabel || 'الحصة القادمة'}</span>
              </span>
            )}

            {isCompleted && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>تمت الحصة</span>
              </span>
            )}

            {isAbsent && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                  todayState.status === 'excused'
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                <UserX className="h-3 w-3" aria-hidden="true" />
                <span>{todayState.status === 'excused' ? 'غياب بعذر' : 'غائب اليوم'}</span>
              </span>
            )}

            {isCancelled && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-600">
                <Ban className="h-3 w-3" aria-hidden="true" />
                <span>حصة ملغاة</span>
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-slate-500">
            {schedule ? (
              <span className="inline-flex items-center gap-1 font-extrabold text-[#0032C4]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {formatTimeArabic12(schedule.startTime)} ({toArabicDigits(schedule.durationMin)} د)
                </span>
              </span>
            ) : (
              <span>{subjectLabel}</span>
            )}
            {schedule && <span>· {subjectLabel}</span>}
            {student.mushafSurahName && (
              <span className="text-slate-600">· سورة {student.mushafSurahName}</span>
            )}
            <button
              type="button"
              onClick={() => openStudentProfile(student)}
              className="inline-flex cursor-pointer items-center gap-1 font-extrabold text-[#0032C4] hover:underline"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ملفه وبرامجه</span>
            </button>
          </div>
        </div>

        {/* 3 Core Session Action Buttons: بدء الحصة + كتابة التقرير + غياب الطالب */}
        <div className="flex flex-wrap items-center gap-2">
          {/* 1. بدء الحصة (للطلاب التجريبيين: دخول فوري في أي وقت؛ للطلاب الحقيقيين: رابط اللقاء المُعيّن من الإدارة) */}
          {isDemoStudentId(student.id) ? (
            <button
              type="button"
              onClick={() => {
                startStudentSession(student);
                goToSection('programs');
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3.5 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
              title="دخول حصة تجريبية فورية وفتح جميع برامج الشرح لهذا الطالب"
            >
              <Video className="h-3.5 w-3.5" aria-hidden="true" />
              <span>دخول الحصة الآن</span>
            </button>
          ) : meetingUrl ? (
            <a
              href={meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => startStudentSession(student)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3.5 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
              title="فتح رابط الحصة المباشر"
            >
              <Video className="h-3.5 w-3.5" aria-hidden="true" />
              <span>بدء الحصة</span>
              <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
            </a>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-[12px] font-bold text-slate-500"
              title="تقوم الإدارة بتعيين رابط الحصة الثابت"
            >
              <Video className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              <span>بانتظار الرابط من الإدارة</span>
            </span>
          )}

          {/* 2. كتابة التقرير (نهاية الحصة) */}
          <button
            type="button"
            onClick={() => handleOpenReportForStudent(student)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[12.5px] font-extrabold text-emerald-800 transition hover:bg-emerald-100"
          >
            <ClipboardEdit className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isCompleted ? 'تعديل التقرير' : 'كتابة التقرير'}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <AcademyPortalShell
      portalTitle="بوابة المعلم"
      portalSubtitle={`أهلاً أستاذ ${teacherName}`}
      role="teacher"
      navItems={navItems}
      activeSectionId={section}
      onSelectSection={(id) => goToSection(id as TeacherPortalSection)}
      headerAction={headerAction}
      notifications={teacherNotifications}
    >

      {section === 'overview' && (
        <div className="space-y-5">
          {/* Clean Direct-on-Silk Header with Live Monthly Balance Card */}
          <section className="flex flex-col justify-between gap-3 px-1 text-white sm:flex-row sm:items-end">
            <div>
              <div className="text-[13px] font-bold text-sky-200">
                {greeting} · {identity?.teacherProfile?.specialty || 'تحفيظ وتجويد وقراءة'}
              </div>
              <h2
                className="mt-0.5 text-[25px] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.35)] sm:text-[29px]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                حصصك اليوم يا {teacherName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => goToSection('earnings')}
                className="group inline-flex cursor-pointer items-center gap-3 whitespace-nowrap rounded-2xl border border-emerald-200/90 bg-white px-4 py-2.5 text-right text-[#0A192F] shadow-[0_12px_28px_-12px_rgba(0,16,74,0.42)] transition hover:-translate-y-0.5 hover:bg-emerald-50/70"
                title="عرض تفاصيل الراتب والحصص"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition group-hover:bg-emerald-700">
                  <Wallet className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[11px] font-bold text-slate-500">
                    رصيدك · {formatMonthArabic(currentMonthIso)}
                  </span>
                  <span
                    className="block text-[16.5px] font-extrabold tabular-nums text-emerald-800"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {currentMonthPayroll.sessionRate > 0 || currentMonthPayroll.totalEarned > 0
                      ? formatMoneyArabic(currentMonthPayroll.totalEarned, currentMonthPayroll.currency)
                      : 'لم يُحدّد السعر بعد'}
                  </span>
                </span>
                <span className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-extrabold text-emerald-700 tabular-nums">
                  {toArabicDigits(currentMonthPayroll.countedCount)} حصة
                </span>
              </button>
            </div>
          </section>

          {demoFeedback && (
            <div
              className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-[13px] font-bold shadow-sm ${
                demoFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <span>{demoFeedback.text}</span>
              <button
                type="button"
                onClick={() => setDemoFeedback(null)}
                className="cursor-pointer rounded-md p-1 opacity-70 hover:opacity-100"
                aria-label="إغلاق الرسالة"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Compact 3-Metric Strip */}
          <section className="grid grid-cols-3 gap-px overflow-hidden rounded-[22px] bg-[#E7EFFC] shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
            <div className="bg-white px-3 py-3 text-right sm:px-5 sm:py-3.5">
              <div className="text-[11px] font-bold text-slate-500 sm:text-[12px]">حصص اليوم</div>
              <div
                className="mt-0.5 text-[24px] font-bold leading-none tabular-nums text-[#00238F] sm:text-[28px]"
                style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
              >
                {todaySessions.length}
              </div>
            </div>
            <div className="bg-white px-3 py-3 text-right sm:px-5 sm:py-3.5">
              <div className="text-[11px] font-bold text-slate-500 sm:text-[12px]">تمّت بالتقرير</div>
              <div
                className="mt-0.5 text-[24px] font-bold leading-none tabular-nums text-emerald-700 sm:text-[28px]"
                style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
              >
                {todayCompletedCount}
              </div>
            </div>
            <div className="bg-white px-3 py-3 text-right sm:px-5 sm:py-3.5">
              <div className="text-[11px] font-bold text-slate-500 sm:text-[12px]">غياب اليوم</div>
              <div
                className="mt-0.5 text-[24px] font-bold leading-none tabular-nums text-rose-600 sm:text-[28px]"
                style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
              >
                {todayAbsentCount}
              </div>
            </div>
          </section>

          {/* Dedicated Next Session Spotlight Card */}
          {spotlightSchedule && (() => {
            const spotStudent = studentById.get(spotlightSchedule.studentId);
            if (!spotStudent) return null;
            const spotMeetingUrl = getEffectiveMeetingUrl(spotStudent);
            const spotStatus = getTodayStatus(spotStudent.id);
            const spotAbsent = spotStatus.status === 'absent' || spotStatus.status === 'excused';
            const spotCancelled = spotStatus.status === 'cancelled';
            const spotCompleted = spotStatus.status === 'completed';
            const spotSubject =
              spotlightSchedule.subjectKind === 'custom' && spotlightSchedule.customSubject
                ? spotlightSchedule.customSubject
                : SUBJECT_LABEL_MAP[spotlightSchedule.subjectKind];

            return (
              <section className="overflow-hidden rounded-[24px] border border-amber-200/80 bg-gradient-to-l from-[#FFFBEB] via-white to-[#F2F7FF] p-5 shadow-[0_18px_42px_-16px_rgba(0,16,74,0.42)] sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-[11.5px] font-extrabold text-amber-900">
                        <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                        <span>{nextMatch?.countdownLabel || 'الحصة القادمة'}</span>
                      </span>
                      {spotCompleted && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11.5px] font-extrabold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>تمّت الحصة</span>
                        </span>
                      )}
                      {spotAbsent && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11.5px] font-extrabold ${
                            spotStatus.status === 'excused'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{spotStatus.status === 'excused' ? 'غياب بعذر' : 'غائب اليوم'}</span>
                        </span>
                      )}
                      {spotCancelled && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11.5px] font-extrabold text-slate-600">
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>حصة ملغاة</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openStudentProfile(spotStudent)}
                      className="mt-2.5 block cursor-pointer text-right text-[22px] font-extrabold text-[#0A192F] transition hover:text-[#0032C4] hover:underline sm:text-[25px]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {spotStudent.name}
                    </button>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] font-semibold text-slate-600">
                      <span className="font-extrabold text-[#0032C4]">
                        {formatTimeArabic12(spotlightSchedule.startTime)} (
                        {toArabicDigits(spotlightSchedule.durationMin)} دقيقة)
                      </span>
                      <span>· {spotSubject}</span>
                      {spotStudent.mushafSurahName && (
                        <span>· سورة {spotStudent.mushafSurahName}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isDemoStudentId(spotStudent.id) ? (
                      <button
                        type="button"
                        onClick={() => {
                          startStudentSession(spotStudent);
                          goToSection('programs');
                        }}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                        <span>دخول الحصة الآن</span>
                      </button>
                    ) : spotMeetingUrl ? (
                      <a
                        href={spotMeetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => startStudentSession(spotStudent)}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                        <span>بدء الحصة</span>
                        <ExternalLink className="h-3.5 w-3.5 opacity-85" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-[12.5px] font-bold text-slate-500">
                        <Video className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                        <span>بانتظار الرابط من الإدارة</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => openStudentProfile(spotStudent)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9DBFA] bg-white px-3.5 py-2.5 text-[13px] font-extrabold text-[#0032C4] transition hover:bg-[#F3F8FF]"
                    >
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                      <span>ملف الطالب</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenReportForStudent(spotStudent)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      <ClipboardEdit className="h-4 w-4" aria-hidden="true" />
                      <span>{spotCompleted ? 'تعديل التقرير' : 'كتابة التقرير'}</span>
                    </button>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Today's Scheduled Sessions ONLY (All students live cleanly in طلابي) */}
          {remainingTodaySessions.length > 0 && (
            <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-3.5">
                <h3
                  className="text-[16px] font-extrabold text-[#00238F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {spotlightSchedule
                    ? `بقية حصص اليوم (${toArabicDigits(remainingTodaySessions.length)})`
                    : `حصص اليوم (${toArabicDigits(remainingTodaySessions.length)})`}
                </h3>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[12px] font-bold text-slate-500">
                    اضغط على اسم الطالب لفتح ملفه وبرامجه
                  </span>
                  {hasDemoStudents && needsDemoWeeklyFill && role === 'admin' && (
                    <button
                      type="button"
                      disabled={demoBusy}
                      onClick={() => void handleSeedDemo()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#EBF2FF] px-2.5 py-1 text-[11.5px] font-extrabold text-[#0032C4] hover:bg-[#DCE9FF] disabled:opacity-60"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>{demoBusy ? 'جاري التكميل...' : 'تكميل مواعيد الأسبوع'}</span>
                    </button>
                  )}
                  {hasDemoStudents && role === 'admin' && (
                    <button
                      type="button"
                      disabled={demoBusy}
                      onClick={() => void handleClearDemo()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11.5px] font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>حذف التجريبيين</span>
                    </button>
                  )}
                </div>
              </header>
              <div className="divide-y divide-[#EFF4FC]">
                {remainingTodaySessions.map((sch) => {
                  const stu = studentById.get(sch.studentId);
                  if (!stu) return null;
                  return renderSessionRow({
                    keyId: `sch:${sch.id}`,
                    student: stu,
                    schedule: sch,
                  });
                })}
              </div>
            </section>
          )}

          {/* Empty state ONLY when there are no scheduled sessions today */}
          {todaySessions.length === 0 && (
            <section className="overflow-hidden rounded-[22px] bg-white px-6 py-12 text-center shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <CalendarDays className="mx-auto mb-3 h-10 w-10 text-[#0047FF]/35" aria-hidden="true" />
              <h3
                className="text-[18px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                لا توجد حصص مجدولة اليوم
              </h3>
              <p className="mx-auto mt-1 max-w-md text-[13.5px] font-medium text-slate-500">
                تظهر هنا حصص اليوم المجدولة فقط. جميع طلابك موجودون ومنظمون في قسم «طلابي».
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {!hasDemoStudents && role === 'admin' && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleSeedDemo()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2.5 text-[13px] font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4 text-amber-200" aria-hidden="true" />
                    <span>
                      {demoBusy ? 'جاري التجهيز...' : 'تجهيز ٥ طلاب تجريبيين بجدول أسبوعي'}
                    </span>
                  </button>
                )}
                {hasDemoStudents && needsDemoWeeklyFill && role === 'admin' && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleSeedDemo()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2.5 text-[13px] font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4 text-amber-200" aria-hidden="true" />
                    <span>
                      {demoBusy ? 'جاري التكميل...' : 'تكميل مواعيد الأسبوع للتجريبيين'}
                    </span>
                  </button>
                )}
                {hasDemoStudents && role === 'admin' && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleClearDemo()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-rose-50 px-4 py-2.5 text-[13px] font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>حذف التجريبيين</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => goToSection('students')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9DBFA] bg-[#F5F9FF] px-4 py-2.5 text-[13px] font-extrabold text-[#0032C4] transition hover:bg-[#E7F0FF]"
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>الانتقال إلى طلابي ({toArabicDigits(activeStudents.length)})</span>
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {section === 'students' && selectedStudent && (
        <StudentStandaloneProfile
          student={selectedStudent}
          mode="teacher"
          onBack={() => setSelectedStudentId(null)}
          onOpenProgram={onOpenProgram}
        />
      )}

      {section === 'students' && !selectedStudent && (
        <div className="space-y-5">
          {/* Students Toolbar: Title + Live Search + Filters */}
          <div className="space-y-3.5 rounded-[22px] bg-white p-4 shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2
                  className="text-[17px] font-extrabold text-[#00238F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  قائمة طلابي ({toArabicDigits(activeStudents.length)})
                </h2>
                <p className="text-[12.5px] font-medium text-slate-500">
                  اضغط على أي طالب لفتح ملفه المستقل وبرامجه وتقاريره وجدوله.
                </p>
              </div>

              {activeStudents.length > 0 && (
                <div className="relative w-full sm:w-72">
                  <Search
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="ابحث باسم الطالب أو السورة..."
                    aria-label="البحث في قائمة الطلاب"
                    className="w-full rounded-xl border border-[#C9DBFA] bg-[#F8FBFF] py-2 pr-9 pl-8 text-[13px] font-semibold text-[#0A192F] placeholder:font-medium placeholder:text-slate-400 focus:border-[#0047FF] focus:bg-white focus:outline-none"
                  />
                  {studentQuery && (
                    <button
                      type="button"
                      onClick={() => setStudentQuery('')}
                      aria-label="مسح البحث"
                      className="absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeStudents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#EFF4FC] pt-3">
                {(
                  [
                    { id: 'all', label: 'الكل', count: activeStudents.length },
                    { id: 'today', label: 'حصص اليوم', count: scheduledTodayStudentIds.size },
                    { id: 'completed', label: 'تمّت اليوم', count: todayCompletedCount },
                    { id: 'absent', label: 'غائب اليوم', count: todayAbsentCount },
                    ...(todayCancelledCount > 0
                      ? [{ id: 'cancelled' as const, label: 'ملغاة', count: todayCancelledCount }]
                      : []),
                  ] as const
                ).map((tab) => {
                  const active = studentFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudentFilter(tab.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-extrabold transition ${
                        active
                          ? 'bg-[#0032C4] text-white shadow-sm'
                          : 'bg-[#F3F7FF] text-slate-600 hover:bg-[#E4EEFF] hover:text-[#00238F]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-white text-[#0032C4]'
                        }`}
                      >
                        {toArabicDigits(tab.count)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeStudents.length === 0 ? (
            <div className="rounded-[22px] bg-white px-6 py-14 text-center shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <Users className="mx-auto mb-3 h-10 w-10 text-[#0047FF]/35" aria-hidden="true" />
              <div
                className="text-[18px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                لا يوجد طلاب معيّنون لك بعد
              </div>
              <p className="mt-1 text-[13.5px] text-slate-600">
                تتولى الإدارة إضافة الطلاب وتعيينهم لحلقاتك مباشرة.
              </p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="rounded-[22px] bg-white px-6 py-12 text-center shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <Search className="mx-auto mb-2.5 h-8 w-8 text-[#0047FF]/30" aria-hidden="true" />
              <div className="text-[15.5px] font-extrabold text-[#00238F]">
                لا يوجد طلاب يطابقون البحث أو الفلتر الحالي
              </div>
              <button
                type="button"
                onClick={() => {
                  setStudentQuery('');
                  setStudentFilter('all');
                }}
                className="mt-3 inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#C9DBFA] bg-[#F5F9FF] px-3.5 py-1.5 text-[12.5px] font-extrabold text-[#0032C4] hover:bg-[#E7F0FF]"
              >
                عرض جميع الطلاب
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStudents.map((s) => {
                const meetingUrl = getEffectiveMeetingUrl(s);
                const todayState = getTodayStatus(s.id);
                const todaySch = todayScheduleByStudentId.get(s.id);
                const isCompleted = todayState.status === 'completed';
                const isAbsent = todayState.status === 'absent' || todayState.status === 'excused';
                const isCancelled = todayState.status === 'cancelled';
                const hasSummaryInfo = Boolean(s.mushafSurahName || s.goal);

                return (
                  <article
                    key={s.id}
                    className="flex flex-col overflow-hidden rounded-[20px] border border-[#DCE8FA] bg-white shadow-[0_10px_28px_-14px_rgba(0,18,86,0.22)] transition hover:border-[#B6CEF7] hover:shadow-[0_16px_34px_-14px_rgba(0,22,102,0.28)]"
                  >
                    <div className="flex flex-1 flex-col gap-3.5 p-5">
                      {/* 1. Card Header: Name + Track/Link Meta + Single Today Status */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => openStudentProfile(s)}
                            className="block w-full cursor-pointer truncate text-right text-[16px] font-extrabold leading-snug text-[#00238F] transition hover:text-[#0047FF] hover:underline"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            {s.name}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold text-slate-500">
                            <span className="font-bold text-[#0032C4]">
                              {STUDENT_LEVEL_LABELS[s.level]}
                            </span>
                            {!s.studentUid && !s.studentEmail && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700">بانتظار التفعيل</span>
                              </>
                            )}
                          </div>
                        </div>

                        {(isCompleted || isAbsent || isCancelled || todaySch) && (
                          <div className="shrink-0">
                            {isCompleted ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-200/70">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                <span>تمّت الحصة</span>
                              </span>
                            ) : isAbsent ? (
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                                  todayState.status === 'excused'
                                    ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                                    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80'
                                }`}
                              >
                                <UserX className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  {todayState.status === 'excused' ? 'غياب بعذر' : 'غائب اليوم'}
                                </span>
                              </span>
                            ) : isCancelled ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600">
                                <Ban className="h-3 w-3" aria-hidden="true" />
                                <span>ملغاة</span>
                              </span>
                            ) : todaySch ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-extrabold text-[#0032C4]">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                <span>{formatTimeArabic12(todaySch.startTime)}</span>
                              </span>
                            ) : null}
                          </div>
                        )}
                      </div>

                      {/* 2. Aligned Key-Value Checkpoint Box (Uniform Card Rhythm) */}
                      <div className="rounded-xl border border-[#EAF1FC] bg-[#F7FAFF] px-3.5 py-3 text-[12.5px]">
                        {hasSummaryInfo ? (
                          <div className="space-y-1.5">
                            {s.mushafSurahName && (
                              <div className="grid grid-cols-[54px_minmax(0,1fr)] items-baseline gap-2">
                                <span className="font-extrabold text-[#0032C4]">المصحف</span>
                                <span
                                  className="truncate font-bold text-[#0A192F]"
                                  style={{ fontFamily: 'var(--font-quran)' }}
                                >
                                  سورة {s.mushafSurahName}
                                  {s.mushafAyahNum ? ` — آية ${toArabicDigits(s.mushafAyahNum)}` : ''}
                                </span>
                              </div>
                            )}
                            {s.goal && (
                              <div className="grid grid-cols-[54px_minmax(0,1fr)] items-baseline gap-2">
                                <span className="font-extrabold text-slate-500">الهدف</span>
                                <span
                                  className="truncate font-semibold text-slate-700"
                                  title={s.goal}
                                >
                                  {s.goal}
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="truncate font-semibold text-slate-500">
                            اضغط على «ملف الطالب» لتحديد موضع التوقف والهدف
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 3. Crisp Bottom Action Bar */}
                    <div className="mt-auto flex items-center gap-2 border-t border-[#EAF1FC] bg-[#F9FBFF] px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openStudentProfile(s)}
                        className="flex-1 cursor-pointer rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3 py-2 text-[12.5px] font-extrabold text-white shadow-xs transition hover:brightness-110"
                      >
                        ملف الطالب
                      </button>
                      {isDemoStudentId(s.id) ? (
                        <button
                          type="button"
                          onClick={() => {
                            startStudentSession(s);
                            goToSection('programs');
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#EEF4FF] px-3 py-2 text-[12.5px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF]"
                        >
                          <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>دخول الحصة</span>
                        </button>
                      ) : meetingUrl ? (
                        <a
                          href={meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => startStudentSession(s)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#EEF4FF] px-3 py-2 text-[12.5px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF]"
                        >
                          <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>الحصة</span>
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleOpenReportForStudent(s)}
                        className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                      >
                        التقرير
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'schedule' && (
        <AcademyScheduleBoard mode="teacher" />
      )}

      {section === 'earnings' && (
        <div className="space-y-5">
          {/* Header + Month Selector */}
          <div className="flex flex-col justify-between gap-3 px-1 text-white sm:flex-row sm:items-end">
            <div>
              <div className="text-[13px] font-bold text-amber-200/95">
                كشف المستحقات التلقائي
              </div>
              <h2
                className="mt-0.5 text-[25px] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.35)] sm:text-[29px]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                الراتب والحصص — {formatMonthArabic(earningsMonth)}
              </h2>
            </div>

            <select
              aria-label="اختيار الشهر"
              value={earningsMonth}
              onChange={(e) => setEarningsMonth(e.target.value)}
              className="w-auto rounded-xl border border-white/30 bg-white px-4 py-2 text-[13px] font-extrabold text-[#00238F] shadow-sm"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthArabic(m)}
                </option>
              ))}
            </select>
          </div>

          {/* 4 KPI Cards */}
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] bg-[#E7EFFC] shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)] lg:grid-cols-4">
            <div className="bg-white px-4 py-4 text-right sm:px-5">
              <div className="text-[12px] font-bold text-slate-500">إجمالي المستحق</div>
              <div
                className="mt-1 text-[23px] font-extrabold tabular-nums text-emerald-700 sm:text-[26px]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {selectedMonthPayroll.sessionRate > 0 || selectedMonthPayroll.totalEarned > 0
                  ? formatMoneyArabic(selectedMonthPayroll.totalEarned, selectedMonthPayroll.currency)
                  : 'غير محدد'}
              </div>
              <div className="mt-0.5 text-[11.5px] font-semibold text-slate-400">
                {selectedMonthPayroll.sessionRate > 0
                  ? `سعر الحصة: ${formatMoneyArabic(selectedMonthPayroll.sessionRate, selectedMonthPayroll.currency)}`
                  : 'تحدده الإدارة'}
              </div>
            </div>

            <div className="bg-white px-4 py-4 text-right sm:px-5">
              <div className="text-[12px] font-bold text-slate-500">حصص محسوبة</div>
              <div
                className="mt-1 text-[25px] font-bold leading-none tabular-nums text-[#00238F] sm:text-[28px]"
                style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
              >
                {selectedMonthPayroll.countedCount}
              </div>
              <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-400">
                مكتملة: {selectedMonthPayroll.completedCount}
              </div>
            </div>

            <div className="bg-white px-4 py-4 text-right sm:px-5">
              <div className="text-[12px] font-bold text-slate-500">غياب / أعذار محسوبة</div>
              <div
                className="mt-1 text-[25px] font-bold leading-none tabular-nums text-amber-700 sm:text-[28px]"
                style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
              >
                {selectedMonthPayroll.absentCount + selectedMonthPayroll.excusedBillableCount}
              </div>
              <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-400">
                غياب: {selectedMonthPayroll.absentCount} · بعد الحد:{' '}
                {selectedMonthPayroll.excusedBillableCount}
              </div>
            </div>

            <div className="bg-white px-4 py-4 text-right sm:px-5">
              <div className="text-[12px] font-bold text-slate-500">ملغاة / غير محسوبة</div>
              <div
                className="mt-1 text-[25px] font-bold leading-none tabular-nums text-slate-600 sm:text-[28px]"
                style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
              >
                {selectedMonthPayroll.uncountedCount}
              </div>
              <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-400">
                ملغاة: {selectedMonthPayroll.cancelledCount} · بعذر مجاني:{' '}
                {selectedMonthPayroll.excusedFreeCount}
              </div>
            </div>
          </section>

          {/* Policy Explanation */}
          <div className="rounded-[18px] border border-[#DCE8FC] bg-white/95 px-5 py-3.5 text-[13px] font-semibold text-slate-600 shadow-sm">
            {selectedMonthPayroll.sessionRate > 0 ? (
              <span>
                سعر الحصة:{' '}
                <strong className="text-[#00238F]">
                  {formatMoneyArabic(selectedMonthPayroll.sessionRate, selectedMonthPayroll.currency)}
                </strong>{' '}
                · الحصة المكتملة وغياب الطالب تُحسب تلقائياً في رصيدك · الحصة الملغاة لا تُحسب · أول{' '}
                <strong className="text-[#00238F]">
                  {toArabicDigits(selectedMonthPayroll.freeMonthlyAbsences)}
                </strong>{' '}
                غياب بعذر بالشهر لكل طالب لا يُحسب، وما بعده يُحسب تلقائياً للمعلم.
              </span>
            ) : (
              <span>
                لم تحدد الإدارة سعر الحصة لحسابك بعد. تظهر لك هنا جميع حصصك المحسوبة والملغاة تلقائياً فور تسجيلها أو حفظ التقرير.
              </span>
            )}
          </div>

          {/* Itemized Monthly Ledger */}
          <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-3.5">
              <h3
                className="text-[16px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                تفاصيل الحصص ({toArabicDigits(selectedMonthPayroll.entries.length)})
              </h3>
              <span className="text-[12px] font-bold text-slate-500">
                يُحدَّث تلقائياً بعد حفظ التقرير أو تسجيل الحالة من الإدارة
              </span>
            </header>

            {selectedMonthPayroll.entries.length === 0 ? (
              <div className="px-5 py-12 text-center text-[13.5px] font-medium text-slate-500">
                لا توجد حصص مسجلة خلال {formatMonthArabic(earningsMonth)} حتى الآن.
              </div>
            ) : (
              <div className="divide-y divide-[#EFF4FC]">
                {selectedMonthPayroll.entries.map((entry) => {
                  const { log, payable, fee, reasonLabel } = entry;
                  return (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-extrabold text-[#0A192F]">
                            {log.studentName}
                          </span>
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11.5px] font-extrabold ${
                              log.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : log.status === 'excused'
                                  ? 'bg-amber-50 text-amber-800'
                                  : log.status === 'cancelled'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {log.status === 'completed'
                              ? 'تمت الحصة'
                              : log.status === 'excused'
                                ? 'غياب بعذر'
                                : log.status === 'cancelled'
                                  ? 'حصة ملغاة'
                                  : 'غياب الطالب'}
                          </span>
                          <span className="text-[12px] font-bold text-slate-500">
                            {toArabicDigits(log.sessionDate)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[12px] font-semibold text-slate-500">
                          {reasonLabel}
                          {log.note ? ` · ${log.note}` : ''}
                        </div>
                      </div>

                      <div className="shrink-0 text-left">
                        {payable ? (
                          <span className="inline-flex items-center rounded-xl bg-emerald-50 px-3 py-1 text-[13px] font-extrabold tabular-nums text-emerald-700">
                            {fee > 0
                              ? `+${formatMoneyArabic(fee, selectedMonthPayroll.currency)}`
                              : 'محسوبة'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-1 text-[13px] font-bold tabular-nums text-slate-500">
                            {selectedMonthPayroll.sessionRate > 0
                              ? formatMoneyArabic(0, selectedMonthPayroll.currency)
                              : 'غير محسوبة'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {section === 'programs' && (
        <div className="space-y-5">
          {!activeTeachingStudent ? (
            <div
              dir="rtl"
              className={`flex flex-col items-start justify-between gap-3 rounded-[20px] border bg-white/95 px-5 py-4 shadow-[0_14px_34px_-16px_rgba(0,16,74,0.35)] transition sm:flex-row sm:items-center ${
                lockedPromptPulse
                  ? 'border-amber-400 ring-2 ring-amber-300/70'
                  : 'border-amber-200/90'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#0A192F]">
                    برامج الشرح مقفولة خارج الحصة
                  </h3>
                  <p className="mt-0.5 text-[12.5px] font-semibold text-slate-600">
                    اضغط «بدء الحصة» لأحد طلابك أو افتح البرنامج من داخل ملف الطالب لتفعيل المصحف وجميع أدوات الشرح وربطها به تلقائياً.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => goToSection('overview')}
                  className="cursor-pointer rounded-xl bg-[#0032C4] px-3.5 py-2 text-[12.5px] font-extrabold text-white transition hover:brightness-110"
                >
                  حصص اليوم
                </button>
                <button
                  type="button"
                  onClick={() => goToSection('students')}
                  className="cursor-pointer rounded-xl border border-[#C9DBFA] bg-[#F5F9FF] px-3.5 py-2 text-[12.5px] font-extrabold text-[#0032C4] transition hover:bg-[#E7F0FF]"
                >
                  طلابي
                </button>
              </div>
            </div>
          ) : (
            <div
              dir="rtl"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-emerald-200 bg-white/95 px-5 py-3.5 shadow-[0_14px_34px_-16px_rgba(0,16,74,0.3)]"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                  <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="text-[13.5px] font-extrabold text-[#0A192F]">
                  الحصة الجارية: <span className="text-[#0032C4]">{activeTeachingStudent.name}</span>
                  <span className="mr-2 text-[12px] font-semibold text-emerald-700">
                    — جميع برامج الشرح مفعّلة
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => clearActiveTeachingStudent()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-extrabold text-slate-600 transition hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إنهاء الحصة</span>
              </button>
            </div>
          )}

          <PortalProgramsGrid
            allowedViews={TEACHER_CLASSROOM_VIEWS}
            locked={!activeTeachingStudent}
            onLockedClick={() => {
              setLockedPromptPulse(true);
              window.setTimeout(() => setLockedPromptPulse(false), 1200);
            }}
            onOpenProgram={onOpenProgram}
            onPrewarmView={onPrewarmView}
          />
        </div>
      )}
    </AcademyPortalShell>
  );
};

export default TeacherPortal;
