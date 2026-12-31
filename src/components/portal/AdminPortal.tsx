import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  Palette,
  Play,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AcademyProgramView } from '../../data/programCatalog';
import {
  deleteAcademySessionLog,
  getLocalTodayDateIso,
  normalizeEmail,
  subscribeAcademyTeachers,
  upsertAcademySessionLog,
  type AcademySessionLogRecord,
  type AcademyStudentRecord,
  type AcademyTeacherRecord,
  type SessionLogStatus,
} from '../../firebase/academyStore';
import {
  subscribeTrialBookings,
  type TrialBookingRecord,
} from '../../firebase/trialBookingsStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { toArabicDigits } from '../../utils/mushafData';
import { playTabSwitch } from '../../utils/feedbackEffects';
import { AdminDashboard } from '../admin/AdminDashboard';
import {
  AcademyPortalShell,
  type PortalNavItem,
  type PortalNotificationItem,
} from './AcademyPortalShell';
import { AcademyReportsArchive } from './AcademyReportsArchive';
import { AcademyScheduleBoard } from './AcademyScheduleBoard';
import { ChecklistTemplatesManager } from './ChecklistTemplatesManager';
import { TrialBookingsPanel } from './TrialBookingsPanel';
import { BrandKitStudio } from './BrandKitStudio';
import {
  getTimeGreeting,
  getTodayDayId,
} from './portalScheduleUtils';
import { PortalProgramsGrid } from './PortalProgramsGrid';
import { StudentStandaloneProfile } from './StudentStandaloneProfile';
import {
  computeTeacherMonthlyPayroll,
  DEFAULT_FREE_MONTHLY_ABSENCES,
  formatMoneyArabic,
  formatMonthArabic,
  getCurrentMonthIso,
  getMonthIsoFromDate,
  listAvailableMonths,
  shouldPayForSession,
} from './teacherPayrollUtils';
import {
  deleteDemoStudentsAndSchedules,
  hasAnyDemoStudents,
  hasMissingDemoMeetingLinks,
  hasMissingDemoWeeklySchedules,
  isDemoStudentId,
  linkDemoStudentsForAdmin,
  seedDemoStudentsWithTodaySchedule,
} from './demoStudentsSeeder';
import {
  clearActiveTeachingStudent,
  prepareReportDraftForAcademyStudent,
  useActiveTeachingStudent,
} from '../students/activeStudentSession';
import { requestJumpToMushafAyah } from '../reports/reportStore';
import type { TeacherLaunchOptions } from './TeacherPortal';

export type AdminPortalSection =
  | 'overview'
  | 'bookings'
  | 'teachers'
  | 'students'
  | 'schedule'
  | 'attendance'
  | 'reports'
  | 'checklists'
  | 'brand'
  | 'programs';

interface AdminPortalProps {
  headerAction?: React.ReactNode;
  initialSection?: AdminPortalSection;
  initialStudentId?: string | null;
  onClearInitialStudent?: () => void;
  onOpenProgram: (view: AcademyProgramView, options?: TeacherLaunchOptions) => void;
  onPrewarmView?: (view: AcademyProgramView) => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  headerAction,
  initialSection = 'overview',
  initialStudentId,
  onClearInitialStudent,
  onOpenProgram,
  onPrewarmView,
}) => {
  const { user, academyStudents, academyReports, academySchedules, academySessionLogs } =
    useFirebaseAuth();
  const [section, setSection] = useState<AdminPortalSection>(
    initialStudentId ? 'students' : initialSection
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    initialStudentId ?? null
  );
  const [teachers, setTeachers] = useState<AcademyTeacherRecord[]>([]);
  const [trialBookings, setTrialBookings] = useState<TrialBookingRecord[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | SessionLogStatus>('all');
  const [newLogStudentId, setNewLogStudentId] = useState('');
  const [newLogDate, setNewLogDate] = useState(() => getLocalTodayDateIso());
  const [newLogStatus, setNewLogStatus] = useState<SessionLogStatus>('absent');
  const [newLogNote, setNewLogNote] = useState('');
  const [payrollMonth, setPayrollMonth] = useState(() => getCurrentMonthIso());
  const [savingLog, setSavingLog] = useState(false);
  const [busyLogKey, setBusyLogKey] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoNote, setDemoNote] = useState<string | null>(null);

  const prevInitialSectionRef = useRef(initialSection);
  useEffect(() => {
    if (prevInitialSectionRef.current !== initialSection) {
      prevInitialSectionRef.current = initialSection;
      setSection(initialSection);
    }
  }, [initialSection]);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
      setSection('students');
      onClearInitialStudent?.();
    }
  }, [initialStudentId, onClearInitialStudent]);

  const selectedStudent = useMemo(
    () => (selectedStudentId ? academyStudents.find((s) => s.id === selectedStudentId) ?? null : null),
    [academyStudents, selectedStudentId]
  );

  useEffect(() => {
    return subscribeAcademyTeachers(setTeachers);
  }, []);

  useEffect(() => {
    setBookingsLoading(true);
    return subscribeTrialBookings(
      (list) => {
        setTrialBookings(list);
        setBookingsLoading(false);
      },
      () => {
        setBookingsLoading(false);
      }
    );
  }, []);

  const todayId = getTodayDayId();
  const todayIso = getLocalTodayDateIso();
  const greeting = getTimeGreeting();
  const adminFirstName = (user?.displayName || '').trim().split(/\s+/)[0] || '';

  const activeStudents = useMemo(
    () => academyStudents.filter((s) => s.status === 'active'),
    [academyStudents]
  );
  const studentById = useMemo(() => {
    const map = new Map<string, AcademyStudentRecord>();
    for (const s of academyStudents) map.set(s.id, s);
    return map;
  }, [academyStudents]);

  const teacherByEmail = useMemo(() => {
    const map = new Map<string, AcademyTeacherRecord>();
    for (const t of teachers) map.set(normalizeEmail(t.email), t);
    return map;
  }, [teachers]);

  const availablePayrollMonths = useMemo(
    () => listAvailableMonths(academySessionLogs),
    [academySessionLogs]
  );

  const teacherPayrollSummaries = useMemo(() => {
    return teachers.map((t) => {
      const email = normalizeEmail(t.email);
      const tLogs = academySessionLogs.filter((l) => normalizeEmail(l.teacherEmail) === email);
      return {
        teacher: t,
        payroll: computeTeacherMonthlyPayroll(tLogs, t, payrollMonth),
      };
    });
  }, [teachers, academySessionLogs, payrollMonth]);

  const payrollEntryByLogId = useMemo(() => {
    const map = new Map<string, { payable: boolean; fee: number; reasonLabel: string }>();
    const logsByTeacherAndMonth = new Map<string, AcademySessionLogRecord[]>();
    for (const log of academySessionLogs) {
      const key = `${normalizeEmail(log.teacherEmail)}::${getMonthIsoFromDate(log.sessionDate)}`;
      const arr = logsByTeacherAndMonth.get(key) || [];
      arr.push(log);
      logsByTeacherAndMonth.set(key, arr);
    }
    for (const [key, groupLogs] of logsByTeacherAndMonth.entries()) {
      const [teacherEmail, monthIso] = key.split('::');
      const teacher = teacherByEmail.get(teacherEmail);
      const computed = computeTeacherMonthlyPayroll(groupLogs, teacher, monthIso);
      for (const entry of computed.entries) {
        map.set(entry.log.id, {
          payable: entry.payable,
          fee: entry.fee,
          reasonLabel: entry.reasonLabel,
        });
      }
    }
    return map;
  }, [academySessionLogs, teacherByEmail]);

  const activeTeachersCount = useMemo(
    () => teachers.filter((t) => t.status === 'active').length,
    [teachers]
  );
  const activeStudentsCount = activeStudents.length;
  const unassignedCount = useMemo(
    () => academyStudents.filter((s) => s.status === 'active' && !s.teacherEmail).length,
    [academyStudents]
  );
  const newBookingsCount = useMemo(
    () => trialBookings.filter((b) => b.status === 'new').length,
    [trialBookings]
  );
  const todaySessions = useMemo(
    () => academySchedules.filter((s) => s.day === todayId),
    [academySchedules, todayId]
  );
  const pendingReportsCount = useMemo(
    () => academyReports.filter((r) => r.approvalStatus === 'pending_approval').length,
    [academyReports]
  );

  const activeTeachingStudent = useActiveTeachingStudent();

  const demoStudents = useMemo(
    () => academyStudents.filter((s) => isDemoStudentId(s.id) && s.status === 'active'),
    [academyStudents]
  );

  const hasDemoStudents = useMemo(
    () => hasAnyDemoStudents(academyStudents),
    [academyStudents]
  );

  const needsDemoWeeklyFill = useMemo(
    () => hasMissingDemoWeeklySchedules(academyStudents, academySchedules),
    [academyStudents, academySchedules]
  );

  const needsDemoLinkSync = useMemo(() => {
    if (demoStudents.length === 0) return false;
    if (hasMissingDemoMeetingLinks(academyStudents)) return true;
    const myEmail = normalizeEmail(user?.email || '');
    return Boolean(myEmail && demoStudents.some((s) => normalizeEmail(s.teacherEmail) !== myEmail));
  }, [demoStudents, academyStudents, user?.email]);

  const handleSeedDemo = async () => {
    if (!user?.email) return;
    setDemoBusy(true);
    setDemoNote(null);
    try {
      const result = await seedDemoStudentsWithTodaySchedule({
        teacherEmail: user.email,
        teacherName: user.displayName || 'الإدارة',
        teacherUid: user.uid || '',
        actorEmail: user.email,
        existingStudents: academyStudents,
        existingSchedules: academySchedules,
      });
      if (result.studentsCreated === 0 && (result.schedulesCreated > 0 || result.linksUpdated > 0)) {
        setDemoNote(
          `تم تحديث الطلاب التجريبيين (${toArabicDigits(result.schedulesCreated)} موعداً · ${toArabicDigits(result.linksUpdated)} رابط حصة).`
        );
      } else if (result.studentsCreated === 0 && result.schedulesCreated === 0) {
        setDemoNote('بيانات ومواعيد الطلاب التجريبيين مكتملة ومربوطة بالفعل.');
      } else {
        setDemoNote(
          `تم تجهيز ${toArabicDigits(result.studentsCreated)} طلاب تجريبيين (${toArabicDigits(result.schedulesCreated)} موعداً أسبوعياً) وربط حصصهم بحسابك مباشرة.`
        );
      }
    } catch (err) {
      setDemoNote(err instanceof Error ? err.message : 'تعذّر تجهيز البيانات التجريبية.');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleLinkDemoToMe = async () => {
    if (!user?.email) return;
    setDemoBusy(true);
    setDemoNote(null);
    try {
      const linkRes = await linkDemoStudentsForAdmin({
        teacherEmail: user.email,
        teacherName: user.displayName || 'الإدارة',
        teacherUid: user.uid || '',
        existingStudents: academyStudents,
        existingSchedules: academySchedules,
      });
      const fillRes = await seedDemoStudentsWithTodaySchedule({
        teacherEmail: user.email,
        teacherName: user.displayName || 'الإدارة',
        teacherUid: user.uid || '',
        actorEmail: user.email,
        existingStudents: academyStudents,
        existingSchedules: academySchedules,
      });
      if (
        linkRes.studentsUpdated === 0 &&
        linkRes.schedulesUpdated === 0 &&
        fillRes.schedulesCreated === 0
      ) {
        setDemoNote('جميع الطلاب التجريبيين مربوطون بحسابك وروابط حصصهم مفعّلة بالفعل.');
      } else {
        setDemoNote(
          `تم ربط الطلاب التجريبيين بحسابك وتفعيل روابط حصصهم — يمكنك دخول حصة أي طالب منهم الآن في أي وقت.`
        );
      }
    } catch (err) {
      setDemoNote(err instanceof Error ? err.message : 'تعذّر ربط الطلاب التجريبيين.');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleEnterDemoSession = (
    student: AcademyStudentRecord,
    openMushafImmediately = true
  ) => {
    const latestReport =
      academyReports
        .filter((r) => r.studentId === student.id)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] ?? null;
    prepareReportDraftForAcademyStudent(student, {
      fallbackTeacherName: student.teacherName || user?.displayName || 'الإدارة',
      forceSessionDateToday: true,
      latestAcademyReport: latestReport,
    });
    if (openMushafImmediately) {
      if (student.mushafSurahId && student.mushafPage) {
        requestJumpToMushafAyah(
          student.mushafPage,
          student.mushafSurahId,
          student.mushafAyahNum || 1
        );
      }
      onOpenProgram('mushaf');
    } else {
      setDemoNote(`تم تفعيل حصة الطالب «${student.name}» — جميع برامج الشرح والتقارير جاهزة له الآن.`);
    }
  };

  const handleClearDemo = async () => {
    setDemoBusy(true);
    setDemoNote(null);
    try {
      await deleteDemoStudentsAndSchedules({
        role: 'admin',
        existingStudents: academyStudents,
        existingSchedules: academySchedules,
        existingSessionLogs: academySessionLogs,
      });
      setDemoNote('تم حذف الطلاب التجريبيين ومواعيدهم وسجلاتهم.');
    } catch {
      setDemoNote('تعذّر حذف البيانات التجريبية.');
    } finally {
      setDemoBusy(false);
    }
  };

  const todayAbsentCount = useMemo(
    () =>
      academySessionLogs.filter(
        (l) => l.sessionDate === todayIso && (l.status === 'absent' || l.status === 'excused')
      ).length,
    [academySessionLogs, todayIso]
  );

  const filteredSessionLogs = useMemo(() => {
    if (attendanceFilter === 'all') return academySessionLogs;
    return academySessionLogs.filter((l) => l.status === attendanceFilter);
  }, [academySessionLogs, attendanceFilter]);

  const handleAdminMarkAttendance = async (
    student: AcademyStudentRecord,
    status: SessionLogStatus,
    date = todayIso,
    note = '',
    payableOverride?: boolean
  ) => {
    if (!user?.email) return;
    const key = `${student.id}:${date}`;
    setBusyLogKey(key);
    try {
      const teacherKey = normalizeEmail(student.teacherEmail);
      const teacher = teacherByEmail.get(teacherKey);
      const existingLogsForTeacher = academySessionLogs.filter(
        (l) => normalizeEmail(l.teacherEmail) === teacherKey
      );
      const excludeLogId = `${student.id}_${date}`;
      const freeLimit =
        typeof teacher?.freeMonthlyAbsences === 'number'
          ? teacher.freeMonthlyAbsences
          : DEFAULT_FREE_MONTHLY_ABSENCES;
      const autoPayable = shouldPayForSession(
        existingLogsForTeacher,
        student.id,
        date,
        status,
        freeLimit,
        excludeLogId
      );
      const payableToTeacher =
        typeof payableOverride === 'boolean' ? payableOverride : autoPayable;
      const sessionFee = typeof teacher?.sessionRate === 'number' ? teacher.sessionRate : 0;

      await upsertAcademySessionLog(
        {
          student,
          sessionDate: date,
          status,
          note:
            note ||
            (status === 'absent'
              ? 'غياب مسجّل من الإدارة'
              : status === 'excused'
                ? 'غياب بعذر — الإدارة'
                : status === 'cancelled'
                  ? 'حصة ملغاة (لا تُحسب للمعلم) — الإدارة'
                  : 'تمت الحصة — الإدارة'),
          payableToTeacher,
          sessionFee,
        },
        {
          role: 'admin',
          email: normalizeEmail(user.email),
          name: user.displayName || 'الإدارة',
        }
      );
    } finally {
      setBusyLogKey(null);
    }
  };

  const handleAdminDeleteLog = async (logId: string) => {
    setBusyLogKey(logId);
    try {
      await deleteAcademySessionLog(logId);
    } finally {
      setBusyLogKey(null);
    }
  };

  const handleCreateManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(newLogStudentId);
    if (!stu || !user?.email) return;
    setSavingLog(true);
    try {
      await handleAdminMarkAttendance(stu, newLogStatus, newLogDate, newLogNote.trim());
      setNewLogNote('');
    } finally {
      setSavingLog(false);
    }
  };

  const navItems: PortalNavItem[] = [
    { id: 'overview', label: 'لوحة التحكم', icon: LayoutDashboard },
    { id: 'bookings', label: 'طلبات التجريبي', icon: Inbox, badge: newBookingsCount },
    { id: 'teachers', label: 'المعلمون', icon: GraduationCap, badge: activeTeachersCount },
    { id: 'students', label: 'الطلاب', icon: Users, badge: activeStudentsCount },
    { id: 'schedule', label: 'جدول الحصص العام', icon: CalendarDays, badge: todaySessions.length },
    { id: 'attendance', label: 'الحضور والغياب', icon: UserX, badge: todayAbsentCount },
    {
      id: 'reports',
      label: 'أرشيف التقارير',
      icon: ClipboardCheck,
      badge: pendingReportsCount,
    },
    { id: 'checklists', label: 'قائمة المهام', icon: ClipboardList },
    { id: 'brand', label: 'الهوية البصرية', icon: Palette, group: 'classroom' },
    { id: 'programs', label: 'أدوات الشرح', icon: LayoutGrid, group: 'classroom' },
  ];

  const adminNotifications = useMemo<PortalNotificationItem[]>(() => {
    const list: PortalNotificationItem[] = [];
    if (newBookingsCount > 0) {
      list.push({
        id: `adm_bookings_${newBookingsCount}`,
        title: `${toArabicDigits(newBookingsCount)} طلب حجز تجريبي جديد`,
        description: 'بانتظار التواصل مع أولياء الأمور عبر واتساب أو اتصال.',
        tone: 'warning',
        targetSectionId: 'bookings',
        meta: 'افتح طلبات التجريبي',
      });
    }
    if (pendingReportsCount > 0) {
      list.push({
        id: `adm_pending_reports_${pendingReportsCount}`,
        title: `${toArabicDigits(pendingReportsCount)} تقرير بانتظار الاعتماد`,
        description: 'اضغط لمراجعة التقارير المرسلة من المعلمين واعتمادها.',
        tone: 'info',
        targetSectionId: 'reports',
        meta: 'افتح أرشيف التقارير',
      });
    }
    if (unassignedCount > 0) {
      list.push({
        id: `adm_unassigned_${unassignedCount}`,
        title: `${toArabicDigits(unassignedCount)} طالب بانتظار تعيين معلم`,
        description: 'قم بتوزيع الطلاب الجدد على المعلمين المتاحين.',
        tone: 'warning',
        targetSectionId: 'students',
        meta: 'افتح قائمة الطلاب',
      });
    }
    if (todayAbsentCount > 0) {
      list.push({
        id: `adm_absent_${todayIso}_${todayAbsentCount}`,
        title: `تسجيل ${toArabicDigits(todayAbsentCount)} حالة غياب اليوم`,
        description: 'يمكنك متابعة الحالات والأعذار في سجل الحضور والغياب.',
        tone: 'danger',
        targetSectionId: 'attendance',
        meta: 'افتح الحضور والغياب',
      });
    }
    return list;
  }, [newBookingsCount, pendingReportsCount, unassignedCount, todayAbsentCount, todayIso]);

  const goToSection = (next: AdminPortalSection) => {
    playTabSwitch();
    setSection(next);
    if (next !== 'students') setSelectedStudentId(null);
  };

  return (
    <AcademyPortalShell
      portalTitle="بوابة الإدارة"
      portalSubtitle="الإشراف العام على المعلمين والطلاب والحلقات"
      role="admin"
      navItems={navItems}
      activeSectionId={section}
      onSelectSection={(id) => {
        setSection(id as AdminPortalSection);
        if (id !== 'students') setSelectedStudentId(null);
      }}
      headerAction={headerAction}
      notifications={adminNotifications}
    >
      {section === 'overview' && (
        <div className="space-y-6">
          {/* Clean Direct-on-Silk Greeting Row (Zero Blue-Box-on-Blue Clash) */}
          <section className="px-1 text-white">
            <div className="text-[13px] font-bold text-amber-200/95">
              {greeting}
              {adminFirstName ? ` يا ${adminFirstName}` : ''}
            </div>
            <h2
              className="mt-0.5 text-[26px] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.35)] sm:text-[30px]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              نظرة عامة على الأكاديمية
            </h2>
          </section>

          {newBookingsCount > 0 && (
            <button
              type="button"
              onClick={() => goToSection('bookings')}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-amber-200 bg-amber-50 px-5 py-3.5 text-right shadow-sm transition hover:bg-amber-100/80"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                  <Inbox className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[14px] font-extrabold text-amber-950">
                    لديك {toArabicDigits(newBookingsCount)} طلب حجز تجريبي جديد بانتظار التواصل
                  </p>
                  <p className="text-[12px] font-semibold text-amber-800/80">
                    اضغط لمراجعة أرقام أولياء الأمور والرد عبر واتساب أو اتصال
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-[12.5px] font-extrabold text-amber-900 underline-offset-4 hover:underline">
                عرض الطلبات
              </span>
            </button>
          )}

          {unassignedCount > 0 && (
            <button
              type="button"
              onClick={() => goToSection('students')}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-sky-200 bg-sky-50 px-5 py-3.5 text-right shadow-sm transition hover:bg-sky-100/80"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0032C4] text-white">
                  <Users className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[14px] font-extrabold text-[#00238F]">
                    لديك {toArabicDigits(unassignedCount)} طالب بانتظار تعيين معلم
                  </p>
                  <p className="text-[12px] font-semibold text-slate-600">
                    اضغط لفتح قائمة الطلاب وتوزيعهم على المعلمين
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-[12.5px] font-extrabold text-[#0032C4] underline-offset-4 hover:underline">
                تعيين الآن
              </span>
            </button>
          )}

          {/* 3 Independent Academy-Styled KPI Cards (Trialing crisp 0-9 IBM Plex Sans Arabic numerals on Admin Overview) */}
          <section
            aria-label="ملخص الأكاديمية"
            className="grid grid-cols-1 gap-4 sm:grid-cols-3"
          >
            {[
              {
                key: 'teachers',
                label: 'المعلمون النشطون',
                value: activeTeachersCount,
                context: `من ${teachers.length} مسجّل`,
                onClick: () => goToSection('teachers'),
                icon: GraduationCap,
                numClass: 'text-[#00238F]',
                iconWrap: 'bg-[#EEF4FF] text-[#00289E] ring-[#D7E4FC]',
                watermarkClass: 'text-[#0032C4] opacity-[0.04] group-hover:opacity-[0.07]',
                hoverBorder: 'hover:border-[#BFD4F6]',
              },
              {
                key: 'students',
                label: 'الطلاب النشطون',
                value: activeStudentsCount,
                context: `من ${academyStudents.length} حساب`,
                onClick: () => goToSection('students'),
                icon: Users,
                numClass: 'text-[#0369A1]',
                iconWrap: 'bg-[#EDF7FF] text-[#0369A1] ring-[#CEE8FA]',
                watermarkClass: 'text-[#0369A1] opacity-[0.04] group-hover:opacity-[0.07]',
                hoverBorder: 'hover:border-[#B6DAF7]',
              },
              {
                key: 'today',
                label: 'حصص اليوم',
                value: todaySessions.length,
                context: `من ${academySchedules.length} أسبوعياً`,
                onClick: () => goToSection('schedule'),
                icon: CalendarDays,
                numClass: 'text-[#92400E]',
                iconWrap: 'bg-[#FFF8E7] text-[#B45309] ring-[#F4DEB0]',
                watermarkClass: 'text-[#B45309] opacity-[0.05] group-hover:opacity-[0.08]',
                hoverBorder: 'hover:border-[#ECD39B]',
              },
            ].map((card) => {
              const Icon = card.icon;

              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={card.onClick}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-[22px] border border-[#E2ECFA] bg-white p-5 text-right shadow-[0_12px_28px_-16px_rgba(0,18,86,0.28)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-14px_rgba(0,22,102,0.34)] ${card.hoverBorder}`}
                >
                  {/* Subtle 8-point Islamic star (Rub el Hizb) watermark */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 100"
                    className={`pointer-events-none absolute -bottom-7 -left-7 h-28 w-28 transition duration-300 group-hover:scale-105 ${card.watermarkClass}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <rect x="22" y="22" width="56" height="56" rx="2" />
                    <rect x="22" y="22" width="56" height="56" rx="2" transform="rotate(45 50 50)" />
                    <circle cx="50" cy="50" r="14" />
                  </svg>

                  {/* Top Row: Compact Icon + Title + Hover Arrow */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 transition group-hover:scale-105 ${card.iconWrap}`}
                      >
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <span className="truncate text-[13px] font-extrabold text-slate-700">
                        {card.label}
                      </span>
                    </div>
                    <ChevronLeft
                      className="h-4 w-4 shrink-0 text-slate-300 transition duration-200 group-hover:-translate-x-0.5 group-hover:text-slate-500"
                      aria-hidden="true"
                    />
                  </div>

                  {/* Hero Numeral Row */}
                  <div
                    className={`relative z-10 mt-5 text-[44px] font-bold leading-none tracking-[-0.02em] tabular-nums ${card.numClass}`}
                    style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
                  >
                    {card.value}
                  </div>

                  {/* Clean Context Caption */}
                  <div
                    className="relative z-10 mt-2.5 text-[12px] font-semibold tabular-nums text-slate-500"
                    style={{ fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif" }}
                  >
                    {card.context}
                  </div>
                </button>
              );
            })}
          </section>

          {/* Temporary Demo Data Controls (Kept Accessible Until Launch) */}
          <section className="overflow-hidden rounded-[20px] border border-dashed border-[#BFD4F6] bg-white/95 shadow-[0_10px_26px_-16px_rgba(0,16,74,0.28)]">
            <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="text-[13.5px] font-extrabold text-[#00238F]">
                  البيانات التجريبية للاختبار
                </div>
                <p className="mt-0.5 text-[12px] font-medium text-slate-500">
                  {hasDemoStudents
                    ? 'طلاب تجريبيون بمواعيد أسبوعية لتجربة الحصص والتقارير قبل الإطلاق.'
                    : 'أضف ٥ طلاب تجريبيين بمواعيد طول الأسبوع لاختبار المنصة بسهولة.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!hasDemoStudents && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleSeedDemo()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3.5 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                    <span>
                      {demoBusy ? 'جاري التجهيز...' : 'تجهيز ٥ طلاب تجريبيين بجدول أسبوعي'}
                    </span>
                  </button>
                )}
                {hasDemoStudents && (needsDemoLinkSync || needsDemoWeeklyFill) && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleLinkDemoToMe()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3.5 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                  >
                    <Link2 className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                    <span>
                      {demoBusy ? 'جاري الربط...' : 'ربط التجريبيين وتفعيل روابط حصصهم'}
                    </span>
                  </button>
                )}
                {hasDemoStudents && !needsDemoLinkSync && !needsDemoWeeklyFill && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleLinkDemoToMe()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#EBF2FF] px-3.5 py-2 text-[12.5px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF] disabled:opacity-60"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تحديث ربط التجريبيين</span>
                  </button>
                )}
                {hasDemoStudents && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={() => void handleClearDemo()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2 text-[12.5px] font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>حذف التجريبيين</span>
                  </button>
                )}
              </div>
            </div>

            {demoStudents.length > 0 && (
              <div className="border-t border-[#E6EFFC] bg-[#F8FBFF]/80 px-5 py-3.5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-extrabold text-[#00238F]">
                    دخول فوري لحصة أي طالب تجريبي في أي وقت:
                  </span>
                  {activeTeachingStudent && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2.5 py-1 text-[11.5px] font-extrabold text-emerald-900">
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>الحصة الجارية: {activeTeachingStudent.name}</span>
                      <button
                        type="button"
                        onClick={() => clearActiveTeachingStudent()}
                        className="mr-1 cursor-pointer rounded p-0.5 text-emerald-800 hover:bg-emerald-200/70"
                        title="إنهاء الحصة"
                        aria-label="إنهاء الحصة الجارية"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {demoStudents.map((stu) => {
                    const isCurrent = activeTeachingStudent?.id === stu.id;
                    return (
                      <div
                        key={stu.id}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[12px] font-bold transition ${
                          isCurrent
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                            : 'border-[#D5E3FA] bg-white text-[#0A192F]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(stu.id);
                            setSection('students');
                          }}
                          className="cursor-pointer font-extrabold hover:text-[#0032C4] hover:underline"
                          title="فتح ملف الطالب"
                        >
                          {stu.name.replace(' (تجريبي)', '')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEnterDemoSession(stu, true)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0032C4] px-2 py-1 text-[11px] font-extrabold text-white transition hover:brightness-110"
                          title="بدء الحصة وفتح المصحف فوراً"
                        >
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          <span>دخول الحصة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEnterDemoSession(stu, false)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#EBF2FF] px-2 py-1 text-[11px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF]"
                          title="تفعيل الحصة لتجربة بوابة المعلم وكل البرامج"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>تفعيل</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {demoNote && (
              <div className="border-t border-emerald-100 bg-emerald-50 px-5 py-2.5 text-[12.5px] font-bold text-emerald-900">
                {demoNote}
              </div>
            )}
          </section>
        </div>
      )}

      {section === 'bookings' && (
        <TrialBookingsPanel bookings={trialBookings} loading={bookingsLoading} />
      )}

      {section === 'teachers' && <AdminDashboard isActive embedded lockedTab="teachers" />}
      {section === 'students' && selectedStudent && (
        <StudentStandaloneProfile
          student={selectedStudent}
          mode="admin"
          onBack={() => setSelectedStudentId(null)}
          onOpenProgram={onOpenProgram}
        />
      )}
      {section === 'students' && !selectedStudent && (
        <AdminDashboard
          isActive
          embedded
          lockedTab="students"
          onOpenStudentProfile={(stu) => setSelectedStudentId(stu.id)}
        />
      )}

      {section === 'schedule' && (
        <AcademyScheduleBoard mode="admin" />
      )}

      {section === 'attendance' && (
        <div className="space-y-5">
          {/* Manual Admin Attendance / Absence Recorder */}
          <form
            onSubmit={(e) => void handleCreateManualLog(e)}
            className="rounded-[22px] bg-white p-5 shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]"
          >
            <h2
              className="text-[17px] font-extrabold text-[#00238F]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              إدارة الحضور والغياب (تحكم الإدارة)
            </h2>
            <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
              الغياب والحصة المكتملة تُحسب للمعلم، والإلغاء لا يُحسب. أما الغياب بعذر فأول (عدد الأعذار المجانية لكل معلم) بالشهر لا يُحسب وما بعده يُحسب تلقائياً.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                required
                aria-label="اختيار الطالب"
                value={newLogStudentId}
                onChange={(e) => setNewLogStudentId(e.target.value)}
                className="!rounded-xl !border !border-[#C9DBFA] !px-3 !py-2 !text-[13px] font-bold"
              >
                <option value="">اختر الطالب...</option>
                {activeStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.teacherName ? `(${s.teacherName})` : ''}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="تاريخ الحصة"
                value={newLogDate}
                onChange={(e) => setNewLogDate(e.target.value)}
                className="rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[13px] font-bold text-[#0A192F]"
              />
              <select
                aria-label="الحالة"
                value={newLogStatus}
                onChange={(e) => setNewLogStatus(e.target.value as SessionLogStatus)}
                className="!rounded-xl !border !border-[#C9DBFA] !px-3 !py-2 !text-[13px] font-bold"
              >
                <option value="absent">غائب بدون عذر (تُحسب للمعلم)</option>
                <option value="excused">غياب بعذر (حسب الحد الشهري)</option>
                <option value="cancelled">حصة ملغاة (لا تُحسب)</option>
                <option value="completed">حضر وتمت الحصة (تُحسب للمعلم)</option>
              </select>
              <input
                type="text"
                value={newLogNote}
                onChange={(e) => setNewLogNote(e.target.value)}
                placeholder="ملاحظة (اختياري)"
                className="rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[13px] text-[#0A192F]"
              />
              <button
                type="submit"
                disabled={savingLog || !newLogStudentId}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2 text-[13px] font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{savingLog ? 'جاري التسجيل...' : 'تسجيل الحالة'}</span>
              </button>
            </div>
          </form>

          {/* Monthly Teacher Payout Summary */}
          {teachers.length > 0 && (
            <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4.5 w-4.5 text-[#0032C4]" aria-hidden="true" />
                  <h3
                    className="text-[16px] font-extrabold text-[#00238F]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    ملخص مستحقات المعلمين
                  </h3>
                </div>
                <select
                  aria-label="اختيار الشهر"
                  value={payrollMonth}
                  onChange={(e) => setPayrollMonth(e.target.value)}
                  className="w-auto rounded-lg border border-[#C9DBFA] bg-white px-3 py-1.5 text-[12.5px] font-extrabold text-[#00238F]"
                >
                  {availablePayrollMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthArabic(m)}
                    </option>
                  ))}
                </select>
              </header>
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {teacherPayrollSummaries.map(({ teacher, payroll }) => (
                  <div
                    key={teacher.email}
                    className="rounded-xl border border-[#E5EEFC] bg-[#F9FBFF] p-3.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="truncate text-[14px] font-extrabold text-[#0A192F]">
                        {teacher.name}
                      </div>
                      <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-emerald-700">
                        {payroll.sessionRate > 0 || payroll.totalEarned > 0
                          ? formatMoneyArabic(payroll.totalEarned, payroll.currency)
                          : 'لم يُحدّد السعر'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-bold text-slate-500">
                      <span className="text-[#0032C4]">
                        محسوبة: {toArabicDigits(payroll.countedCount)}
                      </span>
                      <span>
                        · غياب: {toArabicDigits(payroll.absentCount)}
                      </span>
                      <span>
                        · بعذر: {toArabicDigits(payroll.excusedFreeCount + payroll.excusedBillableCount)}
                      </span>
                      <span>
                        · ملغاة: {toArabicDigits(payroll.cancelledCount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Filter & Full Attendance Log */}
          <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-3.5">
              <h3
                className="text-[16px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                سجل الحضور والغياب ({toArabicDigits(filteredSessionLogs.length)})
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'absent', label: 'غياب' },
                    { id: 'excused', label: 'غياب بعذر' },
                    { id: 'cancelled', label: 'ملغاة' },
                    { id: 'completed', label: 'تمت الحصة' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAttendanceFilter(f.id)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-extrabold transition ${
                      attendanceFilter === f.id
                        ? 'bg-[#0032C4] text-white'
                        : 'border border-[#D5E4FA] bg-white text-[#00238F] hover:bg-[#F3F8FF]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </header>

            {filteredSessionLogs.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13.5px] font-medium text-slate-500">
                لا توجد سجلات حضور أو غياب مطابقة حتى الآن.
              </div>
            ) : (
              <div className="divide-y divide-[#EFF4FC]">
                {filteredSessionLogs.map((log) => {
                  const stu = studentById.get(log.studentId);
                  const teacher = teacherByEmail.get(normalizeEmail(log.teacherEmail));
                  const entry = payrollEntryByLogId.get(log.id);
                  const isPayable = entry?.payable ?? (log.status !== 'cancelled');
                  const fee = entry?.fee ?? 0;
                  const currency = teacher?.currency || 'EGP';
                  return (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-extrabold text-[#0A192F]">
                            {log.studentName}
                          </span>
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11.5px] font-extrabold ${
                              log.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                                : log.status === 'excused'
                                  ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                                  : log.status === 'cancelled'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80'
                            }`}
                          >
                            {log.status === 'completed'
                              ? 'تمت الحصة'
                              : log.status === 'excused'
                                ? 'غياب بعذر'
                                : log.status === 'cancelled'
                                  ? 'حصة ملغاة'
                                  : 'غائب'}
                          </span>
                          <span className="text-[12px] font-semibold tabular-nums text-slate-400">
                            · {toArabicDigits(log.sessionDate)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold text-slate-500">
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            <span>{log.teacherName || 'غير محدد'}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>بواسطة {log.markedByRole === 'admin' ? 'الإدارة' : 'المعلم'}</span>
                          {entry?.reasonLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{entry.reasonLabel}</span>
                            </>
                          )}
                          {log.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600">{log.note}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <span
                          className={`text-[12px] font-extrabold tabular-nums ${
                            isPayable ? 'text-[#0032C4]' : 'text-slate-400'
                          }`}
                          title={entry?.reasonLabel}
                        >
                          {isPayable
                            ? fee > 0
                              ? `+${formatMoneyArabic(fee, currency)}`
                              : 'تُحسب للمعلم'
                            : 'لا تُحسب'}
                        </span>
                        {stu && (
                          <button
                            type="button"
                            disabled={busyLogKey === `${stu.id}:${log.sessionDate}`}
                            onClick={() =>
                              void handleAdminMarkAttendance(
                                stu,
                                log.status,
                                log.sessionDate,
                                log.note,
                                !isPayable
                              )
                            }
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] font-extrabold transition ${
                              isPayable
                                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                : 'border-[#C9DBFA] bg-[#F3F8FF] text-[#0032C4] hover:bg-[#E4EEFF]'
                            }`}
                          >
                            {isPayable ? 'إلغاء الحساب' : 'احتساب للمعلم'}
                          </button>
                        )}
                        {stu && log.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={busyLogKey === `${stu.id}:${log.sessionDate}`}
                            onClick={() =>
                              void handleAdminMarkAttendance(
                                stu,
                                'completed',
                                log.sessionDate,
                                'تم تعديل الحالة لحضور من الإدارة'
                              )
                            }
                            className="cursor-pointer rounded-lg bg-emerald-50 px-2.5 py-1 text-[11.5px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                          >
                            تحويل لحضور
                          </button>
                        )}
                        {stu && log.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={busyLogKey === `${stu.id}:${log.sessionDate}`}
                            onClick={() =>
                              void handleAdminMarkAttendance(
                                stu,
                                'cancelled',
                                log.sessionDate,
                                'حصة ملغاة (لا تُحسب للمعلم) — الإدارة'
                              )
                            }
                            className="cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-[11.5px] font-extrabold text-slate-700 hover:bg-slate-200"
                          >
                            إلغاء الحصة
                          </button>
                        )}
                        {stu && log.status === 'absent' && (
                          <button
                            type="button"
                            disabled={busyLogKey === `${stu.id}:${log.sessionDate}`}
                            onClick={() =>
                              void handleAdminMarkAttendance(
                                stu,
                                'excused',
                                log.sessionDate,
                                'تم قبول العذر من الإدارة'
                              )
                            }
                            className="cursor-pointer rounded-lg bg-amber-50 px-2.5 py-1 text-[11.5px] font-extrabold text-amber-800 hover:bg-amber-100"
                          >
                            غياب بعذر
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyLogKey === log.id}
                          onClick={() => void handleAdminDeleteLog(log.id)}
                          title="حذف السجل"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {section === 'reports' && (
        <AcademyReportsArchive
          mode="admin"
          onOpenMushaf={() => onOpenProgram('mushaf')}
        />
      )}

      {section === 'checklists' && <ChecklistTemplatesManager />}

      {section === 'brand' && <BrandKitStudio />}

      {section === 'programs' && (
        <PortalProgramsGrid
          allowedViews={['mushaf', 'tajweed', 'reading', 'books', 'whiteboard', 'games', 'lab']}
          onOpenProgram={onOpenProgram}
          onPrewarmView={onPrewarmView}
        />
      )}
    </AcademyPortalShell>
  );
};

export default AdminPortal;
