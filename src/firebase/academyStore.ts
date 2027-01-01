import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  getSurahEntries,
  type ReportOverallRating,
  type SessionReportData,
  type SurahProgressEntry,
} from '../components/reports/reportStore';
import type {
  StudentBookCheckpoint,
  StudentLevel,
  StudentReadingCheckpoint,
  StudentTajweedCheckpoint,
  StudentWhiteboardCheckpoint,
} from '../components/students/studentStore';
import type {
  ScheduleDayId,
  ScheduleSessionStatus,
  ScheduleSubjectKind,
} from '../components/schedule/scheduleStore';
import { db, handleFirestoreError, OperationType } from './config';

export const PRIMARY_ADMIN_EMAIL = 'ealaa1181@gmail.com';
const BOOTSTRAP_ADMIN_EMAILS = new Set<string>([
  PRIMARY_ADMIN_EMAIL,
  'ahmedebeed0x@gmail.com',
  'alaaebeed123@gmail.com',
]);

export type AcademyRole = 'admin' | 'teacher' | 'student' | 'unassigned';

export const ACADEMY_ROLE_LABELS: Record<AcademyRole, string> = {
  admin: 'الإدارة',
  teacher: 'معلم',
  student: 'طالب',
  unassigned: 'بانتظار التفعيل',
};

export type TeacherCurrency = 'EGP' | 'SAR' | 'USD' | 'AED' | 'KWD' | 'QAR';

export const TEACHER_CURRENCY_LABELS: Record<TeacherCurrency, string> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  USD: '$',
  AED: 'د.إ',
  KWD: 'د.ك',
  QAR: 'ر.ق',
};

export interface AcademyTeacherRecord {
  email: string;
  name: string;
  specialty: string;
  notes: string;
  status: 'active' | 'disabled';
  uid?: string;
  photoURL?: string;
  meetingUrl?: string;
  inviteToken?: string;
  sessionRate?: number;
  currency?: TeacherCurrency;
  freeMonthlyAbsences?: number;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export type StudentAssignableProgramId =
  | 'mushaf'
  | 'tajweed'
  | 'reading'
  | 'books'
  | 'whiteboard'
  | 'games'
  | 'lab';

export const DEFAULT_ENABLED_PROGRAMS_BY_LEVEL: Record<StudentLevel, StudentAssignableProgramId[]> = {
  memorization: ['mushaf', 'tajweed', 'whiteboard', 'books', 'games', 'lab'],
  foundation: ['reading', 'whiteboard', 'books', 'mushaf', 'games', 'lab'],
};

export interface AcademyStudentRecord {
  id: string;
  name: string;
  studentEmail: string;
  studentUid?: string;
  teacherEmail: string;
  teacherName: string;
  teacherUid: string;
  level: StudentLevel;
  goal: string;
  notes: string;
  status: 'active' | 'archived';
  inviteToken?: string;
  meetingUrl?: string;
  mushafSurahId?: number;
  mushafSurahName?: string;
  mushafAyahNum?: number;
  mushafPage?: number;
  tajweed?: StudentTajweedCheckpoint;
  reading?: StudentReadingCheckpoint;
  book?: StudentBookCheckpoint;
  whiteboard?: StudentWhiteboardCheckpoint;
  enabledPrograms?: StudentAssignableProgramId[];
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export type ChecklistTrack = 'memorization' | 'foundation';
export type ReportApprovalStatus = 'pending_approval' | 'approved' | 'needs_revision';
export type ChecklistItemStatus = 'done' | 'not_done' | 'pending';

export const CHECKLIST_TRACK_LABELS: Record<ChecklistTrack, string> = {
  memorization: 'حفظ وتجويد',
  foundation: 'تأسيس',
};

export const APPROVAL_STATUS_LABELS: Record<ReportApprovalStatus, string> = {
  pending_approval: 'بانتظار الاعتماد',
  approved: 'معتمد ووصل لولي الأمر',
  needs_revision: 'مطلوب مراجعة المعلم',
};

export interface ChecklistTemplateItem {
  id: string;
  label: string;
  enabled: boolean;
}

export interface AcademyChecklistTemplate {
  track: ChecklistTrack;
  items: ChecklistTemplateItem[];
  updatedBy?: string;
  updatedAt: number;
}

export interface ReportChecklistItem {
  id: string;
  label: string;
  status: ChecklistItemStatus;
  reason: string;
}

export interface AcademyReportChecklistRecord {
  id: string;
  reportId: string;
  studentId: string;
  studentName: string;
  teacherEmail: string;
  teacherName: string;
  sessionDate: string;
  track: ChecklistTrack;
  items: ReportChecklistItem[];
  hasMissedTasks: boolean;
  missedCount: number;
  supervisorNote: string;
  auditChecked: boolean;
  auditNote: string;
  auditByEmail?: string;
  auditAt?: number;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_CHECKLIST_TEMPLATE_ITEMS: Record<ChecklistTrack, ChecklistTemplateItem[]> = {
  memorization: [
    { id: 'mem_recite_prev', label: 'تسميع المقرر السابق', enabled: true },
    { id: 'mem_hifz_review', label: 'تحفيظ ومراجعة الورد اليومي', enabled: true },
    { id: 'mem_tajweed_apply', label: 'شرح وتطبيق حكم التجويد في التلاوة', enabled: true },
    { id: 'mem_errors_hw', label: 'مراجعة الأخطاء وتحديد واجب الحصة القادمة', enabled: true },
  ],
  foundation: [
    { id: 'fnd_review_prev', label: 'مراجعة الدرس والحروف السابقة', enabled: true },
    { id: 'fnd_explain_new', label: 'شرح المهارة أو القاعدة الجديدة', enabled: true },
    { id: 'fnd_reading_drill', label: 'تدريب قراءة وتهجّي تفاعلي مع الطالب', enabled: true },
    { id: 'fnd_game_hw', label: 'نشاط تعليمي أو لعبة سريعة وتحديد الواجب', enabled: true },
  ],
};

export const DEFAULT_TEACHER_CHECKLIST_ITEMS: ReadonlyArray<{ id: string; label: string }> =
  DEFAULT_CHECKLIST_TEMPLATE_ITEMS.memorization.map((i) => ({ id: i.id, label: i.label }));

export function getDefaultChecklistTemplates(): Record<ChecklistTrack, AcademyChecklistTemplate> {
  const now = Date.now();
  return {
    memorization: {
      track: 'memorization',
      items: DEFAULT_CHECKLIST_TEMPLATE_ITEMS.memorization.map((item) => ({ ...item })),
      updatedAt: now,
    },
    foundation: {
      track: 'foundation',
      items: DEFAULT_CHECKLIST_TEMPLATE_ITEMS.foundation.map((item) => ({ ...item })),
      updatedAt: now,
    },
  };
}

export function createDefaultTeacherChecklist(
  track: ChecklistTrack = 'memorization',
  template?: AcademyChecklistTemplate
): ReportChecklistItem[] {
  const source =
    template?.items?.filter((item) => item.enabled) ??
    DEFAULT_CHECKLIST_TEMPLATE_ITEMS[track].filter((item) => item.enabled);
  return source.map((item) => ({
    id: item.id,
    label: item.label,
    status: 'pending',
    reason: '',
  }));
}

export function sanitizeTemplateItems(items: ChecklistTemplateItem[]): ChecklistTemplateItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, 20)
    .map((item, idx) => ({
      id: (clampStr(item?.id, 64) || `task_${Date.now().toString(36)}_${idx}`).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      ),
      label: clampStr(item?.label, 140),
      enabled: item?.enabled !== false,
    }))
    .filter((item) => item.label.length > 0);
}

export function sanitizeTeacherChecklist(items: ReportChecklistItem[] | undefined): ReportChecklistItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, 20)
    .map((item, idx) => {
      const status: ChecklistItemStatus =
        item?.status === 'done' || item?.status === 'not_done' ? item.status : 'pending';
      return {
        id: clampStr(item?.id, 64) || `task_${idx + 1}`,
        label: clampStr(item?.label, 140) || `مهمة ${idx + 1}`,
        status,
        reason: status === 'not_done' ? clampStr(item?.reason, 400) : '',
      };
    })
    .filter((item) => item.label.length > 0);
}

export interface AcademyInviteRecord {
  token: string;
  role: 'student' | 'teacher';
  status: 'pending' | 'claimed' | 'revoked';
  targetName: string;
  studentId?: string;
  teacherUid?: string;
  teacherSpecialty?: string;
  teacherNotes?: string;
  claimedByEmail: string;
  claimedByUid: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface ClaimInviteResult {
  status: 'claimed' | 'already_claimed_by_me' | 'already_has_role' | 'invalid' | 'error';
  role?: 'student' | 'teacher';
  targetName?: string;
  message?: string;
}

export interface AcademyReportMistakeMeta {
  id: string;
  surahId: number;
  surahName: string;
  ayahNum: number;
  endAyahNum?: number;
  isFullSurah?: boolean;
  pageNum: number;
  ayahText: string;
  category: 'memorization' | 'recitation' | 'tajweed';
  note: string;
  capturedAt: number;
}

export interface AcademyReportRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentUid?: string;
  teacherEmail: string;
  teacherName: string;
  academyTitle: string;
  sessionDate: string;
  surahSummary: string;
  overallRating: ReportOverallRating;
  newHifzToday: string;
  reviewToday: string;
  newHifzEntries?: SurahProgressEntry[];
  reviewEntries?: SurahProgressEntry[];
  tajweedLesson: string;
  islamicLesson?: string;
  readingLesson: string;
  nextHifz: string;
  nextReview: string;
  teacherNote: string;
  mistakesMeta: AcademyReportMistakeMeta[];
  teacherChecklist?: ReportChecklistItem[];
  approvalStatus?: ReportApprovalStatus;
  track?: ChecklistTrack;
  approvedByEmail?: string;
  approvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface AcademyReportMistakeAsset {
  id: string;
  surahId: number;
  surahName: string;
  ayahNum: number;
  endAyahNum?: number;
  isFullSurah?: boolean;
  pageNum: number;
  category: 'memorization' | 'recitation' | 'tajweed';
  note: string;
  ayahText: string;
  imageDataUrl: string;
  imageAspectRatio: number;
}

export interface AcademyReportAttachmentAsset {
  id: string;
  title: string;
  note: string;
  imageDataUrl: string;
  imageAspectRatio: number;
}

export interface AcademyReportAssetsRecord {
  id: string;
  reportId: string;
  studentId: string;
  teacherEmail: string;
  mistakes: AcademyReportMistakeAsset[];
  attachments: AcademyReportAttachmentAsset[];
  createdAt: number;
  updatedAt: number;
}

export interface AcademyScheduleRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentUid?: string;
  teacherEmail: string;
  teacherName: string;
  day: ScheduleDayId;
  startTime: string;
  durationMin: number;
  subjectKind: ScheduleSubjectKind;
  customSubject?: string;
  note: string;
  status: ScheduleSessionStatus;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export type SessionLogStatus = 'completed' | 'absent' | 'excused' | 'cancelled';

export interface AcademySessionLogRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentUid?: string;
  teacherEmail: string;
  teacherName: string;
  scheduleId?: string;
  sessionDate: string;
  status: SessionLogStatus;
  payableToTeacher?: boolean;
  sessionFee?: number;
  note: string;
  markedByRole: 'admin' | 'teacher';
  markedByEmail: string;
  createdAt: number;
  updatedAt: number;
}

export interface ResolvedAcademyIdentity {
  role: AcademyRole;
  isDisabledTeacher?: boolean;
  isArchivedStudent?: boolean;
  teacherProfile: AcademyTeacherRecord | null;
  studentProfile: AcademyStudentRecord | null;
}

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const VALID_RATINGS = new Set<ReportOverallRating>([
  'excellent',
  'very_good',
  'good',
  'needs_focus',
]);

export function normalizeEmail(raw: string | null | undefined): string {
  return (raw || '').trim().toLowerCase().slice(0, 180);
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length >= 5 && email.length <= 180 && EMAIL_REGEX.test(email);
}

export function normalizeMeetingUrl(raw: string | null | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString().slice(0, 500);
  } catch {
    return '';
  }
}

export function isValidMeetingUrl(raw: string | null | undefined): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return true;
  return normalizeMeetingUrl(trimmed).length > 0;
}

export function getLocalTodayDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildSessionLogId(studentId: string, sessionDate: string): string {
  const cleanStudent = studentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'stu';
  const cleanDate = sessionDate.replace(/[^0-9-]/g, '').slice(0, 10) || getLocalTodayDateIso();
  return `sl_${cleanStudent}_${cleanDate}`;
}

function clampStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function toMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function createSafeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const INVITE_TOKEN_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;

export function isValidInviteTokenFormat(raw: string | null | undefined): boolean {
  return typeof raw === 'string' && INVITE_TOKEN_REGEX.test(raw.trim());
}

export function generateInviteToken(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = 'inv_';
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function buildAcademyInviteUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?invite=${encodeURIComponent(token)}#login`;
}

export function buildAcademyInviteWhatsAppMessage(
  targetName: string,
  role: 'student' | 'teacher',
  inviteUrl: string
): string {
  if (role === 'teacher') {
    return [
      `السلام عليكم ورحمة الله وبركاته أستاذ ${targetName} 🌿`,
      `تم تجهيز حسابك كمعلم في أكاديمية *حَقَّ تِلَاوَتِهِ*.`,
      ``,
      `للدخول وتفعيل حسابك فوراً بضغطة واحدة:`,
      `1️⃣ افتح الرابط التالي (يُفضّل في متصفح Chrome أو Safari):`,
      inviteUrl,
      `2️⃣ اضغط «المتابعة بحساب Google» واختر حسابك، وستُفتح بوابة المعلم مباشرة بإذن الله.`,
    ].join('\n');
  }
  return [
    `السلام عليكم ورحمة الله وبركاته 🌿`,
    `تم تجهيز حساب الطالب *${targetName}* في أكاديمية *حَقَّ تِلَاوَتِهِ*.`,
    ``,
    `للدخول وتفعيل الحساب بضغطة واحدة بدون الحاجة لإرسال بريد إلكتروني:`,
    `1️⃣ افتح الرابط التالي (يُفضّل في متصفح Chrome أو Safari):`,
    inviteUrl,
    `2️⃣ اضغط «المتابعة بحساب Google» واختر حسابك، وسيُربط حساب الطالب وتُفتح البوابة تلقائياً بإذن الله.`,
  ].join('\n');
}

export function buildAcademyInviteWhatsAppUrl(
  targetName: string,
  role: 'student' | 'teacher',
  inviteUrl: string
): string {
  return `https://wa.me/?text=${encodeURIComponent(
    buildAcademyInviteWhatsAppMessage(targetName, role, inviteUrl)
  )}`;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

const VALID_CURRENCIES = new Set<TeacherCurrency>(['EGP', 'SAR', 'USD', 'AED', 'KWD', 'QAR']);

function clampCurrency(raw: unknown): TeacherCurrency {
  if (typeof raw === 'string' && VALID_CURRENCIES.has(raw as TeacherCurrency)) {
    return raw as TeacherCurrency;
  }
  return 'EGP';
}

function clampMoney(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  return Math.max(0, Math.min(100000, Math.round(raw * 100) / 100));
}

function clampFreeAbsences(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  return Math.max(0, Math.min(31, Math.round(raw)));
}

function parseTeacherDoc(data: Record<string, unknown>, id: string): AcademyTeacherRecord {
  return {
    email: normalizeEmail((data.email as string) || id),
    name: clampStr(data.name, 120) || id.split('@')[0],
    specialty: clampStr(data.specialty, 160),
    notes: clampStr(data.notes, 1000),
    status: data.status === 'disabled' ? 'disabled' : 'active',
    uid: typeof data.uid === 'string' && data.uid ? data.uid : undefined,
    photoURL: typeof data.photoURL === 'string' && data.photoURL ? data.photoURL : undefined,
    meetingUrl:
      typeof data.meetingUrl === 'string' && data.meetingUrl
        ? normalizeMeetingUrl(data.meetingUrl) || undefined
        : undefined,
    inviteToken:
      typeof data.inviteToken === 'string' && data.inviteToken ? data.inviteToken : undefined,
    sessionRate: clampMoney(data.sessionRate),
    currency: typeof data.currency === 'string' ? clampCurrency(data.currency) : undefined,
    freeMonthlyAbsences: clampFreeAbsences(data.freeMonthlyAbsences),
    createdBy: clampStr(data.createdBy, 180),
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

function parseInviteDoc(data: Record<string, unknown>, id: string): AcademyInviteRecord {
  return {
    token: clampStr(data.token, 64) || id,
    role: data.role === 'teacher' ? 'teacher' : 'student',
    status:
      data.status === 'claimed' || data.status === 'revoked' ? data.status : 'pending',
    targetName: clampStr(data.targetName, 120) || 'عضو',
    studentId: typeof data.studentId === 'string' && data.studentId ? data.studentId : undefined,
    teacherUid: typeof data.teacherUid === 'string' && data.teacherUid ? data.teacherUid : undefined,
    teacherSpecialty:
      typeof data.teacherSpecialty === 'string' ? data.teacherSpecialty : undefined,
    teacherNotes: typeof data.teacherNotes === 'string' ? data.teacherNotes : undefined,
    claimedByEmail: normalizeEmail(data.claimedByEmail as string),
    claimedByUid: clampStr(data.claimedByUid, 128),
    createdBy: clampStr(data.createdBy, 180),
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

function parseStudentDoc(data: Record<string, unknown>, id: string): AcademyStudentRecord {
  return {
    id,
    name: clampStr(data.name, 120) || 'طالب',
    studentEmail: normalizeEmail(data.studentEmail as string),
    studentUid: typeof data.studentUid === 'string' && data.studentUid ? data.studentUid : undefined,
    teacherEmail: normalizeEmail(data.teacherEmail as string),
    teacherName: clampStr(data.teacherName, 120),
    teacherUid: clampStr(data.teacherUid, 128),
    level: data.level === 'foundation' ? 'foundation' : 'memorization',
    goal: clampStr(data.goal, 500),
    notes: clampStr(data.notes, 2000),
    status: data.status === 'archived' ? 'archived' : 'active',
    inviteToken:
      typeof data.inviteToken === 'string' && data.inviteToken ? data.inviteToken : undefined,
    meetingUrl:
      typeof data.meetingUrl === 'string' && data.meetingUrl
        ? normalizeMeetingUrl(data.meetingUrl) || undefined
        : undefined,
    mushafSurahId:
      typeof data.mushafSurahId === 'number' && data.mushafSurahId >= 1 && data.mushafSurahId <= 114
        ? Math.round(data.mushafSurahId)
        : undefined,
    mushafSurahName: typeof data.mushafSurahName === 'string' ? data.mushafSurahName : undefined,
    mushafAyahNum:
      typeof data.mushafAyahNum === 'number' && data.mushafAyahNum >= 1
        ? Math.round(data.mushafAyahNum)
        : undefined,
    mushafPage:
      typeof data.mushafPage === 'number' && data.mushafPage >= 1 && data.mushafPage <= 604
        ? Math.round(data.mushafPage)
        : undefined,
    tajweed: isPlainObject(data.tajweed)
      ? (data.tajweed as unknown as StudentTajweedCheckpoint)
      : undefined,
    reading: isPlainObject(data.reading)
      ? (data.reading as unknown as StudentReadingCheckpoint)
      : undefined,
    book: isPlainObject(data.book)
      ? (data.book as unknown as StudentBookCheckpoint)
      : undefined,
    whiteboard: isPlainObject(data.whiteboard)
      ? (data.whiteboard as unknown as StudentWhiteboardCheckpoint)
      : undefined,
    enabledPrograms: Array.isArray(data.enabledPrograms)
      ? data.enabledPrograms
          .filter(
            (p): p is StudentAssignableProgramId =>
              p === 'mushaf' ||
              p === 'tajweed' ||
              p === 'reading' ||
              p === 'books' ||
              p === 'whiteboard' ||
              p === 'games' ||
              p === 'lab'
          )
          .slice(0, 8)
      : undefined,
    createdBy: clampStr(data.createdBy, 180),
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

function parseAcademyReportDoc(data: Record<string, unknown>, id: string): AcademyReportRecord {
  const rawMistakes = Array.isArray(data.mistakesMeta) ? data.mistakesMeta : [];
  const mistakesMeta: AcademyReportMistakeMeta[] = rawMistakes
    .filter((item): item is Record<string, unknown> => isPlainObject(item))
    .map((m) => ({
      id: clampStr(m.id, 128) || createSafeId('mis'),
      surahId: Number(m.surahId) || 1,
      surahName: clampStr(m.surahName, 80),
      ayahNum: Number(m.ayahNum) || 1,
      ...(typeof m.endAyahNum === 'number' && m.endAyahNum > (Number(m.ayahNum) || 1)
        ? { endAyahNum: Math.round(m.endAyahNum) }
        : {}),
      ...(m.isFullSurah === true ? { isFullSurah: true } : {}),
      pageNum: Number(m.pageNum) || 1,
      ayahText: clampStr(m.ayahText, 1200),
      category:
        m.category === 'memorization' || m.category === 'tajweed' ? m.category : 'recitation',
      note: clampStr(m.note, 600),
      capturedAt: Number(m.capturedAt) || Date.now(),
    }));

  const rawChecklist = Array.isArray(data.teacherChecklist) ? data.teacherChecklist : [];
  const teacherChecklist: ReportChecklistItem[] = rawChecklist
    .filter((item): item is Record<string, unknown> => isPlainObject(item))
    .slice(0, 12)
    .map((item, idx) => {
      const status: ChecklistItemStatus =
        item.status === 'done' || item.status === 'not_done' ? item.status : 'pending';
      return {
        id: clampStr(item.id, 64) || `task_${idx + 1}`,
        label: clampStr(item.label, 140) || `مهمة ${idx + 1}`,
        status,
        reason: status === 'not_done' ? clampStr(item.reason, 400) : '',
      };
    });

  const rawApproval = data.approvalStatus;
  const approvalStatus: ReportApprovalStatus | undefined =
    rawApproval === 'pending_approval' || rawApproval === 'approved' || rawApproval === 'needs_revision'
      ? rawApproval
      : undefined;
  const track: ChecklistTrack | undefined =
    data.track === 'foundation' || data.track === 'memorization' ? data.track : undefined;

  const parseSurahEntries = (raw: unknown): SurahProgressEntry[] => {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => isPlainObject(item))
      .slice(0, 20)
      .map((entry, idx) => {
        const text = clampStr(entry.text, 240);
        const score =
          typeof entry.score === 'number' && Number.isFinite(entry.score)
            ? Math.max(0, Math.min(10, Math.round(entry.score)))
            : undefined;
        const rating = VALID_RATINGS.has(entry.rating as ReportOverallRating)
          ? (entry.rating as ReportOverallRating)
          : undefined;
        return {
          id: clampStr(entry.id, 80) || `se_${idx + 1}`,
          text,
          ...(typeof score === 'number' ? { score } : {}),
          ...(rating ? { rating } : {}),
        };
      })
      .filter((entry) => entry.text.length > 0);
  };

  const newHifzEntries = parseSurahEntries(data.newHifzEntries);
  const reviewEntries = parseSurahEntries(data.reviewEntries);
  const islamicLesson = clampStr(data.islamicLesson, 600);

  return {
    id,
    studentId: clampStr(data.studentId, 128),
    studentName: clampStr(data.studentName, 120),
    studentEmail: normalizeEmail(data.studentEmail as string),
    studentUid: typeof data.studentUid === 'string' && data.studentUid ? data.studentUid : undefined,
    teacherEmail: normalizeEmail(data.teacherEmail as string),
    teacherName: clampStr(data.teacherName, 120),
    academyTitle: clampStr(data.academyTitle, 160),
    sessionDate: clampStr(data.sessionDate, 20),
    surahSummary: clampStr(data.surahSummary, 400),
    overallRating: VALID_RATINGS.has(data.overallRating as ReportOverallRating)
      ? (data.overallRating as ReportOverallRating)
      : 'excellent',
    newHifzToday: clampStr(data.newHifzToday, 1500),
    reviewToday: clampStr(data.reviewToday, 1500),
    ...(newHifzEntries.length > 0 ? { newHifzEntries } : {}),
    ...(reviewEntries.length > 0 ? { reviewEntries } : {}),
    tajweedLesson: clampStr(data.tajweedLesson, 600),
    ...(islamicLesson ? { islamicLesson } : {}),
    readingLesson: clampStr(data.readingLesson, 600),
    nextHifz: clampStr(data.nextHifz, 1500),
    nextReview: clampStr(data.nextReview, 1500),
    teacherNote: clampStr(data.teacherNote, 3000),
    mistakesMeta,
    ...(teacherChecklist.length > 0 ? { teacherChecklist } : {}),
    ...(approvalStatus ? { approvalStatus } : {}),
    ...(track ? { track } : {}),
    ...(typeof data.approvedByEmail === 'string' && data.approvedByEmail
      ? { approvedByEmail: normalizeEmail(data.approvedByEmail) }
      : {}),
    ...(typeof data.approvedAt === 'number' && Number.isFinite(data.approvedAt)
      ? { approvedAt: data.approvedAt }
      : {}),
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

function parseChecklistTemplateDoc(
  data: Record<string, unknown>,
  id: string
): AcademyChecklistTemplate {
  const track: ChecklistTrack = id === 'foundation' || data.track === 'foundation' ? 'foundation' : 'memorization';
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: ChecklistTemplateItem[] = rawItems
    .filter((item): item is Record<string, unknown> => isPlainObject(item))
    .slice(0, 20)
    .map((item, idx) => ({
      id: clampStr(item.id, 64) || `task_${idx + 1}`,
      label: clampStr(item.label, 140),
      enabled: item.enabled !== false,
    }))
    .filter((item) => item.label.length > 0);
  return {
    track,
    items,
    updatedBy: typeof data.updatedBy === 'string' && data.updatedBy ? normalizeEmail(data.updatedBy) : undefined,
    updatedAt: toMs(data.updatedAt),
  };
}

function parseReportChecklistDoc(
  data: Record<string, unknown>,
  id: string
): AcademyReportChecklistRecord {
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: ReportChecklistItem[] = rawItems
    .filter((item): item is Record<string, unknown> => isPlainObject(item))
    .slice(0, 20)
    .map((item, idx) => {
      const status: ChecklistItemStatus =
        item.status === 'done' || item.status === 'not_done' ? item.status : 'pending';
      return {
        id: clampStr(item.id, 64) || `task_${idx + 1}`,
        label: clampStr(item.label, 140) || `مهمة ${idx + 1}`,
        status,
        reason: status === 'not_done' ? clampStr(item.reason, 400) : '',
      };
    });
  const missedCount =
    typeof data.missedCount === 'number' && Number.isFinite(data.missedCount)
      ? Math.max(0, Math.min(20, Math.round(data.missedCount)))
      : items.filter((i) => i.status === 'not_done').length;

  return {
    id,
    reportId: clampStr(data.reportId, 128) || id,
    studentId: clampStr(data.studentId, 128),
    studentName: clampStr(data.studentName, 120) || 'طالب',
    teacherEmail: normalizeEmail(data.teacherEmail as string),
    teacherName: clampStr(data.teacherName, 120),
    sessionDate: clampStr(data.sessionDate, 20) || getLocalTodayDateIso(),
    track: data.track === 'foundation' ? 'foundation' : 'memorization',
    items,
    hasMissedTasks: Boolean(data.hasMissedTasks) || missedCount > 0,
    missedCount,
    supervisorNote: clampStr(data.supervisorNote, 1000),
    auditChecked: Boolean(data.auditChecked),
    auditNote: clampStr(data.auditNote, 1000),
    auditByEmail:
      typeof data.auditByEmail === 'string' && data.auditByEmail
        ? normalizeEmail(data.auditByEmail)
        : undefined,
    auditAt:
      typeof data.auditAt === 'number' && Number.isFinite(data.auditAt) ? data.auditAt : undefined,
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

/**
 * Resolves the signed-in Google user's authoritative role from Firestore.
 */
export async function resolveUserAcademyIdentity(user: User): Promise<ResolvedAcademyIdentity> {
  const email = normalizeEmail(user.email);
  if (!email) {
    return { role: 'unassigned', teacherProfile: null, studentProfile: null };
  }

  // 1. Check primary bootstrapped admin (instant, zero network calls)
  if (BOOTSTRAP_ADMIN_EMAILS.has(email) && user.emailVerified) {
    return { role: 'admin', teacherProfile: null, studentProfile: null };
  }

  const validEmail = isValidEmailAddress(email);

  // Run all remaining role lookups in parallel (1 network round trip instead of 4 sequential trips)
  const adminPromise = getDoc(doc(db, 'admins', user.uid))
    .then((snap) => snap.exists())
    .catch(() => false);

  const teacherPromise = validEmail
    ? getDoc(doc(db, 'academyTeachers', email))
        .then((snap) => (snap.exists() ? parseTeacherDoc(snap.data(), snap.id) : null))
        .catch(() => null)
    : Promise.resolve(null);

  const studentByUidPromise = getDocs(
    query(collection(db, 'academyStudents'), where('studentUid', '==', user.uid), limit(10))
  )
    .then((snap) =>
      snap.empty ? null : snap.docs.map((d) => parseStudentDoc(d.data(), d.id))
    )
    .catch(() => null);

  const studentByEmailPromise = validEmail
    ? getDocs(
        query(collection(db, 'academyStudents'), where('studentEmail', '==', email), limit(10))
      )
        .then((snap) => ({
          records: snap.empty ? null : snap.docs.map((d) => parseStudentDoc(d.data(), d.id)),
          error: null as unknown,
        }))
        .catch((error) => ({ records: null as AcademyStudentRecord[] | null, error }))
    : Promise.resolve({ records: null as AcademyStudentRecord[] | null, error: null as unknown });

  const [isExplicitAdmin, teacherProfile, uidStudents, emailStudentRes] = await Promise.all([
    adminPromise,
    teacherPromise,
    studentByUidPromise,
    studentByEmailPromise,
  ]);

  // 2. Explicit /admins/{uid}
  if (isExplicitAdmin) {
    return { role: 'admin', teacherProfile: null, studentProfile: null };
  }

  // 3. /academyTeachers/{email}
  if (teacherProfile) {
    if (teacherProfile.status === 'active') {
      const nextPhoto = (user.photoURL || '').slice(0, 500);
      if (teacherProfile.uid !== user.uid || (nextPhoto && teacherProfile.photoURL !== nextPhoto)) {
        void updateDoc(doc(db, 'academyTeachers', email), {
          uid: user.uid,
          photoURL: nextPhoto,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return {
        role: 'teacher',
        teacherProfile: { ...teacherProfile, uid: user.uid, photoURL: nextPhoto || teacherProfile.photoURL },
        studentProfile: null,
      };
    }
    return {
      role: 'unassigned',
      isDisabledTeacher: true,
      teacherProfile,
      studentProfile: null,
    };
  }

  // 4a. /academyStudents where studentUid == user.uid
  if (uidStudents && uidStudents.length > 0) {
    const activeRecord = uidStudents.find((r) => r.status === 'active') || null;
    if (activeRecord) {
      return {
        role: 'student',
        teacherProfile: null,
        studentProfile: activeRecord,
      };
    }
    return {
      role: 'unassigned',
      isArchivedStudent: true,
      teacherProfile: null,
      studentProfile: uidStudents[0] || null,
    };
  }

  // 4b. Legacy fallback: /academyStudents where studentEmail == email
  if (emailStudentRes.records && emailStudentRes.records.length > 0) {
    const activeRecord = emailStudentRes.records.find((r) => r.status === 'active') || null;
    if (activeRecord) {
      return {
        role: 'student',
        teacherProfile: null,
        studentProfile: activeRecord,
      };
    }
    return {
      role: 'unassigned',
      isArchivedStudent: true,
      teacherProfile: null,
      studentProfile: emailStudentRes.records[0] || null,
    };
  }

  if (emailStudentRes.error) {
    handleFirestoreError(emailStudentRes.error, OperationType.LIST, 'academyStudents');
  }

  return { role: 'unassigned', teacherProfile: null, studentProfile: null };
}

export function subscribeAcademyTeachers(
  onData: (teachers: AcademyTeacherRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyTeachers';
  const q = query(collection(db, path), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => parseTeacherDoc(d.data(), d.id))
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export type AcademySubscriptionScope = {
  role: 'admin' | 'teacher' | 'student';
  email: string;
  uid?: string;
  useStudentUid?: boolean;
};

/**
 * Admin-only real-time map of studentId -> private parent email.
 * Teachers & students cannot read this collection in Firestore rules.
 */
export function subscribeAcademyStudentContacts(
  onData: (contacts: Record<string, string>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyStudentContacts';
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, string> = {};
      snap.forEach((d) => {
        const data = d.data();
        const email = normalizeEmail(data.studentEmail as string);
        if (email) map[d.id] = email;
      });
      onData(map);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export function subscribeAcademyStudents(
  scope: AcademySubscriptionScope,
  onData: (students: AcademyStudentRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyStudents';
  const normalized = normalizeEmail(scope.email);
  const q =
    scope.role === 'admin'
      ? query(collection(db, path), limit(250))
      : scope.role === 'teacher'
        ? query(collection(db, path), where('teacherEmail', '==', normalized), limit(150))
        : scope.useStudentUid && scope.uid
          ? query(collection(db, path), where('studentUid', '==', scope.uid), limit(10))
          : query(collection(db, path), where('studentEmail', '==', normalized), limit(10));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => parseStudentDoc(d.data(), d.id))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export function subscribeAcademyReports(
  scope: AcademySubscriptionScope,
  onData: (reports: AcademyReportRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyReports';
  const normalized = normalizeEmail(scope.email);
  const q =
    scope.role === 'admin'
      ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(120))
      : scope.role === 'teacher'
        ? query(collection(db, path), where('teacherEmail', '==', normalized), limit(150))
        : scope.useStudentUid && scope.uid
          ? query(
              collection(db, path),
              where('studentUid', '==', scope.uid),
              where('approvalStatus', '==', 'approved'),
              limit(80)
            )
          : query(
              collection(db, path),
              where('studentEmail', '==', normalized),
              where('approvalStatus', '==', 'approved'),
              limit(80)
            );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => parseAcademyReportDoc(d.data(), d.id))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export interface AcademyReportsPageResult {
  items: AcademyReportRecord[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

/**
 * Admin cursor-based pagination for loading older reports beyond the live feed (600+ archive support).
 * Uses a single-field orderBy('updatedAt', 'desc') so no composite index is required.
 */
export async function fetchOlderAcademyReportsPage(options: {
  beforeUpdatedAtMs?: number;
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
}): Promise<AcademyReportsPageResult> {
  const path = 'academyReports';
  const pageSize = Math.max(10, Math.min(120, Math.round(options.pageSize ?? 60)));
  const cursor = options.lastDoc
    ? options.lastDoc
    : options.beforeUpdatedAtMs && options.beforeUpdatedAtMs > 0
      ? Timestamp.fromMillis(options.beforeUpdatedAtMs)
      : null;

  const q = cursor
    ? query(
        collection(db, path),
        orderBy('updatedAt', 'desc'),
        startAfter(cursor),
        limit(pageSize + 1)
      )
    : query(collection(db, path), orderBy('updatedAt', 'desc'), limit(pageSize + 1));

  try {
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const sliceDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = sliceDocs.map((d) => parseAcademyReportDoc(d.data(), d.id));
    const lastDoc = sliceDocs.length > 0 ? sliceDocs[sliceDocs.length - 1] : null;
    return { items, lastDoc, hasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Admin date-range lookup (single-field range on sessionDate — no composite index required).
 * Lets admins jump straight to any day, week, or month out of hundreds/thousands of archived reports.
 */
export async function fetchAcademyReportsByDateRange(
  fromIso: string,
  toIso: string,
  maxItems = 200
): Promise<AcademyReportRecord[]> {
  const path = 'academyReports';
  const safeFrom = fromIso.trim().slice(0, 10);
  const safeTo = toIso.trim().slice(0, 10);
  if (!safeFrom || !safeTo) return [];
  const q = query(
    collection(db, path),
    where('sessionDate', '>=', safeFrom),
    where('sessionDate', '<=', safeTo),
    orderBy('sessionDate', 'desc'),
    limit(Math.max(10, Math.min(300, maxItems)))
  );
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => parseAcademyReportDoc(d.data(), d.id))
      .sort(
        (a, b) =>
          (b.sessionDate || '').localeCompare(a.sessionDate || '') ||
          (b.updatedAt || 0) - (a.updatedAt || 0)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * On-demand checklist hydration for archived reports beyond the live checklist window.
 */
export async function fetchAcademyReportChecklistsByIds(
  reportIds: string[]
): Promise<Record<string, AcademyReportChecklistRecord>> {
  const uniqueIds = Array.from(new Set(reportIds.filter(Boolean))).slice(0, 120);
  const result: Record<string, AcademyReportChecklistRecord> = {};
  const chunkSize = 15;
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const settled = await Promise.allSettled(
      chunk.map(async (id) => {
        const snap = await getDoc(doc(db, 'academyReportChecklists', id));
        if (!snap.exists()) return null;
        return parseReportChecklistDoc(snap.data(), snap.id);
      })
    );
    for (const entry of settled) {
      if (entry.status === 'fulfilled' && entry.value) {
        result[entry.value.reportId] = entry.value;
      }
    }
  }
  return result;
}

export function subscribeAcademyChecklistTemplates(
  onData: (templates: Record<ChecklistTrack, AcademyChecklistTemplate>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyChecklistTemplates';
  const q = query(collection(db, path), limit(10));
  return onSnapshot(
    q,
    (snap) => {
      const next = getDefaultChecklistTemplates();
      snap.forEach((d) => {
        const parsed = parseChecklistTemplateDoc(d.data(), d.id);
        next[parsed.track] = parsed;
      });
      onData(next);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export async function saveAcademyChecklistTemplate(
  track: ChecklistTrack,
  items: ChecklistTemplateItem[],
  actorEmail: string
): Promise<void> {
  const path = `academyChecklistTemplates/${track}`;
  const cleanItems = sanitizeTemplateItems(items);
  try {
    await setDoc(doc(db, 'academyChecklistTemplates', track), {
      track,
      items: cleanItems,
      updatedBy: normalizeEmail(actorEmail) || PRIMARY_ADMIN_EMAIL,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAcademyReportChecklists(
  scope: { role: 'admin' | 'teacher'; email: string },
  onData: (checklists: Record<string, AcademyReportChecklistRecord>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyReportChecklists';
  const normalized = normalizeEmail(scope.email);
  const q =
    scope.role === 'admin'
      ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(200))
      : query(collection(db, path), where('teacherEmail', '==', normalized), limit(150));

  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, AcademyReportChecklistRecord> = {};
      snap.forEach((d) => {
        map[d.id] = parseReportChecklistDoc(d.data(), d.id);
      });
      onData(map);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export async function saveAcademyReportChecklist(input: {
  reportId: string;
  student: AcademyStudentRecord;
  teacherEmail: string;
  teacherName: string;
  sessionDate: string;
  track: ChecklistTrack;
  items: ReportChecklistItem[];
}): Promise<void> {
  const safeId =
    (input.reportId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || createSafeId('rep');
  const path = `academyReportChecklists/${safeId}`;
  const ref = doc(db, 'academyReportChecklists', safeId);
  const cleanItems = sanitizeTeacherChecklist(input.items);
  const missedCount = cleanItems.filter((i) => i.status === 'not_done').length;
  const rawDate = clampStr(input.sessionDate, 20);
  const safeDate = rawDate.length >= 8 ? rawDate : getLocalTodayDateIso();

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        reportId: safeId,
        studentId: input.student.id,
        studentName: clampStr(input.student.name, 120) || 'طالب',
        teacherEmail: normalizeEmail(input.teacherEmail),
        teacherName: clampStr(input.teacherName || input.student.teacherName, 120),
        sessionDate: safeDate,
        track: input.track === 'foundation' ? 'foundation' : 'memorization',
        items: cleanItems,
        hasMissedTasks: missedCount > 0,
        missedCount,
        supervisorNote: '',
        auditChecked: false,
        auditNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        studentName: clampStr(input.student.name, 120) || 'طالب',
        teacherName: clampStr(input.teacherName || input.student.teacherName, 120),
        sessionDate: safeDate,
        track: input.track === 'foundation' ? 'foundation' : 'memorization',
        items: cleanItems,
        hasMissedTasks: missedCount > 0,
        missedCount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateReportApprovalStatus(
  reportId: string,
  status: ReportApprovalStatus,
  actorEmail: string,
  supervisorNote?: string
): Promise<void> {
  const reportRef = doc(db, 'academyReports', reportId);
  const reportPatch: Record<string, unknown> = {
    approvalStatus: status,
    updatedAt: serverTimestamp(),
  };
  if (status === 'approved') {
    reportPatch.approvedByEmail = normalizeEmail(actorEmail) || PRIMARY_ADMIN_EMAIL;
    reportPatch.approvedAt = Date.now();
  }
  try {
    await updateDoc(reportRef, reportPatch);
    if (supervisorNote !== undefined) {
      const checklistRef = doc(db, 'academyReportChecklists', reportId);
      const checklistSnap = await getDoc(checklistRef);
      if (checklistSnap.exists()) {
        await updateDoc(checklistRef, {
          supervisorNote: clampStr(supervisorNote, 1000),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `academyReports/${reportId}`);
  }
}

export async function updateReportChecklistAudit(
  reportId: string,
  patch: { auditChecked: boolean; auditNote: string },
  actorEmail: string
): Promise<void> {
  const path = `academyReportChecklists/${reportId}`;
  try {
    await updateDoc(doc(db, 'academyReportChecklists', reportId), {
      auditChecked: Boolean(patch.auditChecked),
      auditNote: clampStr(patch.auditNote, 1000),
      auditByEmail: normalizeEmail(actorEmail) || PRIMARY_ADMIN_EMAIL,
      auditAt: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function backfillLegacyReportApproval(reportId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'academyReports', reportId), {
      approvalStatus: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[academyStore] Backfill legacy approvalStatus skipped:', err);
  }
}

export async function createAcademyTeacher(
  input: {
    email: string;
    name: string;
    specialty?: string;
    notes?: string;
    meetingUrl?: string;
    sessionRate?: number;
    currency?: TeacherCurrency;
    freeMonthlyAbsences?: number;
  },
  actorEmail: string
): Promise<void> {
  const email = normalizeEmail(input.email);
  if (!isValidEmailAddress(email)) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح لحساب Google.');
  }
  const name = clampStr(input.name, 120);
  if (!name) {
    throw new Error('يرجى إدخال اسم المعلم.');
  }
  const cleanMeetingUrl = input.meetingUrl ? normalizeMeetingUrl(input.meetingUrl) : '';
  if (input.meetingUrl?.trim() && !cleanMeetingUrl) {
    throw new Error('يرجى إدخال رابط حصة صحيح يبدأ بـ https:// (مثل رابط Zoom أو Google Meet).');
  }

  const safeRate = clampMoney(input.sessionRate);
  const safeCurrency = input.currency ? clampCurrency(input.currency) : undefined;
  const safeFreeAbs = clampFreeAbsences(input.freeMonthlyAbsences);

  const path = `academyTeachers/${email}`;
  const ref = doc(db, 'academyTeachers', email);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name,
        specialty: clampStr(input.specialty || '', 160),
        notes: clampStr(input.notes || '', 1000),
        ...(input.meetingUrl !== undefined ? { meetingUrl: cleanMeetingUrl } : {}),
        ...(safeRate !== undefined ? { sessionRate: safeRate } : {}),
        ...(safeCurrency !== undefined ? { currency: safeCurrency } : {}),
        ...(safeFreeAbs !== undefined ? { freeMonthlyAbsences: safeFreeAbs } : {}),
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email,
        name,
        specialty: clampStr(input.specialty || '', 160),
        notes: clampStr(input.notes || '', 1000),
        ...(cleanMeetingUrl ? { meetingUrl: cleanMeetingUrl } : {}),
        ...(safeRate !== undefined ? { sessionRate: safeRate } : {}),
        ...(safeCurrency !== undefined ? { currency: safeCurrency } : {}),
        ...(safeFreeAbs !== undefined ? { freeMonthlyAbsences: safeFreeAbs } : {}),
        status: 'active',
        createdBy: normalizeEmail(actorEmail) || PRIMARY_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAcademyTeacher(
  teacherEmail: string,
  patch: Partial<
    Pick<
      AcademyTeacherRecord,
      'name' | 'specialty' | 'notes' | 'status' | 'meetingUrl' | 'sessionRate' | 'currency' | 'freeMonthlyAbsences'
    >
  >
): Promise<void> {
  const email = normalizeEmail(teacherEmail);
  const path = `academyTeachers/${email}`;
  const ref = doc(db, 'academyTeachers', email);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 120);
  if (patch.specialty !== undefined) payload.specialty = clampStr(patch.specialty, 160);
  if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 1000);
  if (patch.status !== undefined) payload.status = patch.status === 'disabled' ? 'disabled' : 'active';
  if (patch.sessionRate !== undefined) {
    const safeRate = clampMoney(patch.sessionRate);
    if (safeRate !== undefined) payload.sessionRate = safeRate;
  }
  if (patch.currency !== undefined) {
    payload.currency = clampCurrency(patch.currency);
  }
  if (patch.freeMonthlyAbsences !== undefined) {
    const safeFreeAbs = clampFreeAbsences(patch.freeMonthlyAbsences);
    if (safeFreeAbs !== undefined) payload.freeMonthlyAbsences = safeFreeAbs;
  }
  if (patch.meetingUrl !== undefined) {
    const cleanUrl = normalizeMeetingUrl(patch.meetingUrl);
    if (patch.meetingUrl.trim() && !cleanUrl) {
      throw new Error('يرجى إدخال رابط حصة صحيح يبدأ بـ https:// (مثل رابط Zoom أو Google Meet).');
    }
    payload.meetingUrl = cleanUrl;
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function propagateTeacherMeetingUrlToStudents(
  teacherEmail: string,
  meetingUrl: string
): Promise<number> {
  const email = normalizeEmail(teacherEmail);
  if (!email) return 0;
  const cleanUrl = meetingUrl.trim() ? normalizeMeetingUrl(meetingUrl) : '';
  if (meetingUrl.trim() && !cleanUrl) {
    throw new Error('يرجى إدخال رابط حصة صحيح يبدأ بـ https:// (مثل رابط Zoom أو Google Meet).');
  }
  const q = query(collection(db, 'academyStudents'), where('teacherEmail', '==', email));
  const snap = await getDocs(q);
  let updatedCount = 0;
  await Promise.all(
    snap.docs.map(async (studentDoc) => {
      try {
        await updateDoc(studentDoc.ref, {
          meetingUrl: cleanUrl,
          updatedAt: serverTimestamp(),
        });
        updatedCount += 1;
      } catch {
        // Continue syncing remaining students even if one doc fails
      }
    })
  );
  return updatedCount;
}

export async function deleteAcademyTeacher(teacherEmail: string): Promise<void> {
  const email = normalizeEmail(teacherEmail);
  const path = `academyTeachers/${email}`;
  try {
    await deleteDoc(doc(db, 'academyTeachers', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAcademyStudent(
  input: {
    id?: string;
    name: string;
    studentEmail?: string;
    teacherEmail?: string;
    teacherName?: string;
    teacherUid?: string;
    level?: StudentLevel;
    goal?: string;
    notes?: string;
  },
  actor: { email: string; uid: string; role: AcademyRole }
): Promise<string> {
  const result = await createAcademyStudentWithInvite(input, actor);
  return result.studentId;
}

export async function createAcademyStudentWithInvite(
  input: {
    id?: string;
    name: string;
    studentEmail?: string;
    teacherEmail?: string;
    teacherName?: string;
    teacherUid?: string;
    level?: StudentLevel;
    goal?: string;
    notes?: string;
  },
  actor: { email: string; uid: string; role: AcademyRole }
): Promise<{ studentId: string; inviteToken: string | null; inviteUrl: string | null }> {
  const studentEmail = normalizeEmail(input.studentEmail);
  if (studentEmail && !isValidEmailAddress(studentEmail)) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح أو تركه فارغاً لإنشاء رابط دعوة مباشر.');
  }
  const name = clampStr(input.name, 120);
  if (!name) {
    throw new Error('يرجى إدخال اسم الطالب.');
  }

  const id = input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id) ? input.id : createSafeId('stu');
  const resolvedTeacherEmail =
    actor.role === 'teacher'
      ? normalizeEmail(actor.email)
      : normalizeEmail(input.teacherEmail || '');
  const resolvedTeacherUid =
    actor.role === 'teacher' ? actor.uid : clampStr(input.teacherUid || '', 128);
  const resolvedTeacherName = clampStr(input.teacherName || '', 120);
  const createdBy = normalizeEmail(actor.email) || actor.uid || PRIMARY_ADMIN_EMAIL;

  const studentPath = `academyStudents/${id}`;
  const studentRef = doc(db, 'academyStudents', id);

  if (studentEmail) {
    try {
      const batch = writeBatch(db);
      // Store private parent email strictly in admin-only collection
      batch.set(doc(db, 'academyStudentContacts', id), {
        id,
        studentId: id,
        studentEmail,
        updatedAt: serverTimestamp(),
      });
      batch.set(studentRef, {
        id,
        name,
        // Keep legacy field for email-based pre-activation until parent signs in & links studentUid
        studentEmail,
        teacherEmail: resolvedTeacherEmail,
        teacherName: resolvedTeacherName,
        teacherUid: resolvedTeacherUid,
        level: input.level === 'foundation' ? 'foundation' : 'memorization',
        goal: clampStr(input.goal || '', 500),
        notes: clampStr(input.notes || '', 2000),
        status: 'active',
        createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { studentId: id, inviteToken: null, inviteUrl: null };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, studentPath);
    }
  }

  // No email provided -> atomically create student record + single-use invite token
  const token = generateInviteToken();
  const inviteRef = doc(db, 'academyInvites', token);
  const batch = writeBatch(db);
  batch.set(studentRef, {
    id,
    name,
    studentEmail: '',
    teacherEmail: resolvedTeacherEmail,
    teacherName: resolvedTeacherName,
    teacherUid: resolvedTeacherUid,
    level: input.level === 'foundation' ? 'foundation' : 'memorization',
    goal: clampStr(input.goal || '', 500),
    notes: clampStr(input.notes || '', 2000),
    status: 'active',
    inviteToken: token,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(inviteRef, {
    token,
    role: 'student',
    status: 'pending',
    targetName: name,
    studentId: id,
    ...(resolvedTeacherUid ? { teacherUid: resolvedTeacherUid } : {}),
    claimedByEmail: '',
    claimedByUid: '',
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      studentId: id,
      inviteToken: token,
      inviteUrl: buildAcademyInviteUrl(token),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, studentPath);
  }
}

export async function createOrRefreshStudentInvite(
  student: AcademyStudentRecord,
  actor: { email: string; uid: string }
): Promise<{ token: string; url: string }> {
  const token = generateInviteToken();
  const createdBy = normalizeEmail(actor.email) || actor.uid || PRIMARY_ADMIN_EMAIL;
  const studentRef = doc(db, 'academyStudents', student.id);
  const inviteRef = doc(db, 'academyInvites', token);
  const batch = writeBatch(db);

  batch.update(studentRef, {
    inviteToken: token,
    updatedAt: serverTimestamp(),
  });
  batch.set(inviteRef, {
    token,
    role: 'student',
    status: 'pending',
    targetName: clampStr(student.name, 120) || 'طالب',
    studentId: student.id,
    ...(student.teacherUid ? { teacherUid: student.teacherUid } : {}),
    claimedByEmail: '',
    claimedByUid: '',
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    // Best-effort revoke previous invite if one existed
    if (student.inviteToken && isValidInviteTokenFormat(student.inviteToken)) {
      void updateDoc(doc(db, 'academyInvites', student.inviteToken), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return { token, url: buildAcademyInviteUrl(token) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `academyInvites/${token}`);
  }
}

export async function createAcademyTeacherInvite(
  input: {
    name: string;
    specialty?: string;
    notes?: string;
  },
  actorEmail: string
): Promise<{ token: string; url: string }> {
  const name = clampStr(input.name, 120);
  if (!name) {
    throw new Error('يرجى إدخال اسم المعلم.');
  }
  const token = generateInviteToken();
  const path = `academyInvites/${token}`;
  try {
    await setDoc(doc(db, 'academyInvites', token), {
      token,
      role: 'teacher',
      status: 'pending',
      targetName: name,
      teacherSpecialty: clampStr(input.specialty || '', 160),
      teacherNotes: clampStr(input.notes || '', 1000),
      claimedByEmail: '',
      claimedByUid: '',
      createdBy: normalizeEmail(actorEmail) || PRIMARY_ADMIN_EMAIL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { token, url: buildAcademyInviteUrl(token) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAcademyInvites(
  scope: { role: 'admin' | 'teacher'; uid: string },
  onData: (invites: AcademyInviteRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academyInvites';
  const q =
    scope.role === 'admin'
      ? query(collection(db, path), limit(200))
      : query(
          collection(db, path),
          where('role', '==', 'student'),
          where('teacherUid', '==', scope.uid),
          limit(100)
        );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => parseInviteDoc(d.data(), d.id))
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export async function revokeAcademyInvite(token: string): Promise<void> {
  const path = `academyInvites/${token}`;
  try {
    await updateDoc(doc(db, 'academyInvites', token), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAcademyInvite(token: string): Promise<void> {
  const path = `academyInvites/${token}`;
  try {
    await deleteDoc(doc(db, 'academyInvites', token));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function claimAcademyInvite(
  user: User,
  rawToken: string
): Promise<ClaimInviteResult> {
  const token = rawToken.trim();
  if (!isValidInviteTokenFormat(token)) {
    return {
      status: 'invalid',
      message: 'رابط الدعوة غير صالح. تأكد من نسخ الرابط بالكامل أو اطلب رابطاً جديداً من الإدارة.',
    };
  }

  const email = normalizeEmail(user.email);
  if (!email || !user.emailVerified || !isValidEmailAddress(email)) {
    return {
      status: 'error',
      message: 'يرجى تسجيل الدخول بحساب Google موثّق لتفعيل الدعوة.',
    };
  }

  // Protect Admin accounts from accidentally claiming a student/teacher test invite
  if (BOOTSTRAP_ADMIN_EMAILS.has(email)) {
    return {
      status: 'already_has_role',
      message:
        'أنت مسجّل الدخول كمدير الأكاديمية بالفعل. لتجربة رابط الدعوة افتحه من متصفح آخر أو بحساب ولي الأمر.',
    };
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      return {
        status: 'already_has_role',
        message:
          'أنت مسجّل الدخول كمدير الأكاديمية بالفعل. لتجربة رابط الدعوة افتحه من متصفح آخر أو بحساب ولي الأمر.',
      };
    }
  } catch {
    // Non-admin; continue
  }

  const inviteRef = doc(db, 'academyInvites', token);
  let inviteSnap;
  try {
    inviteSnap = await getDoc(inviteRef);
  } catch {
    return {
      status: 'invalid',
      message:
        'رابط الدعوة هذا غير صالح أو تم استخدامه مسبقاً. تواصل مع إدارة الأكاديمية للحصول على رابط جديد.',
    };
  }

  if (!inviteSnap.exists()) {
    return {
      status: 'invalid',
      message:
        'رابط الدعوة هذا غير صالح أو تم استخدامه مسبقاً. تواصل مع إدارة الأكاديمية للحصول على رابط جديد.',
    };
  }

  const invite = parseInviteDoc(inviteSnap.data(), inviteSnap.id);

  if (invite.status === 'claimed' && invite.claimedByUid === user.uid) {
    return {
      status: 'already_claimed_by_me',
      role: invite.role,
      targetName: invite.targetName,
    };
  }

  if (invite.status !== 'pending') {
    return {
      status: 'invalid',
      message: 'تم استخدام رابط الدعوة هذا مسبقاً أو تم إلغاؤه. اطلب رابطاً جديداً من الإدارة.',
    };
  }

  if (invite.role === 'student') {
    if (!invite.studentId) {
      return {
        status: 'invalid',
        message: 'بيانات الدعوة غير مكتملة. يرجى التواصل مع إدارة الأكاديمية.',
      };
    }

    const studentRef = doc(db, 'academyStudents', invite.studentId);
    const batch = writeBatch(db);
    // Store only opaque Auth UID on teacher-readable student doc (parent email lives in academyInvites / academyStudentContacts, both admin-only)
    batch.update(studentRef, {
      studentUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.update(inviteRef, {
      status: 'claimed',
      claimedByEmail: email,
      claimedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      return {
        status: 'claimed',
        role: 'student',
        targetName: invite.targetName,
      };
    } catch (error) {
      console.warn('[academyStore] Student invite claim failed:', error);
      return {
        status: 'error',
        message:
          'تعذّر تفعيل رابط الدعوة (قد يكون الحساب مرتبطاً مسبقاً أو تم إلغاء الرابط). تواصل مع الإدارة.',
      };
    }
  }

  // Teacher invite claim
  const teacherRef = doc(db, 'academyTeachers', email);
  try {
    const existingTeacher = await getDoc(teacherRef);
    if (existingTeacher.exists()) {
      return {
        status: 'already_has_role',
        role: 'teacher',
        message: 'حسابك مفعّل كمعلم بالفعل في الأكاديمية.',
      };
    }
  } catch {
    // Continue to batch create
  }

  const batch = writeBatch(db);
  batch.set(teacherRef, {
    email,
    name: invite.targetName,
    specialty: invite.teacherSpecialty || '',
    notes: invite.teacherNotes || '',
    status: 'active',
    uid: user.uid,
    photoURL: (user.photoURL || '').slice(0, 500),
    inviteToken: token,
    createdBy: invite.createdBy || PRIMARY_ADMIN_EMAIL,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(inviteRef, {
    status: 'claimed',
    claimedByEmail: email,
    claimedByUid: user.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      status: 'claimed',
      role: 'teacher',
      targetName: invite.targetName,
    };
  } catch (error) {
    console.warn('[academyStore] Teacher invite claim failed:', error);
    return {
      status: 'error',
      message: 'تعذّر تفعيل دعوة المعلم. يرجى التأكد من صلاحية الرابط أو التواصل مع الإدارة.',
    };
  }
}

export async function updateAcademyStudent(
  studentId: string,
  patch: Partial<
    Pick<
      AcademyStudentRecord,
      | 'name'
      | 'studentEmail'
      | 'teacherEmail'
      | 'teacherName'
      | 'teacherUid'
      | 'level'
      | 'goal'
      | 'notes'
      | 'status'
      | 'meetingUrl'
      | 'mushafSurahId'
      | 'mushafSurahName'
      | 'mushafAyahNum'
      | 'mushafPage'
      | 'tajweed'
      | 'reading'
      | 'book'
      | 'whiteboard'
      | 'enabledPrograms'
    >
  >,
  allowTeacherReassign = false
): Promise<void> {
  const path = `academyStudents/${studentId}`;
  const ref = doc(db, 'academyStudents', studentId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.name !== undefined) payload.name = clampStr(patch.name, 120);
  let privateEmailUpdate: string | undefined;
  if (patch.studentEmail !== undefined) {
    const email = normalizeEmail(patch.studentEmail);
    if (email && !isValidEmailAddress(email)) {
      throw new Error('البريد الإلكتروني للطالب غير صالح.');
    }
    privateEmailUpdate = email;
    // Keep student doc email in sync only when admin explicitly manages legacy email field;
    // private copy is always written to admin-only academyStudentContacts.
    payload.studentEmail = email;
  }
  if (allowTeacherReassign && patch.teacherEmail !== undefined) {
    payload.teacherEmail = normalizeEmail(patch.teacherEmail);
  }
  if (patch.teacherName !== undefined) payload.teacherName = clampStr(patch.teacherName, 120);
  if (patch.teacherUid !== undefined) payload.teacherUid = clampStr(patch.teacherUid, 128);
  if (patch.level !== undefined) {
    payload.level = patch.level === 'foundation' ? 'foundation' : 'memorization';
  }
  if (patch.goal !== undefined) payload.goal = clampStr(patch.goal, 500);
  if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 2000);
  if (patch.status !== undefined) {
    payload.status = patch.status === 'archived' ? 'archived' : 'active';
  }
  if (patch.meetingUrl !== undefined) {
    const cleanUrl = normalizeMeetingUrl(patch.meetingUrl);
    if (patch.meetingUrl.trim() && !cleanUrl) {
      throw new Error('يرجى إدخال رابط حصة صحيح يبدأ بـ https:// (مثل رابط Zoom أو Google Meet).');
    }
    payload.meetingUrl = cleanUrl;
  }
  if (patch.mushafSurahId !== undefined) payload.mushafSurahId = Math.round(patch.mushafSurahId);
  if (patch.mushafSurahName !== undefined) {
    payload.mushafSurahName = clampStr(patch.mushafSurahName, 80);
  }
  if (patch.mushafAyahNum !== undefined) payload.mushafAyahNum = Math.round(patch.mushafAyahNum);
  if (patch.mushafPage !== undefined) payload.mushafPage = Math.round(patch.mushafPage);
  if (patch.tajweed !== undefined) payload.tajweed = stripUndefinedDeep(patch.tajweed);
  if (patch.reading !== undefined) payload.reading = stripUndefinedDeep(patch.reading);
  if (patch.book !== undefined) payload.book = stripUndefinedDeep(patch.book);
  if (patch.whiteboard !== undefined) payload.whiteboard = stripUndefinedDeep(patch.whiteboard);
  if (patch.enabledPrograms !== undefined) {
    const validSet = new Set<string>([
      'mushaf',
      'tajweed',
      'reading',
      'books',
      'whiteboard',
      'games',
      'lab',
    ]);
    payload.enabledPrograms = Array.from(
      new Set(patch.enabledPrograms.filter((p) => validSet.has(p)))
    ).slice(0, 8);
  }

  try {
    if (privateEmailUpdate !== undefined) {
      const batch = writeBatch(db);
      batch.update(ref, payload);
      batch.set(doc(db, 'academyStudentContacts', studentId), {
        id: studentId,
        studentId,
        studentEmail: privateEmailUpdate,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Admin-only backfill of opaque studentUid onto existing academyReports,
 * academySchedules & academySessionLogs belonging to the same studentId.
 */
export async function syncStudentUidToRelatedRecords(
  studentId: string,
  studentUid: string
): Promise<void> {
  const cleanUid = clampStr(studentUid, 128);
  if (!studentId || !cleanUid) return;

  try {
    const [reportsSnap, schedulesSnap, logsSnap] = await Promise.all([
      getDocs(query(collection(db, 'academyReports'), where('studentId', '==', studentId), limit(100))),
      getDocs(query(collection(db, 'academySchedules'), where('studentId', '==', studentId), limit(100))),
      getDocs(query(collection(db, 'academySessionLogs'), where('studentId', '==', studentId), limit(100))),
    ]);

    const batch = writeBatch(db);
    let updates = 0;

    reportsSnap.forEach((docSnap) => {
      if ((docSnap.data().studentUid as string) !== cleanUid) {
        batch.update(docSnap.ref, { studentUid: cleanUid, updatedAt: serverTimestamp() });
        updates += 1;
      }
    });

    schedulesSnap.forEach((docSnap) => {
      if ((docSnap.data().studentUid as string) !== cleanUid) {
        batch.update(docSnap.ref, { studentUid: cleanUid, updatedAt: serverTimestamp() });
        updates += 1;
      }
    });

    logsSnap.forEach((docSnap) => {
      if ((docSnap.data().studentUid as string) !== cleanUid) {
        batch.update(docSnap.ref, { studentUid: cleanUid, updatedAt: serverTimestamp() });
        updates += 1;
      }
    });

    if (updates > 0) {
      await batch.commit();
    }
  } catch (err) {
    console.warn('[academyStore] Backfill studentUid skipped:', err);
  }
}

export async function deleteAcademyStudent(studentId: string): Promise<void> {
  const path = `academyStudents/${studentId}`;
  try {
    await deleteDoc(doc(db, 'academyStudents', studentId));
    // Best-effort cleanup of admin-only contact record
    await deleteDoc(doc(db, 'academyStudentContacts', studentId)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishAcademyReportForStudent(
  report: SessionReportData,
  student: AcademyStudentRecord,
  teacherEmail: string,
  options?: { role?: AcademyRole; track?: ChecklistTrack }
): Promise<string> {
  const safeId = (report.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || createSafeId('rep');
  const path = `academyReports/${safeId}`;
  const ref = doc(db, 'academyReports', safeId);

  const mistakesMeta = (report.mistakes || []).slice(0, 30).map((m) => ({
    id: (m.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || createSafeId('mis'),
    surahId: Number(m.surahId) || 1,
    surahName: clampStr(m.surahName, 80),
    ayahNum: Number(m.ayahNum) || 1,
    ...(typeof m.endAyahNum === 'number' && m.endAyahNum > (Number(m.ayahNum) || 1)
      ? { endAyahNum: Math.round(m.endAyahNum) }
      : {}),
    ...(m.isFullSurah ? { isFullSurah: true } : {}),
    pageNum: Number(m.pageNum) || 1,
    ayahText: clampStr(m.ayahText, 1200),
    category: m.category === 'memorization' || m.category === 'tajweed' ? m.category : 'recitation',
    note: clampStr(m.note, 600),
    capturedAt: Number(m.capturedAt) || Date.now(),
  }));

  const rawDate = clampStr(report.sessionDate, 20);
  const safeDate = rawDate.length >= 8 ? rawDate : new Date().toISOString().slice(0, 10);
  const track: ChecklistTrack =
    options?.track ?? (student.level === 'foundation' ? 'foundation' : 'memorization');
  const approvalStatus: ReportApprovalStatus =
    options?.role === 'admin' ? 'approved' : 'pending_approval';

  const sanitizeSurahEntriesForDb = (entries: SurahProgressEntry[]): SurahProgressEntry[] =>
    entries
      .filter((e) => e.text.trim().length > 0)
      .slice(0, 20)
      .map((e, idx) => ({
        id: (e.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || `se_${idx + 1}`,
        text: clampStr(e.text, 240),
        ...(typeof e.score === 'number' && Number.isFinite(e.score)
          ? { score: Math.max(0, Math.min(10, Math.round(e.score))) }
          : {}),
        ...(e.rating && VALID_RATINGS.has(e.rating) ? { rating: e.rating } : {}),
      }));

  const newHifzEntries = sanitizeSurahEntriesForDb(getSurahEntries(report, 'newHifzToday'));
  const reviewEntries = sanitizeSurahEntriesForDb(getSurahEntries(report, 'reviewToday'));

  const sharedFields: Record<string, unknown> = {
    studentName: clampStr(student.name, 120),
    teacherName: clampStr(report.teacherName || student.teacherName, 120),
    academyTitle: clampStr(report.academyTitle, 160),
    sessionDate: safeDate,
    surahSummary: clampStr(report.surahSummary, 400),
    overallRating: VALID_RATINGS.has(report.overallRating) ? report.overallRating : 'excellent',
    newHifzToday: clampStr(report.newHifzToday, 1500),
    reviewToday: clampStr(report.reviewToday, 1500),
    newHifzEntries,
    reviewEntries,
    tajweedLesson: clampStr(report.tajweedLesson, 600),
    islamicLesson: clampStr(report.islamicLesson, 600),
    readingLesson: clampStr(report.readingLesson, 600),
    nextHifz: clampStr(report.nextHifz, 1500),
    nextReview: clampStr(report.nextReview, 1500),
    teacherNote: clampStr(report.teacherNote, 3000),
    mistakesMeta,
    track,
    approvalStatus,
    updatedAt: serverTimestamp(),
  };

  if (options?.role === 'admin') {
    sharedFields.teacherEmail = normalizeEmail(teacherEmail);
    sharedFields.approvedByEmail = normalizeEmail(teacherEmail) || PRIMARY_ADMIN_EMAIL;
    sharedFields.approvedAt = Date.now();
  }

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        studentId: student.id,
        // Never copy parent email onto new reports when opaque studentUid is linked
        studentEmail: student.studentUid ? '' : normalizeEmail(student.studentEmail),
        ...(student.studentUid ? { studentUid: student.studentUid } : {}),
        teacherEmail: normalizeEmail(teacherEmail),
        ...sharedFields,
        createdAt: serverTimestamp(),
      });
    } else {
      // Preserve existing studentEmail/studentUid/teacherEmail on teacher update (enforced by firestore.rules)
      await updateDoc(ref, sharedFields);
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAcademyReport(reportId: string): Promise<void> {
  const safeId = (reportId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!safeId) return;
  const path = `academyReports/${safeId}`;
  try {
    await deleteDoc(doc(db, 'academyReports', safeId));
    await Promise.all([
      deleteDoc(doc(db, 'academyReportAssets', safeId)).catch(() => {}),
      deleteDoc(doc(db, 'academyReportChecklists', safeId)).catch(() => {}),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function compressDataUrlJpeg(
  srcDataUrl: string,
  maxWidth: number,
  quality: number
): Promise<{ dataUrl: string; aspectRatio: number }> {
  if (!srcDataUrl || !srcDataUrl.startsWith('data:image/') || typeof document === 'undefined') {
    return { dataUrl: '', aspectRatio: 16 / 9 };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = Math.max(1, img.naturalWidth || img.width);
        const srcH = Math.max(1, img.naturalHeight || img.height);
        const scale = srcW > maxWidth ? maxWidth / srcW : 1;
        const outW = Math.max(1, Math.round(srcW * scale));
        const outH = Math.max(1, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: '', aspectRatio: srcW / srcH });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, outW, outH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, outW, outH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.width = 0;
        canvas.height = 0;
        resolve({ dataUrl, aspectRatio: outW / outH });
      } catch {
        resolve({ dataUrl: '', aspectRatio: 16 / 9 });
      }
    };
    img.onerror = () => resolve({ dataUrl: '', aspectRatio: 16 / 9 });
    img.src = srcDataUrl;
  });
}

function estimateJsonByteLength(obj: unknown): number {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return JSON.stringify(obj).length * 2;
  }
}

export async function saveAcademyReportAssets(input: {
  reportId: string;
  student: AcademyStudentRecord;
  teacherEmail: string;
  mistakes: SessionReportData['mistakes'];
  attachments: SessionReportData['whiteboardAttachments'];
}): Promise<boolean> {
  const safeId =
    (input.reportId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || createSafeId('rep');
  const rawMistakes = (input.mistakes || []).filter((m) => Boolean(m.imageDataUrl)).slice(0, 12);
  const rawAttachments = (input.attachments || [])
    .filter((a) => Boolean(a.imageDataUrl))
    .slice(0, 4);

  if (rawMistakes.length === 0 && rawAttachments.length === 0) {
    try {
      const ref = doc(db, 'academyReportAssets', safeId);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          mistakes: [],
          attachments: [],
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking cleanup when a report had no prior assets
    }
    return false;
  }

  const compressionTiers: ReadonlyArray<{ maxWidth: number; quality: number }> = [
    { maxWidth: 960, quality: 0.74 },
    { maxWidth: 780, quality: 0.6 },
    { maxWidth: 620, quality: 0.48 },
    { maxWidth: 480, quality: 0.4 },
  ];

  let bestMistakes: AcademyReportMistakeAsset[] = [];
  let bestAttachments: AcademyReportAttachmentAsset[] = [];

  for (const tier of compressionTiers) {
    const compMistakes = await Promise.all(
      rawMistakes.map(async (m) => {
        const res = await compressDataUrlJpeg(m.imageDataUrl, tier.maxWidth, tier.quality);
        return {
          id: (m.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || createSafeId('mis'),
          surahId: Number(m.surahId) || 1,
          surahName: clampStr(m.surahName, 80),
          ayahNum: Number(m.ayahNum) || 1,
          ...(typeof m.endAyahNum === 'number' && m.endAyahNum > (Number(m.ayahNum) || 1)
            ? { endAyahNum: Math.round(m.endAyahNum) }
            : {}),
          ...(m.isFullSurah ? { isFullSurah: true } : {}),
          pageNum: Number(m.pageNum) || 1,
          category: (m.category === 'memorization' || m.category === 'tajweed'
            ? m.category
            : 'recitation') as 'memorization' | 'recitation' | 'tajweed',
          note: clampStr(m.note, 600),
          ayahText: clampStr(m.ayahText, 1200),
          imageDataUrl: res.dataUrl,
          imageAspectRatio:
            Number.isFinite(res.aspectRatio) && res.aspectRatio > 0 ? res.aspectRatio : 16 / 9,
        };
      })
    );

    const compAttachments = await Promise.all(
      rawAttachments.map(async (a) => {
        const res = await compressDataUrlJpeg(a.imageDataUrl, tier.maxWidth, tier.quality);
        return {
          id: (a.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || createSafeId('att'),
          title: clampStr(a.title, 140) || 'صورة شرح مرفقة',
          note: clampStr(a.note, 600),
          imageDataUrl: res.dataUrl,
          imageAspectRatio:
            Number.isFinite(res.aspectRatio) && res.aspectRatio > 0 ? res.aspectRatio : 4 / 3,
        };
      })
    );

    bestMistakes = compMistakes.filter((m) => m.imageDataUrl.length > 0);
    bestAttachments = compAttachments.filter((a) => a.imageDataUrl.length > 0);

    const approxBytes = estimateJsonByteLength({
      mistakes: bestMistakes,
      attachments: bestAttachments,
    });
    if (approxBytes <= 820_000) {
      break;
    }
  }

  // Final safeguard: trim oldest attachments/mistakes if still above safe Firestore limit
  while (
    estimateJsonByteLength({ mistakes: bestMistakes, attachments: bestAttachments }) > 880_000 &&
    bestAttachments.length > 0
  ) {
    bestAttachments = bestAttachments.slice(0, -1);
  }
  while (
    estimateJsonByteLength({ mistakes: bestMistakes, attachments: bestAttachments }) > 880_000 &&
    bestMistakes.length > 1
  ) {
    bestMistakes = bestMistakes.slice(0, -1);
  }

  if (bestMistakes.length === 0 && bestAttachments.length === 0) {
    return false;
  }

  const path = `academyReportAssets/${safeId}`;
  const ref = doc(db, 'academyReportAssets', safeId);
  const cleanMistakes = stripUndefinedDeep(bestMistakes);
  const cleanAttachments = stripUndefinedDeep(bestAttachments);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: safeId,
        reportId: safeId,
        studentId: input.student.id,
        teacherEmail: normalizeEmail(input.teacherEmail),
        mistakes: cleanMistakes,
        attachments: cleanAttachments,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        mistakes: cleanMistakes,
        attachments: cleanAttachments,
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    console.error('[academyStore] Failed to save report assets:', path, error);
    return false;
  }
}

export async function getAcademyReportAssets(
  reportId: string
): Promise<AcademyReportAssetsRecord | null> {
  if (!reportId) return null;
  try {
    const snap = await getDoc(doc(db, 'academyReportAssets', reportId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawMistakes = Array.isArray(data.mistakes) ? data.mistakes : [];
    const rawAttachments = Array.isArray(data.attachments) ? data.attachments : [];
    return {
      id: snap.id,
      reportId: clampStr(data.reportId, 128) || snap.id,
      studentId: clampStr(data.studentId, 128),
      teacherEmail: normalizeEmail(data.teacherEmail as string),
      mistakes: rawMistakes
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((m) => ({
          id: clampStr(m.id, 128) || createSafeId('mis'),
          surahId: Number(m.surahId) || 1,
          surahName: clampStr(m.surahName, 80),
          ayahNum: Number(m.ayahNum) || 1,
          ...(typeof m.endAyahNum === 'number' && m.endAyahNum > (Number(m.ayahNum) || 1)
            ? { endAyahNum: Math.round(m.endAyahNum) }
            : {}),
          ...(m.isFullSurah === true ? { isFullSurah: true } : {}),
          pageNum: Number(m.pageNum) || 1,
          category: (m.category === 'memorization' || m.category === 'tajweed'
            ? m.category
            : 'recitation') as 'memorization' | 'recitation' | 'tajweed',
          note: clampStr(m.note, 600),
          ayahText: clampStr(m.ayahText, 1200),
          imageDataUrl: typeof m.imageDataUrl === 'string' ? m.imageDataUrl : '',
          imageAspectRatio:
            typeof m.imageAspectRatio === 'number' && Number.isFinite(m.imageAspectRatio)
              ? m.imageAspectRatio
              : 16 / 9,
        }))
        .filter((m) => m.imageDataUrl.length > 0),
      attachments: rawAttachments
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((a) => ({
          id: clampStr(a.id, 128) || createSafeId('att'),
          title: clampStr(a.title, 140) || 'صورة شرح مرفقة',
          note: clampStr(a.note, 600),
          imageDataUrl: typeof a.imageDataUrl === 'string' ? a.imageDataUrl : '',
          imageAspectRatio:
            typeof a.imageAspectRatio === 'number' && Number.isFinite(a.imageAspectRatio)
              ? a.imageAspectRatio
              : 4 / 3,
        }))
        .filter((a) => a.imageDataUrl.length > 0),
      createdAt: toMs(data.createdAt),
      updatedAt: toMs(data.updatedAt),
    };
  } catch {
    return null;
  }
}

const VALID_SCHEDULE_DAYS = new Set<ScheduleDayId>([
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
]);
const VALID_SCHEDULE_SUBJECTS = new Set<ScheduleSubjectKind>([
  'mushaf',
  'reading',
  'tajweed',
  'books',
  'whiteboard',
  'custom',
]);
const VALID_SCHEDULE_STATUSES = new Set<ScheduleSessionStatus>([
  'scheduled',
  'done',
  'postponed',
  'absent',
]);

function parseScheduleDoc(data: Record<string, unknown>, id: string): AcademyScheduleRecord {
  return {
    id,
    studentId: clampStr(data.studentId, 128),
    studentName: clampStr(data.studentName, 120) || 'طالب',
    studentEmail: normalizeEmail(data.studentEmail as string),
    studentUid: typeof data.studentUid === 'string' && data.studentUid ? data.studentUid : undefined,
    teacherEmail: normalizeEmail(data.teacherEmail as string),
    teacherName: clampStr(data.teacherName, 120),
    day: VALID_SCHEDULE_DAYS.has(data.day as ScheduleDayId)
      ? (data.day as ScheduleDayId)
      : 'saturday',
    startTime: clampStr(data.startTime, 8) || '17:00',
    durationMin: Math.max(5, Math.min(480, Number(data.durationMin) || 30)),
    subjectKind: VALID_SCHEDULE_SUBJECTS.has(data.subjectKind as ScheduleSubjectKind)
      ? (data.subjectKind as ScheduleSubjectKind)
      : 'mushaf',
    customSubject: typeof data.customSubject === 'string' && data.customSubject ? data.customSubject : undefined,
    note: clampStr(data.note, 800),
    status: VALID_SCHEDULE_STATUSES.has(data.status as ScheduleSessionStatus)
      ? (data.status as ScheduleSessionStatus)
      : 'scheduled',
    createdBy: clampStr(data.createdBy, 180),
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

export function subscribeAcademySchedules(
  scope: AcademySubscriptionScope,
  onData: (sessions: AcademyScheduleRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academySchedules';
  const normalized = normalizeEmail(scope.email);
  const q =
    scope.role === 'admin'
      ? query(collection(db, path), limit(250))
      : scope.role === 'teacher'
        ? query(collection(db, path), where('teacherEmail', '==', normalized), limit(150))
        : scope.useStudentUid && scope.uid
          ? query(collection(db, path), where('studentUid', '==', scope.uid), limit(50))
          : query(collection(db, path), where('studentEmail', '==', normalized), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => parseScheduleDoc(d.data(), d.id))
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export async function createAcademySchedule(
  input: {
    studentId: string;
    studentName: string;
    studentEmail: string;
    studentUid?: string;
    teacherEmail: string;
    teacherName: string;
    day: ScheduleDayId;
    startTime: string;
    durationMin: number;
    subjectKind: ScheduleSubjectKind;
    customSubject?: string;
    note?: string;
  },
  actorEmail: string
): Promise<string> {
  const studentEmail = input.studentUid ? '' : normalizeEmail(input.studentEmail);
  const teacherEmail = normalizeEmail(input.teacherEmail);
  if (studentEmail && !isValidEmailAddress(studentEmail)) {
    throw new Error('بريد الطالب غير صالح.');
  }
  if (!isValidEmailAddress(teacherEmail)) {
    throw new Error('يرجى تحديد معلم لهذه الحصة.');
  }
  const id = createSafeId('sch');
  const startTime = /^\d{1,2}:\d{2}$/.test(input.startTime) ? input.startTime : '17:00';
  const durationMin = Math.max(5, Math.min(480, Math.round(Number(input.durationMin) || 30)));
  const path = `academySchedules/${id}`;

  const payload: Record<string, unknown> = {
    id,
    studentId: clampStr(input.studentId, 128) || createSafeId('stu'),
    studentName: clampStr(input.studentName, 120) || 'طالب',
    studentEmail,
    ...(input.studentUid ? { studentUid: clampStr(input.studentUid, 128) } : {}),
    teacherEmail,
    teacherName: clampStr(input.teacherName, 120),
    day: VALID_SCHEDULE_DAYS.has(input.day) ? input.day : 'saturday',
    startTime,
    durationMin,
    subjectKind: VALID_SCHEDULE_SUBJECTS.has(input.subjectKind) ? input.subjectKind : 'mushaf',
    note: clampStr(input.note || '', 800),
    status: 'scheduled',
    createdBy: normalizeEmail(actorEmail) || PRIMARY_ADMIN_EMAIL,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.customSubject && input.customSubject.trim()) {
    payload.customSubject = clampStr(input.customSubject, 120);
  }

  try {
    await setDoc(doc(db, 'academySchedules', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAcademySchedule(
  sessionId: string,
  patch: Partial<
    Pick<
      AcademyScheduleRecord,
      'day' | 'startTime' | 'durationMin' | 'subjectKind' | 'customSubject' | 'note' | 'status'
    >
  >
): Promise<void> {
  const path = `academySchedules/${sessionId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.day && VALID_SCHEDULE_DAYS.has(patch.day)) payload.day = patch.day;
  if (patch.startTime && /^\d{1,2}:\d{2}$/.test(patch.startTime)) payload.startTime = patch.startTime;
  if (patch.durationMin !== undefined) {
    payload.durationMin = Math.max(5, Math.min(480, Math.round(Number(patch.durationMin) || 30)));
  }
  if (patch.subjectKind && VALID_SCHEDULE_SUBJECTS.has(patch.subjectKind)) {
    payload.subjectKind = patch.subjectKind;
  }
  if (patch.customSubject !== undefined) {
    payload.customSubject = clampStr(patch.customSubject, 120);
  }
  if (patch.note !== undefined) payload.note = clampStr(patch.note, 800);
  if (patch.status && VALID_SCHEDULE_STATUSES.has(patch.status)) payload.status = patch.status;

  try {
    await updateDoc(doc(db, 'academySchedules', sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAcademySchedule(sessionId: string): Promise<void> {
  const path = `academySchedules/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'academySchedules', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_SESSION_LOG_STATUSES = new Set<SessionLogStatus>([
  'completed',
  'absent',
  'excused',
  'cancelled',
]);

function parseSessionLogDoc(
  data: Record<string, unknown>,
  id: string
): AcademySessionLogRecord {
  return {
    id,
    studentId: clampStr(data.studentId, 128),
    studentName: clampStr(data.studentName, 120) || 'طالب',
    studentEmail: normalizeEmail(data.studentEmail as string),
    studentUid: typeof data.studentUid === 'string' && data.studentUid ? data.studentUid : undefined,
    teacherEmail: normalizeEmail(data.teacherEmail as string),
    teacherName: clampStr(data.teacherName, 120),
    scheduleId: typeof data.scheduleId === 'string' && data.scheduleId ? data.scheduleId : undefined,
    sessionDate: clampStr(data.sessionDate, 10) || getLocalTodayDateIso(),
    status: VALID_SESSION_LOG_STATUSES.has(data.status as SessionLogStatus)
      ? (data.status as SessionLogStatus)
      : 'completed',
    payableToTeacher:
      typeof data.payableToTeacher === 'boolean' ? data.payableToTeacher : undefined,
    sessionFee: clampMoney(data.sessionFee),
    note: clampStr(data.note, 400),
    markedByRole: data.markedByRole === 'admin' ? 'admin' : 'teacher',
    markedByEmail: normalizeEmail(data.markedByEmail as string),
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

export function subscribeAcademySessionLogs(
  scope: AcademySubscriptionScope,
  onData: (logs: AcademySessionLogRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'academySessionLogs';
  const normalized = normalizeEmail(scope.email);
  const q =
    scope.role === 'admin'
      ? query(collection(db, path), limit(250))
      : scope.role === 'teacher'
        ? query(collection(db, path), where('teacherEmail', '==', normalized), limit(150))
        : scope.useStudentUid && scope.uid
          ? query(collection(db, path), where('studentUid', '==', scope.uid), limit(60))
          : query(collection(db, path), where('studentEmail', '==', normalized), limit(60));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => parseSessionLogDoc(d.data(), d.id))
        .sort((a, b) => {
          const dateDiff = b.sessionDate.localeCompare(a.sessionDate);
          return dateDiff !== 0 ? dateDiff : b.updatedAt - a.updatedAt;
        });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Already logged
      }
    }
  );
}

export async function upsertAcademySessionLog(
  input: {
    student: AcademyStudentRecord;
    sessionDate?: string;
    status: SessionLogStatus;
    note?: string;
    scheduleId?: string;
    payableToTeacher?: boolean;
    sessionFee?: number;
  },
  actor: { role: 'admin' | 'teacher'; email: string; name?: string }
): Promise<string> {
  const sessionDate =
    input.sessionDate && /^\d{4}-\d{2}-\d{2}$/.test(input.sessionDate)
      ? input.sessionDate
      : getLocalTodayDateIso();
  const id = buildSessionLogId(input.student.id, sessionDate);
  const path = `academySessionLogs/${id}`;
  const ref = doc(db, 'academySessionLogs', id);

  const actorEmail = normalizeEmail(actor.email);
  const teacherEmail =
    actor.role === 'teacher'
      ? actorEmail
      : normalizeEmail(input.student.teacherEmail || actorEmail || PRIMARY_ADMIN_EMAIL);
  const teacherName = clampStr(
    input.student.teacherName || actor.name || (actor.role === 'admin' ? 'الإدارة' : 'المعلم'),
    120
  );

  const base: Record<string, unknown> = {
    studentName: clampStr(input.student.name, 120) || 'طالب',
    studentEmail: input.student.studentUid ? '' : normalizeEmail(input.student.studentEmail),
    ...(input.student.studentUid ? { studentUid: input.student.studentUid } : {}),
    teacherEmail,
    teacherName,
    status: VALID_SESSION_LOG_STATUSES.has(input.status) ? input.status : 'completed',
    note: clampStr(input.note || '', 400),
    markedByRole: actor.role,
    markedByEmail: actorEmail || PRIMARY_ADMIN_EMAIL,
    updatedAt: serverTimestamp(),
  };
  if (input.scheduleId) {
    base.scheduleId = clampStr(input.scheduleId, 128);
  }
  // Financial fields are strictly admin-controlled (enforced in firestore.rules)
  if (actor.role === 'admin') {
    if (typeof input.payableToTeacher === 'boolean') {
      base.payableToTeacher = input.payableToTeacher;
    }
    const safeFee = clampMoney(input.sessionFee);
    if (safeFee !== undefined) {
      base.sessionFee = safeFee;
    }
  }

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id,
        studentId: input.student.id,
        sessionDate,
        ...base,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, base);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAcademySessionLog(logId: string): Promise<void> {
  const path = `academySessionLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'academySessionLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
