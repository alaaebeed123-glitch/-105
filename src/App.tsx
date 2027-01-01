import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, UserCheck, X } from 'lucide-react';
import {
  clearActiveTeachingStudent,
  useActiveTeachingStudent,
} from './components/students/activeStudentSession';
import { SafaraTypographyLogo } from './components/SafaraTypographyLogo';
import { HeaderSectionsDropdown, type PlatformSectionItem } from './components/HeaderSectionsDropdown';
import { CloudAuthButton } from './firebase/CloudAuthButton';
import { useFirebaseAuth } from './firebase/FirebaseProvider';
import { AcademyAuthGate } from './components/auth/AcademyAuthGate';
import { AcademyLandingPage } from './components/landing/AcademyLandingPage';
import { AdminPortal, type AdminPortalSection } from './components/portal/AdminPortal';
import { TeacherPortal, type TeacherPortalSection } from './components/portal/TeacherPortal';
import { StudentPortal, type StudentPortalSection } from './components/portal/StudentPortal';
import {
  DEMO_STUDENT_PREFIX,
  deleteDemoStudentsAndSchedules,
  hasAnyDemoSchedules,
  hasAnyDemoStudents,
} from './components/portal/demoStudentsSeeder';
import { SilkWaveBackground } from './components/SilkWaveBackground';
import {
  AnnotationProvider,
  AnnotationToolCursor,
  FloatingAnnotationPalette,
  GlobalAnnotationLayer,
  OpticalLaserLayer,
  useAnnotationActions,
} from './components/annotation';
import { PROGRAM_CATALOG } from './data/programCatalog';
import type { ReadingInitialTarget } from './components/reading/ReadingProgram';
import type { BookNavigationTarget } from './components/books/BooksProgram';
import { ReadingUnitsDropdown } from './components/reading/ReadingUnitsDropdown';
import { getReadingUnitById } from './data/platformCurriculum';
import { prefetchAllProgramsOnIdle, prefetchProgram } from './utils/programPrefetch';
import { TajweedTopicDropdown } from './components/tajweed/TajweedTopicDropdown';
import type { TajweedTabId } from './components/tajweed/tajweedConfig';
import type { StudentNavigationRequest } from './components/students/StudentsProgram';
import { playTabSwitch } from './utils/feedbackEffects';
import { ProgramErrorBoundary } from './components/ProgramErrorBoundary';
import ReadingProgram from './components/reading/ReadingProgram';
import MushafView from './components/mushaf/MushafView';
import TajweedProgram from './components/tajweed/TajweedProgram';
import BooksProgram from './components/books/BooksProgram';
import WhiteboardProgram from './components/whiteboard/WhiteboardProgram';
import ReportsProgram from './components/reports/ReportsProgram';
import StudentsProgram from './components/students/StudentsProgram';
import ScheduleProgram from './components/schedule/ScheduleProgram';
import GamesProgram from './components/games/GamesProgram';
import LabProgram from './components/lab/LabProgram';

export type AppView =
  | 'home'
  | 'admin'
  | 'mushaf'
  | 'tajweed'
  | 'reading'
  | 'books'
  | 'whiteboard'
  | 'students'
  | 'schedule'
  | 'reports'
  | 'games'
  | 'lab';

// Student/Parent portal currently exposes Mushaf only.
// Paused until further notice: 'tajweed', 'reading', 'books', 'games', 'lab'.
const STUDENT_ALLOWED_VIEWS = new Set<AppView>([
  'home',
  'mushaf',
]);

const TEACHER_SESSION_LOCKED_VIEWS = new Set<AppView>([
  'mushaf',
  'tajweed',
  'reading',
  'books',
  'whiteboard',
  'games',
  'lab',
]);

const VIEW_PATHS: Record<AppView, string> = {
  home: '/',
  admin: '/admin',
  mushaf: '/mushaf',
  tajweed: '/tajweed',
  reading: '/reading',
  books: '/books',
  whiteboard: '/whiteboard',
  students: '/students',
  schedule: '/schedule',
  reports: '/reports',
  games: '/games',
  lab: '/lab',
};

type PortalRoleMode = 'admin' | 'teacher' | 'student';

interface AppHistorySnapshot {
  view: AppView;
  portal: PortalRoleMode;
  section: string;
  studentId: string | null;
}

const ADMIN_PORTAL_SECTIONS = new Set<AdminPortalSection>([
  'overview',
  'bookings',
  'teachers',
  'students',
  'schedule',
  'attendance',
  'reports',
  'checklists',
  'brand',
  'programs',
]);

const TEACHER_PORTAL_SECTIONS = new Set<TeacherPortalSection>([
  'overview',
  'earnings',
  'programs',
  'students',
  'schedule',
]);

const STUDENT_PORTAL_SECTIONS = new Set<StudentPortalSection>([
  'overview',
  'schedule',
  'reports',
  'homework',
  'programs',
]);

function sanitizeAdminSection(raw: string): AdminPortalSection {
  return ADMIN_PORTAL_SECTIONS.has(raw as AdminPortalSection)
    ? (raw as AdminPortalSection)
    : 'overview';
}

function sanitizeTeacherSection(raw: string): TeacherPortalSection {
  return TEACHER_PORTAL_SECTIONS.has(raw as TeacherPortalSection)
    ? (raw as TeacherPortalSection)
    : 'overview';
}

function sanitizeStudentSection(raw: string): StudentPortalSection {
  return STUDENT_PORTAL_SECTIONS.has(raw as StudentPortalSection)
    ? (raw as StudentPortalSection)
    : 'overview';
}

function readSnapshotFromLocation(): AppHistorySnapshot {
  if (typeof window === 'undefined') {
    return { view: 'home', portal: 'admin', section: 'overview', studentId: null };
  }
  const view = getViewFromPathname(window.location.pathname);
  const params = new URLSearchParams(window.location.search);
  const portalParam = params.get('portal');
  const portal: PortalRoleMode =
    portalParam === 'teacher' || portalParam === 'student' ? portalParam : 'admin';
  const rawSection = params.get('section') || (view === 'admin' ? 'teachers' : 'overview');
  const rawStudent = params.get('student') || null;
  return {
    view,
    portal,
    section: rawSection,
    studentId: rawSection === 'students' ? rawStudent : null,
  };
}

function buildHistoryUrl(snapshot: AppHistorySnapshot, allowPortalParam: boolean): string {
  if (snapshot.view !== 'home') {
    return VIEW_PATHS[snapshot.view];
  }
  const params = new URLSearchParams();
  if (allowPortalParam && snapshot.portal !== 'admin') {
    params.set('portal', snapshot.portal);
  }
  if (snapshot.section && snapshot.section !== 'overview') {
    params.set('section', snapshot.section);
  }
  if (snapshot.section === 'students' && snapshot.studentId) {
    params.set('student', snapshot.studentId);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

function snapshotsEqual(a: AppHistorySnapshot | null, b: AppHistorySnapshot): boolean {
  if (!a) return false;
  return (
    a.view === b.view &&
    a.portal === b.portal &&
    a.section === b.section &&
    (a.studentId ?? null) === (b.studentId ?? null)
  );
}

const PROGRAM_SECTIONS: PlatformSectionItem[] = PROGRAM_CATALOG.map((item) => ({
  id: item.id,
  category: item.category,
  domId: item.navDomId,
  label: item.navLabel,
  keywords: item.keywords,
  icon: item.icon,
}));

function getViewFromPathname(pathname: string): AppView {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/admin') return 'admin';
  if (normalized === '/mushaf') return 'mushaf';
  if (normalized === '/tajweed') return 'tajweed';
  if (normalized === '/reading' || normalized === '/noor-bayan') return 'reading';
  if (normalized === '/books') return 'books';
  if (normalized === '/whiteboard') return 'whiteboard';
  if (normalized === '/games') return 'games';
  if (normalized === '/lab') return 'lab';
  if (normalized === '/students') return 'students';
  if (normalized === '/schedule') return 'schedule';
  if (normalized === '/reports') return 'reports';
  return 'home';
}

// Keep visited programs mounted so switching back to Mushaf or Reading never triggers a full rebuild
const MAX_KEEP_ALIVE_VIEWS = 8;

const TAJWEED_TOPIC_STORAGE_KEY = 'talakah_tajweed_topic_v2';
const TAJWEED_TAB_STORAGE_KEY = 'talakah_tajweed_tab_v2';
const READING_UNIT_STORAGE_KEY = 'talakah_reading_unit_v2';
const VALID_TAJWEED_TOPICS = new Set(['lathawiya', 'noon_meem', 'qalqalah', 'noon_sakinah']);
const VALID_TAJWEED_TABS = new Set<TajweedTabId>(['explain', 'letters', 'words', 'audio', 'apply']);

function loadSavedString(key: string, fallback: string, validSet?: Set<string>): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw && (!validSet || validSet.has(raw))) return raw;
  } catch {
    // Ignore storage issues
  }
  return fallback;
}

function AppContent() {
  const {
    authReady,
    user,
    role,
    roleLoading,
    pendingInviteToken,
    inviteNotice,
    clearInviteNotice,
    academyStudents,
    academyReports,
    academySchedules,
    academySessionLogs,
  } = useFirebaseAuth();
  const { setPaletteOpen, setActiveTool } = useAnnotationActions();

  const isAuthorizedSession = Boolean(authReady && user && !roleLoading && role !== 'unassigned');
  const isStudentRole = role === 'student';
  const isAdminRole = role === 'admin';
  const activeTeachingStudent = useActiveTeachingStudent();

  const initialLocationSnapshot = useMemo(() => readSnapshotFromLocation(), []);
  const [adminPreviewPortal, setAdminPreviewPortal] = useState<PortalRoleMode>(
    () => initialLocationSnapshot.portal
  );
  const [portalSection, setPortalSection] = useState<string>(
    () => initialLocationSnapshot.section
  );
  const [portalStudentId, setPortalStudentId] = useState<string | null>(
    () => initialLocationSnapshot.studentId
  );
  const [adminPreviewStudentId, setAdminPreviewStudentId] = useState<string | null>(null);
  const lastCommittedHistoryRef = useRef<AppHistorySnapshot | null>(null);

  const commitHistorySnapshot = useCallback(
    (snapshot: AppHistorySnapshot, mode: 'push' | 'replace' = 'push') => {
      if (typeof window === 'undefined') return;
      const normalized: AppHistorySnapshot = {
        view: snapshot.view,
        portal: isAdminRole ? snapshot.portal : isStudentRole ? 'student' : 'teacher',
        section: snapshot.section || 'overview',
        studentId: snapshot.section === 'students' ? (snapshot.studentId ?? null) : null,
      };
      if (mode === 'push' && snapshotsEqual(lastCommittedHistoryRef.current, normalized)) {
        return;
      }
      const nextUrl = buildHistoryUrl(normalized, isAdminRole);
      if (mode === 'replace') {
        window.history.replaceState(normalized, '', nextUrl);
      } else {
        window.history.pushState(normalized, '', nextUrl);
      }
      lastCommittedHistoryRef.current = normalized;
    },
    [isAdminRole, isStudentRole]
  );

  useEffect(() => {
    if (!isAuthorizedSession || isStudentRole) {
      clearActiveTeachingStudent();
      setPortalStudentId(null);
    }
    if (!isAdminRole) {
      setAdminPreviewPortal('admin');
      setAdminPreviewStudentId(null);
    }
  }, [isAuthorizedSession, isStudentRole, isAdminRole]);

  // One-time cleanup: remove all legacy demo students & demo schedules so only real students remain.
  const demoPurgedRef = useRef(false);
  useEffect(() => {
    if (!isAuthorizedSession || !isAdminRole || !user?.email) {
      return;
    }
    if (demoPurgedRef.current) return;
    const SENTINEL_KEY = 'haqq_purge_all_demos_v1';
    try {
      if (window.localStorage.getItem(SENTINEL_KEY) === 'done') {
        demoPurgedRef.current = true;
        return;
      }
    } catch {
      // Ignore storage access errors
    }
    const hasDemosToDelete =
      hasAnyDemoStudents(academyStudents) || hasAnyDemoSchedules(academySchedules);
    if (!hasDemosToDelete) {
      return;
    }
    demoPurgedRef.current = true;
    void (async () => {
      try {
        await deleteDemoStudentsAndSchedules({
          role: 'admin',
          existingStudents: academyStudents,
          existingSchedules: academySchedules,
          existingSessionLogs: academySessionLogs,
        });
        try {
          window.localStorage.setItem(SENTINEL_KEY, 'done');
        } catch {
          // Ignore storage errors
        }
      } catch {
        // Allow retry if offline
      }
    })();
  }, [
    isAuthorizedSession,
    isAdminRole,
    user?.email,
    academyStudents,
    academySchedules,
    academySessionLogs,
  ]);

  // Sort demo students first for quick testing across all 3 portals
  const previewStudentOptions = useMemo(() => {
    if (!isAdminRole) return [];
    const active = academyStudents.filter((s) => s.status === 'active');
    const source = active.length > 0 ? active : academyStudents;
    return [...source].sort((a, b) => {
      const aDemo = a.id.startsWith(DEMO_STUDENT_PREFIX) ? 0 : 1;
      const bDemo = b.id.startsWith(DEMO_STUDENT_PREFIX) ? 0 : 1;
      if (aDemo !== bDemo) return aDemo - bDemo;
      return a.name.localeCompare(b.name, 'ar');
    });
  }, [isAdminRole, academyStudents]);

  const effectivePreviewStudent = useMemo(() => {
    if (!isAdminRole || previewStudentOptions.length === 0) return null;
    if (adminPreviewStudentId) {
      const found = previewStudentOptions.find((s) => s.id === adminPreviewStudentId);
      if (found) return found;
    }
    return previewStudentOptions[0];
  }, [isAdminRole, previewStudentOptions, adminPreviewStudentId]);

  // Strictly isolate Student Preview to the chosen student's APPROVED reports & timetable
  const previewStudentReports = useMemo(() => {
    if (!isAdminRole || !effectivePreviewStudent) return [];
    return academyReports.filter(
      (r) =>
        r.studentId === effectivePreviewStudent.id &&
        (!r.approvalStatus || r.approvalStatus === 'approved')
    );
  }, [isAdminRole, effectivePreviewStudent, academyReports]);

  const previewStudentSchedules = useMemo(() => {
    if (!isAdminRole || !effectivePreviewStudent) return [];
    return academySchedules.filter((s) => s.studentId === effectivePreviewStudent.id);
  }, [isAdminRole, effectivePreviewStudent, academySchedules]);

  // Admin-only 3-portal switcher — NEVER rendered for teachers or students
  const adminPortalSwitcher = useMemo(() => {
    if (!isAdminRole) return undefined;
    const options: ReadonlyArray<{ id: 'admin' | 'teacher' | 'student'; label: string }> = [
      { id: 'admin', label: 'الإدارة' },
      { id: 'teacher', label: 'المعلم' },
      { id: 'student', label: 'الطالب' },
    ];
    return (
      <div className="flex items-center gap-1.5 sm:gap-2">
        {adminPreviewPortal === 'student' && previewStudentOptions.length > 0 && (
          <select
            aria-label="اختيار الطالب للمعاينة"
            value={effectivePreviewStudent?.id ?? ''}
            onChange={(e) => setAdminPreviewStudentId(e.target.value || null)}
            className="hidden !h-[30px] !min-h-0 !w-auto !max-w-[148px] cursor-pointer truncate !rounded-[10px] !border !border-white/25 !bg-[#001D78]/85 !px-2.5 !py-0 !text-[12px] !font-bold !leading-none !text-white shadow-xs outline-none transition hover:!bg-[#00289E] focus:!border-amber-300 sm:block"
          >
            {previewStudentOptions.map((s) => (
              <option key={s.id} value={s.id} className="bg-white text-[#0A192F]">
                {s.name}
              </option>
            ))}
          </select>
        )}

        <div
          role="group"
          aria-label="التبديل بين بوابات المنصة"
          className="inline-flex items-center rounded-xl border border-white/20 bg-white/10 p-0.5 backdrop-blur-md"
        >
          {options.map((opt) => {
            const active = adminPreviewPortal === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (adminPreviewPortal !== opt.id) {
                    playTabSwitch();
                    setAdminPreviewPortal(opt.id);
                    setPortalSection('overview');
                    setPortalStudentId(null);
                    commitHistorySnapshot(
                      {
                        view: 'home',
                        portal: opt.id,
                        section: 'overview',
                        studentId: null,
                      },
                      'push'
                    );
                  }
                }}
                className={`cursor-pointer whitespace-nowrap rounded-[9px] px-2.5 py-1 text-[11.5px] font-extrabold transition sm:px-3 sm:text-[12px] ${
                  active
                    ? 'bg-amber-300 text-[#001868] shadow-xs'
                    : 'text-white/85 hover:bg-white/12 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }, [
    isAdminRole,
    adminPreviewPortal,
    previewStudentOptions,
    effectivePreviewStudent?.id,
    commitHistorySnapshot,
  ]);
  const [showLoginGate, setShowLoginGate] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    return (
      hash === '#login' ||
      hash === '#portal' ||
      params.get('view') === 'login' ||
      params.get('view') === 'portal' ||
      Boolean(params.get('invite')?.trim())
    );
  });

  useEffect(() => {
    if (pendingInviteToken) {
      setShowLoginGate(true);
    }
  }, [pendingInviteToken]);

  const [appView, setAppView] = useState<AppView>(() => initialLocationSnapshot.view);
  const [currentTopic, setCurrentTopic] = useState(() =>
    loadSavedString(TAJWEED_TOPIC_STORAGE_KEY, 'lathawiya', VALID_TAJWEED_TOPICS)
  );
  const [tajweedActiveTab, setTajweedActiveTab] = useState<TajweedTabId>(() => {
    const saved = loadSavedString(
      TAJWEED_TAB_STORAGE_KEY,
      'explain',
      VALID_TAJWEED_TABS as Set<string>
    ) as TajweedTabId;
    return currentTopic === 'noon_sakinah' && saved === 'audio' ? 'words' : saved;
  });
  const [currentReadingUnitId, setCurrentReadingUnitId] = useState(() =>
    loadSavedString(READING_UNIT_STORAGE_KEY, 'fatha')
  );
  const [currentReadingSubTab, setCurrentReadingSubTab] = useState('words');
  const [currentReadingFilter, setCurrentReadingFilter] = useState('');
  const [readingDeepLink, setReadingDeepLink] = useState<ReadingInitialTarget | null>(null);
  const [bookDeepLink, setBookDeepLink] = useState<BookNavigationTarget | null>(null);
  const [mushafPresentationMode, setMushafPresentationMode] = useState(false);
  const [returnToReportFromMushaf, setReturnToReportFromMushaf] = useState(false);
  const [mountedOrder, setMountedOrder] = useState<AppView[]>(() =>
    appView === 'home' || appView === 'admin' ? [] : [appView]
  );

  const mountedViews = useMemo(() => {
    const map: Partial<Record<AppView, boolean>> = {};
    for (const v of mountedOrder) map[v] = true;
    return map;
  }, [mountedOrder]);

  const autoOpenedPaletteRef = useRef(false);
  const readingTargetSeqRef = useRef(1);
  const bookTargetSeqRef = useRef(1);

  const visibleSections = useMemo(
    () =>
      isStudentRole
        ? PROGRAM_SECTIONS.filter((s) => STUDENT_ALLOWED_VIEWS.has(s.id))
        : PROGRAM_SECTIONS.filter(
            (s) => s.id !== 'students' && s.id !== 'schedule' && s.id !== 'reports'
          ),
    [isStudentRole]
  );

  // Anchor initial browser history entry once authorized, and enforce strict role-based view boundaries
  const historyAnchoredRef = useRef(false);
  useEffect(() => {
    if (!isAuthorizedSession) {
      historyAnchoredRef.current = false;
      return;
    }
    const activePortal: PortalRoleMode = isAdminRole
      ? adminPreviewPortal
      : isStudentRole
        ? 'student'
        : 'teacher';
    if (isStudentRole && !STUDENT_ALLOWED_VIEWS.has(appView)) {
      setAppView('home');
      setPortalSection('overview');
      setPortalStudentId(null);
      commitHistorySnapshot(
        { view: 'home', portal: 'student', section: 'overview', studentId: null },
        'replace'
      );
      historyAnchoredRef.current = true;
      return;
    }
    if (!isAdminRole && appView === 'admin') {
      setAppView('home');
      setPortalSection('overview');
      setPortalStudentId(null);
      commitHistorySnapshot(
        { view: 'home', portal: activePortal, section: 'overview', studentId: null },
        'replace'
      );
      historyAnchoredRef.current = true;
      return;
    }
    if (!historyAnchoredRef.current) {
      historyAnchoredRef.current = true;
      const effectiveSection =
        appView === 'admin'
          ? 'teachers'
          : activePortal === 'admin'
            ? sanitizeAdminSection(portalSection)
            : activePortal === 'student'
              ? sanitizeStudentSection(portalSection)
              : sanitizeTeacherSection(portalSection);
      commitHistorySnapshot(
        {
          view: appView === 'admin' ? 'home' : appView,
          portal: activePortal,
          section: effectiveSection,
          studentId: effectiveSection === 'students' ? portalStudentId : null,
        },
        'replace'
      );
    }
  }, [
    isAuthorizedSession,
    isStudentRole,
    isAdminRole,
    adminPreviewPortal,
    appView,
    portalSection,
    portalStudentId,
    commitHistorySnapshot,
  ]);

  const markViewMounted = useCallback((view: AppView) => {
    if (view === 'home' || view === 'admin') return;
    setMountedOrder((prev) => {
      if (prev[0] === view && prev.length <= MAX_KEEP_ALIVE_VIEWS) return prev;
      return [view, ...prev.filter((v) => v !== view)].slice(0, MAX_KEEP_ALIVE_VIEWS);
    });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAJWEED_TOPIC_STORAGE_KEY, currentTopic);
    } catch {
      // Ignore storage issues
    }
  }, [currentTopic]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAJWEED_TAB_STORAGE_KEY, tajweedActiveTab);
    } catch {
      // Ignore storage issues
    }
  }, [tajweedActiveTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(READING_UNIT_STORAGE_KEY, currentReadingUnitId);
    } catch {
      // Ignore storage issues
    }
  }, [currentReadingUnitId]);

  useEffect(() => {
    if (appView !== 'home') {
      markViewMounted(appView);
    }
  }, [appView, markViewMounted]);

  // Steady pinch-zoom state flag (toggles ONLY when crossing zoom threshold — never on pan/scroll frames)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const docEl = document.documentElement;
    const vv = window.visualViewport;
    let lastZoomed = (vv?.scale ?? 1) > 1.02;

    if (lastZoomed) {
      docEl.classList.add('is-vv-zoomed');
    }

    const handleScaleChange = () => {
      const nextZoomed = (vv?.scale ?? 1) > 1.02;
      if (nextZoomed === lastZoomed) return;
      lastZoomed = nextZoomed;
      docEl.classList.toggle('is-vv-zoomed', nextZoomed);
      window.dispatchEvent(new CustomEvent('safara:vv-state', { detail: { zoomed: nextZoomed } }));
    };

    vv?.addEventListener('resize', handleScaleChange, { passive: true });
    window.addEventListener('resize', handleScaleChange, { passive: true });

    return () => {
      docEl.classList.remove('is-vv-zoomed');
      docEl.classList.remove('is-scrolling');
      vv?.removeEventListener('resize', handleScaleChange);
      window.removeEventListener('resize', handleScaleChange);
    };
  }, []);

  // Idle-prefetch Mushaf dataset & Reading JSON assets (data cache only — zero DOM/GPU cost)
  useEffect(() => prefetchAllProgramsOnIdle(), []);

  // Mount ReadingProgram immediately after auth so the iframe finishes loading before the user clicks it
  useEffect(() => {
    if (!isAuthorizedSession || mountedViews.reading) return;
    setMountedOrder((prev): AppView[] =>
      prev.includes('reading') ? prev : [...prev, 'reading' as AppView].slice(0, MAX_KEEP_ALIVE_VIEWS)
    );
  }, [isAuthorizedSession, mountedViews.reading]);

  const handlePortalNavigate = useCallback(
    (nextSection: string, nextStudentId?: string | null) => {
      const resolvedStudentId =
        nextSection === 'students' ? (nextStudentId ?? null) : null;
      const activePortal: PortalRoleMode = isAdminRole
        ? adminPreviewPortal
        : isStudentRole
          ? 'student'
          : 'teacher';
      if (
        appView === 'home' &&
        portalSection === nextSection &&
        (portalStudentId ?? null) === resolvedStudentId
      ) {
        return;
      }
      setAppView('home');
      setPortalSection(nextSection);
      setPortalStudentId(resolvedStudentId);
      commitHistorySnapshot(
        {
          view: 'home',
          portal: activePortal,
          section: nextSection,
          studentId: resolvedStudentId,
        },
        'push'
      );
    },
    [
      isAdminRole,
      isStudentRole,
      adminPreviewPortal,
      appView,
      portalSection,
      portalStudentId,
      commitHistorySnapshot,
    ]
  );

  const navigateView = (
    nextView: AppView,
    tajweedTopic?: string,
    options?: {
      tajweedTab?: TajweedTabId;
      readingTarget?: {
        mainCat: string;
        subTab: string;
        filterType?: string;
        bookCat?: string;
        pageNum?: number;
        itemText?: string;
        itemIndex?: number;
        isSentence?: boolean;
        studentKey?: string;
      };
      bookTarget?: { bookId: string; pageNum?: number };
      portalSection?: string;
      portalStudentId?: string | null;
    }
  ) => {
    if (tajweedTopic) {
      setCurrentTopic(tajweedTopic);
      const nextTab = options?.tajweedTab ?? 'explain';
      setTajweedActiveTab(
        tajweedTopic === 'noon_sakinah' && nextTab === 'audio' ? 'words' : nextTab
      );
    } else if (options?.tajweedTab) {
      setTajweedActiveTab(
        currentTopic === 'noon_sakinah' && options.tajweedTab === 'audio'
          ? 'words'
          : options.tajweedTab
      );
    }
    if (options?.readingTarget) {
      readingTargetSeqRef.current += 1;
      setCurrentReadingUnitId(getReadingUnitById(options.readingTarget.mainCat).id);
      setCurrentReadingSubTab(options.readingTarget.subTab);
      setCurrentReadingFilter(options.readingTarget.filterType || '');
      setReadingDeepLink({
        mainCat: options.readingTarget.mainCat,
        subTab: options.readingTarget.subTab,
        filterType: options.readingTarget.filterType,
        bookCat: options.readingTarget.bookCat,
        pageNum: options.readingTarget.pageNum,
        itemText: options.readingTarget.itemText,
        itemIndex: options.readingTarget.itemIndex,
        isSentence: options.readingTarget.isSentence,
        studentKey: options.readingTarget.studentKey,
        seq: readingTargetSeqRef.current,
      });
    }
    if (options?.bookTarget) {
      bookTargetSeqRef.current += 1;
      setBookDeepLink({
        bookId: options.bookTarget.bookId,
        pageNum: options.bookTarget.pageNum,
        seq: bookTargetSeqRef.current,
      });
    }

    const activePortal: PortalRoleMode = isAdminRole
      ? adminPreviewPortal
      : isStudentRole
        ? 'student'
        : 'teacher';
    const normalizedView: AppView = nextView === 'admin' ? 'home' : nextView;
    const targetSection =
      nextView === 'admin'
        ? 'teachers'
        : options?.portalSection !== undefined
          ? options.portalSection
          : normalizedView === 'home'
            ? 'overview'
            : portalSection;
    const targetStudentId =
      options?.portalStudentId !== undefined
        ? options.portalStudentId
        : normalizedView === 'home'
          ? null
          : portalStudentId;

    if (
      normalizedView === appView &&
      targetSection === portalSection &&
      (targetStudentId ?? null) === (portalStudentId ?? null)
    ) {
      return;
    }

    if (normalizedView !== 'mushaf') {
      setMushafPresentationMode(false);
      setReturnToReportFromMushaf(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    playTabSwitch();
    setAppView(normalizedView);
    if (normalizedView === 'home') {
      setPortalSection(targetSection);
      setPortalStudentId(targetSection === 'students' ? (targetStudentId ?? null) : null);
    }
    commitHistorySnapshot(
      {
        view: normalizedView,
        portal: activePortal,
        section: targetSection,
        studentId: targetSection === 'students' ? (targetStudentId ?? null) : null,
      },
      'push'
    );
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNavigateFromStudent = (req: StudentNavigationRequest) => {
    navigateView(req.view, req.tajweedTopic, {
      tajweedTab: req.tajweedTab,
      readingTarget: req.readingTarget,
      bookTarget: req.bookTarget,
    });
  };

  // Native Browser Back / Forward button steps cleanly through EVERY view, portal section, and student profile
  useEffect(() => {
    function handlePopState(event: PopStateEvent) {
      const rawState = event.state as Partial<AppHistorySnapshot> | null;
      const fallback = readSnapshotFromLocation();
      let nextView: AppView =
        rawState && typeof rawState.view === 'string'
          ? (rawState.view as AppView)
          : fallback.view;
      if (isStudentRole && !STUDENT_ALLOWED_VIEWS.has(nextView)) {
        nextView = 'home';
      }
      if (!isAdminRole && nextView === 'admin') {
        nextView = 'home';
      }
      const nextPortal: PortalRoleMode = isAdminRole
        ? rawState?.portal === 'teacher' ||
          rawState?.portal === 'student' ||
          rawState?.portal === 'admin'
          ? rawState.portal
          : fallback.portal
        : isStudentRole
          ? 'student'
          : 'teacher';
      const rawSection =
        typeof rawState?.section === 'string'
          ? rawState.section
          : nextView === 'admin'
            ? 'teachers'
            : fallback.section;
      const nextSection =
        nextPortal === 'admin'
          ? sanitizeAdminSection(rawSection)
          : nextPortal === 'student'
            ? sanitizeStudentSection(rawSection)
            : sanitizeTeacherSection(rawSection);
      const nextStudentId =
        nextSection === 'students'
          ? typeof rawState?.studentId === 'string'
            ? rawState.studentId
            : rawState?.studentId === null
              ? null
              : fallback.studentId
          : null;

      const normalizedView: AppView = nextView === 'admin' ? 'home' : nextView;
      if (normalizedView !== 'mushaf') {
        setMushafPresentationMode(false);
        setReturnToReportFromMushaf(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
      if (isAdminRole) {
        setAdminPreviewPortal(nextPortal);
      }
      setPortalSection(nextSection);
      setPortalStudentId(nextStudentId);
      setAppView(normalizedView);
      lastCommittedHistoryRef.current = {
        view: normalizedView,
        portal: nextPortal,
        section: nextSection,
        studentId: nextStudentId,
      };
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isAdminRole, isStudentRole]);

  const toggleMushafPresentation = () => {
    setMushafPresentationMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  };

  useEffect(() => {
    if (!mushafPresentationMode) return;
    let enteredNativeFullscreen = !!document.fullscreenElement;
    function onFsChange() {
      if (document.fullscreenElement) {
        enteredNativeFullscreen = true;
      } else if (enteredNativeFullscreen) {
        setMushafPresentationMode(false);
      }
    }
    function onEscPresentation(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMushafPresentationMode(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    }
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onEscPresentation);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onEscPresentation);
    };
  }, [mushafPresentationMode]);

  const isStudentExperience =
    isStudentRole || (isAdminRole && adminPreviewPortal === 'student');

  const isTeacherExperience =
    (!isAdminRole && !isStudentRole) || (isAdminRole && adminPreviewPortal === 'teacher');

  const isTeacherProgramLocked =
    isTeacherExperience &&
    !activeTeachingStudent &&
    TEACHER_SESSION_LOCKED_VIEWS.has(appView);

  const isAnnotationSupportedView =
    !isStudentExperience &&
    !isTeacherProgramLocked &&
    appView !== 'home' &&
    appView !== 'admin' &&
    appView !== 'students' &&
    appView !== 'schedule' &&
    appView !== 'reports' &&
    appView !== 'games' &&
    appView !== 'lab';

  // Disable drawing & laser tools on Home/Admin/Students/Reports (and for Student/Parent views & preview)
  // On mobile Mushaf (<= 640px), keep the pen palette closed by default so users control it from the bottom dock.
  useEffect(() => {
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 640;
    if (!isAuthorizedSession || !isAnnotationSupportedView) {
      setActiveTool('cursor');
    } else if (appView === 'mushaf' && isMobileViewport) {
      autoOpenedPaletteRef.current = true;
      setActiveTool('cursor');
      setPaletteOpen(false);
    } else if (!autoOpenedPaletteRef.current) {
      autoOpenedPaletteRef.current = true;
      setPaletteOpen(true);
    }
  }, [isAuthorizedSession, isAnnotationSupportedView, appView, setActiveTool, setPaletteOpen]);

  // Public landing page for signed-out visitors; AcademyAuthGate for loading, pending activation, or login
  if (!isAuthorizedSession) {
    if (authReady && !user && !showLoginGate) {
      return (
        <AcademyLandingPage
          onOpenLogin={() => {
            setShowLoginGate(true);
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'auto' });
            }
          }}
        />
      );
    }
    return (
      <AcademyAuthGate
        onBackToHome={() => {
          setShowLoginGate(false);
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
        }}
      />
    );
  }

  const isPortalView = appView === 'home' || appView === 'admin';
  const portalBackLabel = isAdminRole
    ? 'بوابة الإدارة'
    : isStudentRole
      ? 'بوابتي'
      : 'بوابة المعلم';

  return (
    <>
      <SilkWaveBackground />

      {inviteNotice && (
        <div
          dir="rtl"
          role="status"
          className={`fixed left-1/2 top-4 z-[90] flex w-[min(92vw,520px)] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-[13.5px] font-bold shadow-[0_18px_40px_-12px_rgba(2,14,72,0.45)] ${
            inviteNotice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : inviteNotice.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <span>{inviteNotice.text}</span>
          <button
            type="button"
            onClick={clearInviteNotice}
            className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-extrabold opacity-75 hover:bg-black/5 hover:opacity-100 cursor-pointer"
          >
            حسناً
          </button>
        </div>
      )}

      {/* Full-viewport 3-Role Sidebar Portals (Admin / Teacher / Student) */}
      {isPortalView && (
        <ProgramErrorBoundary
          programName={portalBackLabel}
          resetKey={`${appView}:${role}:${isAdminRole ? adminPreviewPortal : 'self'}`}
        >
          {isAdminRole ? (
            adminPreviewPortal === 'teacher' ? (
              <TeacherPortal
                headerAction={adminPortalSwitcher}
                activeSection={sanitizeTeacherSection(portalSection)}
                selectedStudentId={portalStudentId}
                onNavigatePortal={(sec, stuId) => handlePortalNavigate(sec, stuId)}
                onOpenProgram={(view, opts) =>
                  navigateView(view, opts?.tajweedTopic, {
                    tajweedTab: opts?.tajweedTab,
                    readingTarget: opts?.readingTarget,
                    bookTarget: opts?.bookTarget,
                  })
                }
                onPrewarmView={markViewMounted}
              />
            ) : adminPreviewPortal === 'student' ? (
              <StudentPortal
                headerAction={adminPortalSwitcher}
                activeSection={sanitizeStudentSection(portalSection)}
                onNavigatePortal={(sec) => handlePortalNavigate(sec, null)}
                previewStudent={effectivePreviewStudent}
                previewReportsOverride={previewStudentReports}
                previewSchedulesOverride={previewStudentSchedules}
                onOpenView={(view, opts) =>
                  navigateView(view, opts?.tajweedTopic, {
                    tajweedTab: opts?.tajweedTab,
                    readingTarget: opts?.readingTarget,
                    bookTarget: opts?.bookTarget,
                  })
                }
                onPrewarmView={markViewMounted}
              />
            ) : (
              <AdminPortal
                headerAction={adminPortalSwitcher}
                activeSection={
                  appView === 'admin' ? 'teachers' : sanitizeAdminSection(portalSection)
                }
                selectedStudentId={portalStudentId}
                onNavigatePortal={(sec, stuId) => handlePortalNavigate(sec, stuId)}
                onOpenProgram={(view, opts) =>
                  navigateView(view, opts?.tajweedTopic, {
                    tajweedTab: opts?.tajweedTab,
                    readingTarget: opts?.readingTarget,
                    bookTarget: opts?.bookTarget,
                  })
                }
                onPrewarmView={markViewMounted}
              />
            )
          ) : isStudentRole ? (
            <StudentPortal
              activeSection={sanitizeStudentSection(portalSection)}
              onNavigatePortal={(sec) => handlePortalNavigate(sec, null)}
              onOpenView={(view, opts) =>
                navigateView(view, opts?.tajweedTopic, {
                  tajweedTab: opts?.tajweedTab,
                  readingTarget: opts?.readingTarget,
                  bookTarget: opts?.bookTarget,
                })
              }
              onPrewarmView={markViewMounted}
            />
          ) : (
            <TeacherPortal
              activeSection={sanitizeTeacherSection(portalSection)}
              selectedStudentId={portalStudentId}
              onNavigatePortal={(sec, stuId) => handlePortalNavigate(sec, stuId)}
              onOpenProgram={(view, opts) =>
                navigateView(view, opts?.tajweedTopic, {
                  tajweedTab: opts?.tajweedTab,
                  readingTarget: opts?.readingTarget,
                  bookTarget: opts?.bookTarget,
                })
              }
              onPrewarmView={markViewMounted}
            />
          )}
        </ProgramErrorBoundary>
      )}

      <div
        className={`app ${appView === 'mushaf' && mushafPresentationMode ? 'is-mushaf-presentation' : ''}`.trim()}
        style={
          isPortalView
            ? {
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                height: '100dvh',
                overflow: 'hidden',
                visibility: 'hidden',
                opacity: 0,
                pointerEvents: 'none',
                zIndex: -20,
              }
            : undefined
        }
        aria-hidden={isPortalView}
      >
        {/* Global Academy Classroom Header */}
        <header id="main-header" className="main-app-header">
          <div className="header-standalone-logo" id="header-brand-logo">
            <button
              type="button"
              className="header-logo-home-btn !flex-col justify-center gap-[5px]"
              onClick={() => navigateView('home')}
              aria-label={`أكاديمية حَقَّ تِلَاوَتِهِ — العودة إلى ${portalBackLabel}`}
            >
              <span
                className="text-[12.5px] font-bold leading-none text-[#E2EEFF]/95 [text-shadow:0_1px_2px_rgba(2,14,72,0.18)] sm:text-[13.5px]"
                style={{ fontFamily: "'Zain', 'Almarai', 'Cairo', sans-serif" }}
              >
                أكاديمية
              </span>
              <SafaraTypographyLogo size="md" showTagline={false} />
            </button>
          </div>

          {(() => {
            const centerHeaderTitles: Partial<
              Record<
                typeof appView,
                { podId: string; areaId: string; title: string; extraClass: string }
              >
            > = {
              mushaf: {
                podId: 'mushaf-hero-pod',
                areaId: 'mushaf-main-heading-area',
                title: 'المصحف الشريف',
                extraClass: 'is-mushaf-pod',
              },
              books: {
                podId: 'books-hero-pod',
                areaId: 'books-main-heading-area',
                title: 'المكتبة والكتب',
                extraClass: 'is-books-pod',
              },
              whiteboard: {
                podId: 'whiteboard-hero-pod',
                areaId: 'whiteboard-main-heading-area',
                title: 'السبورة التفاعلية',
                extraClass: '',
              },
              students: {
                podId: 'students-hero-pod',
                areaId: 'students-main-heading-area',
                title: 'ملفات الطلاب',
                extraClass: 'is-students-pod',
              },
              schedule: {
                podId: 'schedule-hero-pod',
                areaId: 'schedule-main-heading-area',
                title: 'الجدول الأسبوعي',
                extraClass: 'is-schedule-pod',
              },
              reports: {
                podId: 'reports-hero-pod',
                areaId: 'reports-main-heading-area',
                title: 'تقارير المتابعة',
                extraClass: 'is-reports-pod',
              },
              games: {
                podId: 'games-hero-pod',
                areaId: 'games-main-heading-area',
                title: 'الألعاب التعليمية',
                extraClass: 'is-games-pod',
              },
              lab: {
                podId: 'lab-hero-pod',
                areaId: 'lab-main-heading-area',
                title: 'مختبر التفكّر',
                extraClass: 'is-games-pod',
              },
            };
            const headerMeta = centerHeaderTitles[appView];
            if (!headerMeta) return null;
            return (
              <div
                className={`unified-hero-pod is-header-center-title ${headerMeta.extraClass}`.trim()}
                id={headerMeta.podId}
              >
                <section className="lesson-hero-title-area" id={headerMeta.areaId}>
                  <div className="header-center-heading-row">
                    <h1 className="lesson-primary-heading">{headerMeta.title}</h1>
                  </div>

                  <div className="lesson-title-deco-line" aria-hidden="true">
                    <span className="deco-line-half"></span>
                    <span className="deco-rosette">✦</span>
                    <span className="deco-line-half deco-line-r"></span>
                  </div>
                </section>
              </div>
            );
          })()}

          <div className="header-topic-slot" id="header-topic-menu">
            {appView === 'tajweed' && (
              <>
                <TajweedTopicDropdown
                  currentTopic={currentTopic}
                  onSelectTopic={(topicId) => {
                    setCurrentTopic(topicId);
                    setTajweedActiveTab('explain');
                  }}
                />
                <span className="header-slot-divider" aria-hidden="true" />
              </>
            )}

            {appView === 'reading' && (
              <>
                <ReadingUnitsDropdown
                  currentUnitId={currentReadingUnitId}
                  currentSubTab={currentReadingSubTab}
                  currentFilterType={currentReadingFilter}
                  onSelectUnit={(unitId, defaultSubTab, filterType) => {
                    readingTargetSeqRef.current += 1;
                    setCurrentReadingUnitId(unitId);
                    setCurrentReadingSubTab(defaultSubTab);
                    setCurrentReadingFilter(filterType || '');
                    setReadingDeepLink({
                      mainCat: unitId,
                      subTab: defaultSubTab,
                      filterType,
                      seq: readingTargetSeqRef.current,
                    });
                  }}
                />
                <span className="header-slot-divider" aria-hidden="true" />
              </>
            )}

            <nav className="header-nav-actions is-compact" aria-label="التنقل السريع">
              <button
                type="button"
                id="nav-home-btn"
                className="header-nav-btn"
                onMouseEnter={() => prefetchProgram('home')}
                onFocus={() => prefetchProgram('home')}
                onClick={() => navigateView('home')}
              >
                <Home className="header-nav-icon w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
                <span className="header-nav-label">{portalBackLabel}</span>
              </button>

              <span className="header-sections-divider" aria-hidden="true" />

              <HeaderSectionsDropdown
                currentView={appView}
                sections={visibleSections}
                onSelectView={(view) => navigateView(view)}
                onPrewarmView={markViewMounted}
              />
            </nav>

            <CloudAuthButton
              onOpenAdmin={isAdminRole ? () => navigateView('admin') : undefined}
            />
          </div>
        </header>

        {!isStudentRole && activeTeachingStudent && !isPortalView && (
          <div
            dir="rtl"
            className="mx-auto mt-2 mb-1 flex w-fit max-w-[calc(100%-24px)] flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/30 bg-[#0A257A]/80 px-3.5 py-1.5 text-[12.5px] font-bold text-white shadow-[0_10px_24px_-12px_rgba(2,14,72,0.55)] backdrop-blur-md"
          >
            <span className="inline-flex items-center gap-1.5 text-amber-200">
              <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>جلسة الطالب:</span>
            </span>
            <span className="font-extrabold text-white">{activeTeachingStudent.name}</span>
            <button
              type="button"
              onClick={() =>
                navigateView('home', undefined, {
                  portalSection: 'students',
                  portalStudentId: activeTeachingStudent.id,
                })
              }
              className="cursor-pointer rounded-lg bg-white/15 px-2.5 py-0.5 text-[11.5px] font-extrabold text-white transition hover:bg-white/25"
            >
              ملف الطالب
            </button>
            <button
              type="button"
              onClick={() => {
                clearActiveTeachingStudent();
                if (isTeacherExperience && TEACHER_SESSION_LOCKED_VIEWS.has(appView)) {
                  navigateView('home');
                }
              }}
              aria-label="إنهاء جلسة الطالب الحالية"
              title="إنهاء جلسة الطالب"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-white/75 transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {isTeacherProgramLocked && (
          <div
            dir="rtl"
            className="mx-auto my-12 flex w-full max-w-md flex-col items-center gap-4 rounded-3xl border border-[#CBD5E1]/70 bg-white/95 px-7 py-10 text-center shadow-[0_20px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-md"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E40AF]/10 text-[#1E40AF]">
              <UserCheck className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              تُفتح برامج الشرح من داخل حصة الطالب فقط
            </h2>
            <p className="text-sm leading-relaxed text-[#475569]">
              ابدأ حصة الطالب أو افتح البرنامج من ملفه أولاً حتى تُفعَّل أدوات الشرح وتُربط به مباشرة.
            </p>
            <button
              type="button"
              onClick={() => navigateView('home')}
              className="mt-1 inline-flex cursor-pointer items-center justify-center rounded-xl bg-[#1E40AF] px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#1E3A8A]"
            >
              العودة إلى البوابة
            </button>
          </div>
        )}

        {/* Active Academy Classroom Programs (kept alive in display:none after mount for instant zero-flicker switching) */}

        {mountedViews.mushaf && !isTeacherProgramLocked && (
          <div
            className={`app-view-host ${appView === 'mushaf' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'mushaf' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'mushaf'}
          >
            <ProgramErrorBoundary
              programName="المصحف الشريف"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <MushafView
                isActive={appView === 'mushaf'}
                isPresentationMode={mushafPresentationMode}
                onTogglePresentationMode={toggleMushafPresentation}
                showReturnToReport={returnToReportFromMushaf && !isStudentExperience}
                canSendToReport={!isStudentExperience}
                studentIdOverride={
                  isAdminRole && adminPreviewPortal === 'student'
                    ? effectivePreviewStudent?.id
                    : undefined
                }
                onGoHome={() => navigateView('home')}
                onOpenReports={
                  isStudentExperience
                    ? undefined
                    : () => {
                        setReturnToReportFromMushaf(false);
                        navigateView('reports');
                      }
                }
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.tajweed && !isTeacherProgramLocked && (
          <div
            className={`app-view-host ${appView === 'tajweed' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'tajweed' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'tajweed'}
          >
            <ProgramErrorBoundary
              programName="برنامج التجويد"
              resetKey={`${appView}:${currentTopic}:${tajweedActiveTab}`}
              onGoHome={() => navigateView('home')}
            >
              <TajweedProgram
                isActive={appView === 'tajweed'}
                currentTopic={currentTopic}
                activeTab={tajweedActiveTab}
                onTabChange={setTajweedActiveTab}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.reading && !isTeacherProgramLocked && (
          <ProgramErrorBoundary
            programName="التدريب القرائي"
            resetKey={appView}
            onGoHome={() => navigateView('home')}
          >
            <ReadingProgram
              isActive={appView === 'reading'}
              onNavigateView={navigateView}
              onOpenStudentProfile={
                isStudentRole
                  ? undefined
                  : (studentKey) => {
                      try {
                        const raw = window.localStorage.getItem('talakah_students_last_state_v1');
                        const parsed = raw ? JSON.parse(raw) : {};
                        window.localStorage.setItem(
                          'talakah_students_last_state_v1',
                          JSON.stringify({
                            ...parsed,
                            selectedStudentKey: studentKey,
                          })
                        );
                      } catch {
                        // Ignore storage issues
                      }
                      navigateView('students');
                    }
              }
              initialTarget={readingDeepLink}
              onUnitChange={(unitId, subTab, filterType) => {
                setCurrentReadingUnitId(unitId);
                if (subTab) setCurrentReadingSubTab(subTab);
                if (typeof filterType === 'string') setCurrentReadingFilter(filterType);
              }}
            />
          </ProgramErrorBoundary>
        )}

        {mountedViews.books && !isTeacherProgramLocked && (
          <div
            className={`app-view-host ${appView === 'books' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'books' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'books'}
          >
            <ProgramErrorBoundary
              programName="المكتبة والكتب"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <BooksProgram
                isActive={appView === 'books'}
                initialTarget={bookDeepLink}
                onOpenReports={isStudentRole ? undefined : () => navigateView('reports')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.whiteboard && !isTeacherProgramLocked && (
          <div
            className={`app-view-host ${appView === 'whiteboard' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'whiteboard' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'whiteboard'}
          >
            <ProgramErrorBoundary
              programName="السبورة التفاعلية"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <WhiteboardProgram
                isActive={appView === 'whiteboard'}
                onOpenReports={() => navigateView('reports')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.students && (
          <div
            className={`app-view-host ${appView === 'students' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'students' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'students'}
          >
            <ProgramErrorBoundary
              programName="ملفات الطلاب"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <StudentsProgram
                isActive={appView === 'students'}
                onNavigateProgram={handleNavigateFromStudent}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.schedule && (
          <div
            className={`app-view-host ${appView === 'schedule' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'schedule' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'schedule'}
          >
            <ProgramErrorBoundary
              programName="الجدول الأسبوعي"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <ScheduleProgram isActive={appView === 'schedule'} />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.reports && (
          <div
            className={`app-view-host ${appView === 'reports' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'reports' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'reports'}
          >
            <ProgramErrorBoundary
              programName="تقارير الحصص"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <ReportsProgram
                isActive={appView === 'reports'}
                onOpenMushaf={() => {
                  setReturnToReportFromMushaf(true);
                  navigateView('mushaf');
                }}
                onOpenWhiteboard={() => navigateView('whiteboard')}
              />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.games && !isTeacherProgramLocked && (
          <div
            className={`app-view-host ${appView === 'games' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'games' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'games'}
          >
            <ProgramErrorBoundary
              programName="الألعاب التعليمية"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <GamesProgram isActive={appView === 'games'} />
            </ProgramErrorBoundary>
          </div>
        )}

        {mountedViews.lab && !isTeacherProgramLocked && (
          <div
            className={`app-view-host ${appView === 'lab' ? 'is-active' : 'is-hidden'}`}
            style={appView === 'lab' ? undefined : { display: 'none' }}
            aria-hidden={appView !== 'lab'}
          >
            <ProgramErrorBoundary
              programName="مختبر التفكّر"
              resetKey={appView}
              onGoHome={() => navigateView('home')}
            >
              <LabProgram isActive={appView === 'lab'} />
            </ProgramErrorBoundary>
          </div>
        )}

        {/* Global Footer */}
        <footer id="main-footer">
          <div className="footer-content">
            <span>أكاديمية حَقَّ تِلَاوَتِهِ — يَتْلُونَهُ حَقَّ تِلَاوَتِهِ · تعليم قراءة العربية والقرآن والتجويد</span>
            {(appView === 'tajweed' || appView === 'mushaf' || appView === 'books') && (
              <div
                className="footer-keys-hint"
                title={
                  appView === 'mushaf'
                    ? 'يمكنك تقليب صفحات المصحف بالأسهم'
                    : appView === 'books'
                    ? 'يمكنك تقليب صفحات الكتاب بالأسهم'
                    : 'يمكنك التنقل بين المراحل بالأسهم'
                }
              >
                <span className="key-badge">←</span>
                <span className="key-badge">→</span>
                <span>
                  {appView === 'mushaf' || appView === 'books'
                    ? 'للتقليب السريع بين الصفحات'
                    : 'للتنقل السريع بين المراحل'}
                </span>
              </div>
            )}
          </div>
        </footer>

        {isAnnotationSupportedView && (
          <ProgramErrorBoundary programName="طبقة الكتابة" silent resetKey={appView}>
            <GlobalAnnotationLayer />
          </ProgramErrorBoundary>
        )}
      </div>

      {isAnnotationSupportedView && (
        <ProgramErrorBoundary programName="أدوات الشرح" silent resetKey={appView}>
          <OpticalLaserLayer />
          <AnnotationToolCursor />
          <FloatingAnnotationPalette />
        </ProgramErrorBoundary>
      )}
    </>
  );
}

export default function App() {
  return (
    <ProgramErrorBoundary programName="أكاديمية حَقَّ تِلَاوَتِهِ">
      <AnnotationProvider defaultOpen={false}>
        <AppContent />
      </AnnotationProvider>
    </ProgramErrorBoundary>
  );
}
