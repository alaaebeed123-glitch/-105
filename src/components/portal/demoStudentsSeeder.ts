import {
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase/config';
import {
  normalizeEmail,
  PRIMARY_ADMIN_EMAIL,
  type AcademyScheduleRecord,
  type AcademySessionLogRecord,
  type AcademyStudentRecord,
} from '../../firebase/academyStore';
import type { ScheduleDayId, ScheduleSubjectKind } from '../schedule/scheduleStore';
import type { StudentLevel } from '../students/studentStore';
import { getTodayDayId } from './portalScheduleUtils';

export const DEMO_STUDENT_PREFIX = 'demo_stu_';
export const DEMO_SCHEDULE_PREFIX = 'demo_sch_';

interface DemoWeeklySlot {
  day: ScheduleDayId;
  startTime: string;
}

interface DemoStudentBlueprint {
  index: number;
  name: string;
  level: StudentLevel;
  goal: string;
  mushafSurahId: number;
  mushafSurahName: string;
  mushafAyahNum: number;
  mushafPage: number;
  subjectKind: ScheduleSubjectKind;
  durationMin: number;
  offsetMinutesFromNow: number;
  weeklySlots: ReadonlyArray<DemoWeeklySlot>;
  note: string;
}

const DEMO_BLUEPRINTS: ReadonlyArray<DemoStudentBlueprint> = [
  {
    index: 1,
    name: 'يوسف أحمد (تجريبي)',
    level: 'memorization',
    goal: 'حفظ سورة الملك مع مراجعة جزء عمّ',
    mushafSurahId: 67,
    mushafSurahName: 'الملك',
    mushafAyahNum: 10,
    mushafPage: 562,
    subjectKind: 'mushaf',
    durationMin: 30,
    offsetMinutesFromNow: 25,
    weeklySlots: [
      { day: 'saturday', startTime: '16:00' },
      { day: 'monday', startTime: '16:00' },
      { day: 'wednesday', startTime: '16:00' },
    ],
    note: 'طالب تجريبي لاختبار الجدول والتقارير والرواتب',
  },
  {
    index: 2,
    name: 'مريم خالد (تجريبي)',
    level: 'foundation',
    goal: 'إتقان الحروف بالحركات والمدود',
    mushafSurahId: 1,
    mushafSurahName: 'الفاتحة',
    mushafAyahNum: 1,
    mushafPage: 1,
    subjectKind: 'reading',
    durationMin: 30,
    offsetMinutesFromNow: 85,
    weeklySlots: [
      { day: 'sunday', startTime: '16:30' },
      { day: 'tuesday', startTime: '16:30' },
      { day: 'thursday', startTime: '16:30' },
    ],
    note: 'طالبة تجريبية لمسار التأسيس القرائي',
  },
  {
    index: 3,
    name: 'عمر محمود (تجريبي)',
    level: 'memorization',
    goal: 'إتمام سورة النبأ مع تطبيق أحكام النون الساكنة',
    mushafSurahId: 78,
    mushafSurahName: 'النبأ',
    mushafAyahNum: 15,
    mushafPage: 582,
    subjectKind: 'tajweed',
    durationMin: 45,
    offsetMinutesFromNow: 150,
    weeklySlots: [
      { day: 'saturday', startTime: '17:30' },
      { day: 'tuesday', startTime: '18:00' },
      { day: 'friday', startTime: '15:30' },
    ],
    note: 'طالب تجريبي لاختبار الغياب والأعذار الشهرية',
  },
  {
    index: 4,
    name: 'سلمى كريم (تجريبي)',
    level: 'memorization',
    goal: 'تثبيت سورة الكهف وتصحيح التلاوة',
    mushafSurahId: 18,
    mushafSurahName: 'الكهف',
    mushafAyahNum: 20,
    mushafPage: 295,
    subjectKind: 'mushaf',
    durationMin: 30,
    offsetMinutesFromNow: 210,
    weeklySlots: [
      { day: 'sunday', startTime: '18:00' },
      { day: 'wednesday', startTime: '17:30' },
      { day: 'friday', startTime: '17:00' },
    ],
    note: 'طالبة تجريبية لاختبار إلغاء الحصة وحساب الرصيد',
  },
  {
    index: 5,
    name: 'آدم طارق (تجريبي)',
    level: 'foundation',
    goal: 'تأسيس القراءة والتجويد الميسّر للأطفال',
    mushafSurahId: 112,
    mushafSurahName: 'الإخلاص',
    mushafAyahNum: 1,
    mushafPage: 604,
    subjectKind: 'whiteboard',
    durationMin: 30,
    offsetMinutesFromNow: 270,
    weeklySlots: [
      { day: 'monday', startTime: '17:30' },
      { day: 'thursday', startTime: '18:00' },
      { day: 'friday', startTime: '18:30' },
    ],
    note: 'طالب تجريبي لاختبار السبورة ومتابعة التقدم',
  },
];

function shortSafeHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 8);
}

function buildDemoIdsForTeacher(teacherEmail: string, index: number): {
  studentId: string;
  scheduleId: string;
} {
  const tag = shortSafeHash(normalizeEmail(teacherEmail) || 'academy');
  return {
    studentId: `${DEMO_STUDENT_PREFIX}${tag}_${index}`,
    scheduleId: `${DEMO_SCHEDULE_PREFIX}${tag}_${index}`,
  };
}

function computeStartTime(offsetMinutes: number): string {
  const now = new Date();
  const roundedNow = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
  let totalMin = roundedNow + offsetMinutes;
  if (totalMin > 23 * 60 + 25) {
    totalMin = Math.max(8 * 60, totalMin % (23 * 60 + 30));
  }
  if (totalMin < 0) totalMin = 9 * 60;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function extractDemoIndex(id: string): number | null {
  if (!isDemoStudentId(id)) return null;
  const match = /_(\d+)$/.exec(id);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

export function isDemoStudentId(id: string): boolean {
  return id.startsWith(DEMO_STUDENT_PREFIX);
}

export function isDemoScheduleId(id: string): boolean {
  return id.startsWith(DEMO_SCHEDULE_PREFIX);
}

export function buildDemoMeetingUrl(index: number): string {
  return `https://meet.jit.si/HaqqTilawatihiDemo${Math.max(1, index)}`;
}

export function hasAnyDemoStudents(students: AcademyStudentRecord[]): boolean {
  return students.some((s) => isDemoStudentId(s.id));
}

export function hasMissingDemoMeetingLinks(students: AcademyStudentRecord[]): boolean {
  return students.some(
    (s) => isDemoStudentId(s.id) && s.status === 'active' && !s.meetingUrl?.trim()
  );
}

export function hasMissingDemoWeeklySchedules(
  existingStudents: AcademyStudentRecord[],
  existingSchedules: AcademyScheduleRecord[]
): boolean {
  const demoByIndex = new Map<number, AcademyStudentRecord>();
  for (const stu of existingStudents) {
    const idx = extractDemoIndex(stu.id);
    if (idx !== null && !demoByIndex.has(idx)) {
      demoByIndex.set(idx, stu);
    }
  }
  if (demoByIndex.size === 0) return false;

  const daysByStudentId = new Map<string, Set<ScheduleDayId>>();
  for (const sch of existingSchedules) {
    let set = daysByStudentId.get(sch.studentId);
    if (!set) {
      set = new Set<ScheduleDayId>();
      daysByStudentId.set(sch.studentId, set);
    }
    set.add(sch.day);
  }

  const todayId = getTodayDayId();
  for (const bp of DEMO_BLUEPRINTS) {
    const stu = demoByIndex.get(bp.index);
    if (!stu) continue;
    const days = daysByStudentId.get(stu.id);
    if (!days || !days.has(todayId)) return true;
    for (const slot of bp.weeklySlots) {
      if (!days.has(slot.day)) return true;
    }
  }
  return false;
}

export async function seedDemoStudentsWithTodaySchedule(opts: {
  teacherEmail: string;
  teacherName: string;
  teacherUid: string;
  actorEmail: string;
  existingStudents: AcademyStudentRecord[];
  existingSchedules: AcademyScheduleRecord[];
}): Promise<{ studentsCreated: number; schedulesCreated: number; linksUpdated: number }> {
  const defaultTeacherEmail = normalizeEmail(opts.teacherEmail);
  const actorEmail = normalizeEmail(opts.actorEmail) || PRIMARY_ADMIN_EMAIL;
  const defaultTeacherName = (opts.teacherName || 'المعلم').trim().slice(0, 120);
  const defaultTeacherUid = (opts.teacherUid || '').trim().slice(0, 128);
  const todayId = getTodayDayId();

  // Check existence purely from already-loaded state (avoids getDoc on non-existent docs,
  // which Firestore denies for teachers because resource == null on academyStudents allow get)
  const existingStudentIds = new Set(opts.existingStudents.map((s) => s.id));
  const existingScheduleIds = new Set(opts.existingSchedules.map((s) => s.id));
  const existingDemoByIndex = new Map<number, AcademyStudentRecord>();
  for (const stu of opts.existingStudents) {
    const idx = extractDemoIndex(stu.id);
    if (idx !== null && !existingDemoByIndex.has(idx)) {
      existingDemoByIndex.set(idx, stu);
    }
  }

  const scheduledDaysByStudentId = new Map<string, Set<ScheduleDayId>>();
  for (const sch of opts.existingSchedules) {
    let set = scheduledDaysByStudentId.get(sch.studentId);
    if (!set) {
      set = new Set<ScheduleDayId>();
      scheduledDaysByStudentId.set(sch.studentId, set);
    }
    set.add(sch.day);
  }

  const batch = writeBatch(db);
  let studentsCreated = 0;
  let schedulesCreated = 0;
  let linksUpdated = 0;

  const fallbackSlots = ['14:00', '15:30', '17:00', '18:30', '20:00'];
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  DEMO_BLUEPRINTS.forEach((bp, idx) => {
    const defaultIds = buildDemoIdsForTeacher(defaultTeacherEmail, bp.index);
    const matchedExisting = existingDemoByIndex.get(bp.index);

    const studentId = matchedExisting ? matchedExisting.id : defaultIds.studentId;
    const baseScheduleId = matchedExisting
      ? matchedExisting.id.replace(DEMO_STUDENT_PREFIX, DEMO_SCHEDULE_PREFIX)
      : defaultIds.scheduleId;
    const resolvedTeacherEmail = matchedExisting?.teacherEmail
      ? normalizeEmail(matchedExisting.teacherEmail)
      : defaultTeacherEmail;
    const resolvedTeacherName = (matchedExisting?.teacherName || defaultTeacherName).trim().slice(0, 120);
    const resolvedStudentName = matchedExisting?.name || bp.name;
    const demoMeetingUrl = buildDemoMeetingUrl(bp.index);

    if (!matchedExisting && !existingStudentIds.has(studentId)) {
      batch.set(doc(db, 'academyStudents', studentId), {
        id: studentId,
        name: bp.name,
        studentEmail: '',
        teacherEmail: defaultTeacherEmail,
        teacherName: defaultTeacherName,
        teacherUid: defaultTeacherUid,
        level: bp.level,
        goal: bp.goal,
        notes: bp.note,
        status: 'active',
        meetingUrl: demoMeetingUrl,
        mushafSurahId: bp.mushafSurahId,
        mushafSurahName: bp.mushafSurahName,
        mushafAyahNum: bp.mushafAyahNum,
        mushafPage: bp.mushafPage,
        createdBy: actorEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      studentsCreated += 1;
    } else if (matchedExisting && !matchedExisting.meetingUrl?.trim()) {
      batch.update(doc(db, 'academyStudents', studentId), {
        meetingUrl: demoMeetingUrl,
        updatedAt: serverTimestamp(),
      });
      linksUpdated += 1;
    }

    let studentDays = scheduledDaysByStudentId.get(studentId);
    if (!studentDays) {
      studentDays = new Set<ScheduleDayId>();
      scheduledDaysByStudentId.set(studentId, studentDays);
    }

    for (const slot of bp.weeklySlots) {
      const slotScheduleId = `${baseScheduleId}_${slot.day}`;
      if (!existingScheduleIds.has(slotScheduleId) && !studentDays.has(slot.day)) {
        const isTodaySlot = slot.day === todayId;
        const startTime =
          isTodaySlot && nowMinutes < 19 * 60
            ? computeStartTime(bp.offsetMinutesFromNow)
            : slot.startTime;
        batch.set(doc(db, 'academySchedules', slotScheduleId), {
          id: slotScheduleId,
          studentId,
          studentName: resolvedStudentName,
          studentEmail: '',
          teacherEmail: resolvedTeacherEmail,
          teacherName: resolvedTeacherName,
          day: slot.day,
          startTime,
          durationMin: bp.durationMin,
          subjectKind: bp.subjectKind,
          note: 'موعد تجريبي أسبوعي — يمكنك تعديله أو حذفه',
          status: 'scheduled',
          createdBy: actorEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        studentDays.add(slot.day);
        schedulesCreated += 1;
      }
    }

    // Ensure every demo student can also be tested quickly on today's view if not already scheduled today
    if (!studentDays.has(todayId) && !existingScheduleIds.has(baseScheduleId)) {
      const startTime =
        nowMinutes < 19 * 60 ? computeStartTime(bp.offsetMinutesFromNow) : fallbackSlots[idx];
      batch.set(doc(db, 'academySchedules', baseScheduleId), {
        id: baseScheduleId,
        studentId,
        studentName: resolvedStudentName,
        studentEmail: '',
        teacherEmail: resolvedTeacherEmail,
        teacherName: resolvedTeacherName,
        day: todayId,
        startTime,
        durationMin: bp.durationMin,
        subjectKind: bp.subjectKind,
        note: 'موعد تجريبي — يمكنك تعديله أو حذفه',
        status: 'scheduled',
        createdBy: actorEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      studentDays.add(todayId);
      schedulesCreated += 1;
    }
  });

  if (studentsCreated === 0 && schedulesCreated === 0 && linksUpdated === 0) {
    return { studentsCreated: 0, schedulesCreated: 0, linksUpdated: 0 };
  }

  try {
    await batch.commit();
    return { studentsCreated, schedulesCreated, linksUpdated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'academyStudents/demo_batch');
  }
}

export async function linkDemoStudentsForAdmin(opts: {
  teacherEmail: string;
  teacherName: string;
  teacherUid: string;
  existingStudents: AcademyStudentRecord[];
  existingSchedules: AcademyScheduleRecord[];
}): Promise<{ studentsUpdated: number; schedulesUpdated: number }> {
  const cleanEmail = normalizeEmail(opts.teacherEmail);
  const cleanName = (opts.teacherName || 'الإدارة').trim().slice(0, 120);
  const cleanUid = (opts.teacherUid || '').trim().slice(0, 128);
  const batch = writeBatch(db);
  let studentsUpdated = 0;
  let schedulesUpdated = 0;

  const demoStudentIds = new Set<string>();
  opts.existingStudents.forEach((stu, i) => {
    if (!isDemoStudentId(stu.id)) return;
    demoStudentIds.add(stu.id);
    const idx = extractDemoIndex(stu.id) ?? i + 1;
    const nextMeetingUrl = stu.meetingUrl?.trim() || buildDemoMeetingUrl(idx);
    const needsUpdate =
      normalizeEmail(stu.teacherEmail) !== cleanEmail ||
      stu.teacherName !== cleanName ||
      !stu.meetingUrl?.trim() ||
      stu.status !== 'active';
    if (needsUpdate) {
      batch.update(doc(db, 'academyStudents', stu.id), {
        teacherEmail: cleanEmail,
        teacherName: cleanName,
        teacherUid: cleanUid,
        meetingUrl: nextMeetingUrl,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      studentsUpdated += 1;
    }
  });

  opts.existingSchedules.forEach((sch) => {
    if (!isDemoScheduleId(sch.id) && !demoStudentIds.has(sch.studentId)) return;
    if (normalizeEmail(sch.teacherEmail) !== cleanEmail || sch.teacherName !== cleanName) {
      batch.update(doc(db, 'academySchedules', sch.id), {
        teacherEmail: cleanEmail,
        teacherName: cleanName,
        updatedAt: serverTimestamp(),
      });
      schedulesUpdated += 1;
    }
  });

  if (studentsUpdated === 0 && schedulesUpdated === 0) {
    return { studentsUpdated: 0, schedulesUpdated: 0 };
  }

  try {
    await batch.commit();
    return { studentsUpdated, schedulesUpdated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'academyStudents/demo_link');
  }
}

export async function deleteDemoStudentsAndSchedules(opts: {
  role: 'admin' | 'teacher';
  existingStudents: AcademyStudentRecord[];
  existingSchedules: AcademyScheduleRecord[];
  existingSessionLogs?: AcademySessionLogRecord[];
}): Promise<number> {
  const batch = writeBatch(db);
  let deleted = 0;

  const demoStudentIds = new Set<string>();
  for (const stu of opts.existingStudents) {
    if (isDemoStudentId(stu.id)) {
      demoStudentIds.add(stu.id);
      batch.delete(doc(db, 'academyStudents', stu.id));
      deleted += 1;
    }
  }
  for (const sch of opts.existingSchedules) {
    if (isDemoScheduleId(sch.id) || demoStudentIds.has(sch.studentId)) {
      batch.delete(doc(db, 'academySchedules', sch.id));
      deleted += 1;
    }
  }
  // Admin can also clean up session logs attached to demo students
  if (opts.role === 'admin' && opts.existingSessionLogs) {
    for (const log of opts.existingSessionLogs) {
      if (isDemoStudentId(log.studentId) || demoStudentIds.has(log.studentId)) {
        batch.delete(doc(db, 'academySessionLogs', log.id));
        deleted += 1;
      }
    }
  }

  if (deleted === 0) return 0;
  try {
    await batch.commit();
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'academyStudents/demo_cleanup');
  }
}
