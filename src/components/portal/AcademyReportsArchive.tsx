import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FilePlus2,
  Headphones,
  LayoutGrid,
  List,
  Loader2,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  APPROVAL_STATUS_LABELS,
  CHECKLIST_TRACK_LABELS,
  fetchAcademyReportChecklistsByIds,
  fetchAcademyReportsByDateRange,
  fetchOlderAcademyReportsPage,
  getAcademyReportAssets,
  getLocalTodayDateIso,
  updateReportApprovalStatus,
  updateReportChecklistAudit,
  type AcademyReportAssetsRecord,
  type AcademyReportChecklistRecord,
  type AcademyReportRecord,
  type ReportApprovalStatus,
  type ReportChecklistItem,
} from '../../firebase/academyStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { RATING_LABELS, requestJumpToMushafAyah } from '../reports/reportStore';
import { toArabicDigits } from '../../utils/mushafData';
import { PrintableAcademyReportSheet } from './PrintableAcademyReportSheet';

interface AcademyReportsArchiveProps {
  mode: 'admin' | 'teacher' | 'student';
  reportsOverride?: AcademyReportRecord[];
  onOpenMushaf?: () => void;
  onCreateNewReport?: () => void;
  initialReportId?: string | null;
  onConsumeInitialReportId?: () => void;
}

type AdminFilterKey =
  | 'all'
  | 'pending_approval'
  | 'missed'
  | 'needs_revision'
  | 'approved'
  | 'audited';

type PeriodFilterKey = 'all' | 'today' | 'last7' | 'last30' | 'this_month' | 'custom';
type ArchiveViewMode = 'cards' | 'table';

const EARLIER_PAGE_STEP = 24;
const ARCHIVE_FETCH_SIZE = 60;

function shiftLocalDateIso(daysDelta: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysDelta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getMonthStartIso(): string {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
}

function formatShortDate(ts?: number): string {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function formatArabicSessionDate(isoDate?: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return toArabicDigits(isoDate);
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return toArabicDigits(isoDate);
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(dt);
  } catch {
    return toArabicDigits(isoDate);
  }
}

function formatArabicShortSessionDate(isoDate?: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return toArabicDigits(isoDate);
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return toArabicDigits(isoDate);
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return toArabicDigits(isoDate);
  }
}

function getStudentInitial(name: string): string {
  const clean = (name || '').trim();
  return clean ? clean.charAt(0) : 'ط';
}

function getRatingChipClasses(rating: string): string {
  if (rating === 'excellent') return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80';
  if (rating === 'very_good') return 'bg-sky-50 text-[#0032C4] ring-1 ring-sky-200/80';
  if (rating === 'good') return 'bg-amber-50 text-amber-900 ring-1 ring-amber-200/80';
  return 'bg-rose-50 text-rose-800 ring-1 ring-rose-200/80';
}

function getEffectiveApprovalStatus(rep: AcademyReportRecord): ReportApprovalStatus {
  if (
    rep.approvalStatus === 'pending_approval' ||
    rep.approvalStatus === 'needs_revision' ||
    rep.approvalStatus === 'approved'
  ) {
    return rep.approvalStatus;
  }
  return 'approved';
}

function getEffectiveChecklistItems(
  rep: AcademyReportRecord,
  checklistRec?: AcademyReportChecklistRecord
): ReportChecklistItem[] {
  if (checklistRec?.items && checklistRec.items.length > 0) return checklistRec.items;
  if (rep.teacherChecklist && rep.teacherChecklist.length > 0) return rep.teacherChecklist;
  return [];
}

function buildPdfFilename(rep: AcademyReportRecord): string {
  const cleanName = (rep.studentName || 'طالب')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]/g, '');
  const cleanDate = (rep.sessionDate || 'session').replace(/[^0-9-]/g, '');
  return `تقرير-حصة-${cleanName}-${cleanDate}.pdf`;
}

export const AcademyReportsArchive: React.FC<AcademyReportsArchiveProps> = ({
  mode,
  reportsOverride,
  onOpenMushaf,
  onCreateNewReport,
  initialReportId,
  onConsumeInitialReportId,
}) => {
  const { user, academyReports, academyReportChecklists } = useFirebaseAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [adminFilter, setAdminFilter] = useState<AdminFilterKey>('all');
  const [teacherFilter, setTeacherFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterKey>('all');
  const [customDateIso, setCustomDateIso] = useState<string>(() => getLocalTodayDateIso());
  const [viewMode, setViewMode] = useState<ArchiveViewMode>('cards');
  const [earlierExpanded, setEarlierExpanded] = useState(false);
  const [visibleEarlierCount, setVisibleEarlierCount] = useState(EARLIER_PAGE_STEP);

  // Scalable archive pagination & on-demand date-range hydration (600+ reports support)
  const [archivedReports, setArchivedReports] = useState<AcademyReportRecord[]>([]);
  const [extraChecklists, setExtraChecklists] = useState<
    Record<string, AcademyReportChecklistRecord>
  >({});
  const [archiveCursorDoc, setArchiveCursorDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [archiveHasMore, setArchiveHasMore] = useState(true);
  const [loadingOlderArchive, setLoadingOlderArchive] = useState(false);
  const [loadingPeriodRange, setLoadingPeriodRange] = useState(false);

  const canPaginateArchive = mode === 'admin' && !reportsOverride;

  const effectiveReports = useMemo(() => {
    const base = reportsOverride ?? academyReports;
    if (!canPaginateArchive || archivedReports.length === 0) return base;
    const map = new Map<string, AcademyReportRecord>();
    for (const rep of archivedReports) {
      map.set(rep.id, rep);
    }
    // Live Firestore snapshot always wins so approvals/edits reflect immediately
    for (const rep of base) {
      map.set(rep.id, rep);
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        (b.sessionDate || '').localeCompare(a.sessionDate || '') ||
        (b.updatedAt || 0) - (a.updatedAt || 0)
    );
  }, [reportsOverride, academyReports, archivedReports, canPaginateArchive]);

  const mergedChecklists = useMemo(() => {
    if (Object.keys(extraChecklists).length === 0) return academyReportChecklists;
    return { ...extraChecklists, ...academyReportChecklists };
  }, [extraChecklists, academyReportChecklists]);

  const [globalNotice, setGlobalNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [modalNotice, setModalNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string, inModal = false) => {
    const setter = inModal ? setModalNotice : setGlobalNotice;
    setter({ type, text });
    window.setTimeout(() => {
      setter((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const mergedChecklistsRef = useRef<Record<string, AcademyReportChecklistRecord>>(mergedChecklists);
  mergedChecklistsRef.current = mergedChecklists;

  const hydrateMissingChecklists = useCallback(
    async (reports: AcademyReportRecord[]) => {
      if (mode !== 'admin') return;
      const missingIds = reports
        .map((r) => r.id)
        .filter((id) => !mergedChecklistsRef.current[id]);
      if (missingIds.length === 0) return;
      try {
        const fetched = await fetchAcademyReportChecklistsByIds(missingIds);
        if (Object.keys(fetched).length > 0) {
          setExtraChecklists((prev) => ({ ...prev, ...fetched }));
        }
      } catch {
        // Non-blocking hydration
      }
    },
    [mode]
  );

  const handleLoadOlderFromArchive = useCallback(async () => {
    if (!canPaginateArchive || loadingOlderArchive) return;
    setLoadingOlderArchive(true);
    try {
      const oldestLive = academyReports.reduce(
        (min, r) => (r.updatedAt > 0 && r.updatedAt < min ? r.updatedAt : min),
        Number.POSITIVE_INFINITY
      );
      const beforeMs =
        !archiveCursorDoc && Number.isFinite(oldestLive) ? oldestLive : undefined;
      const page = await fetchOlderAcademyReportsPage({
        lastDoc: archiveCursorDoc,
        beforeUpdatedAtMs: beforeMs,
        pageSize: ARCHIVE_FETCH_SIZE,
      });
      setArchiveCursorDoc(page.lastDoc);
      setArchiveHasMore(page.hasMore);
      if (page.items.length > 0) {
        setArchivedReports((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const item of page.items) map.set(item.id, item);
          return Array.from(map.values());
        });
        setVisibleEarlierCount((prev) => prev + EARLIER_PAGE_STEP);
        void hydrateMissingChecklists(page.items);
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذّر تحميل التقارير الأقدم من الأرشيف.',
        false
      );
    } finally {
      setLoadingOlderArchive(false);
    }
  }, [
    canPaginateArchive,
    loadingOlderArchive,
    academyReports,
    archiveCursorDoc,
    hydrateMissingChecklists,
    showToast,
  ]);

  // Whenever admin selects a specific date/month/30-day window, fetch directly from Firestore
  // so reports #300–#600+ are found immediately without manually paging through everything.
  useEffect(() => {
    if (!canPaginateArchive) return;
    let fromIso = '';
    let toIso = getLocalTodayDateIso();
    if (periodFilter === 'last30') {
      fromIso = shiftLocalDateIso(-29);
    } else if (periodFilter === 'this_month') {
      fromIso = getMonthStartIso();
    } else if (periodFilter === 'custom' && /^\d{4}-\d{2}-\d{2}$/.test(customDateIso)) {
      fromIso = customDateIso;
      toIso = customDateIso;
    } else {
      return;
    }
    let cancelled = false;
    setLoadingPeriodRange(true);
    void fetchAcademyReportsByDateRange(fromIso, toIso, 250)
      .then((items) => {
        if (cancelled || items.length === 0) return;
        setArchivedReports((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const item of items) map.set(item.id, item);
          return Array.from(map.values());
        });
        void hydrateMissingChecklists(items);
      })
      .catch(() => {
        // Live reports remain visible
      })
      .finally(() => {
        if (!cancelled) setLoadingPeriodRange(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canPaginateArchive, periodFilter, customDateIso, hydrateMissingChecklists]);

  // Reset visible slice when filters/search change so navigation stays snappy
  useEffect(() => {
    setVisibleEarlierCount(EARLIER_PAGE_STEP);
  }, [searchQuery, adminFilter, teacherFilter, periodFilter, customDateIso]);

  // Active review/preview modal state
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [assetsCache, setAssetsCache] = useState<
    Record<string, { assets: AcademyReportAssetsRecord | null; reportUpdatedAt: number }>
  >({});
  const [loadingAssetsId, setLoadingAssetsId] = useState<string | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; caption: string } | null>(null);

  // Real PDF export state (works for Admin, Teacher, AND Parents!)
  const [exportPayload, setExportPayload] = useState<{
    report: AcademyReportRecord;
    assets: AcademyReportAssetsRecord | null;
  } | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const offscreenPdfRef = useRef<HTMLDivElement>(null);

  // Supervisor approval & random-listening audit drafts
  const [supervisorDrafts, setSupervisorDrafts] = useState<Record<string, string>>({});
  const [auditDrafts, setAuditDrafts] = useState<
    Record<string, { checked: boolean; note: string }>
  >({});
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [busyAuditId, setBusyAuditId] = useState<string | null>(null);

  const activeReport = useMemo(
    () => (activeReportId ? effectiveReports.find((r) => r.id === activeReportId) ?? null : null),
    [activeReportId, effectiveReports]
  );

  // Lazy-load marked ayah images only when opening a report preview or exporting PDF;
  // automatically refreshes if the report was edited (updatedAt changed).
  const ensureAssetsLoaded = useCallback(
    async (rep: AcademyReportRecord, forceRefresh = false): Promise<AcademyReportAssetsRecord | null> => {
      const cached = assetsCache[rep.id];
      const reportUpdatedAt = rep.updatedAt || 0;
      if (!forceRefresh && cached?.assets && cached.reportUpdatedAt === reportUpdatedAt) {
        return cached.assets;
      }
      setLoadingAssetsId(rep.id);
      try {
        const fetched = await getAcademyReportAssets(rep.id);
        setAssetsCache((prev) => ({
          ...prev,
          [rep.id]: { assets: fetched, reportUpdatedAt },
        }));
        return fetched;
      } finally {
        setLoadingAssetsId((prev) => (prev === rep.id ? null : prev));
      }
    },
    [assetsCache]
  );

  const handleOpenPreview = useCallback(
    (rep: AcademyReportRecord) => {
      setModalNotice(null);
      setActiveReportId(rep.id);
      const cached = assetsCache[rep.id];
      const isFresh = Boolean(cached?.assets && cached.reportUpdatedAt === (rep.updatedAt || 0));
      void ensureAssetsLoaded(rep, !isFresh);
    },
    [assetsCache, ensureAssetsLoaded]
  );

  useEffect(() => {
    if (!initialReportId) return;
    const target = effectiveReports.find((rep) => rep.id === initialReportId);
    if (!target) return;
    handleOpenPreview(target);
    onConsumeInitialReportId?.();
  }, [initialReportId, effectiveReports, handleOpenPreview, onConsumeInitialReportId]);

  const handleDownloadPdf = useCallback(
    async (rep: AcademyReportRecord, inModal = false) => {
      if (exportingPdfId) return;
      setExportingPdfId(rep.id);
      try {
        const cached = assetsCache[rep.id];
        const isFresh = Boolean(cached?.assets && cached.reportUpdatedAt === (rep.updatedAt || 0));
        const fetchedAssets = await ensureAssetsLoaded(rep, !isFresh);
        setExportPayload({ report: rep, assets: fetchedAssets });
        // Wait for React to mount the offscreen sheet and for all marked ayah images to decode
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        const el = offscreenPdfRef.current;
        if (!el) {
          throw new Error('تعذّر تجهيز ملف التقرير.');
        }
        const imgs = Array.from(el.querySelectorAll<HTMLImageElement>('img'));
        if (imgs.length > 0) {
          await Promise.allSettled(
            imgs.map((img) =>
              img.complete && img.naturalWidth > 0
                ? typeof img.decode === 'function'
                  ? img.decode().catch(() => {})
                  : Promise.resolve()
                : new Promise<void>((resolve) => {
                    const timer = window.setTimeout(resolve, 4000);
                    const done = () => {
                      window.clearTimeout(timer);
                      resolve();
                    };
                    img.addEventListener('load', done, { once: true });
                    img.addEventListener('error', done, { once: true });
                  })
            )
          );
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
        const { exportReportElementToFile } = await import('../annotation/pdfExport');
        await exportReportElementToFile({
          element: el,
          filename: buildPdfFilename(rep),
          format: 'pdf',
          backgroundHex: '#FFFFFF',
          perPageFooter: {
            brandText: rep.academyTitle || 'أكاديمية حَقَّ تِلَاوَتِهِ',
            showPageNumbers: true,
          },
          skipFirstPageFooter: true,
        });
        showToast('success', 'تم تجهيز وتنزيل التقرير بصيغة PDF بنجاح.', inModal);
      } catch (err) {
        console.error('[AcademyReportsArchive] PDF export failed:', err);
        showToast('error', 'تعذّر تنزيل ملف PDF حالياً، يرجى المحاولة مرة أخرى.', inModal);
      } finally {
        setExportPayload(null);
        setExportingPdfId(null);
      }
    },
    [assetsCache, ensureAssetsLoaded, exportingPdfId, showToast]
  );

  // Close modal cleanly with Escape & lock body scroll while open
  useEffect(() => {
    if (!activeReportId && !zoomedImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomedImage) setZoomedImage(null);
        else setActiveReportId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeReportId, zoomedImage]);

  const teacherOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const rep of effectiveReports) {
      const name = (rep.teacherName || '').trim();
      if (!name) continue;
      const existing = map.get(name);
      if (existing) existing.count += 1;
      else map.set(name, { label: name, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'ar'));
  }, [effectiveReports]);

  const counts = useMemo(() => {
    let pending_approval = 0;
    let missed = 0;
    let needs_revision = 0;
    let approved = 0;
    let audited = 0;
    for (const r of effectiveReports) {
      const status = getEffectiveApprovalStatus(r);
      if (status === 'pending_approval') pending_approval += 1;
      else if (status === 'needs_revision') needs_revision += 1;
      else approved += 1;
      const cl = mergedChecklists[r.id];
      const items = getEffectiveChecklistItems(r, cl);
      if (cl?.hasMissedTasks || items.some((i) => i.status === 'not_done')) missed += 1;
      if (cl?.auditChecked) audited += 1;
    }
    return {
      all: effectiveReports.length,
      pending_approval,
      missed,
      needs_revision,
      approved,
      audited,
    };
  }, [effectiveReports, mergedChecklists]);

  const todayIso = getLocalTodayDateIso();
  const last7Iso = shiftLocalDateIso(-6);
  const last30Iso = shiftLocalDateIso(-29);
  const monthStartIso = getMonthStartIso();

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveReports.filter((r) => {
      const dateKey = (r.sessionDate || '').trim().slice(0, 10);
      if (periodFilter === 'today' && dateKey !== todayIso) return false;
      if (periodFilter === 'last7' && dateKey < last7Iso) return false;
      if (periodFilter === 'last30' && dateKey < last30Iso) return false;
      if (periodFilter === 'this_month' && dateKey < monthStartIso) return false;
      if (periodFilter === 'custom' && customDateIso && dateKey !== customDateIso) return false;

      if (mode === 'admin') {
        if (teacherFilter !== 'all' && (r.teacherName || '').trim() !== teacherFilter) {
          return false;
        }
        const status = getEffectiveApprovalStatus(r);
        const cl = mergedChecklists[r.id];
        const items = getEffectiveChecklistItems(r, cl);
        const hasMissed = cl?.hasMissedTasks || items.some((i) => i.status === 'not_done');
        if (adminFilter === 'pending_approval' && status !== 'pending_approval') return false;
        if (adminFilter === 'needs_revision' && status !== 'needs_revision') return false;
        if (adminFilter === 'approved' && status !== 'approved') return false;
        if (adminFilter === 'missed' && !hasMissed) return false;
        if (adminFilter === 'audited' && !cl?.auditChecked) return false;
      }
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.surahSummary.toLowerCase().includes(q) ||
        r.teacherName.toLowerCase().includes(q) ||
        r.sessionDate.toLowerCase().includes(q) ||
        r.teacherNote.toLowerCase().includes(q)
      );
    });
  }, [
    effectiveReports,
    mergedChecklists,
    searchQuery,
    mode,
    adminFilter,
    teacherFilter,
    periodFilter,
    customDateIso,
    todayIso,
    last7Iso,
    last30Iso,
    monthStartIso,
  ]);

  const { todayReports, earlierReports, earlierPendingCount } = useMemo(() => {
    const today: AcademyReportRecord[] = [];
    const earlier: AcademyReportRecord[] = [];
    let pending = 0;
    for (const rep of filteredReports) {
      const dateKey = (rep.sessionDate || '').trim().slice(0, 10);
      if (dateKey === todayIso) {
        today.push(rep);
      } else {
        earlier.push(rep);
        if (getEffectiveApprovalStatus(rep) === 'pending_approval') {
          pending += 1;
        }
      }
    }
    const sortNewestFirst = (a: AcademyReportRecord, b: AcademyReportRecord) =>
      (b.sessionDate || '').localeCompare(a.sessionDate || '') ||
      (b.updatedAt || 0) - (a.updatedAt || 0);
    today.sort(sortNewestFirst);
    earlier.sort(sortNewestFirst);
    return { todayReports: today, earlierReports: earlier, earlierPendingCount: pending };
  }, [filteredReports, todayIso]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    periodFilter !== 'all' ||
    (mode === 'admin' && (adminFilter !== 'all' || teacherFilter !== 'all'));

  const forceShowEarlier = todayReports.length === 0 || hasActiveFilter;
  const isEarlierOpen = forceShowEarlier || earlierExpanded;
  const visibleEarlierReports = useMemo(
    () => earlierReports.slice(0, visibleEarlierCount),
    [earlierReports, visibleEarlierCount]
  );
  const remainingLocalEarlier = Math.max(0, earlierReports.length - visibleEarlierReports.length);
  const canShowLoadMoreRemote =
    canPaginateArchive &&
    archiveHasMore &&
    periodFilter === 'all' &&
    remainingLocalEarlier === 0 &&
    (academyReports.length >= 120 || archiveCursorDoc !== null);

  const getSupervisorNoteValue = (repId: string) => {
    if (Object.prototype.hasOwnProperty.call(supervisorDrafts, repId)) {
      return supervisorDrafts[repId];
    }
    return mergedChecklists[repId]?.supervisorNote ?? '';
  };

  const getAuditDraft = (repId: string) => {
    if (Object.prototype.hasOwnProperty.call(auditDrafts, repId)) {
      return auditDrafts[repId];
    }
    const cl = mergedChecklists[repId];
    return {
      checked: Boolean(cl?.auditChecked),
      note: cl?.auditNote ?? '',
    };
  };

  const handleApproval = async (
    rep: AcademyReportRecord,
    nextStatus: ReportApprovalStatus,
    inModal = true
  ) => {
    if (!user?.email) return;
    setBusyReportId(rep.id);
    try {
      const noteText = getSupervisorNoteValue(rep.id);
      await updateReportApprovalStatus(rep.id, nextStatus, user.email, noteText);
      // Mirror immediately inside archivedReports if this doc sits outside the live 120 feed
      setArchivedReports((prev) =>
        prev.some((item) => item.id === rep.id)
          ? prev.map((item) =>
              item.id === rep.id ? { ...item, approvalStatus: nextStatus } : item
            )
          : prev
      );
      showToast(
        'success',
        nextStatus === 'approved'
          ? 'تم اعتماد التقرير وإرساله فوراً لحساب ولي الأمر.'
          : 'تم إعادة التقرير للمعلم مع ملاحظة التعديل.',
        inModal
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذّر تحديث حالة الاعتماد.',
        inModal
      );
    } finally {
      setBusyReportId(null);
    }
  };

  const handleSaveAudit = async (rep: AcademyReportRecord) => {
    if (!user?.email) return;
    const cl = mergedChecklists[rep.id];
    if (!cl) {
      showToast('error', 'لا توجد قائمة مهام منفصلة مسجلة لهذا التقرير القديم.', true);
      return;
    }
    const draft = getAuditDraft(rep.id);
    setBusyAuditId(rep.id);
    try {
      await updateReportChecklistAudit(
        rep.id,
        { auditChecked: draft.checked, auditNote: draft.note },
        user.email
      );
      setExtraChecklists((prev) => ({
        ...prev,
        [rep.id]: {
          ...cl,
          auditChecked: draft.checked,
          auditNote: draft.note,
          auditByEmail: user.email || '',
          auditAt: Date.now(),
        },
      }));
      showToast('success', 'تم حفظ ملاحظة مراجعة السماع العشوائي بنجاح.', true);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذّر حفظ مراجعة السماع.',
        true
      );
    } finally {
      setBusyAuditId(null);
    }
  };

  const filterOptions: ReadonlyArray<{ id: AdminFilterKey; label: string; count: number }> = [
    { id: 'all', label: 'الكل', count: counts.all },
    { id: 'pending_approval', label: 'بانتظار الاعتماد', count: counts.pending_approval },
    { id: 'missed', label: 'فيها تقصير', count: counts.missed },
    { id: 'needs_revision', label: 'مطلوب مراجعة', count: counts.needs_revision },
    { id: 'approved', label: 'معتمدة', count: counts.approved },
    { id: 'audited', label: 'تم سماعها', count: counts.audited },
  ];

  const renderStatusPill = (status: ReportApprovalStatus) => (
    <span
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold ${
        status === 'approved'
          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80'
          : status === 'needs_revision'
            ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300/80'
            : 'bg-sky-50 text-[#0032C4] ring-1 ring-sky-200'
      }`}
    >
      {status === 'approved' ? (
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      ) : status === 'needs_revision' ? (
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{APPROVAL_STATUS_LABELS[status]}</span>
    </span>
  );

  return (
    <div className="space-y-4">
      {/* Compact Executive Toolbar */}
      <div className="rounded-[20px] bg-white p-3.5 shadow-[0_12px_28px_-14px_rgba(0,16,74,0.3)] sm:p-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  mode === 'student'
                    ? 'ابحث بالسورة أو التاريخ...'
                    : 'ابحث بالطالب أو السورة أو المعلم...'
                }
                className="w-full rounded-xl border border-[#C9DBFA] bg-[#F7FAFF] py-2 pl-3 pr-9 text-[12.5px] font-semibold text-[#0A192F] transition focus:border-[#0047FF] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as PeriodFilterKey)}
                aria-label="تصفية حسب الفترة الزمنية"
                className="rounded-xl border border-[#C9DBFA] bg-[#F7FAFF] px-3 py-2 text-[12px] font-bold text-[#00238F] focus:border-[#0047FF] focus:bg-white focus:outline-none"
              >
                <option value="all">كل الفترات</option>
                <option value="today">اليوم فقط</option>
                <option value="last7">آخر ٧ أيام</option>
                <option value="last30">آخر ٣٠ يوم</option>
                <option value="this_month">هذا الشهر</option>
                <option value="custom">تاريخ محدد</option>
              </select>

              {periodFilter === 'custom' && (
                <input
                  type="date"
                  value={customDateIso}
                  onChange={(e) => setCustomDateIso(e.target.value)}
                  aria-label="اختيار تاريخ محدد"
                  className="rounded-xl border border-[#C9DBFA] bg-[#F7FAFF] px-2.5 py-1.5 text-[12px] font-bold tabular-nums text-[#00238F] focus:border-[#0047FF] focus:bg-white focus:outline-none"
                />
              )}

              {mode === 'admin' && teacherOptions.length > 1 && (
                <select
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  aria-label="تصفية حسب المعلم"
                  className="rounded-xl border border-[#C9DBFA] bg-[#F7FAFF] px-3 py-2 text-[12px] font-bold text-[#00238F] focus:border-[#0047FF] focus:bg-white focus:outline-none"
                >
                  <option value="all">كل المعلمين</option>
                  {teacherOptions.map((t) => (
                    <option key={t.label} value={t.label}>
                      {t.label} ({toArabicDigits(t.count)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 lg:justify-end">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tabular-nums text-slate-600">
              {loadingPeriodRange && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0032C4]" aria-hidden="true" />
              )}
              <span>
                النتائج:{' '}
                <strong className="text-[#0032C4]">
                  {toArabicDigits(filteredReports.length)}
                </strong>
                {canPaginateArchive &&
                  archiveHasMore &&
                  periodFilter === 'all' &&
                  (academyReports.length >= 120 || archiveCursorDoc !== null) && (
                  <span className="text-slate-400"> +</span>
                )}
              </span>
            </span>

            {/* View mode toggle: Cards vs Compact Table (ideal for scanning 600+ reports) */}
            <div
              className="inline-flex items-center rounded-xl border border-[#D4E3FA] bg-[#F4F8FF] p-0.5"
              role="group"
              aria-label="طريقة عرض التقارير"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-extrabold transition ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#0032C4] shadow-2xs'
                    : 'text-slate-600 hover:text-[#00238F]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>بطاقات</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-extrabold transition ${
                  viewMode === 'table'
                    ? 'bg-white text-[#0032C4] shadow-2xs'
                    : 'text-slate-600 hover:text-[#00238F]'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>جدول</span>
              </button>
            </div>

            {onCreateNewReport && mode !== 'student' && (
              <button
                type="button"
                onClick={onCreateNewReport}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-3.5 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:brightness-110"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>إنشاء تقرير</span>
              </button>
            )}
          </div>
        </div>

        {mode === 'admin' && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#EDF3FC] pt-2.5">
            {filterOptions.map((opt) => {
              const active = adminFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAdminFilter(opt.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold transition ${
                    active
                      ? 'bg-[#0032C4] text-white shadow-xs'
                      : 'bg-[#F4F8FF] text-[#00238F] hover:bg-[#E4EEFF]'
                  }`}
                >
                  {opt.label}{' '}
                  <span className={active ? 'text-blue-100' : 'text-slate-500'}>
                    ({toArabicDigits(opt.count)})
                  </span>
                </button>
              );
            })}
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setAdminFilter('all');
                  setTeacherFilter('all');
                  setPeriodFilter('all');
                }}
                className="mr-auto cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold text-rose-700 hover:bg-rose-50"
              >
                مسح التصفية
              </button>
            )}
          </div>
        )}
      </div>

      {globalNotice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-[13px] font-bold ${
            globalNotice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{globalNotice.text}</span>
        </div>
      )}

      {/* Clean Grouped Report Cards / High-Density Table: Today First + Earlier Days Paginated */}
      {(() => {
        const renderCompactCard = (rep: AcademyReportRecord, isTodayCard: boolean) => {
          const status = getEffectiveApprovalStatus(rep);
          const checklistRec = mergedChecklists[rep.id];
          const checklistItems = getEffectiveChecklistItems(rep, checklistRec);
          const missedCount = checklistItems.filter((t) => t.status === 'not_done').length;
          const effectiveTrack = checklistRec?.track || rep.track || 'memorization';
          const isExportingThis = exportingPdfId === rep.id;
          const nextTaskText = [rep.nextHifz, rep.nextReview]
            .map((v) => (v || '').trim())
            .filter(Boolean)
            .join(' · ');
          const structuredRows: Array<{ label: string; value: string; labelColor: string }> = [];
          if (rep.newHifzToday?.trim()) {
            structuredRows.push({
              label: 'الحفظ',
              value: rep.newHifzToday,
              labelColor: 'text-[#0032C4]',
            });
          }
          if (rep.reviewToday?.trim()) {
            structuredRows.push({
              label: 'المراجعة',
              value: rep.reviewToday,
              labelColor: 'text-[#057D56]',
            });
          }
          if (nextTaskText) {
            structuredRows.push({
              label: 'الواجب',
              value: nextTaskText,
              labelColor: 'text-amber-800',
            });
          }
          const hasFooterAlerts =
            rep.mistakesMeta.length > 0 ||
            (mode === 'admin' && (missedCount > 0 || Boolean(checklistRec?.auditChecked)));

          const accentBarClass =
            mode === 'student'
              ? 'from-[#0032C4] via-[#2B66F6] to-[#6FA0FF]'
              : status === 'approved'
                ? 'from-emerald-600 via-emerald-500 to-teal-400'
                : status === 'needs_revision'
                  ? 'from-amber-500 via-amber-400 to-orange-300'
                  : 'from-[#0032C4] via-[#0047FF] to-[#5B8EFF]';

          const cardBorderClass = isTodayCard
            ? 'border-[#C9DCF9] hover:border-[#8DB4F3] shadow-[0_10px_24px_-14px_rgba(0,22,102,0.22)] hover:shadow-[0_14px_30px_-14px_rgba(0,22,102,0.28)]'
            : 'border-[#DCE6F5] hover:border-[#B6CEF7] shadow-[0_6px_18px_-14px_rgba(0,18,86,0.16)] hover:shadow-[0_12px_24px_-14px_rgba(0,22,102,0.22)]';

          const dateLabel = isTodayCard
            ? 'اليوم'
            : formatArabicShortSessionDate(rep.sessionDate);

          return (
            <article
              key={rep.id}
              className={`group relative flex flex-col overflow-hidden rounded-[18px] border bg-white transition duration-200 ${cardBorderClass}`}
            >
              <span
                aria-hidden="true"
                className={`h-[3px] w-full shrink-0 bg-gradient-to-l ${accentBarClass}`}
              />

              {/* 1. Compact Card Body */}
              <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[14.5px] font-extrabold ${
                        mode === 'student'
                          ? 'bg-[#EEF4FF] text-[#0032C4]'
                          : status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                            : status === 'needs_revision'
                              ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/70'
                              : 'bg-gradient-to-br from-[#EEF4FF] to-[#DDEAFF] text-[#00238F] ring-1 ring-[#C9DDFB]'
                      }`}
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {mode === 'student' ? (
                        <BookOpen className="h-4 w-4" />
                      ) : (
                        getStudentInitial(rep.studentName)
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3
                        className="truncate text-[15px] font-extrabold leading-tight text-[#00238F]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {mode === 'student'
                          ? rep.surahSummary || 'تقرير حصة دراسية'
                          : rep.studentName}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                        <span
                          className={`tabular-nums ${
                            isTodayCard ? 'font-extrabold text-[#0032C4]' : ''
                          }`}
                        >
                          {dateLabel}
                        </span>
                        {rep.teacherName && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">•</span>
                            <span className="truncate">{rep.teacherName}</span>
                          </>
                        )}
                        {mode !== 'student' && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">•</span>
                            <span className="truncate text-slate-600">
                              {CHECKLIST_TRACK_LABELS[effectiveTrack]}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {mode !== 'student' ? (
                      <>
                        {renderStatusPill(status)}
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold ${getRatingChipClasses(rep.overallRating)}`}
                        >
                          {RATING_LABELS[rep.overallRating] || 'ممتاز'}
                        </span>
                      </>
                    ) : (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${getRatingChipClasses(rep.overallRating)}`}
                      >
                        {RATING_LABELS[rep.overallRating] || 'ممتاز'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Compact Summary Rows */}
                <div className="rounded-xl border border-[#E6EFFC] bg-[#F8FBFF] px-3 py-2 text-[12px]">
                  {structuredRows.length > 0 ? (
                    <div className="divide-y divide-[#E9F0FC]">
                      {structuredRows.map((row) => (
                        <div
                          key={row.label}
                          className="grid grid-cols-[58px_minmax(0,1fr)] items-baseline gap-2 py-1 first:pt-0 last:pb-0"
                        >
                          <span className={`text-[11px] font-extrabold ${row.labelColor}`}>
                            {row.label}
                          </span>
                          <span
                            className="truncate text-[12.5px] font-semibold text-[#0A192F]"
                            style={{ fontFamily: 'var(--font-quran)' }}
                            title={row.value}
                          >
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="truncate font-bold text-slate-600">
                      {rep.surahSummary || 'تقرير حصة مكتمل'}
                    </div>
                  )}
                </div>

                {hasFooterAlerts && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rep.mistakesMeta.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[10.5px] font-extrabold text-rose-700 ring-1 ring-rose-200/70">
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        <span>{toArabicDigits(rep.mistakesMeta.length)} موضع</span>
                      </span>
                    )}
                    {mode === 'admin' && missedCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[10.5px] font-extrabold text-rose-800">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>تقصير ({toArabicDigits(missedCount)})</span>
                      </span>
                    )}
                    {mode === 'admin' && checklistRec?.auditChecked && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[10.5px] font-extrabold text-violet-900 ring-1 ring-violet-200/80">
                        <Headphones className="h-3 w-3" aria-hidden="true" />
                        <span>تم السماع</span>
                      </span>
                    )}
                  </div>
                )}

                {mode === 'teacher' && status === 'needs_revision' && checklistRec?.supervisorNote && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-bold text-amber-950">
                    ملاحظة الإدارة: {checklistRec.supervisorNote}
                  </div>
                )}
              </div>

              {/* 2. Sleek Action Footer */}
              <div className="mt-auto flex items-center gap-2 border-t border-[#E6EFFC] bg-[#F9FBFF] px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenPreview(rep)}
                  className={`inline-flex h-8.5 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[12px] font-extrabold transition ${
                    mode === 'admin' && status !== 'approved'
                      ? 'bg-gradient-to-l from-[#0032C4] to-[#0047FF] text-white shadow-2xs hover:brightness-110'
                      : 'bg-[#EBF2FF] text-[#0032C4] ring-1 ring-[#D4E3FC] hover:bg-[#DCE9FF]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {mode === 'admin' && status !== 'approved' ? 'معاينة واعتماد' : 'معاينة'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isExportingThis}
                  onClick={() => void handleDownloadPdf(rep, false)}
                  className="inline-flex h-8.5 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#C9DBFA] bg-white px-3 text-[12px] font-extrabold text-[#00238F] transition hover:border-[#9EBDF4] hover:bg-[#F3F8FF] disabled:opacity-60"
                >
                  {isExportingThis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isExportingThis ? '...' : 'PDF'}</span>
                </button>
              </div>
            </article>
          );
        };

        const renderCompactTable = (items: AcademyReportRecord[], isTodayGroup: boolean) => (
          <div className="overflow-hidden rounded-[18px] border border-[#DCE6F5] bg-white shadow-[0_8px_22px_-14px_rgba(0,18,86,0.2)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-right text-[12.5px]">
                <thead className="border-b border-[#E6EFFC] bg-[#F5F9FF] text-[11.5px] font-extrabold text-[#00238F]">
                  <tr>
                    <th className="px-4 py-2.5">
                      {mode === 'student' ? 'الموضوع / السورة' : 'الطالب'}
                    </th>
                    <th className="px-3 py-2.5">التاريخ</th>
                    {mode !== 'student' && <th className="px-3 py-2.5">المعلم</th>}
                    {mode !== 'student' && <th className="px-3 py-2.5">المسار</th>}
                    <th className="px-3 py-2.5">التقييم</th>
                    {mode !== 'student' && <th className="px-3 py-2.5">الحالة</th>}
                    <th className="px-3 py-2.5">ملاحظات</th>
                    <th className="px-4 py-2.5 text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3FC]">
                  {items.map((rep) => {
                    const status = getEffectiveApprovalStatus(rep);
                    const checklistRec = mergedChecklists[rep.id];
                    const checklistItems = getEffectiveChecklistItems(rep, checklistRec);
                    const missedCount = checklistItems.filter((t) => t.status === 'not_done').length;
                    const effectiveTrack = checklistRec?.track || rep.track || 'memorization';
                    const isExportingThis = exportingPdfId === rep.id;
                    return (
                      <tr key={rep.id} className="transition hover:bg-[#F7FAFF]">
                        <td className="px-4 py-2.5">
                          <div className="font-extrabold text-[#00238F]">
                            {mode === 'student'
                              ? rep.surahSummary || 'تقرير حصة'
                              : rep.studentName}
                          </div>
                          {mode !== 'student' && rep.newHifzToday?.trim() && (
                            <div
                              className="max-w-[200px] truncate text-[11.5px] font-medium text-slate-500"
                              style={{ fontFamily: 'var(--font-quran)' }}
                            >
                              {rep.newHifzToday}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[12px] font-semibold tabular-nums text-slate-600">
                          {isTodayGroup ? (
                            <span className="font-extrabold text-[#0032C4]">اليوم</span>
                          ) : (
                            formatArabicShortSessionDate(rep.sessionDate)
                          )}
                        </td>
                        {mode !== 'student' && (
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-700">
                            {rep.teacherName || '—'}
                          </td>
                        )}
                        {mode !== 'student' && (
                          <td className="whitespace-nowrap px-3 py-2.5 text-[11.5px] font-semibold text-slate-600">
                            {CHECKLIST_TRACK_LABELS[effectiveTrack]}
                          </td>
                        )}
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-extrabold ${getRatingChipClasses(rep.overallRating)}`}
                          >
                            {RATING_LABELS[rep.overallRating] || 'ممتاز'}
                          </span>
                        </td>
                        {mode !== 'student' && (
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {renderStatusPill(status)}
                          </td>
                        )}
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {rep.mistakesMeta.length > 0 && (
                              <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-extrabold text-rose-700">
                                {toArabicDigits(rep.mistakesMeta.length)} موضع
                              </span>
                            )}
                            {mode === 'admin' && missedCount > 0 && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-rose-800">
                                تقصير {toArabicDigits(missedCount)}
                              </span>
                            )}
                            {mode === 'admin' && checklistRec?.auditChecked && (
                              <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10.5px] font-extrabold text-violet-900">
                                سُمِع
                              </span>
                            )}
                            {rep.mistakesMeta.length === 0 &&
                              (mode !== 'admin' || (missedCount === 0 && !checklistRec?.auditChecked)) && (
                                <span className="text-slate-300">—</span>
                              )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-left">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenPreview(rep)}
                              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11.5px] font-extrabold transition ${
                                mode === 'admin' && status !== 'approved'
                                  ? 'bg-[#0032C4] text-white hover:bg-[#0028A3]'
                                  : 'bg-[#EBF2FF] text-[#0032C4] hover:bg-[#DCE9FF]'
                              }`}
                            >
                              {mode === 'admin' && status !== 'approved' ? 'اعتماد' : 'معاينة'}
                            </button>
                            <button
                              type="button"
                              disabled={isExportingThis}
                              onClick={() => void handleDownloadPdf(rep, false)}
                              className="cursor-pointer rounded-lg border border-[#C9DBFA] bg-white px-2 py-1.5 text-[11.5px] font-extrabold text-[#00238F] hover:bg-[#F3F8FF] disabled:opacity-60"
                              aria-label="تنزيل PDF"
                            >
                              {isExportingThis ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );

        const renderReportGroup = (items: AcademyReportRecord[], isTodayGroup: boolean) =>
          viewMode === 'table' ? (
            renderCompactTable(items, isTodayGroup)
          ) : (
            <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {items.map((rep) => renderCompactCard(rep, isTodayGroup))}
            </div>
          );

        if (filteredReports.length === 0) {
          return (
            <div className="rounded-[20px] bg-white px-6 py-12 text-center shadow-[0_12px_28px_-14px_rgba(0,16,74,0.3)]">
              <ClipboardCheck className="mx-auto mb-3 h-9 w-9 text-[#0047FF]/35" aria-hidden="true" />
              <div
                className="text-[17px] font-extrabold text-[#00238F]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hasActiveFilter
                  ? 'لا توجد تقارير مطابقة للبحث أو التصفية'
                  : mode === 'student'
                    ? 'لا توجد تقارير معتمدة لك حتى الآن'
                    : 'لا توجد تقارير مسجّلة بعد'}
              </div>
              <p className="mx-auto mt-1.5 max-w-md text-[13px] text-slate-600">
                {mode === 'student'
                  ? 'عندما يرسل معلمك تقرير الحصة وتتم مراجعته واعتماده من الإدارة سيظهر هنا فوراً مع إمكانية معاينته وتنزيله PDF.'
                  : 'عند تنزيل أي تقرير كملف PDF من الحصة، يصل تلقائياً هنا مع صور الآيات المعلّمة بالقلم للمراجعة والاعتماد.'}
              </p>
              {canPaginateArchive &&
                archiveHasMore &&
                periodFilter === 'all' &&
                (academyReports.length >= 120 || archiveCursorDoc !== null) && (
                <button
                  type="button"
                  disabled={loadingOlderArchive}
                  onClick={() => void handleLoadOlderFromArchive()}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#EBF2FF] px-4 py-2 text-[12.5px] font-extrabold text-[#0032C4] hover:bg-[#DCE9FF] disabled:opacity-60"
                >
                  {loadingOlderArchive && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>بحث في تقارير أقدم من الأرشيف</span>
                </button>
              )}
            </div>
          );
        }

        return (
          <div className="space-y-5">
            {/* Section 1: Today's Reports (Always prominent on top) */}
            {periodFilter !== 'custom' && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C9DCF9] bg-white/95 px-4 py-2.5 shadow-[0_8px_22px_-16px_rgba(0,22,102,0.3)]">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] text-white shadow-xs">
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="leading-tight">
                      <h3
                        className="text-[15px] font-extrabold text-[#00238F]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        تقارير اليوم
                      </h3>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {formatArabicSessionDate(todayIso)}
                      </span>
                    </div>
                  </div>
                  <span className="rounded-lg bg-[#EBF2FF] px-2.5 py-1 text-[11.5px] font-extrabold tabular-nums text-[#0032C4]">
                    {toArabicDigits(todayReports.length)} تقرير
                  </span>
                </div>

                {todayReports.length > 0 ? (
                  renderReportGroup(todayReports, true)
                ) : (
                  <div className="rounded-[18px] border border-dashed border-[#BFD4F6] bg-white/85 px-5 py-5 text-center text-[12.5px] font-semibold text-slate-600">
                    لا توجد تقارير مسجّلة لليوم حتى الآن — تظهر تقارير الأيام السابقة بالأسفل.
                  </div>
                )}
              </section>
            )}

            {/* Section 2: Earlier Days (All grouped together calmly underneath + paginated for 600+) */}
            {earlierReports.length > 0 && (
              <section className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!forceShowEarlier) setEarlierExpanded((prev) => !prev);
                  }}
                  aria-expanded={isEarlierOpen}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border border-[#DCE6F5] bg-[#F6F9FF]/95 px-4 py-2.5 text-right transition ${
                    forceShowEarlier
                      ? 'cursor-default'
                      : 'cursor-pointer hover:border-[#B8CEF2] hover:bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-200/75 text-slate-700">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3
                      className="text-[14.5px] font-extrabold text-slate-800"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {periodFilter === 'custom'
                        ? `تقارير ${formatArabicSessionDate(customDateIso)}`
                        : 'الأيام السابقة'}
                    </h3>
                    <span className="rounded-lg bg-white px-2.5 py-0.5 text-[11.5px] font-extrabold tabular-nums text-slate-600 ring-1 ring-slate-200">
                      {toArabicDigits(earlierReports.length)}
                    </span>
                    {mode === 'admin' && earlierPendingCount > 0 && !isEarlierOpen && (
                      <span className="rounded-lg bg-sky-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0032C4] ring-1 ring-sky-200">
                        {toArabicDigits(earlierPendingCount)} بانتظار الاعتماد
                      </span>
                    )}
                  </div>

                  {!forceShowEarlier && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-[#0032C4]">
                      <span>{isEarlierOpen ? 'طي' : 'عرض الكل'}</span>
                      {isEarlierOpen ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                  )}
                </button>

                {isEarlierOpen && (
                  <>
                    {renderReportGroup(visibleEarlierReports, false)}

                    {(remainingLocalEarlier > 0 || canShowLoadMoreRemote) && (
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        {remainingLocalEarlier > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleEarlierCount((prev) => prev + EARLIER_PAGE_STEP)
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9DBFA] bg-white px-4 py-2 text-[12.5px] font-extrabold text-[#0032C4] shadow-2xs transition hover:bg-[#F3F8FF]"
                          >
                            <span>
                              عرض {toArabicDigits(Math.min(EARLIER_PAGE_STEP, remainingLocalEarlier))}{' '}
                              تقريراً إضافياً ({toArabicDigits(remainingLocalEarlier)} متبقي)
                            </span>
                          </button>
                        )}
                        {canShowLoadMoreRemote && (
                          <button
                            type="button"
                            disabled={loadingOlderArchive}
                            onClick={() => void handleLoadOlderFromArchive()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-4 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                          >
                            {loadingOlderArchive && (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            )}
                            <span>
                              {loadingOlderArchive
                                ? 'جاري تحميل الأقدم...'
                                : 'تحميل تقارير أقدم من الأرشيف'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        );
      })()}

      {/* ==============================================================
          FULL REPORT REVIEW & PREVIEW MODAL
          (Admin sees marked ayahs + checklist + approval + audit;
           Teacher sees marked ayahs + checklist + supervisor note;
           Student sees clean official report + marked ayahs + PDF!)
         ============================================================== */}
      {activeReport &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={`معاينة تقرير ${activeReport.studentName}`}
            className="fixed inset-0 z-[120] flex flex-col bg-[#00103D]/70 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveReportId(null);
            }}
          >
            {/* Sticky Modal Header */}
            <header className="flex shrink-0 flex-nowrap items-center justify-between gap-2.5 border-b border-white/15 bg-[#001B6B] px-3.5 pb-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] text-white shadow-md sm:gap-3 sm:px-6 sm:py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2
                    className="truncate text-[15px] font-extrabold text-white sm:text-[17px]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {mode === 'student'
                      ? activeReport.surahSummary || 'تقرير الحصة'
                      : `معاينة تقرير: ${activeReport.studentName}`}
                  </h2>
                  {mode !== 'student' && (
                    <span className="hidden sm:inline-flex">
                      {renderStatusPill(getEffectiveApprovalStatus(activeReport))}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11.5px] font-semibold text-blue-100/90 sm:text-[12px]">
                  {formatArabicShortSessionDate(activeReport.sessionDate)} · {activeReport.teacherName || 'المعلم'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={exportingPdfId === activeReport.id}
                  onClick={() => void handleDownloadPdf(activeReport, true)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-3 text-[12px] font-extrabold text-[#00238F] shadow-xs transition hover:bg-[#EEF4FF] disabled:opacity-60 sm:px-4 sm:text-[12.5px]"
                >
                  {exportingPdfId === activeReport.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  )}
                  <span>
                    {exportingPdfId === activeReport.id ? 'جاري التجهيز...' : 'تنزيل PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveReportId(null)}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/25"
                  aria-label="إغلاق المعاينة"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 sm:p-6">
              {modalNotice && (
                <div
                  className={`mx-auto mb-4 flex max-w-6xl items-center gap-2 rounded-xl border px-4 py-3 text-[13px] font-bold shadow-sm ${
                    modalNotice.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{modalNotice.text}</span>
                </div>
              )}

              {(() => {
                const status = getEffectiveApprovalStatus(activeReport);
                const checklistRec = mergedChecklists[activeReport.id];
                const checklistItems = getEffectiveChecklistItems(activeReport, checklistRec);
                const doneCount = checklistItems.filter((t) => t.status === 'done').length;
                const effectiveTrack = checklistRec?.track || activeReport.track || 'memorization';
                const auditDraft = getAuditDraft(activeReport.id);

                return (
                  <div
                    className={`mx-auto grid gap-5 ${
                      mode === 'student'
                        ? 'max-w-[840px]'
                        : 'max-w-[1320px] xl:grid-cols-[minmax(0,1fr)_360px]'
                    }`}
                  >
                    {/* Main Column: Branded Report Sheet WITH Marked Mushaf Ayah Images */}
                    <div className="min-w-0">
                      <PrintableAcademyReportSheet
                        report={activeReport}
                        assets={assetsCache[activeReport.id]?.assets ?? null}
                        loadingAssets={loadingAssetsId === activeReport.id}
                        onZoomImage={(src, caption) => setZoomedImage({ src, caption })}
                        onJumpToMushaf={
                          onOpenMushaf
                            ? (pageNum, surahId, ayahNum) => {
                                requestJumpToMushafAyah(pageNum, surahId, ayahNum);
                                setActiveReportId(null);
                                onOpenMushaf();
                              }
                            : undefined
                        }
                      />
                    </div>

                    {/* Side Column: Internal Checklist + Approval + Audit (Admin/Teacher ONLY) */}
                    {mode !== 'student' && (
                      <aside className="space-y-4">
                        {/* Internal Checklist */}
                        {checklistItems.length > 0 && (
                          <section className="rounded-[20px] border border-[#DCE7FA] bg-white p-4.5 shadow-sm">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-[#00238F]">
                                <ClipboardCheck className="h-4 w-4 text-[#0047FF]" aria-hidden="true" />
                                <span>المهام الداخلية ({CHECKLIST_TRACK_LABELS[effectiveTrack]})</span>
                              </span>
                              <span className="rounded-lg bg-[#EEF4FF] px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-[#0032C4]">
                                {toArabicDigits(doneCount)} / {toArabicDigits(checklistItems.length)}
                              </span>
                            </div>
                            <p className="mb-2.5 text-[11.5px] font-semibold text-slate-500">
                              مفصولة تماماً عن ولي الأمر ولا تظهر في ملف الـ PDF.
                            </p>
                            <ul className="space-y-2">
                              {checklistItems.map((task) => (
                                <li
                                  key={task.id}
                                  className={`rounded-xl border px-3 py-2.5 text-[12.5px] ${
                                    task.status === 'not_done'
                                      ? 'border-rose-200 bg-rose-50/65'
                                      : 'border-[#E6EFFC] bg-[#F9FBFF]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-[#0A192F]">{task.label}</span>
                                    {task.status === 'done' ? (
                                      <span className="inline-flex shrink-0 items-center gap-1 font-extrabold text-emerald-700">
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>تم</span>
                                      </span>
                                    ) : task.status === 'not_done' ? (
                                      <span className="inline-flex shrink-0 items-center gap-1 font-extrabold text-rose-700">
                                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>لم يتم</span>
                                      </span>
                                    ) : (
                                      <span className="shrink-0 font-semibold text-slate-400">
                                        —
                                      </span>
                                    )}
                                  </div>
                                  {task.status === 'not_done' && task.reason && (
                                    <p className="mt-1 text-[12px] font-semibold text-rose-800">
                                      السبب: {task.reason}
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </section>
                        )}

                        {mode === 'teacher' && checklistRec?.supervisorNote && (
                          <section className="rounded-[20px] border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-950 shadow-sm">
                            <div className="font-extrabold">ملاحظة الإدارة على التقرير:</div>
                            <p className="mt-1 font-semibold leading-relaxed">
                              {checklistRec.supervisorNote}
                            </p>
                          </section>
                        )}

                        {/* Admin Approval Decision Box */}
                        {mode === 'admin' && (
                          <section className="rounded-[20px] border border-[#CFE0FB] bg-white p-4.5 shadow-sm">
                            <div className="mb-2 flex items-center gap-1.5 text-[14px] font-extrabold text-[#00238F]">
                              <CheckCircle2 className="h-4 w-4 text-[#0047FF]" aria-hidden="true" />
                              <span>قرار الاعتماد وإرسال التقرير</span>
                            </div>
                            <p className="mb-2.5 text-[12px] font-medium text-slate-500">
                              عند الاعتماد يصل التقرير فوراً لحساب ولي الأمر مع إمكانية تنزيل الـ PDF بصور الآيات المعلّمة.
                            </p>
                            <textarea
                              rows={3}
                              value={getSupervisorNoteValue(activeReport.id)}
                              onChange={(e) =>
                                setSupervisorDrafts((prev) => ({
                                  ...prev,
                                  [activeReport.id]: e.target.value.slice(0, 1000),
                                }))
                              }
                              placeholder="اكتب ملاحظة للمعلم (في حال طلب تعديل أو متابعة تقصير)..."
                              className="!min-h-[78px] w-full !resize-none !rounded-xl !border !border-[#C9DBFA] !bg-[#F8FBFF] !px-3 !py-2 !text-right !font-sans !text-[12.5px] !font-medium !leading-relaxed !text-[#0A192F] focus:!border-[#0047FF] focus:!bg-white focus:outline-none"
                            />
                            <div className="mt-3 flex flex-col gap-2">
                              <button
                                type="button"
                                disabled={busyReportId === activeReport.id || status === 'approved'}
                                onClick={() => void handleApproval(activeReport, 'approved', true)}
                                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-[13px] font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-55"
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                                <span>
                                  {status === 'approved'
                                    ? 'تم الاعتماد والإرسال لولي الأمر'
                                    : 'اعتماد وإرسال لولي الأمر'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={busyReportId === activeReport.id}
                                onClick={() =>
                                  void handleApproval(activeReport, 'needs_revision', true)
                                }
                                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-[12.5px] font-extrabold text-amber-900 transition hover:bg-amber-100 disabled:opacity-55"
                              >
                                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                <span>طلب تعديل من المعلم</span>
                              </button>
                            </div>
                          </section>
                        )}

                        {/* Admin Random-Listening Audit Box */}
                        {mode === 'admin' && (
                          <section className="rounded-[20px] border border-violet-200 bg-white p-4.5 shadow-sm">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-violet-950">
                                <Headphones className="h-4 w-4 text-violet-700" aria-hidden="true" />
                                <span>مراجعة السماع العشوائي</span>
                              </span>
                              {checklistRec?.auditAt && (
                                <span className="text-[11px] font-bold text-violet-700">
                                  {formatShortDate(checklistRec.auditAt)}
                                </span>
                              )}
                            </div>
                            <label className="mb-2.5 flex cursor-pointer items-center gap-2 rounded-xl bg-violet-50/75 px-3 py-2 text-[12.5px] font-bold text-violet-950">
                              <input
                                type="checkbox"
                                checked={auditDraft.checked}
                                onChange={(e) =>
                                  setAuditDrafts((prev) => ({
                                    ...prev,
                                    [activeReport.id]: {
                                      ...auditDraft,
                                      checked: e.target.checked,
                                    },
                                  }))
                                }
                                className="h-4 w-4 rounded border-violet-300 text-violet-700 focus:ring-violet-500"
                              />
                              <span>تم سماع الحصة ومطابقة التقرير والمهام</span>
                            </label>
                            <textarea
                              rows={2}
                              value={auditDraft.note}
                              onChange={(e) =>
                                setAuditDrafts((prev) => ({
                                  ...prev,
                                  [activeReport.id]: {
                                    ...auditDraft,
                                    note: e.target.value.slice(0, 1000),
                                  },
                                }))
                              }
                              placeholder="ملاحظة سرية عن مدى تنفيذ المعلم لما كُتب..."
                              className="!min-h-[68px] w-full !resize-none !rounded-xl !border !border-violet-200 !bg-[#FAF8FF] !px-3 !py-2 !text-right !font-sans !text-[12.5px] !font-medium !leading-relaxed !text-[#0A192F] focus:!border-violet-500 focus:!bg-white focus:outline-none"
                            />
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-violet-700/85">
                                {checklistRec?.auditByEmail
                                  ? `آخر مراجعة: ${checklistRec.auditByEmail}`
                                  : 'خاصة بالإدارة فقط'}
                              </span>
                              <button
                                type="button"
                                disabled={busyAuditId === activeReport.id || !checklistRec}
                                onClick={() => void handleSaveAudit(activeReport)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-2 text-[12px] font-extrabold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {busyAuditId === activeReport.id ? 'جاري الحفظ...' : 'حفظ المراجعة'}
                                </span>
                              </button>
                            </div>
                          </section>
                        )}
                      </aside>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>,
          document.body
        )}

      {/* Fullscreen Lightbox for Zooming Marked Ayah Images */}
      {zoomedImage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={zoomedImage.caption}
            className="fixed inset-0 z-[140] flex flex-col items-center justify-center bg-[#000B2B]/90 p-4 backdrop-blur-sm"
            onClick={() => setZoomedImage(null)}
          >
            <div className="mb-3 flex w-full max-w-4xl items-center justify-between text-white">
              <span
                className="text-[16px] font-extrabold"
                style={{ fontFamily: 'var(--font-quran)' }}
              >
                {zoomedImage.caption}
              </span>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white/15 hover:bg-white/25"
                aria-label="إغلاق الصورة"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <img
              src={zoomedImage.src}
              alt={zoomedImage.caption}
              className="max-h-[82vh] max-w-full rounded-2xl bg-white object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}

      {/* Hidden Offscreen Branded A4 Sheet for Real On-Demand PDF Download */}
      {exportPayload &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: '-12000px',
              top: 0,
              pointerEvents: 'none',
              zIndex: -1,
            }}
          >
            <PrintableAcademyReportSheet
              ref={offscreenPdfRef}
              report={exportPayload.report}
              assets={exportPayload.assets}
              forPdfExport
            />
          </div>,
          document.body
        )}
    </div>
  );
};

export default AcademyReportsArchive;
