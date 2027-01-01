import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronsLeft,
  ChevronsRight,
  Info,
  LogOut,
  Menu,
  X,
  type LucideIcon,
} from 'lucide-react';
import { SafaraTypographyLogo } from '../SafaraTypographyLogo';
import { ACADEMY_ROLE_LABELS, type AcademyRole } from '../../firebase/academyStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { toArabicDigits } from '../../utils/mushafData';
import { playTabSwitch } from '../../utils/feedbackEffects';

// Keep sidebar toggle in-session only so portals always open with the full brand logo visible

export interface PortalNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  group?: 'main' | 'classroom';
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  description: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
  targetSectionId?: string;
  onClick?: () => void;
  meta?: string;
}

interface AcademyPortalShellProps {
  portalTitle: string;
  portalSubtitle: string;
  role: AcademyRole;
  navItems: ReadonlyArray<PortalNavItem>;
  activeSectionId: string;
  onSelectSection: (id: string) => void;
  headerAction?: React.ReactNode;
  notifications?: ReadonlyArray<PortalNotificationItem>;
  children: React.ReactNode;
}

const ROLE_ACCENT_STYLES: Record<
  AcademyRole,
  {
    kickerText: string;
    activeIcon: string;
    classroomActiveBg: string;
    classroomIcon: string;
    avatarRing: string;
    badgeBg: string;
  }
> = {
  admin: {
    kickerText: 'text-amber-300',
    activeIcon: 'text-[#0032C4]',
    classroomActiveBg: 'bg-gradient-to-l from-amber-300 to-amber-400 text-[#001868]',
    classroomIcon: 'text-amber-300',
    avatarRing: 'border-amber-300/75',
    badgeBg: 'bg-amber-300 text-[#001868]',
  },
  teacher: {
    kickerText: 'text-sky-200',
    activeIcon: 'text-[#0032C4]',
    classroomActiveBg: 'bg-white text-[#00289E]',
    classroomIcon: 'text-sky-300',
    avatarRing: 'border-sky-300/75',
    badgeBg: 'bg-sky-300 text-[#001868]',
  },
  student: {
    kickerText: 'text-emerald-200',
    activeIcon: 'text-[#057D56]',
    classroomActiveBg: 'bg-gradient-to-l from-emerald-300 to-emerald-400 text-[#001868]',
    classroomIcon: 'text-emerald-300',
    avatarRing: 'border-emerald-300/75',
    badgeBg: 'bg-emerald-300 text-[#001868]',
  },
  unassigned: {
    kickerText: 'text-blue-200',
    activeIcon: 'text-[#0032C4]',
    classroomActiveBg: 'bg-white text-[#00289E]',
    classroomIcon: 'text-blue-200',
    avatarRing: 'border-white/50',
    badgeBg: 'bg-white text-[#00238F]',
  },
};

export const AcademyPortalShell: React.FC<AcademyPortalShellProps> = ({
  portalTitle,
  role,
  navItems,
  activeSectionId,
  onSelectSection,
  headerAction,
  notifications = [],
  children,
}) => {
  const { user, identity, signOutUser } = useFirebaseAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const readStorageKey = useMemo(
    () => `haqq_portal_notif_read_${role}_${user?.uid || 'anon'}`,
    [role, user?.uid]
  );

  const [readIds, setReadIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(`haqq_portal_notif_read_${role}_${user?.uid || 'anon'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(readStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setReadIds(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []);
    } catch {
      setReadIds([]);
    }
  }, [readStorageKey]);

  const persistReadIds = (next: string[]) => {
    setReadIds(next);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(readStorageKey, JSON.stringify(next.slice(-150)));
    } catch {
      // Ignore storage quota errors
    }
  };

  const readIdSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIdSet.has(n.id)).length,
    [notifications, readIdSet]
  );

  const markAllRead = () => {
    const merged = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistReadIds(merged);
  };

  const handleNotificationClick = (item: PortalNotificationItem) => {
    if (!readIdSet.has(item.id)) {
      persistReadIds([...readIds, item.id]);
    }
    setNotifOpen(false);
    if (item.onClick) {
      item.onClick();
    } else if (item.targetSectionId) {
      handleNavClick(item.targetSectionId);
    }
  };

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [notifOpen]);

  const toggleDesktopSidebar = () => {
    playTabSwitch();
    setDesktopCollapsed((prev) => !prev);
  };

  const displayName =
    (role === 'student' && identity?.studentProfile?.name) ||
    (role === 'teacher' && identity?.teacherProfile?.name) ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'الحساب';

  const roleLabel = ACADEMY_ROLE_LABELS[role];
  const accent = ROLE_ACCENT_STYLES[role];

  const mainItems = navItems.filter((item) => item.group !== 'classroom');
  const classroomItems = navItems.filter((item) => item.group === 'classroom');

  const handleNavClick = (id: string) => {
    if (id !== activeSectionId) {
      playTabSwitch();
      onSelectSection(id);
    }
    setMobileOpen(false);
  };

  const renderSidebarBody = (compact: boolean, showMobileClose?: boolean) => (
    <div className="academy-portal-sidebar-surface flex h-full flex-col overflow-hidden bg-[#001F7A]/92 text-white md:bg-[#001F7A]/84">
      {showMobileClose && (
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <span className={`truncate text-[13.5px] font-extrabold ${accent.kickerText}`}>
            {portalTitle}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/85 transition hover:bg-white/12 hover:text-white"
            aria-label="إغلاق القائمة الجانبية"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      <nav
        className={`academy-portal-nav flex-1 overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          compact ? 'px-2.5 py-4' : 'px-3.5 py-4'
        }`}
        aria-label="القائمة الجانبية"
      >
        <div className="space-y-1">
          {mainItems.map((item) => {
            const Icon = item.icon;
            const active = activeSectionId === item.id;
            const hasBadge = typeof item.badge === 'number' && item.badge > 0;
            const tooltipText = hasBadge
              ? `${item.label} (${toArabicDigits(item.badge!)})`
              : item.label;

            if (compact) {
              return (
                <button
                  key={item.id}
                  type="button"
                  title={tooltipText}
                  aria-label={tooltipText}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    active
                      ? 'bg-white text-[#00238F] shadow-[0_10px_22px_-10px_rgba(0,12,64,0.5)]'
                      : 'text-blue-100/85 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-[19px] w-[19px] ${
                      active ? accent.activeIcon : 'text-blue-200/85'
                    }`}
                    strokeWidth={active ? 2.3 : 1.9}
                    aria-hidden="true"
                  />
                  {hasBadge && (
                    <span
                      className={`absolute -left-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums shadow-xs ${
                        active ? 'bg-[#0032C4] text-white' : accent.badgeBg
                      }`}
                    >
                      {toArabicDigits(item.badge!)}
                    </span>
                  )}
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-right text-[14px] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  active
                    ? 'bg-white font-extrabold text-[#00238F] shadow-[0_10px_22px_-10px_rgba(0,12,64,0.5)]'
                    : 'font-bold text-blue-50/88 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      active ? accent.activeIcon : 'text-blue-200/80'
                    }`}
                    strokeWidth={active ? 2.3 : 1.9}
                    aria-hidden="true"
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {hasBadge && (
                  <span
                    className={`shrink-0 text-[12px] font-extrabold tabular-nums ${
                      active ? 'text-[#0032C4]' : accent.kickerText
                    }`}
                  >
                    {toArabicDigits(item.badge!)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {classroomItems.length > 0 && (
          <div className="mt-5 border-t border-white/12 pt-4">
            {!compact && (
              <div className="mb-2 overflow-hidden truncate whitespace-nowrap px-3.5 text-[11.5px] font-bold text-blue-200/70">
                قاعة التعليم والبرامج
              </div>
            )}
            <div className="space-y-1">
              {classroomItems.map((item) => {
                const Icon = item.icon;
                const active = activeSectionId === item.id;

                if (compact) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleNavClick(item.id)}
                      className={`mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                        active
                          ? `${accent.classroomActiveBg} shadow-[0_10px_22px_-10px_rgba(0,12,64,0.5)]`
                          : 'text-white/95 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`h-[19px] w-[19px] ${
                          active ? 'text-[#001868]' : accent.classroomIcon
                        }`}
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </button>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleNavClick(item.id)}
                    className={`flex w-full items-center gap-3 overflow-hidden rounded-xl px-3.5 py-2.5 text-right text-[14px] font-extrabold transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                      active
                        ? `${accent.classroomActiveBg} shadow-[0_10px_22px_-10px_rgba(0,12,64,0.5)]`
                        : 'text-white/95 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 ${
                        active ? 'text-[#001868]' : accent.classroomIcon
                      }`}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Sidebar Bottom Account Footer */}
      <div
        className={`shrink-0 border-t border-white/12 ${
          compact ? 'flex flex-col items-center gap-2 px-2 py-3' : 'px-3.5 py-3'
        }`}
      >
        {compact ? (
          <>
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                title={`${displayName} — ${roleLabel}`}
                referrerPolicy="no-referrer"
                className={`h-9 w-9 rounded-full border-2 object-cover ${accent.avatarRing}`}
              />
            ) : (
              <div
                title={`${displayName} — ${roleLabel}`}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/12 text-xs font-extrabold text-white"
              >
                {displayName.slice(0, 1)}
              </div>
            )}

            <span className="my-0.5 h-px w-6 bg-white/12" aria-hidden="true" />

            <button
              type="button"
              onClick={() => void signOutUser()}
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-200/90 transition hover:bg-rose-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : (
          <div>
            <div className="flex items-center gap-2.5 overflow-hidden px-1 pb-2.5">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className={`h-9 w-9 shrink-0 rounded-full border-2 object-cover ${accent.avatarRing}`}
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/12 text-xs font-extrabold text-white">
                  {displayName.slice(0, 1)}
                </div>
              )}
              <div className="min-w-0 flex-1 overflow-hidden leading-tight">
                <div className="truncate whitespace-nowrap text-[13px] font-extrabold text-white">
                  {displayName}
                </div>
                <div className={`mt-0.5 truncate whitespace-nowrap text-[11px] font-bold ${accent.kickerText}`}>
                  {roleLabel}
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl px-3 py-2 text-[12.5px] font-bold text-rose-200/95 transition hover:bg-rose-500/18 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">تسجيل الخروج</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const activeNav = navItems.find((n) => n.id === activeSectionId);
  const showSubPageHeading =
    activeSectionId !== 'overview' && activeSectionId !== 'programs' && Boolean(activeNav?.label);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-30 flex flex-col bg-transparent text-[#0A192F]"
      style={
        {
          fontFamily: "'IBM Plex Sans Arabic', 'Cairo', sans-serif",
          '--font-display': "'Almarai', 'IBM Plex Sans Arabic', sans-serif",
        } as React.CSSProperties
      }
    >
      {/* Unified Clean Top Bar — Logo stays fixed in one exact spot with zero boxed crosshairs border */}
      <header className="academy-portal-topbar relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/18 bg-[#001F7A]/84 px-4 text-white sm:h-[60px] md:pl-6 md:pr-[18px] lg:pl-7">
        {/* Right: Sleek Sidebar Toggle + Balanced Divider + Fixed Brand Logo */}
        <div className="flex min-w-0 items-center gap-3">
          {/* Phone Drawer Trigger (< 768px) */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/85 transition hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:hidden"
            aria-label={mobileOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" strokeWidth={1.85} />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={1.85} />
            )}
          </button>

          {/* Desktop & Tablet Sleek Collapse Button (>= 768px) */}
          <button
            type="button"
            onClick={toggleDesktopSidebar}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/80 transition hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:flex"
            title={desktopCollapsed ? 'توسيع القائمة الجانبية' : 'طيّ القائمة الجانبية'}
            aria-label={desktopCollapsed ? 'توسيع القائمة الجانبية' : 'طيّ القائمة الجانبية'}
          >
            {desktopCollapsed ? (
              <ChevronsLeft className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
            ) : (
              <ChevronsRight className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
            )}
          </button>

          <span className="hidden h-5 w-px shrink-0 bg-white/14 md:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => handleNavClick(mainItems[0]?.id || 'overview')}
            className="inline-flex shrink-0 items-center gap-2.5 rounded-lg transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            title="العودة إلى الرئيسية"
            aria-label={`أكاديمية ${portalTitle} — العودة إلى الرئيسية`}
          >
            <SafaraTypographyLogo
              size="sm"
              variant="original"
              showEmblem
              showTagline={false}
              interactive={false}
              className="[&_.haqq-tilawat-lockup]:!text-[21px] [&_.haqq-tilawat-lockup]:!leading-none sm:[&_.haqq-tilawat-lockup]:!text-[23px]"
              instanceId="portal-header-logo"
            />
            <span
              className="hidden text-[14px] font-bold leading-none text-[#E2EEFF]/80 [text-shadow:0_1px_2px_rgba(2,14,72,0.18)] sm:inline sm:text-[15.5px]"
              style={{ fontFamily: "'Zain', 'Almarai', 'Cairo', sans-serif" }}
            >
              أكاديمية
            </span>
          </button>
        </div>

        {/* Left: Portal Title + Notifications Bell + Optional Action */}
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <span
            className={`truncate whitespace-nowrap text-[13px] font-extrabold ${
              headerAction ? 'hidden xl:inline' : 'hidden sm:inline'
            } ${accent.kickerText}`}
          >
            {portalTitle}
          </span>

          {/* Notifications Bell Dropdown */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={
                unreadCount > 0
                  ? `الإشعارات (${toArabicDigits(unreadCount)} غير مقروء)`
                  : 'الإشعارات'
              }
              aria-expanded={notifOpen}
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -left-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold tabular-nums text-[#001868] shadow-sm ring-2 ring-[#001F7A]">
                  {unreadCount > 9 ? '+٩' : toArabicDigits(unreadCount)}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                role="dialog"
                aria-label="قائمة الإشعارات"
                className="fixed left-3 right-3 top-[60px] z-[90] overflow-hidden rounded-2xl border border-[#D4E2FA] bg-white text-[#0A192F] shadow-[0_22px_50px_-14px_rgba(0,16,74,0.45)] sm:absolute sm:left-0 sm:right-auto sm:top-[calc(100%+10px)] sm:w-[348px]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#EAF1FC] bg-[#F7FAFF] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[14px] font-extrabold text-[#00238F]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      الإشعارات
                    </span>
                    {unreadCount > 0 && (
                      <span className="rounded-md bg-[#EBF2FF] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#0032C4]">
                        {toArabicDigits(unreadCount)} جديد
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-bold text-[#0032C4] transition hover:bg-[#EBF2FF]"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>قراءة الكل</span>
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="px-5 py-9 text-center">
                    <Bell className="mx-auto mb-2 h-8 w-8 text-[#0047FF]/25" aria-hidden="true" />
                    <p className="text-[13px] font-bold text-slate-600">
                      لا توجد إشعارات جديدة حالياً
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-400">
                      ستظهر هنا التنبيهات المهمة فور حدوثها.
                    </p>
                  </div>
                ) : (
                  <ul className="max-h-[360px] divide-y divide-[#EEF3FC] overflow-y-auto">
                    {notifications.map((item) => {
                      const isUnread = !readIdSet.has(item.id);
                      const IconComp =
                        item.tone === 'success'
                          ? CheckCircle2
                          : item.tone === 'warning' || item.tone === 'danger'
                            ? AlertTriangle
                            : Info;
                      const iconStyle =
                        item.tone === 'success'
                          ? 'bg-emerald-50 text-emerald-700'
                          : item.tone === 'danger'
                            ? 'bg-rose-50 text-rose-700'
                            : item.tone === 'warning'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-sky-50 text-[#0032C4]';

                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleNotificationClick(item)}
                            className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-right transition hover:bg-[#F3F8FF] ${
                              isUnread ? 'bg-[#F7FAFF]' : 'bg-white'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}
                            >
                              <IconComp className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center justify-between gap-2">
                                <span
                                  className={`truncate text-[13px] ${
                                    isUnread
                                      ? 'font-extrabold text-[#00238F]'
                                      : 'font-bold text-slate-700'
                                  }`}
                                >
                                  {item.title}
                                </span>
                                {isUnread && (
                                  <span
                                    aria-hidden="true"
                                    className="h-2 w-2 shrink-0 rounded-full bg-[#0047FF]"
                                  />
                                )}
                              </span>
                              <span className="mt-0.5 block text-[12px] font-medium leading-snug text-slate-500">
                                {item.description}
                              </span>
                              {item.meta && (
                                <span className="mt-1 block text-[11px] font-bold text-[#0032C4]/80">
                                  {item.meta}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {headerAction}
        </div>
      </header>

      {/* Body Below Top Bar: Collapsible Glass Sidebar + Scrollable Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop & Tablet Collapsible Right Glass Sidebar (steady down to 768px) */}
        <aside
          className={`academy-portal-sidebar relative z-10 hidden shrink-0 overflow-hidden border-l border-white/18 transition-[width] duration-200 ease-out md:block ${
            desktopCollapsed ? 'is-collapsed w-[72px]' : 'w-[244px]'
          }`}
        >
          {renderSidebarBody(desktopCollapsed)}
        </aside>

        {/* Phone-Only Drawer Sidebar (< 768px) */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <button
              type="button"
              aria-label="إغلاق القائمة الجانبية"
              className="absolute inset-0 border-0 bg-[#00104A]/55 backdrop-blur-[2px] outline-none focus:outline-none"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 h-full w-[264px] max-w-[84vw] overflow-hidden border-l border-white/12 shadow-[-16px_0_40px_rgba(0,10,56,0.55)]">
              {renderSidebarBody(false, true)}
            </div>
          </div>
        )}

        {/* Scrollable Workspace Viewport */}
        <main className="academy-portal-main min-w-0 flex-1 overflow-y-auto scroll-pt-4 px-4 py-5 sm:px-6 sm:py-6 lg:px-7">
          <div className="mx-auto w-full max-w-[1360px]">
            {showSubPageHeading && (
              <h1
                className="academy-portal-subpage-heading mb-5 px-1 text-[23px] font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.35)] sm:text-[26px]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {activeNav?.label}
              </h1>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AcademyPortalShell;
