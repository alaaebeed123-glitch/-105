import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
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
export const SINGLE_DEMO_MEETING_URL = 'https://meet.google.com/oow-ibuu-nez';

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

// Single dedicated demo student for clean, distraction-free testing across all 3 portals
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
    note: 'طالب تجريبي',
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

export function isDemoStudentRecord(student: Pick<AcademyStudentRecord, 'id' | 'name'>): boolean {
  return isDemoStudentId(student.id) || student.name.trim().endsWith('(تجريبي)');
}

function pickKeeperDemoStudent(students: AcademyStudentRecord[]): AcademyStudentRecord | null {
  const demos = students.filter((s) => isDemoStudentRecord(s));
  if (demos.length === 0) return null;
  const indexOne = demos.find((s) => extractDemoIndex(s.id) === 1);
  return indexOne ?? demos[0];
}

export function isDemoScheduleId(id: string): boolean {
  return id.startsWith(DEMO_SCHEDULE_PREFIX);
}

export function buildDemoMeetingUrl(_index = 1): string {
  return SINGLE_DEMO_MEETING_URL;
}

export function hasAnyDemoStudents(students: AcademyStudentRecord[]): boolean {
  return students.some((s) => isDemoStudentRecord(s));
}

export function hasAnyDemoSchedules(schedules: AcademyScheduleRecord[]): boolean {
  return schedules.some((s) => isDemoScheduleId(s.id) || isDemoStudentId(s.studentId));
}

export function hasExtraDemoStudents(students: AcademyStudentRecord[]): boolean {
  return students.filter((s) => isDemoStudentRecord(s)).length > 1;
}

export function hasMissingDemoMeetingLinks(students: AcademyStudentRecord[]): boolean {
  if (hasExtraDemoStudents(students)) return true;
  const keeper = pickKeeperDemoStudent(students);
  if (!keeper) return false;
  return keeper.status !== 'active' || keeper.meetingUrl?.trim() !== SINGLE_DEMO_MEETING_URL;
}

export function hasMissingDemoWeeklySchedules(
  existingStudents: AcademyStudentRecord[],
  existingSchedules: AcademyScheduleRecord[]
): boolean {
  const keeper = pickKeeperDemoStudent(existingStudents);
  if (!keeper) return false;

  const days = new Set<ScheduleDayId>();
  for (const sch of existingSchedules) {
    if (sch.studentId === keeper.id) {
      days.add(sch.day);
    }
  }

  const todayId = getTodayDayId();
  const bp = DEMO_BLUEPRINTS[0];
  if (!days.has(todayId)) return true;
  for (const slot of bp.weeklySlots) {
    if (!days.has(slot.day)) return true;
  }
  return false;
}

export async function seedDemoStudentsWithTodaySchedule(opts: {
  teacherEmail: string;
  teacherName: string;
  teacherUid: string;
  actorEmail: string;
  role?: 'admin' | 'teacher';
  existingStudents: AcademyStudentRecord[];
  existingSchedules: AcademyScheduleRecord[];
  existingSessionLogs?: AcademySessionLogRecord[];
}): Promise<{
  studentsCreated: number;
  studentsDeleted: number;
  schedulesCreated: number;
  linksUpdated: number;
}> {
  const defaultTeacherEmail = normalizeEmail(opts.teacherEmail);
  const actorEmail = normalizeEmail(opts.actorEmail) || PRIMARY_ADMIN_EMAIL;
  const defaultTeacherName = (opts.teacherName || 'المعلم').trim().slice(0, 120);
  const defaultTeacherUid = (opts.teacherUid || '').trim().slice(0, 128);
  const todayId = getTodayDayId();
  const bp = DEMO_BLUEPRINTS[0];
  const isAdminActor = opts.role === 'admin';

  // Fetch fresh live lists when Admin runs consolidation so unloaded React snapshots
  // can never cause stale set() collisions against already-existing Firestore docs.
  let liveStudents: AcademyStudentRecord[] = opts.existingStudents;
  let liveSchedules: AcademyScheduleRecord[] = opts.existingSchedules;

  if (isAdminActor) {
    try {
      const [studentsSnap, schedulesSnap] = await Promise.all([
        getDocs(query(collection(db, 'academyStudents'), limit(250))),
        getDocs(query(collection(db, 'academySchedules'), limit(250))),
      ]);
      liveStudents = studentsSnap.docs.map((d) => ({
        ...(d.data() as AcademyStudentRecord),
        id: d.id,
      }));
      liveSchedules = schedulesSnap.docs.map((d) => ({
        ...(d.data() as AcademyScheduleRecord),
        id: d.id,
      }));
    } catch {
      // Fall back to provided state if live query is transiently unavailable
    }
  }

  const keeper = pickKeeperDemoStudent(liveStudents);
  const resolvedTeacherEmail =
    defaultTeacherEmail || normalizeEmail(keeper?.teacherEmail || '') || actorEmail;
  if (!resolvedTeacherEmail) {
    return { studentsCreated: 0, studentsDeleted: 0, schedulesCreated: 0, linksUpdated: 0 };
  }

  const resolvedTeacherName = defaultTeacherName || keeper?.teacherName || 'المعلم';
  const resolvedStudentName = (keeper?.name || bp.name).trim().slice(0, 120);
  const defaultIds = buildDemoIdsForTeacher(resolvedTeacherEmail, bp.index);
  const keeperId = keeper ? keeper.id : defaultIds.studentId;
  const baseScheduleId =
    keeper && isDemoStudentId(keeper.id)
      ? keeper.id.replace(DEMO_STUDENT_PREFIX, DEMO_SCHEDULE_PREFIX)
      : defaultIds.scheduleId;

  const targetScheduleIds = [
    ...bp.weeklySlots.map((slot) => `${baseScheduleId}_${slot.day}`),
    baseScheduleId,
  ];
  const targetScheduleIdSet = new Set(targetScheduleIds);

  // Point-check exact target docs in Firestore so existing docs ALWAYS use update()
  // (preserving createdAt & createdBy) and missing docs ALWAYS use set() (allow create).
  const keeperRef = doc(db, 'academyStudents', keeperId);
  let keeperSnap: DocumentSnapshot<DocumentData> | null = null;
  const targetSnapById = new Map<string, DocumentSnapshot<DocumentData>>();

  try {
    const [kSnap, ...sSnaps] = await Promise.all([
      getDoc(keeperRef),
      ...targetScheduleIds.map((id) => getDoc(doc(db, 'academySchedules', id))),
    ]);
    keeperSnap = kSnap;
    targetScheduleIds.forEach((id, idx) => {
      targetSnapById.set(id, sSnaps[idx]);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'academyStudents/demo_batch');
  }

  const batch = writeBatch(db);
  let studentsCreated = 0;
  let studentsDeleted = 0;
  let schedulesCreated = 0;
  let linksUpdated = 0;
  let opsCount = 0;

  // 1. Remove any extra legacy demo students (> 1) so ONLY one clean demo student remains
  const deletedStudentIds = new Set<string>();
  for (const stu of liveStudents) {
    if (isDemoStudentRecord(stu) && stu.id !== keeperId) {
      deletedStudentIds.add(stu.id);
      batch.delete(doc(db, 'academyStudents', stu.id));
      studentsDeleted += 1;
      opsCount += 1;
    }
  }

  // 2. Clean up non-target orphan schedules & align keeper's other schedules
  const keeperDays = new Set<ScheduleDayId>();
  for (const sch of liveSchedules) {
    if (targetScheduleIdSet.has(sch.id)) {
      // Handled exclusively in the deterministic upsert section below to avoid double writes
      continue;
    }
    if (
      deletedStudentIds.has(sch.studentId) ||
      (isDemoScheduleId(sch.id) && sch.studentId !== keeperId)
    ) {
      batch.delete(doc(db, 'academySchedules', sch.id));
      opsCount += 1;
      continue;
    }
    if (sch.studentId === keeperId) {
      keeperDays.add(sch.day);
      if (
        normalizeEmail(sch.teacherEmail) !== resolvedTeacherEmail ||
        sch.teacherName !== resolvedTeacherName ||
        sch.studentName !== resolvedStudentName
      ) {
        batch.update(doc(db, 'academySchedules', sch.id), {
          studentName: resolvedStudentName,
          teacherEmail: resolvedTeacherEmail,
          teacherName: resolvedTeacherName,
          updatedAt: serverTimestamp(),
        });
        linksUpdated += 1;
        opsCount += 1;
      }
    }
  }

  // 3. Delete session logs belonging to deleted extra demo students
  if (isAdminActor && opts.existingSessionLogs && deletedStudentIds.size > 0) {
    for (const log of opts.existingSessionLogs) {
      if (deletedStudentIds.has(log.studentId)) {
        batch.delete(doc(db, 'academySessionLogs', log.id));
        opsCount += 1;
      }
    }
  }

  // 4. Upsert the single keeper demo student safely (create vs update)
  if (!keeperSnap || !keeperSnap.exists()) {
    batch.set(keeperRef, {
      id: keeperId,
      name: bp.name,
      studentEmail: '',
      teacherEmail: resolvedTeacherEmail,
      teacherName: resolvedTeacherName,
      teacherUid: defaultTeacherUid,
      level: bp.level,
      goal: bp.goal,
      notes: bp.note,
      status: 'active',
      meetingUrl: SINGLE_DEMO_MEETING_URL,
      mushafSurahId: bp.mushafSurahId,
      mushafSurahName: bp.mushafSurahName,
      mushafAyahNum: bp.mushafAyahNum,
      mushafPage: bp.mushafPage,
      createdBy: actorEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    studentsCreated += 1;
    opsCount += 1;
  } else {
    const existingData = keeperSnap.data();
    const needsKeeperUpdate =
      String(existingData.meetingUrl || '').trim() !== SINGLE_DEMO_MEETING_URL ||
      existingData.status !== 'active' ||
      normalizeEmail(String(existingData.teacherEmail || '')) !== resolvedTeacherEmail ||
      String(existingData.teacherName || '') !== resolvedTeacherName ||
      String(existingData.teacherUid || '') !== defaultTeacherUid;
    if (needsKeeperUpdate) {
      batch.update(keeperRef, {
        teacherEmail: resolvedTeacherEmail,
        teacherName: resolvedTeacherName,
        teacherUid: defaultTeacherUid,
        meetingUrl: SINGLE_DEMO_MEETING_URL,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      linksUpdated += 1;
      opsCount += 1;
    }
  }

  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  // 5. Upsert deterministic weekly schedule slots (update if existing, set only if absent)
  for (const slot of bp.weeklySlots) {
    const slotScheduleId = `${baseScheduleId}_${slot.day}`;
    const slotRef = doc(db, 'academySchedules', slotScheduleId);
    const slotSnap = targetSnapById.get(slotScheduleId);
    const isTodaySlot = slot.day === todayId;
    const startTime =
      isTodaySlot && nowMinutes < 19 * 60
        ? computeStartTime(bp.offsetMinutesFromNow)
        : slot.startTime;

    if (slotSnap && slotSnap.exists()) {
      const data = slotSnap.data();
      keeperDays.add(slot.day);
      const needsSlotUpdate =
        data.studentId !== keeperId ||
        data.studentName !== resolvedStudentName ||
        normalizeEmail(String(data.teacherEmail || '')) !== resolvedTeacherEmail ||
        data.teacherName !== resolvedTeacherName ||
        data.day !== slot.day;
      if (needsSlotUpdate) {
        batch.update(slotRef, {
          studentId: keeperId,
          studentName: resolvedStudentName,
          studentEmail: '',
          teacherEmail: resolvedTeacherEmail,
          teacherName: resolvedTeacherName,
          day: slot.day,
          startTime: String(data.startTime || startTime),
          durationMin: bp.durationMin,
          subjectKind: bp.subjectKind,
          note: 'موعد تجريبي أسبوعي — يمكنك تعديله أو حذفه',
          status: 'scheduled',
          updatedAt: serverTimestamp(),
        });
        linksUpdated += 1;
        opsCount += 1;
      }
    } else if (!keeperDays.has(slot.day)) {
      batch.set(slotRef, {
        id: slotScheduleId,
        studentId: keeperId,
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
      keeperDays.add(slot.day);
      schedulesCreated += 1;
      opsCount += 1;
    }
  }

  // 6. Clean up any legacy duplicate baseScheduleId since all 7 daily slots already cover today
  const baseRef = doc(db, 'academySchedules', baseScheduleId);
  const baseSnap = targetSnapById.get(baseScheduleId);
  const todayStartTime =
    nowMinutes < 19 * 60 ? computeStartTime(bp.offsetMinutesFromNow) : '16:00';

  if (!keeperDays.has(todayId)) {
    if (baseSnap && baseSnap.exists()) {
      batch.update(baseRef, {
        studentId: keeperId,
        studentName: resolvedStudentName,
        studentEmail: '',
        teacherEmail: resolvedTeacherEmail,
        teacherName: resolvedTeacherName,
        day: todayId,
        startTime: todayStartTime,
        durationMin: bp.durationMin,
        subjectKind: bp.subjectKind,
        note: 'موعد تجريبي يومي — يمكنك تعديله أو حذفه',
        status: 'scheduled',
        updatedAt: serverTimestamp(),
      });
      linksUpdated += 1;
      opsCount += 1;
    } else {
      batch.set(baseRef, {
        id: baseScheduleId,
        studentId: keeperId,
        studentName: resolvedStudentName,
        studentEmail: '',
        teacherEmail: resolvedTeacherEmail,
        teacherName: resolvedTeacherName,
        day: todayId,
        startTime: todayStartTime,
        durationMin: bp.durationMin,
        subjectKind: bp.subjectKind,
        note: 'موعد تجريبي يومي — يمكنك تعديله أو حذفه',
        status: 'scheduled',
        createdBy: actorEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      schedulesCreated += 1;
      opsCount += 1;
    }
    keeperDays.add(todayId);
  } else if (baseSnap && baseSnap.exists()) {
    // Today is already covered by its dedicated daily slot; remove legacy baseScheduleId to prevent duplicate rows
    batch.delete(baseRef);
    opsCount += 1;
  }

  if (opsCount === 0) {
    return { studentsCreated: 0, studentsDeleted: 0, schedulesCreated: 0, linksUpdated: 0 };
  }

  try {
    await batch.commit();
    return { studentsCreated, studentsDeleted, schedulesCreated, linksUpdated };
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
  existingSessionLogs?: AcademySessionLogRecord[];
}): Promise<{ studentsUpdated: number; studentsDeleted: number; schedulesUpdated: number }> {
  const result = await seedDemoStudentsWithTodaySchedule({
    teacherEmail: opts.teacherEmail,
    teacherName: opts.teacherName,
    teacherUid: opts.teacherUid,
    actorEmail: opts.teacherEmail,
    role: 'admin',
    existingStudents: opts.existingStudents,
    existingSchedules: opts.existingSchedules,
    existingSessionLogs: opts.existingSessionLogs,
  });
  return {
    studentsUpdated: result.studentsCreated + result.linksUpdated,
    studentsDeleted: result.studentsDeleted,
    schedulesUpdated: result.schedulesCreated,
  };
}

export async function deleteDemoStudentsAndSchedules(opts: {
  role: 'admin' | 'teacher';
  existingStudents: AcademyStudentRecord[];
  existingSchedules: AcademyScheduleRecord[];
  existingSessionLogs?: AcademySessionLogRecord[];
}): Promise<number> {
  let liveStudents: AcademyStudentRecord[] = opts.existingStudents;
  let liveSchedules: AcademyScheduleRecord[] = opts.existingSchedules;

  if (opts.role === 'admin') {
    try {
      const [studentsSnap, schedulesSnap] = await Promise.all([
        getDocs(query(collection(db, 'academyStudents'), limit(250))),
        getDocs(query(collection(db, 'academySchedules'), limit(250))),
      ]);
      liveStudents = studentsSnap.docs.map((d) => ({
        ...(d.data() as AcademyStudentRecord),
        id: d.id,
      }));
      liveSchedules = schedulesSnap.docs.map((d) => ({
        ...(d.data() as AcademyScheduleRecord),
        id: d.id,
      }));
    } catch {
      // Fall back to provided state if live query is transiently unavailable
    }
  }

  const batch = writeBatch(db);
  let deleted = 0;

  const demoStudentIds = new Set<string>();
  for (const stu of liveStudents) {
    if (isDemoStudentRecord(stu)) {
      demoStudentIds.add(stu.id);
      batch.delete(doc(db, 'academyStudents', stu.id));
      deleted += 1;
    }
  }
  for (const sch of liveSchedules) {
    if (isDemoScheduleId(sch.id) || isDemoStudentId(sch.studentId) || demoStudentIds.has(sch.studentId)) {
      batch.delete(doc(db, 'academySchedules', sch.id));
      deleted += 1;
    }
  }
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
