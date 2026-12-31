import { useSyncExternalStore } from 'react';
import {
  archiveAndStartNewReport,
  updateReportDraft,
  getReportSnapshot,
} from '../reports/reportStore';
import { normalizeStudentKey } from './studentStore';
import type {
  AcademyReportRecord,
  AcademyStudentRecord,
} from '../../firebase/academyStore';
import { toArabicDigits } from '../../utils/mushafData';

export interface ActiveTeachingStudent {
  id: string;
  name: string;
  teacherEmail?: string;
}

const STORAGE_KEY = 'haqq_active_teaching_student_v1';

function readInitial(): ActiveTeachingStudent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.trim() &&
      typeof parsed.name === 'string' &&
      parsed.name.trim()
    ) {
      return {
        id: parsed.id.trim(),
        name: parsed.name.trim(),
        teacherEmail:
          typeof parsed.teacherEmail === 'string' ? parsed.teacherEmail : undefined,
      };
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

let currentActiveStudent: ActiveTeachingStudent | null = readInitial();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((cb) => cb());
}

export function getActiveTeachingStudent(): ActiveTeachingStudent | null {
  return currentActiveStudent;
}

export function setActiveTeachingStudent(
  student: ActiveTeachingStudent | null
): void {
  currentActiveStudent = student
    ? {
        id: student.id.trim(),
        name: normalizeStudentKey(student.name),
        teacherEmail: student.teacherEmail,
      }
    : null;
  if (typeof window !== 'undefined') {
    try {
      if (currentActiveStudent) {
        window.sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(currentActiveStudent)
        );
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage issues
    }
  }
  notify();
}

export function clearActiveTeachingStudent(): void {
  setActiveTeachingStudent(null);
}

export function subscribeActiveTeachingStudent(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useActiveTeachingStudent(): ActiveTeachingStudent | null {
  return useSyncExternalStore(
    subscribeActiveTeachingStudent,
    getActiveTeachingStudent,
    getActiveTeachingStudent
  );
}

let reportPreparedSeq = 0;

export function getReportPreparedSeq(): number {
  return reportPreparedSeq;
}

function getLocalTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type PreviousReportPlanSource = Partial<
  Pick<
    AcademyReportRecord,
    | 'sessionDate'
    | 'updatedAt'
    | 'surahSummary'
    | 'nextHifz'
    | 'nextReview'
    | 'tajweedLesson'
    | 'readingLesson'
  >
>;

export interface PrepareReportDraftOptions {
  fallbackTeacherName?: string;
  forceSessionDateToday?: boolean;
  latestAcademyReport?: PreviousReportPlanSource | null;
}

function toSurahEntryList(prefix: string, rawText: string) {
  const lines = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  const stamp = Date.now().toString(36);
  return lines.map((line, idx) => ({
    id: `${prefix}_auto_${idx}_${stamp}`,
    text: line,
  }));
}

function pickNewestPreviousReport(
  targetName: string,
  cloudReport?: PreviousReportPlanSource | null
): PreviousReportPlanSource | null {
  const { history } = getReportSnapshot();
  const localLatest =
    history
      .filter((item) => normalizeStudentKey(item.studentName) === targetName)
      .sort(
        (a, b) =>
          (b.sessionDate || '').localeCompare(a.sessionDate || '') ||
          (b.updatedAt || 0) - (a.updatedAt || 0)
      )[0] ?? null;

  if (!cloudReport && !localLatest) return null;
  if (cloudReport && !localLatest) return cloudReport;
  if (!cloudReport && localLatest) return localLatest;

  const cmpDate = (cloudReport!.sessionDate || '').localeCompare(
    localLatest!.sessionDate || ''
  );
  if (cmpDate > 0) return cloudReport!;
  if (cmpDate < 0) return localLatest!;
  return (cloudReport!.updatedAt || 0) >= (localLatest!.updatedAt || 0)
    ? cloudReport!
    : localLatest!;
}

/**
 * Prepares the session report draft specifically for a given academy student
 * (archiving the previous draft first if it holds substantive content for another student),
 * and automatically pulls the student's latest previous session plan into empty today fields.
 * Returns true if any field was auto-pulled from a previous report.
 */
export function prepareReportDraftForAcademyStudent(
  student: AcademyStudentRecord,
  options?: PrepareReportDraftOptions
): boolean {
  const targetName = normalizeStudentKey(student.name);
  const { draft } = getReportSnapshot();
  const currentDraftName = normalizeStudentKey(draft.studentName);
  const isSameStudent = currentDraftName !== '' && currentDraftName === targetName;

  const hasOtherDraftContent =
    currentDraftName !== '' &&
    currentDraftName !== targetName &&
    (draft.mistakes.length > 0 ||
      draft.newHifzToday.trim() !== '' ||
      draft.reviewToday.trim() !== '' ||
      draft.tajweedLesson.trim() !== '' ||
      draft.readingLesson.trim() !== '' ||
      draft.islamicLesson.trim() !== '' ||
      draft.teacherNote.trim() !== '');

  if (hasOtherDraftContent) {
    archiveAndStartNewReport();
  }

  const latestDraft = getReportSnapshot().draft;
  const todayIso = getLocalTodayIsoDate();
  const latestPrev = pickNewestPreviousReport(targetName, options?.latestAcademyReport);

  const resolvedTeacherName =
    student.teacherName?.trim() ||
    options?.fallbackTeacherName?.trim() ||
    (isSameStudent ? latestDraft.teacherName.trim() : '');

  const surahSummary = student.mushafSurahName
    ? `سورة ${student.mushafSurahName}${
        student.mushafPage ? ` (ص ${toArabicDigits(student.mushafPage)})` : ''
      }`
    : isSameStudent && latestDraft.surahSummary.trim()
      ? latestDraft.surahSummary
      : latestPrev?.surahSummary?.trim() || '';

  const nextHifz =
    (isSameStudent && latestDraft.nextHifz.trim()) ||
    student.whiteboard?.nextAssignment?.trim() ||
    '';

  const teacherNote =
    (isSameStudent && latestDraft.teacherNote.trim()) ||
    student.notes?.trim() ||
    '';

  const nextSessionDate =
    options?.forceSessionDateToday || !isSameStudent || !latestDraft.sessionDate
      ? todayIso
      : latestDraft.sessionDate;

  const patch: Parameters<typeof updateReportDraft>[0] = {
    studentName: targetName,
    teacherName: resolvedTeacherName,
    sessionDate: nextSessionDate,
    surahSummary,
    nextHifz,
    teacherNote,
  };

  let autoPulled = false;

  if (!isSameStudent && !hasOtherDraftContent) {
    patch.readingLesson = '';
    patch.tajweedLesson = '';
    patch.islamicLesson = '';
    patch.newHifzToday = '';
    patch.reviewToday = '';
    patch.nextReview = '';
    patch.mistakes = [];
  }

  // Auto-pull last session's "next plan" into empty today fields
  if (latestPrev) {
    const canFill = (cur: string) => !isSameStudent || !cur.trim();
    const surahEntriesPatch: NonNullable<typeof latestDraft.surahEntries> =
      isSameStudent ? { ...(latestDraft.surahEntries ?? {}) } : {};
    let touchedEntries = false;

    const prevNextHifz = latestPrev.nextHifz?.trim() || '';
    if (prevNextHifz && canFill(latestDraft.newHifzToday)) {
      patch.newHifzToday = prevNextHifz;
      surahEntriesPatch.newHifzToday = toSurahEntryList('newHifzToday', prevNextHifz);
      touchedEntries = true;
      autoPulled = true;
    }

    const prevNextReview = latestPrev.nextReview?.trim() || '';
    if (prevNextReview && canFill(latestDraft.reviewToday)) {
      patch.reviewToday = prevNextReview;
      surahEntriesPatch.reviewToday = toSurahEntryList('reviewToday', prevNextReview);
      touchedEntries = true;
      autoPulled = true;
    }

    if (touchedEntries || !isSameStudent) {
      patch.surahEntries = surahEntriesPatch;
    }
  } else if (!isSameStudent) {
    patch.surahEntries = {};
  }

  updateReportDraft(patch);

  reportPreparedSeq += 1;
  setActiveTeachingStudent({
    id: student.id,
    name: targetName,
    teacherEmail: student.teacherEmail,
  });

  return autoPulled;
}
