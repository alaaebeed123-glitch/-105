import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type AuthProvider,
  type User,
} from 'firebase/auth';
import { subscribeReportStore } from '../components/reports/reportStore';
import {
  buildDefaultStudentProfile,
  mergeStudentsFromCloud,
  subscribeStudentProfiles,
  type StudentProfileRecord,
} from '../components/students/studentStore';
import { subscribeWeeklySchedule } from '../components/schedule/scheduleStore';
import {
  appleProvider,
  auth,
  googleProvider,
  isTransientOfflineError,
  microsoftProvider,
  testConnection,
} from './config';
import {
  ensureUserProfileDoc,
  pullAllFromCloud,
  pushLocalChangesToCloud,
  resetCloudSyncCache,
} from './cloudSync';
import {
  backfillLegacyReportApproval,
  claimAcademyInvite,
  getDefaultChecklistTemplates,
  isValidInviteTokenFormat,
  normalizeEmail,
  resolveUserAcademyIdentity,
  subscribeAcademyChecklistTemplates,
  subscribeAcademyReportChecklists,
  subscribeAcademyReports,
  subscribeAcademySchedules,
  subscribeAcademySessionLogs,
  subscribeAcademyStudentContacts,
  subscribeAcademyStudents,
  syncStudentUidToRelatedRecords,
  type AcademyChecklistTemplate,
  type AcademyReportChecklistRecord,
  type AcademyReportRecord,
  type AcademyRole,
  type AcademyScheduleRecord,
  type AcademySessionLogRecord,
  type AcademyStudentRecord,
  type ChecklistTrack,
  type ResolvedAcademyIdentity,
} from './academyStore';

const PENDING_INVITE_STORAGE_KEY = 'haqq_pending_invite_token_v1';
const CACHED_IDENTITY_STORAGE_KEY = 'haqq_cached_identity_v1';
const CACHED_IDENTITY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface CachedIdentityPayload {
  uid: string;
  email: string;
  identity: ResolvedAcademyIdentity;
  cachedAt: number;
}

function readCachedIdentity(uid: string, email: string): ResolvedAcademyIdentity | null {
  if (typeof window === 'undefined' || !uid || !email) return null;
  try {
    const raw = window.localStorage.getItem(CACHED_IDENTITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedIdentityPayload>;
    if (
      !parsed ||
      parsed.uid !== uid ||
      parsed.email !== email ||
      typeof parsed.cachedAt !== 'number' ||
      Date.now() - parsed.cachedAt > CACHED_IDENTITY_TTL_MS ||
      !parsed.identity ||
      (parsed.identity.role !== 'admin' &&
        parsed.identity.role !== 'teacher' &&
        parsed.identity.role !== 'student')
    ) {
      return null;
    }
    return parsed.identity;
  } catch {
    return null;
  }
}

function writeCachedIdentity(
  uid: string,
  email: string,
  resolved: ResolvedAcademyIdentity
): void {
  if (typeof window === 'undefined' || !uid || !email) return;
  try {
    if (
      resolved.role === 'admin' ||
      resolved.role === 'teacher' ||
      resolved.role === 'student'
    ) {
      const payload: CachedIdentityPayload = {
        uid,
        email,
        identity: resolved,
        cachedAt: Date.now(),
      };
      window.localStorage.setItem(CACHED_IDENTITY_STORAGE_KEY, JSON.stringify(payload));
    } else {
      window.localStorage.removeItem(CACHED_IDENTITY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

function clearCachedIdentity(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CACHED_IDENTITY_STORAGE_KEY);
  } catch {
    // Ignore storage issues
  }
}

function readInitialInviteToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('invite')?.trim() || '';
    if (isValidInviteTokenFormat(fromUrl)) {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const fromSession = window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY)?.trim() || '';
    if (isValidInviteTokenFormat(fromSession)) {
      return fromSession;
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

function clearStoredInviteToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    const url = new URL(window.location.href);
    if (url.searchParams.has('invite')) {
      url.searchParams.delete('invite');
      const nextUrl = `${url.pathname}${url.search}${url.hash === '#login' ? '' : url.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl || '/');
    }
  } catch {
    // Ignore history/storage errors
  }
}

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

interface FirebaseAuthContextValue {
  authReady: boolean;
  user: User | null;
  needsEmailVerification: boolean;
  role: AcademyRole;
  roleLoading: boolean;
  identity: ResolvedAcademyIdentity | null;
  academyStudents: AcademyStudentRecord[];
  academyStudentContacts: Record<string, string>;
  academyReports: AcademyReportRecord[];
  academyChecklistTemplates: Record<ChecklistTrack, AcademyChecklistTemplate>;
  academyReportChecklists: Record<string, AcademyReportChecklistRecord>;
  academySchedules: AcademyScheduleRecord[];
  academySessionLogs: AcademySessionLogRecord[];
  syncState: CloudSyncState;
  lastSyncedAt: number | null;
  authError: string | null;
  clearAuthError: () => void;
  pendingInviteToken: string | null;
  inviteNotice: { type: 'success' | 'info' | 'error'; text: string } | null;
  clearInviteNotice: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithMicrosoft: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshEmailVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  syncNow: () => Promise<void>;
  refreshIdentity: () => Promise<void>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({
  authReady: false,
  user: null,
  needsEmailVerification: false,
  role: 'unassigned',
  roleLoading: false,
  identity: null,
  academyStudents: [],
  academyStudentContacts: {},
  academyReports: [],
  academyChecklistTemplates: getDefaultChecklistTemplates(),
  academyReportChecklists: {},
  academySchedules: [],
  academySessionLogs: [],
  syncState: 'idle',
  lastSyncedAt: null,
  authError: null,
  clearAuthError: () => {},
  pendingInviteToken: null,
  inviteNotice: null,
  clearInviteNotice: () => {},
  signInWithGoogle: async () => {},
  signInWithMicrosoft: async () => {},
  signInWithApple: async () => {},
  signInWithEmail: async () => false,
  signUpWithEmail: async () => false,
  sendPasswordReset: async () => false,
  resendVerificationEmail: async () => false,
  refreshEmailVerification: async () => false,
  signOutUser: async () => {},
  syncNow: async () => {},
  refreshIdentity: async () => {},
});

type AuthActionContext =
  | 'google'
  | 'microsoft'
  | 'apple'
  | 'email-signin'
  | 'email-signup'
  | 'reset'
  | 'verify';

function mapAuthErrorToArabic(err: unknown, context: AuthActionContext): string | null {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  switch (code) {
    case 'auth/popup-blocked':
      return 'المتصفح منع نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة وحاول مرة أخرى.';
    case 'auth/unauthorized-domain':
      return 'هذا الرابط غير مضاف بعد في النطاقات المسموحة داخل Firebase.';
    case 'auth/network-request-failed':
      return 'تعذّر الاتصال بالإنترنت. تأكد من الاتصال وحاول مرة أخرى.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة. يرجى التأكد من كتابته بشكل سليم.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجّل بالفعل. جرّب تسجيل الدخول أو استعادة كلمة المرور.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة — يرجى اختيار كلمة مرور من 6 أحرف أو أرقام على الأقل.';
    case 'auth/user-disabled':
      return 'تم إيقاف هذا الحساب مؤقتاً. يرجى التواصل مع إدارة المنصة.';
    case 'auth/too-many-requests':
      return 'تم إرسال محاولات كثيرة متتالية. انتظر قليلاً ثم حاول مرة أخرى.';
    case 'auth/account-exists-with-different-credential':
      return 'هذا البريد مسجّل بالفعل بطريقة دخول أخرى. استخدم طريقة التسجيل الأصلية للدخول.';
    case 'auth/operation-not-allowed':
      if (context === 'email-signin' || context === 'email-signup' || context === 'reset') {
        return 'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل بعد في إعدادات Firebase. يرجى تفعيله من لوحة Firebase Console.';
      }
      if (context === 'microsoft') {
        return 'تسجيل الدخول بحساب Microsoft غير مفعّل بعد في إعدادات Firebase.';
      }
      if (context === 'apple') {
        return 'تسجيل الدخول بحساب Apple غير مفعّل بعد في إعدادات Firebase.';
      }
      return 'طريقة تسجيل الدخول هذه غير مفعّلة حالياً في إعدادات Firebase.';
    default:
      if (context === 'google') return 'تعذّر تسجيل الدخول بحساب Google. حاول مرة أخرى.';
      if (context === 'microsoft') return 'تعذّر تسجيل الدخول بحساب Microsoft. حاول مرة أخرى.';
      if (context === 'apple') return 'تعذّر تسجيل الدخول بحساب Apple. حاول مرة أخرى.';
      if (context === 'email-signup') return 'تعذّر إنشاء الحساب حالياً. يرجى المحاولة مرة أخرى.';
      if (context === 'reset') return 'تعذّر إرسال رابط استعادة كلمة المرور. حاول مرة أخرى.';
      if (context === 'verify') return 'تعذّر إرسال رسالة تأكيد البريد الإلكتروني. حاول بعد قليل.';
      return 'تعذّر تسجيل الدخول. تأكد من بياناتك وحاول مرة أخرى.';
  }
}

function academyStudentToLocalProfile(s: AcademyStudentRecord): StudentProfileRecord {
  const base = buildDefaultStudentProfile(s.name, {
    level: s.level,
    goal: s.goal,
    notes: s.notes,
    tajweed: s.tajweed,
    reading: s.reading,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  });
  return {
    ...base,
    id: s.id,
    whiteboard: s.whiteboard ?? base.whiteboard,
    book: s.book ?? base.book,
  };
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [roleLoading, setRoleLoading] = useState(false);
  const [identity, setIdentity] = useState<ResolvedAcademyIdentity | null>(null);
  const [academyStudents, setAcademyStudents] = useState<AcademyStudentRecord[]>([]);
  const [academyStudentContacts, setAcademyStudentContacts] = useState<Record<string, string>>({});
  const [academyReports, setAcademyReports] = useState<AcademyReportRecord[]>([]);
  const [academyChecklistTemplates, setAcademyChecklistTemplates] = useState<
    Record<ChecklistTrack, AcademyChecklistTemplate>
  >(() => getDefaultChecklistTemplates());
  const [academyReportChecklists, setAcademyReportChecklists] = useState<
    Record<string, AcademyReportChecklistRecord>
  >({});
  const [academySchedules, setAcademySchedules] = useState<AcademyScheduleRecord[]>([]);
  const [academySessionLogs, setAcademySessionLogs] = useState<AcademySessionLogRecord[]>([]);
  const [syncState, setSyncState] = useState<CloudSyncState>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() =>
    readInitialInviteToken()
  );
  const [inviteNotice, setInviteNotice] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const pendingInviteRef = useRef<string | null>(pendingInviteToken);
  pendingInviteRef.current = pendingInviteToken;
  const pushTimerRef = useRef<number | null>(null);
  const activeSyncRef = useRef(false);
  const syncGenerationRef = useRef(0);
  const syncedEmailPairsRef = useRef<Set<string>>(new Set());

  const needsEmailVerification = Boolean(user && !emailVerified);
  const role: AcademyRole = needsEmailVerification ? 'unassigned' : (identity?.role ?? 'unassigned');

  const loadIdentity = useCallback(async (currentUser: User) => {
    if (!currentUser.emailVerified) {
      setIdentity(null);
      setRoleLoading(false);
      return;
    }
    setRoleLoading(true);
    try {
      const inviteToken = pendingInviteRef.current;
      if (inviteToken) {
        const claimResult = await claimAcademyInvite(currentUser, inviteToken);
        clearStoredInviteToken();
        setPendingInviteToken(null);
        pendingInviteRef.current = null;
        if (claimResult.status === 'claimed') {
          setInviteNotice({
            type: 'success',
            text:
              claimResult.role === 'teacher'
                ? `تم تفعيل حسابك كمعلم بنجاح، أهلاً بك أستاذ ${claimResult.targetName || ''}!`
                : `تم ربط وتفعيل حساب الطالب «${claimResult.targetName || ''}» بنجاح!`,
          });
        } else if (claimResult.status === 'already_has_role' && claimResult.message) {
          setInviteNotice({ type: 'info', text: claimResult.message });
        } else if (
          (claimResult.status === 'invalid' || claimResult.status === 'error') &&
          claimResult.message
        ) {
          setInviteNotice({ type: 'error', text: claimResult.message });
        }
      }
      const resolved = await resolveUserAcademyIdentity(currentUser);
      setIdentity(resolved);
    } catch (err) {
      console.error('[FirebaseProvider] Role resolution failed:', err);
      setIdentity({ role: 'unassigned', teacherProfile: null, studentProfile: null });
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      syncGenerationRef.current += 1;
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (!nextUser) {
        resetCloudSyncCache();
        setIdentity(null);
        setRoleLoading(false);
        setAcademyStudents([]);
        setAcademyStudentContacts({});
        setAcademyReports([]);
        setAcademyChecklistTemplates(getDefaultChecklistTemplates());
        setAcademyReportChecklists({});
        setAcademySchedules([]);
        setAcademySessionLogs([]);
        setSyncState('idle');
        setLastSyncedAt(null);
      } else if (!nextUser.emailVerified) {
        // Hold Firestore access until the user verifies their email address (required by firestore.rules)
        setIdentity(null);
        setRoleLoading(false);
        setAcademyStudents([]);
        setAcademyStudentContacts({});
        setAcademyReports([]);
        setAcademyChecklistTemplates(getDefaultChecklistTemplates());
        setAcademyReportChecklists({});
        setAcademySchedules([]);
        setAcademySessionLogs([]);
        setSyncState('idle');
      } else {
        void loadIdentity(nextUser);
      }
    });
    return unsub;
  }, [loadIdentity]);

  const runFullSync = useCallback(async (currentUser: User) => {
    if (activeSyncRef.current) return;
    if (
      !auth.currentUser ||
      auth.currentUser.uid !== currentUser.uid ||
      !auth.currentUser.emailVerified
    ) {
      return;
    }
    const myGen = syncGenerationRef.current;
    const isStillActive = () =>
      syncGenerationRef.current === myGen &&
      Boolean(
        auth.currentUser &&
          auth.currentUser.uid === currentUser.uid &&
          auth.currentUser.emailVerified
      );

    activeSyncRef.current = true;
    setSyncState('syncing');
    try {
      await ensureUserProfileDoc(currentUser);
      if (!isStillActive()) return;
      await pullAllFromCloud(currentUser.uid);
      if (!isStillActive()) return;
      await pushLocalChangesToCloud(currentUser.uid);
      if (!isStillActive()) return;
      setSyncState('synced');
      setLastSyncedAt(Date.now());
    } catch (err) {
      if (!isStillActive()) return;
      if (isTransientOfflineError(err)) {
        console.warn('[FirebaseProvider] Sync deferred — client temporarily offline.');
        setSyncState('idle');
      } else {
        console.error('[FirebaseProvider] Sync failed:', err);
        setSyncState('error');
      }
    } finally {
      activeSyncRef.current = false;
    }
  }, []);

  const uid = user?.uid ?? null;
  const userEmail = normalizeEmail(user?.email);

  const studentUseUid = Boolean(identity?.studentProfile?.studentUid);

  // Scoped real-time Academy subscriptions for Admin / Teacher / Student
  useEffect(() => {
    if (!authReady || !user || needsEmailVerification || roleLoading || role === 'unassigned' || !userEmail) {
      setAcademyStudents([]);
      setAcademyStudentContacts({});
      setAcademyReports([]);
      setAcademyChecklistTemplates(getDefaultChecklistTemplates());
      setAcademyReportChecklists({});
      setAcademySchedules([]);
      setAcademySessionLogs([]);
      return;
    }

    const scope = {
      role,
      email: userEmail,
      uid: uid || undefined,
      useStudentUid: studentUseUid,
    };
    const unsubContacts =
      role === 'admin'
        ? subscribeAcademyStudentContacts((contacts) => {
            setAcademyStudentContacts(contacts);
          })
        : () => {
            setAcademyStudentContacts({});
          };

    // Dynamic checklist templates & isolated report checklists are strictly for Admin & Teachers
    const unsubTemplates =
      role === 'admin' || role === 'teacher'
        ? subscribeAcademyChecklistTemplates((templates) => {
            setAcademyChecklistTemplates(templates);
          })
        : () => {
            setAcademyChecklistTemplates(getDefaultChecklistTemplates());
          };

    const unsubReportChecklists =
      role === 'admin' || role === 'teacher'
        ? subscribeAcademyReportChecklists({ role, email: userEmail }, (map) => {
            setAcademyReportChecklists(map);
          })
        : () => {
            setAcademyReportChecklists({});
          };

    const unsubStudents = subscribeAcademyStudents(scope, (items) => {
      setAcademyStudents(items);
      // Keep student identity fresh if student's own doc updated
      if (role === 'student') {
        const activeOwn = items.find((s) => s.status === 'active') || items[0] || null;
        setIdentity((prev) => (prev ? { ...prev, studentProfile: activeOwn } : prev));
      } else {
        // Sync admin/teacher assigned academy students into local StudentsProgram directory
        const activeLocal = items
          .filter((s) => s.status === 'active')
          .map(academyStudentToLocalProfile);
        if (activeLocal.length > 0) {
          mergeStudentsFromCloud(activeLocal);
        }
      }
    });

    const unsubReports = subscribeAcademyReports(scope, (reports) => {
      setAcademyReports(reports);
    });

    const unsubSchedules = subscribeAcademySchedules(scope, (sessions) => {
      setAcademySchedules(sessions);
    });

    const unsubSessionLogs = subscribeAcademySessionLogs(scope, (logs) => {
      setAcademySessionLogs(logs);
    });

    return () => {
      unsubContacts();
      unsubTemplates();
      unsubReportChecklists();
      unsubStudents();
      unsubReports();
      unsubSchedules();
      unsubSessionLogs();
    };
  }, [authReady, user, needsEmailVerification, roleLoading, role, userEmail, uid, studentUseUid]);

  // Admin-only automatic backfill of opaque studentUid & legacy report approvalStatus
  useEffect(() => {
    if (!authReady || !user || needsEmailVerification || roleLoading || !userEmail) return;
    if (role !== 'admin') return;

    for (const r of academyReports) {
      if (!r.approvalStatus) {
        const key = `appr:${r.id}`;
        if (!syncedEmailPairsRef.current.has(key)) {
          syncedEmailPairsRef.current.add(key);
          void backfillLegacyReportApproval(r.id);
        }
      }
    }

    for (const s of academyStudents) {
      if (s.status !== 'active' || !s.studentUid) continue;
      const needsReportSync = academyReports.some(
        (r) => r.studentId === s.id && r.studentUid !== s.studentUid
      );
      const needsScheduleSync = academySchedules.some(
        (sc) => sc.studentId === s.id && sc.studentUid !== s.studentUid
      );
      const needsLogSync = academySessionLogs.some(
        (lg) => lg.studentId === s.id && lg.studentUid !== s.studentUid
      );
      if (!needsReportSync && !needsScheduleSync && !needsLogSync) continue;
      const pairKey = `uid:${s.id}:${s.studentUid}`;
      if (syncedEmailPairsRef.current.has(pairKey)) continue;
      syncedEmailPairsRef.current.add(pairKey);
      void syncStudentUidToRelatedRecords(s.id, s.studentUid);
    }
  }, [
    authReady,
    user,
    needsEmailVerification,
    roleLoading,
    role,
    userEmail,
    academyStudents,
    academyReports,
    academySchedules,
    academySessionLogs,
  ]);

  // Personal teacher workspace cloud sync (only for Admin and Teacher roles)
  useEffect(() => {
    if (!authReady || !uid || !user || needsEmailVerification || roleLoading) return;
    if (role !== 'admin' && role !== 'teacher') return;

    void runFullSync(user);

    const scheduleDebouncedPush = () => {
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
      const scheduledGen = syncGenerationRef.current;
      pushTimerRef.current = window.setTimeout(async () => {
        pushTimerRef.current = null;
        if (activeSyncRef.current) return;
        const isStillActive = () =>
          syncGenerationRef.current === scheduledGen &&
          Boolean(
            auth.currentUser &&
              auth.currentUser.uid === uid &&
              auth.currentUser.emailVerified
          );
        if (!isStillActive()) return;
        activeSyncRef.current = true;
        setSyncState('syncing');
        try {
          await ensureUserProfileDoc(user);
          if (!isStillActive()) return;
          await pushLocalChangesToCloud(uid);
          if (!isStillActive()) return;
          setSyncState('synced');
          setLastSyncedAt(Date.now());
        } catch (err) {
          if (!isStillActive()) return;
          if (isTransientOfflineError(err)) {
            console.warn('[FirebaseProvider] Debounced push deferred — client temporarily offline.');
            setSyncState('idle');
          } else {
            console.error('[FirebaseProvider] Debounced push failed:', err);
            setSyncState('error');
          }
        } finally {
          activeSyncRef.current = false;
        }
      }, 2000);
    };

    const handleOnline = () => {
      void runFullSync(user);
    };
    window.addEventListener('online', handleOnline);

    const unsubReports = subscribeReportStore(scheduleDebouncedPush);
    const unsubStudents = subscribeStudentProfiles(scheduleDebouncedPush);
    const unsubSchedule = subscribeWeeklySchedule(scheduleDebouncedPush);

    return () => {
      window.removeEventListener('online', handleOnline);
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      unsubReports();
      unsubStudents();
      unsubSchedule();
    };
  }, [authReady, uid, user, needsEmailVerification, roleLoading, role, runFullSync]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const clearInviteNotice = useCallback(() => {
    setInviteNotice(null);
  }, []);

  const signInWithSocialProvider = useCallback(
    async (provider: AuthProvider, context: 'google' | 'microsoft' | 'apple') => {
      setAuthError(null);
      try {
        await signInWithPopup(auth, provider);
      } catch (err) {
        const message = mapAuthErrorToArabic(err, context);
        if (message) {
          setAuthError(message);
        }
        const code = (err as { code?: string } | null)?.code;
        if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          console.warn(`[FirebaseProvider] ${context} sign-in error:`, code || err);
        }
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithSocialProvider(googleProvider, 'google');
  }, [signInWithSocialProvider]);

  const signInWithMicrosoft = useCallback(async () => {
    await signInWithSocialProvider(microsoftProvider, 'microsoft');
  }, [signInWithSocialProvider]);

  const signInWithApple = useCallback(async () => {
    await signInWithSocialProvider(appleProvider, 'apple');
  }, [signInWithSocialProvider]);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return false;
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      setEmailVerified(Boolean(cred.user.emailVerified));
      return true;
    } catch (err) {
      const message = mapAuthErrorToArabic(err, 'email-signin');
      if (message) setAuthError(message);
      console.warn('[FirebaseProvider] Email sign-in error:', (err as { code?: string } | null)?.code || err);
      return false;
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const cleanName = fullName.trim();
      const cleanEmail = email.trim();
      if (!cleanName) {
        setAuthError('يرجى إدخال الاسم الكامل.');
        return false;
      }
      if (!cleanEmail) {
        setAuthError('يرجى إدخال البريد الإلكتروني.');
        return false;
      }
      if (password.length < 6) {
        setAuthError('كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.');
        return false;
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch (profileErr) {
          console.warn('[FirebaseProvider] Could not update display name:', profileErr);
        }
        try {
          await sendEmailVerification(cred.user);
        } catch (verifyErr) {
          console.warn('[FirebaseProvider] Initial verification email failed:', verifyErr);
        }
        setEmailVerified(Boolean(cred.user.emailVerified));
        return true;
      } catch (err) {
        const message = mapAuthErrorToArabic(err, 'email-signup');
        if (message) setAuthError(message);
        console.warn('[FirebaseProvider] Email sign-up error:', (err as { code?: string } | null)?.code || err);
        return false;
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('يرجى إدخال البريد الإلكتروني أولاً.');
      return false;
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return true;
    } catch (err) {
      const message = mapAuthErrorToArabic(err, 'reset');
      if (message) setAuthError(message);
      console.warn('[FirebaseProvider] Password reset error:', (err as { code?: string } | null)?.code || err);
      return false;
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) return false;
    try {
      await sendEmailVerification(current);
      return true;
    } catch (err) {
      const message = mapAuthErrorToArabic(err, 'verify');
      if (message) setAuthError(message);
      console.warn('[FirebaseProvider] Resend verification error:', (err as { code?: string } | null)?.code || err);
      return false;
    }
  }, []);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    const current = auth.currentUser;
    if (!current) return false;
    try {
      await current.reload();
      if (current.emailVerified) {
        await current.getIdToken(true);
        setEmailVerified(true);
        await loadIdentity(current);
        return true;
      }
      setEmailVerified(false);
      return false;
    } catch (err) {
      const message = mapAuthErrorToArabic(err, 'verify');
      if (message) setAuthError(message);
      console.warn('[FirebaseProvider] Refresh verification error:', err);
      return false;
    }
  }, [loadIdentity]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    clearCachedIdentity();
    syncGenerationRef.current += 1;
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('[FirebaseProvider] Sign-out error:', err);
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!user || needsEmailVerification) return;
    if (role === 'admin' || role === 'teacher') {
      await runFullSync(user);
    } else {
      await loadIdentity(user);
    }
  }, [user, needsEmailVerification, role, runFullSync, loadIdentity]);

  const refreshIdentity = useCallback(async () => {
    if (!user) return;
    if (needsEmailVerification) {
      await refreshEmailVerification();
      return;
    }
    await loadIdentity(user);
  }, [user, needsEmailVerification, refreshEmailVerification, loadIdentity]);

  return (
    <FirebaseAuthContext.Provider
      value={{
        authReady,
        user,
        needsEmailVerification,
        role,
        roleLoading,
        identity,
        academyStudents,
        academyStudentContacts,
        academyReports,
        academyChecklistTemplates,
        academyReportChecklists,
        academySchedules,
        academySessionLogs,
        syncState,
        lastSyncedAt,
        authError,
        clearAuthError,
        pendingInviteToken,
        inviteNotice,
        clearInviteNotice,
        signInWithGoogle,
        signInWithMicrosoft,
        signInWithApple,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshEmailVerification,
        signOutUser,
        syncNow,
        refreshIdentity,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  return useContext(FirebaseAuthContext);
}
