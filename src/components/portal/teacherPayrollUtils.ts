import {
  TEACHER_CURRENCY_LABELS,
  type AcademySessionLogRecord,
  type AcademyTeacherRecord,
  type TeacherCurrency,
} from '../../firebase/academyStore';
import { toArabicDigits } from '../../utils/mushafData';

export interface TeacherPayrollEntry {
  log: AcademySessionLogRecord;
  payable: boolean;
  fee: number;
  reasonLabel: string;
  excusedOrderInMonth?: number;
}

export interface TeacherMonthlyPayroll {
  monthIso: string;
  currency: TeacherCurrency;
  currencyLabel: string;
  sessionRate: number;
  freeMonthlyAbsences: number;
  countedCount: number;
  uncountedCount: number;
  completedCount: number;
  absentCount: number;
  excusedFreeCount: number;
  excusedBillableCount: number;
  cancelledCount: number;
  totalEarned: number;
  entries: TeacherPayrollEntry[];
}

export const DEFAULT_FREE_MONTHLY_ABSENCES = 2;

export function getMonthIsoFromDate(dateIso: string): string {
  return /^\d{4}-\d{2}/.test(dateIso) ? dateIso.slice(0, 7) : getCurrentMonthIso();
}

export function getCurrentMonthIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthArabic(monthIso: string): string {
  const parts = monthIso.split('-');
  if (parts.length !== 2) return toArabicDigits(monthIso);
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const names = [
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
  const label = names[monthIdx] ?? parts[1];
  return `${label} ${toArabicDigits(year)}`;
}

export function formatMoneyArabic(
  amount: number,
  currency: TeacherCurrency = 'EGP'
): string {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = Number.isInteger(rounded)
    ? toArabicDigits(rounded)
    : toArabicDigits(rounded.toFixed(2));
  const unit = TEACHER_CURRENCY_LABELS[currency] || 'ج.م';
  return currency === 'USD' ? `${unit}${formatted}` : `${formatted} ${unit}`;
}

export function listAvailableMonths(logs: AcademySessionLogRecord[]): string[] {
  const set = new Set<string>([getCurrentMonthIso()]);
  for (const l of logs) {
    if (/^\d{4}-\d{2}/.test(l.sessionDate)) {
      set.add(l.sessionDate.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function computeTeacherMonthlyPayroll(
  logs: AcademySessionLogRecord[],
  teacher: Pick<
    AcademyTeacherRecord,
    'sessionRate' | 'currency' | 'freeMonthlyAbsences'
  > | null | undefined,
  monthIso: string
): TeacherMonthlyPayroll {
  const currency: TeacherCurrency = teacher?.currency || 'EGP';
  const sessionRate = typeof teacher?.sessionRate === 'number' ? teacher.sessionRate : 0;
  const freeMonthlyAbsences =
    typeof teacher?.freeMonthlyAbsences === 'number'
      ? teacher.freeMonthlyAbsences
      : DEFAULT_FREE_MONTHLY_ABSENCES;

  // Sort chronologically within the month so the 1st/2nd excused absence rule is deterministic
  const monthLogsAsc = logs
    .filter((l) => getMonthIsoFromDate(l.sessionDate) === monthIso)
    .slice()
    .sort((a, b) => {
      const diff = a.sessionDate.localeCompare(b.sessionDate);
      return diff !== 0 ? diff : a.createdAt - b.createdAt;
    });

  const excusedCountByStudent = new Map<string, number>();

  let countedCount = 0;
  let uncountedCount = 0;
  let completedCount = 0;
  let absentCount = 0;
  let excusedFreeCount = 0;
  let excusedBillableCount = 0;
  let cancelledCount = 0;
  let totalEarned = 0;

  const entriesAsc: TeacherPayrollEntry[] = monthLogsAsc.map((log) => {
    let payable = false;
    let reasonLabel = '';
    let excusedOrderInMonth: number | undefined;

    if (log.status === 'excused') {
      const prev = excusedCountByStudent.get(log.studentId) || 0;
      excusedOrderInMonth = prev + 1;
      excusedCountByStudent.set(log.studentId, excusedOrderInMonth);
    }

    if (typeof log.payableToTeacher === 'boolean') {
      payable = log.payableToTeacher;
      reasonLabel = payable
        ? 'محسوبة للمعلم'
        : log.status === 'cancelled'
          ? 'حصة ملغاة (لا تُحسب)'
          : 'غير محسوبة (قرار الإدارة)';
    } else if (log.status === 'completed') {
      payable = true;
      reasonLabel = 'حصة مكتملة';
    } else if (log.status === 'cancelled') {
      payable = false;
      reasonLabel = 'حصة ملغاة (لا تُحسب)';
    } else if (log.status === 'absent') {
      payable = true;
      reasonLabel = 'غياب الطالب (تُحسب للمعلم)';
    } else {
      // excused: first `freeMonthlyAbsences` per student per month are free; after that auto-billable
      const order = excusedOrderInMonth || 1;
      if (order > freeMonthlyAbsences) {
        payable = true;
        reasonLabel = `بعذر #${toArabicDigits(order)} بالشهر (تجاوز الحد المجاني)`;
      } else {
        payable = false;
        reasonLabel = `بعذر #${toArabicDigits(order)} من ${toArabicDigits(freeMonthlyAbsences)} (لا تُحسب)`;
      }
    }

    if (log.status === 'completed') completedCount += 1;
    else if (log.status === 'absent') absentCount += 1;
    else if (log.status === 'cancelled') cancelledCount += 1;
    else if (log.status === 'excused') {
      if (payable) excusedBillableCount += 1;
      else excusedFreeCount += 1;
    }

    const baseFee = typeof log.sessionFee === 'number' ? log.sessionFee : sessionRate;
    const fee = payable ? baseFee : 0;

    if (payable) {
      countedCount += 1;
      totalEarned += fee;
    } else {
      uncountedCount += 1;
    }

    return {
      log,
      payable,
      fee,
      reasonLabel,
      excusedOrderInMonth,
    };
  });

  return {
    monthIso,
    currency,
    currencyLabel: TEACHER_CURRENCY_LABELS[currency],
    sessionRate,
    freeMonthlyAbsences,
    countedCount,
    uncountedCount,
    completedCount,
    absentCount,
    excusedFreeCount,
    excusedBillableCount,
    cancelledCount,
    totalEarned: Math.round(totalEarned * 100) / 100,
    entries: entriesAsc.reverse(),
  };
}

export function shouldPayForSession(
  existingLogsForTeacher: AcademySessionLogRecord[],
  studentId: string,
  sessionDate: string,
  status: AcademySessionLogRecord['status'],
  freeMonthlyAbsences: number = DEFAULT_FREE_MONTHLY_ABSENCES,
  excludeLogId?: string
): boolean {
  if (status === 'completed') return true;
  if (status === 'cancelled') return false;
  if (status === 'absent') return true;
  // excused
  const monthIso = getMonthIsoFromDate(sessionDate);
  const priorExcusedCount = existingLogsForTeacher.filter(
    (l) =>
      l.id !== excludeLogId &&
      l.studentId === studentId &&
      getMonthIsoFromDate(l.sessionDate) === monthIso &&
      l.status === 'excused'
  ).length;
  return priorExcusedCount + 1 > freeMonthlyAbsences;
}
