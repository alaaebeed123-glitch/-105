import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpLeft,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Layers,
  Mail,
  MessageCircle,
  Plus,
  Save,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import type { AcademyProgramView } from '../../data/programCatalog';
import {
  getReadingBookPageOption,
  getReadingUnitById,
  READING_UNITS,
  READING_UNIT_PAGES,
} from '../../data/platformCurriculum';
import {
  buildAcademyInviteUrl,
  buildAcademyInviteWhatsAppUrl,
  createAcademySchedule,
  createOrRefreshStudentInvite,
  DEFAULT_ENABLED_PROGRAMS_BY_LEVEL,
  deleteAcademyReport,
  deleteAcademySchedule,
  isValidEmailAddress,
  normalizeEmail,
  normalizeMeetingUrl,
  PRIMARY_ADMIN_EMAIL,
  publishAcademyReportForStudent,
  updateAcademyStudent,
  type AcademyStudentRecord,
  type StudentAssignableProgramId,
} from '../../firebase/academyStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { INITIAL_MUSHAF_SURAHS, toArabicDigits } from '../../utils/mushafData';
import { listPdfBooks } from '../books/booksStorage';
import type { PdfBookMeta } from '../books/booksTypes';
import { ProgramEmblem } from '../ProgramEmblem';
import { requestJumpToMushafAyah, type SessionReportData } from '../reports/reportStore';
import type { ScheduleDayId, ScheduleSubjectKind } from '../schedule/scheduleStore';
import {
  prepareReportDraftForAcademyStudent,
  setActiveTeachingStudent,
} from '../students/activeStudentSession';
import { STUDENT_LEVEL_LABELS, type StudentLevel } from '../students/studentStore';
import {
  getTajweedTabsForTopic,
  TAJWEED_TOPICS,
  type TajweedTabId,
} from '../tajweed/tajweedConfig';
import {
  DAY_LABEL_MAP,
  formatArabicShortSessionDate,
  formatTimeArabic12,
  getTodayDayId,
  ORDERED_DAYS,
  STATUS_LABEL_MAP,
  SUBJECT_LABEL_MAP,
} from './portalScheduleUtils';
import { AcademyReportsArchive } from './AcademyReportsArchive';
import { isDemoStudentId } from './demoStudentsSeeder';
import type { TeacherLaunchOptions } from './TeacherPortal';

interface StudentStandaloneProfileProps {
  student: AcademyStudentRecord;
  mode: 'admin' | 'teacher';
  onBack: () => void;
  onOpenProgram: (view: AcademyProgramView, options?: TeacherLaunchOptions) => void;
}

type ProfileTabId = 'programs' | 'reports' | 'schedule' | 'focus';

const PROGRAM_CARDS: ReadonlyArray<{
  id: StudentAssignableProgramId;
  title: string;
  desc: string;
  accent: string;
}> = [
  {
    id: 'mushaf',
    title: 'المصحف الشريف',
    desc: 'تحديد السورة والآية والصفحة الحالية للتلاوة والحفظ',
    accent: 'text-[#8E5B07]',
  },
  {
    id: 'tajweed',
    title: 'برنامج التجويد',
    desc: 'متابعة باب التجويد الحالي ومرحلة الشرح والتطبيق',
    accent: 'text-[#0032C4]',
  },
  {
    id: 'reading',
    title: 'التدريب القرائي',
    desc: 'تحديد وحدة التأسيس والصفحة والقسم الحالي للطالب',
    accent: 'text-[#057D56]',
  },
  {
    id: 'books',
    title: 'المكتبة والكتب',
    desc: 'ربط كتاب PDF مقرر وتثبيت صفحة التوقف الحالية',
    accent: 'text-[#07718B]',
  },
  {
    id: 'whiteboard',
    title: 'السبورة التفاعلية',
    desc: 'الواجب والمطلوب للحصة القادمة وفتح لوحة الشرح',
    accent: 'text-violet-700',
  },
];

export const StudentStandaloneProfile: React.FC<StudentStandaloneProfileProps> = ({
  student,
  mode,
  onBack,
  onOpenProgram,
}) => {
  const { user, identity, role, academyStudentContacts, academyReports, academySchedules } =
    useFirebaseAuth();
  const privateStudentEmail =
    mode === 'admin' ? academyStudentContacts[student.id] || student.studentEmail : '';
  const isParentAccountLinked = Boolean(
    student.studentUid || student.studentEmail || privateStudentEmail
  );
  const [tab, setTab] = useState<ProfileTabId>('programs');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Header edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(student.name);
  const [editEmail, setEditEmail] = useState(privateStudentEmail);
  const [editLevel, setEditLevel] = useState<StudentLevel>(student.level);
  const [editGoal, setEditGoal] = useState(student.goal);
  const [editMeetingUrl, setEditMeetingUrl] = useState(student.meetingUrl || '');
  const [savingHeader, setSavingHeader] = useState(false);

  // Invite link state
  const [inviteUrl, setInviteUrl] = useState<string | null>(() =>
    student.inviteToken ? buildAcademyInviteUrl(student.inviteToken) : null
  );
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [generatingInvite, setGeneratingInvite] = useState(false);

  // Homework & notes local editor (saves on button click for crisp Firestore quota usage)
  const [homeworkText, setHomeworkText] = useState(student.whiteboard?.nextAssignment || '');
  const [notesText, setNotesText] = useState(student.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);

  // Mushaf quick selector state
  const [surahId, setSurahId] = useState<number>(student.mushafSurahId || 1);
  const [pageNum, setPageNum] = useState<number>(student.mushafPage || 1);
  const [ayahNum, setAyahNum] = useState<string>(
    student.mushafAyahNum ? String(student.mushafAyahNum) : ''
  );

  // Books metadata
  const [pdfBooks, setPdfBooks] = useState<PdfBookMeta[]>([]);

  // Inline add schedule slot state
  const [showAddSchedule, setShowAddSchedule] = useState(false);
  const [schDay, setSchDay] = useState<ScheduleDayId>(getTodayDayId());
  const [schTime, setSchTime] = useState('17:00');
  const [schDuration, setSchDuration] = useState(30);
  const [schSubject, setSchSubject] = useState<ScheduleSubjectKind>('mushaf');
  const [schNote, setSchNote] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);

  useEffect(() => {
    setEditName(student.name);
    setEditEmail(privateStudentEmail);
    setEditLevel(student.level);
    setEditGoal(student.goal);
    setEditMeetingUrl(student.meetingUrl || '');
    setHomeworkText(student.whiteboard?.nextAssignment || '');
    setNotesText(student.notes || '');
    setSurahId(student.mushafSurahId || 1);
    setPageNum(student.mushafPage || 1);
    setAyahNum(student.mushafAyahNum ? String(student.mushafAyahNum) : '');
    setInviteUrl(student.inviteToken ? buildAcademyInviteUrl(student.inviteToken) : null);
  }, [
    student.id,
    student.name,
    privateStudentEmail,
    student.level,
    student.goal,
    student.meetingUrl,
    student.notes,
    student.whiteboard?.nextAssignment,
    student.mushafSurahId,
    student.mushafPage,
    student.mushafAyahNum,
    student.inviteToken,
  ]);

  useEffect(() => {
    let cancelled = false;
    void listPdfBooks()
      .then((list) => {
        if (!cancelled) setPdfBooks(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  };

  const enabledPrograms = useMemo<StudentAssignableProgramId[]>(
    () =>
      student.enabledPrograms && student.enabledPrograms.length > 0
        ? student.enabledPrograms
        : DEFAULT_ENABLED_PROGRAMS_BY_LEVEL[student.level],
    [student.enabledPrograms, student.level]
  );

  const [busyDemoReports, setBusyDemoReports] = useState(false);

  const studentReports = useMemo(
    () =>
      academyReports
        .filter((r) => r.studentId === student.id)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [academyReports, student.id]
  );

  const studentSchedules = useMemo(
    () =>
      academySchedules
        .filter((sc) => sc.studentId === student.id)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [academySchedules, student.id]
  );

  const focusAyahs = useMemo(() => {
    const items: Array<{
      id: string;
      surahId: number;
      surahName: string;
      ayahNum: number;
      pageNum: number;
      note: string;
      sessionDate: string;
    }> = [];
    const seen = new Set<string>();
    for (const rep of studentReports) {
      for (const m of rep.mistakesMeta) {
        const key = `${m.surahId}:${m.ayahNum}:${m.note || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          id: m.id,
          surahId: m.surahId,
          surahName: m.surahName,
          ayahNum: m.ayahNum,
          pageNum: m.pageNum,
          note: m.note || '',
          sessionDate: rep.sessionDate,
        });
      }
    }
    return items;
  }, [studentReports]);

  const currentTajweedTopic = useMemo(
    () =>
      TAJWEED_TOPICS.find((t) => t.id === student.tajweed?.topicId) ?? TAJWEED_TOPICS[0],
    [student.tajweed?.topicId]
  );

  const currentTajweedTab: TajweedTabId =
    student.tajweed?.tabId &&
    !(currentTajweedTopic.id === 'noon_sakinah' && student.tajweed.tabId === 'audio')
      ? student.tajweed.tabId
      : 'explain';

  const currentReadingUnit = useMemo(
    () => getReadingUnitById(student.reading?.unitId || 'letters'),
    [student.reading?.unitId]
  );

  const currentReadingPages = useMemo(
    () => READING_UNIT_PAGES[currentReadingUnit.id] ?? [],
    [currentReadingUnit.id]
  );

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    const isAdminMode = mode === 'admin';
    const cleanName = isAdminMode ? editName.trim() : student.name;
    const cleanEmail = isAdminMode ? normalizeEmail(editEmail) : '';
    const rawMeeting = isAdminMode ? editMeetingUrl.trim() : '';
    const cleanMeeting = rawMeeting ? normalizeMeetingUrl(rawMeeting) : '';
    if (isAdminMode && !cleanName) {
      notify('error', 'يرجى كتابة اسم الطالب.');
      return;
    }
    if (isAdminMode && cleanEmail && !isValidEmailAddress(cleanEmail)) {
      notify('error', 'يرجى كتابة بريد Google صحيح أو تركه فارغاً.');
      return;
    }
    if (isAdminMode && rawMeeting && !cleanMeeting) {
      notify('error', 'يرجى إدخال رابط حصة صحيح (Zoom أو Google Meet) أو تركه فارغاً.');
      return;
    }
    setSavingHeader(true);
    try {
      await updateAcademyStudent(student.id, {
        level: editLevel,
        goal: editGoal.trim(),
        ...(isAdminMode
          ? {
              name: cleanName,
              studentEmail: cleanEmail,
              meetingUrl: cleanMeeting,
            }
          : {}),
      });
      setActiveTeachingStudent({
        id: student.id,
        name: cleanName,
        teacherEmail: student.teacherEmail,
      });
      setIsEditing(false);
      notify('success', 'تم تحديث بيانات الطالب بنجاح.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذّر حفظ بيانات الطالب.');
    } finally {
      setSavingHeader(false);
    }
  };

  const handleToggleProgram = async (progId: StudentAssignableProgramId) => {
    const exists = enabledPrograms.includes(progId);
    const next = exists
      ? enabledPrograms.filter((p) => p !== progId)
      : [...enabledPrograms, progId];
    if (next.length === 0) {
      notify('error', 'يجب إبقاء برنامج واحد على الأقل مفعّلاً للطالب.');
      return;
    }
    try {
      await updateAcademyStudent(student.id, { enabledPrograms: next });
      notify(
        'success',
        exists ? 'تم إخفاء البرنامج من بوابة الطالب.' : 'تم تفعيل البرنامج للطالب.'
      );
    } catch {
      notify('error', 'تعذّر تحديث برامج الطالب.');
    }
  };

  const handleSaveMushafCheckpoint = async () => {
    const surahMeta = INITIAL_MUSHAF_SURAHS.find((s) => s.id === surahId) ?? INITIAL_MUSHAF_SURAHS[0];
    const parsedAyah = Number.parseInt(ayahNum, 10);
    const validAyah = Number.isFinite(parsedAyah) && parsedAyah >= 1 ? parsedAyah : undefined;
    const safePage = Math.max(1, Math.min(604, Math.round(pageNum) || surahMeta.startPage));
    try {
      await updateAcademyStudent(student.id, {
        mushafSurahId: surahMeta.id,
        mushafSurahName: surahMeta.name,
        mushafPage: safePage,
        ...(validAyah ? { mushafAyahNum: validAyah } : {}),
      });
      notify('success', `تم حفظ موضع المصحف: سورة ${surahMeta.name} (ص ${toArabicDigits(safePage)}).`);
    } catch {
      notify('error', 'تعذّر حفظ موضع المصحف.');
    }
  };

  const handleSaveHomeworkAndNotes = async () => {
    setSavingNotes(true);
    try {
      await updateAcademyStudent(student.id, {
        notes: notesText.trim(),
        whiteboard: {
          pageId: student.whiteboard?.pageId || '',
          nextAssignment: homeworkText.trim(),
          updatedAt: Date.now(),
        },
      });
      notify('success', 'تم حفظ الواجب وملاحظات المعلم — ستظهر للطالب فوراً.');
    } catch {
      notify('error', 'تعذّر حفظ الواجب والملاحظات.');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleLaunchProgram = (progId: StudentAssignableProgramId) => {
    prepareReportDraftForAcademyStudent(student, {
      fallbackTeacherName: student.teacherName || user?.displayName || '',
      forceSessionDateToday: true,
      latestAcademyReport: studentReports[0] ?? null,
    });
    if (progId === 'mushaf') {
      if (student.mushafSurahId && student.mushafPage) {
        requestJumpToMushafAyah(
          student.mushafPage,
          student.mushafSurahId,
          student.mushafAyahNum || 1
        );
      }
      onOpenProgram('mushaf');
      return;
    }
    if (progId === 'tajweed') {
      onOpenProgram('tajweed', {
        tajweedTopic: currentTajweedTopic.id,
        tajweedTab: currentTajweedTab,
      });
      return;
    }
    if (progId === 'reading') {
      onOpenProgram('reading', {
        readingTarget: {
          mainCat: currentReadingUnit.id,
          subTab: student.reading?.subTab || currentReadingUnit.defaultSubTab,
          pageNum: student.reading?.pageNum,
        },
      });
      return;
    }
    if (progId === 'books') {
      onOpenProgram(
        'books',
        student.book?.bookId
          ? { bookTarget: { bookId: student.book.bookId, pageNum: student.book.pageNum } }
          : undefined
      );
      return;
    }
    if (progId === 'whiteboard') {
      onOpenProgram('whiteboard');
      return;
    }
    if (progId === 'lab') {
      onOpenProgram('lab');
      return;
    }
    onOpenProgram('games');
  };

  const handleCopyInvite = async () => {
    setGeneratingInvite(true);
    try {
      let url = inviteUrl;
      if (!url) {
        const res = await createOrRefreshStudentInvite(student, {
          email: user?.email || '',
          uid: user?.uid || '',
        });
        url = res.url;
        setInviteUrl(url);
      }
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      notify('success', `تم نسخ رابط دعوة الطالب «${student.name}».`);
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      notify('error', 'تعذّر تجهيز رابط الدعوة.');
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleAddDailyScheduleAllWeek = async () => {
    const teacherEmail = normalizeEmail(student.teacherEmail || user?.email || PRIMARY_ADMIN_EMAIL);
    const teacherName = student.teacherName || user?.displayName || 'المعلم';
    const existingDays = new Set(studentSchedules.map((s) => s.day));
    const missingDays = ORDERED_DAYS.map((d) => d.id).filter((d) => !existingDays.has(d));
    if (missingDays.length === 0) {
      notify('success', 'الطالب مُجدول بالفعل في كل أيام الأسبوع ويظهر يومياً في حصص اليوم.');
      return;
    }
    setSavingSchedule(true);
    try {
      for (const day of missingDays) {
        await createAcademySchedule(
          {
            studentId: student.id,
            studentName: student.name,
            studentEmail: student.studentUid ? '' : student.studentEmail,
            studentUid: student.studentUid,
            teacherEmail,
            teacherName,
            day,
            startTime: schTime || '16:00',
            durationMin: schDuration || 30,
            subjectKind: schSubject || 'mushaf',
            note: schNote.trim() || 'حصة يومية متاحة دائماً في حصص اليوم',
          },
          user?.email || teacherEmail
        );
      }
      setShowAddSchedule(false);
      notify('success', 'تمت جدولة الطالب يومياً طوال أيام الأسبوع وسيظهر دائماً في حصص اليوم.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذّر جدولة الأيام.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAddScheduleSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const teacherEmail = normalizeEmail(student.teacherEmail || user?.email || PRIMARY_ADMIN_EMAIL);
    const teacherName = student.teacherName || user?.displayName || 'المعلم';
    setSavingSchedule(true);
    try {
      await createAcademySchedule(
        {
          studentId: student.id,
          studentName: student.name,
          studentEmail: student.studentUid ? '' : student.studentEmail,
          studentUid: student.studentUid,
          teacherEmail,
          teacherName,
          day: schDay,
          startTime: schTime,
          durationMin: schDuration,
          subjectKind: schSubject,
          note: schNote.trim(),
        },
        user?.email || teacherEmail
      );
      setSchNote('');
      setShowAddSchedule(false);
      notify('success', 'تمت إضافة الموعد الأسبوعي بنجاح.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذّر إضافة الموعد.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteScheduleSlot = async (id: string) => {
    try {
      await deleteAcademySchedule(id);
      notify('success', 'تم حذف الموعد.');
    } catch {
      notify('error', 'تعذّر حذف الموعد.');
    }
  };

  const studentInitial = (student.name.trim().charAt(0) || 'ط');

  return (
    <div className="space-y-5" dir="rtl">
      {/* Feedback Toast */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-[13.5px] font-bold shadow-md ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="إغلاق">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Back Link */}
      <div className="flex items-center justify-between gap-3 px-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/12 px-3.5 py-2 text-[13px] font-extrabold text-white backdrop-blur-md transition hover:bg-white/20 cursor-pointer"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>العودة لقائمة الطلاب</span>
        </button>

        <span className="text-[12.5px] font-bold text-blue-100/90">
          ملف الطالب المستقل
        </span>
      </div>

      {/* Header Porcelain Card */}
      <section className="rounded-[24px] bg-white p-5 shadow-[0_16px_38px_-14px_rgba(0,16,74,0.38)] sm:p-6">
        {!isEditing ? (
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[22px] font-extrabold text-white shadow-sm ${
                  student.level === 'foundation'
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-700'
                    : 'bg-gradient-to-br from-[#0032C4] to-[#0055FF]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {studentInitial}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    className="text-[22px] font-extrabold text-[#00238F]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {student.name}
                  </h2>
                  <span
                    className={`rounded-lg px-2.5 py-0.5 text-[12px] font-extrabold ${
                      student.level === 'foundation'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#EEF4FF] text-[#0032C4]'
                    }`}
                  >
                    مسار {STUDENT_LEVEL_LABELS[student.level]}
                  </span>
                </div>

                {student.goal && (
                  <p className="mt-1 text-[13.5px] font-semibold text-slate-600">
                    الهدف: {student.goal}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] font-semibold text-slate-500">
                  {student.teacherName && (
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>المعلم: {student.teacherName}</span>
                    </span>
                  )}

                  {isParentAccountLinked ? (
                    mode === 'admin' && privateStudentEmail ? (
                      <span dir="ltr" className="inline-flex items-center gap-1.5 font-mono text-emerald-700">
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{privateStudentEmail}</span>
                      </span>
                    ) : null
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11.5px] font-extrabold text-amber-800">
                        <Clock className="h-3 w-3 text-amber-600" aria-hidden="true" />
                        <span>بانتظار دخول ولي الأمر</span>
                      </span>
                      {mode === 'admin' && (
                        <>
                          <button
                            type="button"
                            disabled={generatingInvite}
                            onClick={() => void handleCopyInvite()}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C9DBFA] bg-[#F5F9FF] px-2.5 py-0.5 text-[11.5px] font-bold text-[#0032C4] hover:bg-[#E7F0FF] cursor-pointer"
                          >
                            {copiedInvite ? (
                              <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{copiedInvite ? 'تم النسخ' : 'نسخ رابط الدعوة'}</span>
                          </button>
                          {inviteUrl && (
                            <a
                              href={buildAcademyInviteWhatsAppUrl(student.name, 'student', inviteUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-0.5 text-[11.5px] font-bold text-white hover:bg-emerald-700"
                            >
                              <MessageCircle className="h-3 w-3" aria-hidden="true" />
                              <span>واتساب</span>
                            </a>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDemoStudentId(student.id) && (
                <button
                  type="button"
                  onClick={() => handleLaunchProgram('mushaf')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2.5 text-[13px] font-extrabold text-white shadow-sm transition hover:brightness-110"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>دخول الحصة الآن</span>
                </button>
              )}
              {(() => {
                const effectiveUrl = student.meetingUrl || identity?.teacherProfile?.meetingUrl || '';
                if (!effectiveUrl || isDemoStudentId(student.id)) return null;
                return (
                  <a
                    href={effectiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      prepareReportDraftForAcademyStudent(student, {
                        fallbackTeacherName: student.teacherName || user?.displayName || '',
                        forceSessionDateToday: true,
                        latestAcademyReport: studentReports[0] ?? null,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2.5 text-[13px] font-extrabold text-white shadow-sm transition hover:brightness-110"
                  >
                    <Video className="h-4 w-4" aria-hidden="true" />
                    <span>بدء الحصة</span>
                    <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                  </a>
                );
              })()}
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9DBFA] bg-white px-4 py-2.5 text-[13px] font-extrabold text-[#00238F] transition hover:bg-[#F5F9FF]"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>تعديل البيانات</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveHeader(e)} className="space-y-4">
            <div className="flex items-center justify-between">
              <h3
                className="text-[16px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                تعديل بيانات الطالب
              </h3>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="إلغاء"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {mode === 'admin' && (
                <>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">اسم الطالب *</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[13px] text-[#0A192F] focus:border-[#0047FF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">بريد Google للطالب</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="اختياري"
                      className="w-full rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-left font-mono text-[13px] text-[#0A192F] focus:border-[#0047FF] focus:outline-none"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-700">المسار</label>
                <select
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value as StudentLevel)}
                  className="!rounded-xl !border !border-[#C9DBFA] !px-3 !py-2 !text-[13px] font-bold"
                >
                  {(Object.keys(STUDENT_LEVEL_LABELS) as StudentLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {STUDENT_LEVEL_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-700">الهدف التعليمي</label>
                <input
                  type="text"
                  value={editGoal}
                  onChange={(e) => setEditGoal(e.target.value)}
                  placeholder="مثال: إتمام جزء عمّ"
                  className="w-full rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[13px] text-[#0A192F] focus:border-[#0047FF] focus:outline-none"
                />
              </div>
              {mode === 'admin' && (
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-1 block text-[12px] font-bold text-slate-700">
                    رابط حصة مخصص لهذا الطالب (اختياري — يتجاوز رابط المعلم الثابت)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={editMeetingUrl}
                    onChange={(e) => setEditMeetingUrl(e.target.value)}
                    placeholder="https://meet.google.com/xxx-xxxx-xxx أو https://zoom.us/j/..."
                    className="w-full rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-left font-mono text-[13px] text-[#0A192F] focus:border-[#0047FF] focus:outline-none"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-xl border border-[#C9DBFA] bg-white px-4 py-2 text-[13px] font-bold text-slate-600"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingHeader}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-5 py-2 text-[13px] font-extrabold text-white shadow-sm disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{savingHeader ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Crisp Sub-Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#E8F0FC] pt-4">
          {(
            [
              {
                id: 'programs',
                label: `البرامج والتقدّم (${toArabicDigits(
                  PROGRAM_CARDS.filter((c) => enabledPrograms.includes(c.id)).length
                )})`,
                icon: Layers,
              },
              { id: 'reports', label: `التقارير والواجب (${toArabicDigits(studentReports.length)})`, icon: ClipboardCheck },
              { id: 'schedule', label: `المواعيد (${toArabicDigits(studentSchedules.length)})`, icon: CalendarDays },
              { id: 'focus', label: `مواضع التركيز (${toArabicDigits(focusAyahs.length)})`, icon: BookOpen },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-extrabold transition cursor-pointer ${
                  active
                    ? 'bg-[#0032C4] text-white shadow-sm'
                    : 'bg-[#F5F9FF] text-[#00238F] hover:bg-[#E7F0FF]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: PROGRAMS & LIVE CHECKPOINTS */}
      {tab === 'programs' && (
        <div className="grid gap-4 md:grid-cols-2">
          {PROGRAM_CARDS.map((card) => {
            const isEnabled = enabledPrograms.includes(card.id);
            return (
              <article
                key={card.id}
                className={`flex flex-col justify-between rounded-[22px] bg-white p-5 shadow-[0_14px_34px_-14px_rgba(0,16,74,0.34)] transition ${
                  card.id === 'whiteboard' ? 'md:col-span-2' : ''
                } ${isEnabled ? '' : 'opacity-70'}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ProgramEmblem programId={card.id} size={44} />
                      <div>
                        <h3
                          className="text-[16px] font-extrabold text-[#00238F]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {card.title}
                        </h3>
                        <p className="text-[12px] font-medium text-slate-500">{card.desc}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleProgram(card.id)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold transition cursor-pointer ${
                        isEnabled
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                      title="إظهار أو إخفاء البرنامج من بوابة الطالب"
                    >
                      {isEnabled ? 'مفعّل' : 'مُعطّل'}
                    </button>
                  </div>

                  {/* Per-program checkpoint editor */}
                  {card.id === 'mushaf' && (
                    <div className="mt-4 space-y-2.5 border-t border-[#EDF3FC] pt-3.5">
                      <div className="grid grid-cols-3 gap-2">
                        <label className="col-span-2 block">
                          <span className="mb-1 block text-[11.5px] font-bold text-slate-600">السورة</span>
                          <select
                            value={surahId}
                            onChange={(e) => {
                              const nextId = Number(e.target.value);
                              setSurahId(nextId);
                              const meta = INITIAL_MUSHAF_SURAHS.find((s) => s.id === nextId);
                              if (meta) setPageNum(meta.startPage);
                            }}
                            className="!rounded-xl !border !border-[#C9DBFA] !px-2.5 !py-1.5 !text-[12.5px] font-bold"
                          >
                            {INITIAL_MUSHAF_SURAHS.map((s) => (
                              <option key={s.id} value={s.id}>
                                {toArabicDigits(s.id)}. {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[11.5px] font-bold text-slate-600">الآية</span>
                          <input
                            type="number"
                            min={1}
                            value={ayahNum}
                            onChange={(e) => setAyahNum(e.target.value)}
                            placeholder="١"
                            className="w-full rounded-xl border border-[#C9DBFA] px-2.5 py-1.5 text-[12.5px] font-bold text-[#0A192F]"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-slate-500">
                          الصفحة الحالية: <strong className="text-[#00238F]">{toArabicDigits(pageNum)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSaveMushafCheckpoint()}
                          className="rounded-lg bg-[#EEF4FF] px-3 py-1 text-[12px] font-extrabold text-[#0032C4] hover:bg-[#DCE9FF] cursor-pointer"
                        >
                          حفظ الموضع
                        </button>
                      </div>
                    </div>
                  )}

                  {card.id === 'tajweed' && (
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#EDF3FC] pt-3.5">
                      <label className="block">
                        <span className="mb-1 block text-[11.5px] font-bold text-slate-600">الباب الحالي</span>
                        <select
                          value={currentTajweedTopic.id}
                          onChange={(e) => {
                            const nextTopicId = e.target.value;
                            const nextTabId =
                              nextTopicId === 'noon_sakinah' && currentTajweedTab === 'audio'
                                ? 'words'
                                : currentTajweedTab;
                            void updateAcademyStudent(student.id, {
                              tajweed: {
                                completedTopicIds: student.tajweed?.completedTopicIds ?? [],
                                topicId: nextTopicId,
                                tabId: nextTabId,
                                updatedAt: Date.now(),
                              },
                            }).catch(() => notify('error', 'تعذّر تحديث درس التجويد.'));
                          }}
                          className="!rounded-xl !border !border-[#C9DBFA] !px-2.5 !py-1.5 !text-[12.5px] font-bold"
                        >
                          {TAJWEED_TOPICS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11.5px] font-bold text-slate-600">المرحلة</span>
                        <select
                          value={currentTajweedTab}
                          onChange={(e) => {
                            void updateAcademyStudent(student.id, {
                              tajweed: {
                                completedTopicIds: student.tajweed?.completedTopicIds ?? [],
                                topicId: currentTajweedTopic.id,
                                tabId: e.target.value as TajweedTabId,
                                updatedAt: Date.now(),
                              },
                            }).catch(() => notify('error', 'تعذّر تحديث مرحلة التجويد.'));
                          }}
                          className="!rounded-xl !border !border-[#C9DBFA] !px-2.5 !py-1.5 !text-[12.5px] font-bold"
                        >
                          {getTajweedTabsForTopic(currentTajweedTopic.id).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {card.id === 'reading' && (
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#EDF3FC] pt-3.5">
                      <label className="block">
                        <span className="mb-1 block text-[11.5px] font-bold text-slate-600">الوحدة</span>
                        <select
                          value={currentReadingUnit.id}
                          onChange={(e) => {
                            const nextUnit = getReadingUnitById(e.target.value);
                            const unitPages = READING_UNIT_PAGES[nextUnit.id] ?? [];
                            const matchedPage =
                              unitPages.find((p) => p.subTab === nextUnit.defaultSubTab) ??
                              unitPages[0];
                            void updateAcademyStudent(student.id, {
                              reading: {
                                completedUnitIds: student.reading?.completedUnitIds ?? [],
                                unitId: nextUnit.id,
                                subTab: nextUnit.defaultSubTab,
                                bookCat: matchedPage?.bookCat,
                                pageNum: matchedPage?.pageNum,
                                pageLabel: matchedPage?.label,
                                updatedAt: Date.now(),
                              },
                            }).catch(() => notify('error', 'تعذّر تحديث وحدة القراءة.'));
                          }}
                          className="!rounded-xl !border !border-[#C9DBFA] !px-2.5 !py-1.5 !text-[12.5px] font-bold"
                        >
                          {READING_UNITS.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11.5px] font-bold text-slate-600">الصفحة</span>
                        <select
                          disabled={currentReadingPages.length === 0}
                          value={currentReadingPages.length === 0 ? '' : (student.reading?.pageNum ?? '')}
                          onChange={(e) => {
                            const pg = Number.parseInt(e.target.value, 10);
                            const opt = Number.isFinite(pg)
                              ? getReadingBookPageOption(currentReadingUnit.id, pg)
                              : undefined;
                            void updateAcademyStudent(student.id, {
                              reading: {
                                completedUnitIds: student.reading?.completedUnitIds ?? [],
                                unitId: currentReadingUnit.id,
                                subTab: opt?.subTab ?? currentReadingUnit.defaultSubTab,
                                bookCat: opt?.bookCat,
                                pageNum: opt?.pageNum,
                                pageLabel: opt?.label,
                                updatedAt: Date.now(),
                              },
                            }).catch(() => notify('error', 'تعذّر تحديث صفحة القراءة.'));
                          }}
                          className="!rounded-xl !border !border-[#C9DBFA] !px-2.5 !py-1.5 !text-[12.5px] font-bold"
                        >
                          <option value="">
                            {currentReadingPages.length === 0 ? 'تدريب تفاعلي' : 'اختيار الصفحة'}
                          </option>
                          {currentReadingPages.map((p) => (
                            <option key={`${p.bookCat}:${p.pageNum}`} value={p.pageNum}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {card.id === 'books' && (
                    <div className="mt-4 space-y-2 border-t border-[#EDF3FC] pt-3.5">
                      {pdfBooks.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2">
                          <label className="col-span-2 block">
                            <span className="mb-1 block text-[11.5px] font-bold text-slate-600">الكتاب المقرر</span>
                            <select
                              value={student.book?.bookId ?? ''}
                              onChange={(e) => {
                                const chosen = pdfBooks.find((b) => b.id === e.target.value);
                                void updateAcademyStudent(student.id, {
                                  book: chosen
                                    ? {
                                        bookId: chosen.id,
                                        bookTitle: chosen.title,
                                        pageNum:
                                          student.book?.bookId === chosen.id
                                            ? student.book.pageNum
                                            : chosen.lastPage || 1,
                                        note: student.book?.note ?? '',
                                        updatedAt: Date.now(),
                                      }
                                    : { bookId: '', bookTitle: '', pageNum: 1, note: '', updatedAt: Date.now() },
                                }).catch(() => notify('error', 'تعذّر تحديث الكتاب المقرر.'));
                              }}
                              className="!rounded-xl !border !border-[#C9DBFA] !px-2.5 !py-1.5 !text-[12.5px] font-bold"
                            >
                              <option value="">اختر كتاباً...</option>
                              {pdfBooks.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.title}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[11.5px] font-bold text-slate-600">الصفحة</span>
                            <input
                              type="number"
                              min={1}
                              disabled={!student.book?.bookId}
                              value={student.book?.pageNum ?? 1}
                              onChange={(e) => {
                                if (!student.book?.bookId) return;
                                const nextPage = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                                void updateAcademyStudent(student.id, {
                                  book: { ...student.book, pageNum: nextPage, updatedAt: Date.now() },
                                }).catch(() => {});
                              }}
                              className="w-full rounded-xl border border-[#C9DBFA] px-2.5 py-1.5 text-[12.5px] font-bold text-[#0A192F]"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="text-[12px] font-semibold text-slate-500">
                          {student.book?.bookTitle
                            ? `${student.book.bookTitle} — صفحة ${toArabicDigits(student.book.pageNum)}`
                            : 'يمكنك رفع كتب PDF من داخل قسم المكتبة.'}
                        </div>
                      )}
                    </div>
                  )}

                  {card.id === 'whiteboard' && student.whiteboard?.nextAssignment && (
                    <div className="mt-4 rounded-xl bg-amber-50/90 px-3.5 py-2.5 text-[12.5px] text-amber-950">
                      <span className="font-extrabold">الواجب الحالي: </span>
                      <span>{student.whiteboard.nextAssignment}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex justify-end border-t border-[#EDF3FC] pt-3">
                  <button
                    type="button"
                    onClick={() => handleLaunchProgram(card.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl bg-[#F5F9FF] px-3.5 py-2 text-[12.5px] font-extrabold transition hover:bg-[#E7F0FF] cursor-pointer ${card.accent}`}
                  >
                    <span>فتح {card.title} للطالب</span>
                    <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 2: REPORTS, HOMEWORK & NOTES */}
      {tab === 'reports' && (
        <div className="space-y-5">
          {/* Homework & Teacher Notes Card */}
          <section className="rounded-[22px] bg-white p-5 shadow-[0_14px_34px_-14px_rgba(0,16,74,0.34)]">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3
                  className="text-[16px] font-extrabold text-[#00238F]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  الواجب وملاحظات المعلم
                </h3>
                <p className="text-[12px] font-medium text-slate-500">
                  تظهر مباشرة في حساب الطالب وتُدرج تلقائياً في تقرير الحصة القادم
                </p>
              </div>
              <button
                type="button"
                disabled={savingNotes}
                onClick={() => void handleSaveHomeworkAndNotes()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0032C4] px-4 py-2 text-[12.5px] font-extrabold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingNotes ? 'جاري الحفظ...' : 'حفظ ومزامنة'}</span>
              </button>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12px] font-bold text-slate-700">
                  الواجب والمطلوب للحصة القادمة
                </span>
                <textarea
                  rows={3}
                  value={homeworkText}
                  onChange={(e) => setHomeworkText(e.target.value)}
                  placeholder="مثال: حفظ وجه من سورة لقمان مع مراجعة أحكام الميم الساكنة"
                  className="!min-h-[84px] w-full !rounded-xl !border !border-[#C9DBFA] !bg-[#F8FBFF] !px-3 !py-2 !text-right !font-sans !text-[13px] !font-medium !leading-relaxed !text-[#0A192F] focus:!border-[#0047FF] focus:!bg-white focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-bold text-slate-700">
                  ملاحظات المعلم الدائمة
                </span>
                <textarea
                  rows={3}
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder="نقاط القوة والجوانب التي تحتاج تركيزاً مستمراً..."
                  className="!min-h-[84px] w-full !rounded-xl !border !border-[#C9DBFA] !bg-[#F8FBFF] !px-3 !py-2 !text-right !font-sans !text-[13px] !font-medium !leading-relaxed !text-[#0A192F] focus:!border-[#0047FF] focus:!bg-white focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* Student Reports Archive (Unified Cards + Marked Ayahs Preview + PDF Download) */}
          <div className="space-y-3">
            {mode === 'admin' && (() => {
              const safeStudentKey = student.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
              const demoPrefix = `demo_rep_${safeStudentKey}_`;
              const existingDemoReports = studentReports.filter((r) => r.id.startsWith(demoPrefix));

              const formatIsoDaysAgo = (daysAgo: number): string => {
                const dt = new Date();
                dt.setDate(dt.getDate() - daysAgo);
                const y = dt.getFullYear();
                const m = String(dt.getMonth() + 1).padStart(2, '0');
                const d = String(dt.getDate()).padStart(2, '0');
                return `${y}-${m}-${d}`;
              };

              const handleSeedSampleReports = async () => {
                if (busyDemoReports) return;
                setBusyDemoReports(true);
                try {
                  const teacherName = student.teacherName?.trim() || user?.displayName?.trim() || 'Alaa Ebeed';
                  const teacherEmail = normalizeEmail(student.teacherEmail || user?.email || PRIMARY_ADMIN_EMAIL);
                  const track = student.level === 'foundation' ? 'foundation' : 'memorization';
                  const samples: Array<{
                    idx: number;
                    daysAgo: number;
                    surahSummary: string;
                    overallRating: SessionReportData['overallRating'];
                    newHifzToday: string;
                    reviewToday: string;
                    tajweedLesson: string;
                    nextHifz: string;
                    nextReview: string;
                    teacherNote: string;
                    mistakes: SessionReportData['mistakes'];
                  }> = [
                    {
                      idx: 1,
                      daysAgo: 0,
                      surahSummary: 'سورة النصر · سورة الكافرون',
                      overallRating: 'excellent',
                      newHifzToday: 'سورة النصر كاملة (١–٣)',
                      reviewToday: 'سورة الكافرون (١–٦)',
                      tajweedLesson: 'القلقلة الصغرى والكبرى',
                      nextHifz: 'سورة المسد كاملة (١–٥)',
                      nextReview: 'سورة النصر والكافرون',
                      teacherNote: 'أداء ممتاز وتركيز واضح في مخارج الحروف وتطبيق القلقلة.\nيُنصح بتكرار الحفظ الجديد قبل النوم خمس مرات.',
                      mistakes: [
                        {
                          id: `m_${safeStudentKey}_1`,
                          surahId: 109,
                          surahName: 'الكافرون',
                          ayahNum: 4,
                          pageNum: 603,
                          ayahText: 'وَلَا أَنَا عَابِدٌ مَّا عَبَدتُّمْ',
                          category: 'tajweed',
                          note: 'الانتباه لإدغام الدال في التاء',
                          imageDataUrl: '',
                          imageAspectRatio: 4,
                          capturedAt: Date.now(),
                        },
                      ],
                    },
                    {
                      idx: 2,
                      daysAgo: 2,
                      surahSummary: 'سورة الإخلاص · الفلق · الناس',
                      overallRating: 'very_good',
                      newHifzToday: 'سورة الفلق (١–٥)',
                      reviewToday: 'سورتا الإخلاص والناس',
                      tajweedLesson: 'الغنة المشددة في النون والميم',
                      nextHifz: 'سورة النصر كاملة',
                      nextReview: 'المعوذتين والإخلاص',
                      teacherNote: 'تسميع جيد جداً، يحتاج تثبيتاً خفيفاً في قلقلة آخر آيات سورة الفلق.',
                      mistakes: [
                        {
                          id: `m_${safeStudentKey}_2`,
                          surahId: 113,
                          surahName: 'الفلق',
                          ayahNum: 3,
                          pageNum: 604,
                          ayahText: 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ',
                          category: 'tajweed',
                          note: 'إظهار القلقلة في حرف الباء عند الوقف',
                          imageDataUrl: '',
                          imageAspectRatio: 4,
                          capturedAt: Date.now() - 86400000 * 2,
                        },
                        {
                          id: `m_${safeStudentKey}_3`,
                          surahId: 114,
                          surahName: 'الناس',
                          ayahNum: 4,
                          pageNum: 604,
                          ayahText: 'مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ',
                          category: 'tajweed',
                          note: 'تطويل الغنة في النون المشددة حركتين',
                          imageDataUrl: '',
                          imageAspectRatio: 4,
                          capturedAt: Date.now() - 86400000 * 2,
                        },
                      ],
                    },
                    {
                      idx: 3,
                      daysAgo: 5,
                      surahSummary: 'سورة قريش · سورة الماعون',
                      overallRating: 'excellent',
                      newHifzToday: 'سورة الماعون كاملة (١–٧)',
                      reviewToday: 'سورة قريش (١–٤)',
                      tajweedLesson: 'اللام القمرية واللام الشمسية',
                      nextHifz: 'سورة الفلق كاملة',
                      nextReview: 'سورة الماعون وقريش',
                      teacherNote: 'حفظ متقن وصوت جميل ما شاء الله، استمر على هذا المستوى الرائع.',
                      mistakes: [],
                    },
                    {
                      idx: 4,
                      daysAgo: 9,
                      surahSummary: 'سورة الفيل · سورة الهمزة',
                      overallRating: 'good',
                      newHifzToday: 'سورة الهمزة (١–٩)',
                      reviewToday: 'سورة الفيل (١–٥)',
                      tajweedLesson: 'أحكام الميم الساكنة (الإخفاء الشفوي)',
                      nextHifz: 'سورة الماعون كاملة',
                      nextReview: 'إعادة تثبيت سورة الهمزة',
                      teacherNote: 'جهد طيب في الحفظ، نحتاج مراجعة سورة الهمزة بتركيز قبل الانتقال للقادم.',
                      mistakes: [
                        {
                          id: `m_${safeStudentKey}_4`,
                          surahId: 104,
                          surahName: 'الهمزة',
                          ayahNum: 6,
                          pageNum: 601,
                          ayahText: 'نَارُ اللَّهِ الْمُوقَدَةُ',
                          category: 'memorization',
                          note: 'تثبيت الربط بين الآية الخامسة والسادسة',
                          imageDataUrl: '',
                          imageAspectRatio: 4,
                          capturedAt: Date.now() - 86400000 * 9,
                        },
                      ],
                    },
                    {
                      idx: 5,
                      daysAgo: 14,
                      surahSummary: 'سورة العصر · سورة التكاثر',
                      overallRating: 'excellent',
                      newHifzToday: 'سورة التكاثر (١–٨)',
                      reviewToday: 'سورة العصر (١–٣)',
                      tajweedLesson: 'المد الطبيعي حركتان',
                      nextHifz: 'سورة الهمزة كاملة',
                      nextReview: 'سورة التكاثر والعصر',
                      teacherNote: 'بداية موفقة جداً والتزام واضح بالواجبات والتركيز طوال الحصة.',
                      mistakes: [],
                    },
                  ];

                  for (const item of samples) {
                    const reportObj: SessionReportData = {
                      id: `${demoPrefix}${item.idx}`,
                      studentId: student.id,
                      studentName: student.name,
                      teacherName,
                      academyTitle: 'أكاديمية حَقَّ تِلَاوَتِهِ',
                      sessionDate: formatIsoDaysAgo(item.daysAgo),
                      surahSummary: item.surahSummary,
                      overallRating: item.overallRating,
                      skillRatings: {},
                      newHifzToday: item.newHifzToday,
                      reviewToday: item.reviewToday,
                      tajweedLesson: item.tajweedLesson,
                      islamicLesson: '',
                      readingLesson: '',
                      nextHifz: item.nextHifz,
                      nextReview: item.nextReview,
                      teacherNote: item.teacherNote,
                      mistakes: item.mistakes,
                      whiteboardAttachments: [],
                      updatedAt: Date.now() - item.daysAgo * 86400000,
                    };
                    await publishAcademyReportForStudent(reportObj, student, teacherEmail, {
                      role: 'admin',
                      track,
                    });
                  }
                  notify('success', `تم إنشاء ٥ تقارير تجريبية معتمدة للطالب «${student.name}».`);
                } catch (err) {
                  console.error('[StudentStandaloneProfile] Failed to seed demo reports:', err);
                  notify('error', 'تعذّر إنشاء التقارير التجريبية حالياً.');
                } finally {
                  setBusyDemoReports(false);
                }
              };

              const handleDeleteSampleReports = async () => {
                if (busyDemoReports || existingDemoReports.length === 0) return;
                setBusyDemoReports(true);
                try {
                  for (const rep of existingDemoReports) {
                    await deleteAcademyReport(rep.id);
                  }
                  notify('success', 'تم حذف التقارير التجريبية بنجاح.');
                } catch (err) {
                  console.error('[StudentStandaloneProfile] Failed to delete demo reports:', err);
                  notify('error', 'تعذّر حذف التقارير التجريبية.');
                } finally {
                  setBusyDemoReports(false);
                }
              };

              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6F5] bg-white/95 px-4 py-2.5">
                  <span className="text-[12px] font-bold text-slate-600">
                    أدوات تجربة أرشيف الطالب (للإدارة فقط)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyDemoReports}
                      onClick={() => void handleSeedSampleReports()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#EEF4FF] px-3 py-1.5 text-[12px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF] disabled:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{busyDemoReports ? 'جاري التنفيذ...' : 'إضافة ٥ تقارير تجريبية'}</span>
                    </button>
                    {existingDemoReports.length > 0 && (
                      <button
                        type="button"
                        disabled={busyDemoReports}
                        onClick={() => void handleDeleteSampleReports()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[12px] font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>حذف التجريبية ({toArabicDigits(existingDemoReports.length)})</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
            {!isParentAccountLinked && studentReports.length === 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/95 px-4 py-3 text-[12.5px] font-bold text-amber-900">
                يمكنك إصدار تقارير «{student.name}» الآن حتى قبل دخول ولي الأمر، وستظهر له تلقائياً فور التفعيل.
              </div>
            )}
            <AcademyReportsArchive
              mode={mode}
              reportsOverride={studentReports}
              onOpenMushaf={() => handleLaunchProgram('mushaf')}
              onCreateNewReport={() => {
                const latestCloudReport =
                  studentReports
                    .slice()
                    .sort(
                      (a, b) =>
                        (b.sessionDate || '').localeCompare(a.sessionDate || '') ||
                        (b.updatedAt || 0) - (a.updatedAt || 0)
                    )[0] ?? null;
                prepareReportDraftForAcademyStudent(student, {
                  fallbackTeacherName: student.teacherName || user?.displayName || 'المعلم',
                  forceSessionDateToday: true,
                  latestAcademyReport: latestCloudReport,
                });
                onOpenProgram('reports');
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 3: WEEKLY SCHEDULE */}
      {tab === 'schedule' && (
        <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.34)]">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-4">
            <h3
              className="text-[16px] font-extrabold text-[#00238F]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              مواعيد الطالب الأسبوعية ({toArabicDigits(studentSchedules.length)})
            </h3>
            {mode === 'admin' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingSchedule}
                  onClick={() => void handleAddDailyScheduleAllWeek()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9DBFA] bg-[#EEF4FF] px-3 py-2 text-[12px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF] disabled:opacity-60 cursor-pointer"
                >
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{savingSchedule ? 'جاري الجدولة...' : 'تثبيت يومياً في حصص اليوم'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddSchedule((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3.5 py-2 text-[12.5px] font-extrabold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إضافة ميعاد</span>
                </button>
              </div>
            )}
          </header>

          {mode === 'admin' && showAddSchedule && (
            <form
              onSubmit={(e) => void handleAddScheduleSlot(e)}
              className="border-b border-[#E8F0FC] bg-[#F5F9FF] p-4"
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <select
                  value={schDay}
                  onChange={(e) => setSchDay(e.target.value as ScheduleDayId)}
                  className="!rounded-xl !border !border-[#C9DBFA] !px-3 !py-2 !text-[13px] font-bold"
                >
                  {ORDERED_DAYS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={schTime}
                  onChange={(e) => setSchTime(e.target.value)}
                  className="rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[13px] font-bold text-[#0A192F]"
                />
                <input
                  type="number"
                  min={10}
                  max={180}
                  step={5}
                  value={schDuration}
                  onChange={(e) => setSchDuration(Number(e.target.value) || 30)}
                  className="rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[13px] font-bold text-[#0A192F]"
                  aria-label="المدة بالدقائق"
                />
                <select
                  value={schSubject}
                  onChange={(e) => setSchSubject(e.target.value as ScheduleSubjectKind)}
                  className="!rounded-xl !border !border-[#C9DBFA] !px-3 !py-2 !text-[13px] font-bold"
                >
                  {(Object.keys(SUBJECT_LABEL_MAP) as ScheduleSubjectKind[]).map((k) => (
                    <option key={k} value={k}>
                      {SUBJECT_LABEL_MAP[k]}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="rounded-xl bg-[#0032C4] px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingSchedule ? 'جاري الحفظ...' : 'حفظ الميعاد'}
                </button>
              </div>
              <input
                type="text"
                value={schNote}
                onChange={(e) => setSchNote(e.target.value)}
                placeholder="ملاحظة اختيارية للحصة..."
                className="mt-2.5 w-full rounded-xl border border-[#C9DBFA] bg-white px-3 py-2 text-[12.5px] text-[#0A192F]"
              />
            </form>
          )}

          {studentSchedules.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13.5px] text-slate-500">
              لا توجد مواعيد مجدولة لهذا الطالب بعد.
            </div>
          ) : (
            <div className="divide-y divide-[#EFF4FC]">
              {studentSchedules.map((sc) => (
                <div key={sc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <div className="text-[14.5px] font-extrabold text-[#0A192F]">
                      {DAY_LABEL_MAP[sc.day]} · {formatTimeArabic12(sc.startTime)} ({toArabicDigits(sc.durationMin)} د)
                    </div>
                    <div className="mt-0.5 text-[12px] font-semibold text-slate-500">
                      {SUBJECT_LABEL_MAP[sc.subjectKind]} · {STATUS_LABEL_MAP[sc.status]}
                      {sc.note ? ` · ${sc.note}` : ''}
                    </div>
                  </div>
                  {role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteScheduleSlot(sc.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="حذف الميعاد"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: FOCUS AYAHS */}
      {tab === 'focus' && (
        <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.34)]">
          <header className="border-b border-[#E8F0FC] bg-[#F8FBFF] px-5 py-4">
            <h3
              className="text-[16px] font-extrabold text-[#00238F]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              مواضع التركيز والمراجعة ({toArabicDigits(focusAyahs.length)})
            </h3>
            <p className="text-[12px] font-medium text-slate-500">
              مجمّعة تلقائياً من تقارير الطالب؛ اضغط لفتح الموضع مباشرة في المصحف الشريف.
            </p>
          </header>
          <div className="p-5">
            {focusAyahs.length === 0 ? (
              <div className="py-8 text-center text-[13.5px] text-slate-500">
                لا توجد مواضع ملاحظات مسجّلة لهذا الطالب حتى الآن.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {focusAyahs.map((m) => (
                  <button
                    key={`${m.id}-${m.sessionDate}`}
                    type="button"
                    onClick={() => {
                      setActiveTeachingStudent({
                        id: student.id,
                        name: student.name,
                        teacherEmail: student.teacherEmail,
                      });
                      requestJumpToMushafAyah(m.pageNum || 1, m.surahId, m.ayahNum);
                      onOpenProgram('mushaf');
                    }}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E2FA] bg-[#F7FAFF] p-3.5 text-right transition hover:border-[#0047FF] hover:bg-[#ECF3FF] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div
                        className="truncate text-[15px] font-bold text-[#00238F]"
                        style={{ fontFamily: 'var(--font-quran)' }}
                      >
                        سورة {m.surahName}
                        {m.ayahNum ? ` — آية ${toArabicDigits(m.ayahNum)}` : ''}
                      </div>
                      {m.note && (
                        <div className="mt-0.5 truncate text-[12px] font-bold text-[#0032C4]">
                          {m.note}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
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
      )}
    </div>
  );
};

export default StudentStandaloneProfile;
