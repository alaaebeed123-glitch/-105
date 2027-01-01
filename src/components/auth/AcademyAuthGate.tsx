import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Copy,
  Link2,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  X,
} from 'lucide-react';
import { SafaraTypographyLogo } from '../SafaraTypographyLogo';
import { SilkWaveBackground } from '../SilkWaveBackground';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';

/** Official platform royal cobalt & gold palette (harmonized with brand mark & interior) */
const BRAND_BLUE = '#003BE0';
const BRAND_BLUE_DARK = '#002294';
const BRAND_AMBER = '#F59E0B';
const BRAND_NAVY_TEXT = '#0F172A';
const BRAND_FONT = "'IBM Plex Sans Arabic', 'Cairo', sans-serif";
const DISPLAY_FONT = "'Almarai', 'IBM Plex Sans Arabic', sans-serif";

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|MicroMessenger|Snapchat|Twitter|wv\)/i.test(
    ua
  );
}

interface MushafSlide {
  id: number;
  ref: string;
  ruleHint: string;
  verse: React.ReactNode;
}

/**
 * الآيات ملوّنة وفق أحكام حفص عن عاصم وخريطة ألوان المصحف المعتمدة في المنصة (tajweedRules.ts):
 * - الأخضر (#6EE7B7): غُنّة أو إخفاء (حركتان)
 * - الأزرق (#7DD3FC): قلقلة
 * - الرمادي (#94A3B8): حرف لا يُلفَظ وصلاً (همزة الوصل / لام شمسية)
 */
const MUSHAF_SLIDES: readonly MushafSlide[] = [
  {
    id: 0,
    ref: 'المزمل · ٤',
    ruleHint: 'همزة وصل تسقط وصلاً',
    verse: (
      <>
        <span>وَرَتِّلِ </span>
        <span className="text-slate-400">ا</span>
        <span>لْقُرْآنَ تَرْتِيلًا</span>
        <span className="mr-2 text-[0.72em]" style={{ color: BRAND_AMBER }}>
          ﴿٤﴾
        </span>
      </>
    ),
  },
  {
    id: 1,
    ref: 'الحجر · ٩',
    ruleHint: 'غُنّة مشدّدة · لام شمسية',
    verse: (
      <>
        <span>إِ</span>
        <span className="text-emerald-300">نَّ</span>
        <span>ا نَحْنُ نَزَّلْنَا </span>
        <span className="text-slate-400">ال</span>
        <span>ذِّكْرَ</span>
        <span className="mr-2 text-[0.72em]" style={{ color: BRAND_AMBER }}>
          ﴿٩﴾
        </span>
      </>
    ),
  },
  {
    id: 2,
    ref: 'القمر · ١٧',
    ruleHint: 'قلقلة صغرى · همزة وصل',
    verse: (
      <>
        <span>وَلَقَ</span>
        <span className="text-sky-300">دْ</span>
        <span> يَسَّرْنَا </span>
        <span className="text-slate-400">ا</span>
        <span>لْقُرْآنَ لِلذِّكْرِ</span>
        <span className="mr-2 text-[0.72em]" style={{ color: BRAND_AMBER }}>
          ﴿١٧﴾
        </span>
      </>
    ),
  },
];

const PLATFORM_PILLARS = [
  'مصحف المدينة التفاعلي',
  'مختبر التجويد والمخارج',
  'السبورة الضوئية',
  'متابعة الحلقات والتقارير',
] as const;

function GoogleMark() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.87-3a7.17 7.17 0 0 1-10.68-3.77H1.4v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.4 14.33a7.22 7.22 0 0 1 0-4.66V6.58H1.4a12 12 0 0 0 0 10.84l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0 7.31 0 3.25 2.69 1.4 6.58l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

/**
 * Pure Royal Cobalt Silk Wave backdrop — matches the interior platform 1:1 with zero stacked overlays.
 */
function SeamlessBrandCanvas() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none" aria-hidden="true">
      <SilkWaveBackground variant="section" />
    </div>
  );
}

/**
 * Quiet, unboxed Quranic verse showcase matching the platform's Hafs Tajweed colors.
 */
function QuietVerseShowcase({
  slideIdx,
  onSelect,
}: {
  slideIdx: number;
  onSelect: (idx: number) => void;
}) {
  const slide = MUSHAF_SLIDES[slideIdx];

  return (
    <div className="w-full max-w-[540px] border-t border-white/15 pt-7">
      <button
        type="button"
        onClick={() => onSelect((slideIdx + 1) % MUSHAF_SLIDES.length)}
        title="انقر لعرض آية أخرى"
        aria-label={`معاينة آية أخرى (${slide.ref})`}
        className="group block w-full cursor-pointer rounded-xl bg-transparent py-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] lg:text-right"
      >
        <div className="min-h-[78px] sm:min-h-[86px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <p
                className="text-[26px] font-bold leading-[1.6] text-white sm:text-[31px]"
                style={{ fontFamily: 'var(--font-quran)' }}
              >
                {slide.verse}
              </p>
              <p className="mt-1.5 text-[12.5px] font-medium text-blue-100/75">
                <span>سورة {slide.ref}</span>
                <span className="mx-2 text-white/30" aria-hidden="true">·</span>
                <span>{slide.ruleHint}</span>
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </button>

      {/* Quiet Slide Switchers */}
      <div className="mt-4 flex items-center justify-center gap-2 lg:justify-start">
        {MUSHAF_SLIDES.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            aria-label={`عرض آية ${item.ref}`}
            aria-current={idx === slideIdx ? 'true' : undefined}
            onClick={() => onSelect(idx)}
            className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
              idx === slideIdx ? 'w-7 bg-[#F59E0B]' : 'w-2 bg-white/25 hover:bg-white/45'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

const BRAND_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-2xl text-white transition duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:pointer-events-none disabled:opacity-65 cursor-pointer';

interface AcademyAuthGateProps {
  onBackToHome?: () => void;
}

export const AcademyAuthGate: React.FC<AcademyAuthGateProps> = ({
  onBackToHome,
}) => {
  const {
    authReady,
    user,
    needsEmailVerification,
    roleLoading,
    identity,
    authError,
    clearAuthError,
    pendingInviteToken,
    inviteNotice,
    clearInviteNotice,
    signInWithGoogle,
    resendVerificationEmail,
    refreshEmailVerification,
    signOutUser,
    refreshIdentity,
  } = useFirebaseAuth();

  const [signingInWithGoogle, setSigningInWithGoogle] = useState(false);

  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyFeedback, setVerifyFeedback] = useState<{
    type: 'info' | 'success';
    text: string;
  } | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedRequest, setCopiedRequest] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [verseIdx, setVerseIdx] = useState(0);
  const [versePaused, setVersePaused] = useState(false);
  const [isInAppBrowser] = useState<boolean>(() => detectInAppBrowser());
  const lastAutoCheckRef = useRef<number>(0);

  const isBusy = signingInWithGoogle;
  const displayedError = authError;

  useEffect(() => {
    if (versePaused) return;
    const timer = window.setInterval(() => {
      setVerseIdx((prev) => (prev + 1) % MUSHAF_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [versePaused]);

  // Resend verification cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Automatically re-check verification status when returning from the email tab
  useEffect(() => {
    if (!user || !needsEmailVerification) return;
    const handleFocus = () => {
      const now = Date.now();
      if (now - lastAutoCheckRef.current < 3500) return;
      lastAutoCheckRef.current = now;
      void refreshEmailVerification();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [user, needsEmailVerification, refreshEmailVerification]);

  // Prevent host-page scrollbar gutter strip while the full-viewport auth gate is mounted
  useEffect(() => {
    const html = document.documentElement;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlGutter = html.style.scrollbarGutter;
    const prevBodyOverflow = document.body.style.overflow;
    html.style.overflow = 'hidden';
    html.style.scrollbarGutter = 'auto';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.scrollbarGutter = prevHtmlGutter;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  const handleDismissError = () => {
    clearAuthError();
  };

  const handleGoogleSignIn = async () => {
    clearAuthError();
    setSigningInWithGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningInWithGoogle(false);
    }
  };

  // 1. Loading State
  if (!authReady || (user && !needsEmailVerification && roleLoading)) {
    return (
      <MotionConfig reducedMotion="user">
        <div
          id="academy-auth-gate"
          dir="rtl"
          className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden bg-transparent px-4"
          style={{ fontFamily: BRAND_FONT }}
        >
          <SeamlessBrandCanvas />
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center gap-6 text-center"
          >
            <SafaraTypographyLogo size="lg" diacriticsStyle="calligraphic" showEmblem showTagline={false} interactive={false} />
            <div className="inline-flex items-center gap-2.5 text-[14px] font-semibold text-blue-100/90">
              <RefreshCw className="h-4 w-4 animate-spin" style={{ color: BRAND_AMBER }} aria-hidden="true" />
              <span>جاري التحقق من الحساب وتجهيز البوابة...</span>
            </div>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  // 2. Signed-in user requiring email verification (required by Firestore security rules)
  if (user && needsEmailVerification) {
    const email = user.email || '';

    return (
      <MotionConfig reducedMotion="user">
        <div
          id="academy-auth-gate"
          dir="rtl"
          className="fixed inset-0 z-40 overflow-y-auto bg-transparent text-white"
          style={{ fontFamily: BRAND_FONT }}
        >
          <SeamlessBrandCanvas />

          <div className="relative z-10 flex min-h-dvh w-full flex-col items-center justify-center px-5 py-10">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="mb-7"
            >
              <SafaraTypographyLogo size="sm" diacriticsStyle="calligraphic" showEmblem showTagline={false} interactive={false} />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.44, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[430px] rounded-[28px] bg-white p-7 text-center text-slate-900 shadow-[0_28px_72px_-16px_rgba(2,14,72,0.58)] sm:p-9"
            >
              <div
                className="mx-auto mb-4 flex h-13 w-13 items-center justify-center rounded-2xl border-2 bg-blue-50/80"
                style={{ borderColor: BRAND_AMBER, color: BRAND_BLUE }}
              >
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>

              <h1
                className="text-[22px] font-extrabold"
                style={{ color: BRAND_NAVY_TEXT, fontFamily: DISPLAY_FONT }}
              >
                تأكيد البريد الإلكتروني
              </h1>
              <p className="mt-2 text-[13.5px] font-medium leading-relaxed text-slate-500">
                أرسلنا رابط تفعيل إلى بريدك الإلكتروني. افتح الرسالة (أو مجلد الرسائل غير المرغوب فيها) واضغط رابط التأكيد للمتابعة.
              </p>

              {email && (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                  <code dir="ltr" className="block truncate font-mono text-[13px] font-bold text-slate-800">
                    {email}
                  </code>
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-right text-[12.5px] font-semibold text-rose-900"
                >
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="shrink-0 rounded p-0.5 text-rose-500 hover:text-rose-800 cursor-pointer"
                    aria-label="إغلاق التنبيه"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {verifyFeedback && (
                <div
                  role="status"
                  className={`mt-4 rounded-2xl border px-3.5 py-2.5 text-right text-[12.5px] font-semibold leading-relaxed ${
                    verifyFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {verifyFeedback.text}
                </div>
              )}

              <button
                type="button"
                disabled={checkingVerification}
                onClick={async () => {
                  setCheckingVerification(true);
                  setVerifyFeedback(null);
                  try {
                    const verified = await refreshEmailVerification();
                    if (!verified) {
                      setVerifyFeedback({
                        type: 'info',
                        text: 'لم يتم تأكيد البريد بعد. افتح الرابط المرسل إلى بريدك الإلكتروني ثم اضغط هذا الزر مجدداً.',
                      });
                    }
                  } finally {
                    setCheckingVerification(false);
                  }
                }}
                className={`${BRAND_BUTTON_CLASS} mt-6 h-[50px] w-full px-4 text-[14px] font-bold shadow-[0_12px_26px_-10px_rgba(11,71,224,0.65)]`}
                style={{
                  background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})`,
                }}
              >
                <RefreshCw
                  className={`h-4 w-4 shrink-0 ${checkingVerification ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{checkingVerification ? 'جاري التحقق...' : 'تم التأكيد — دخول الآن'}</span>
              </button>

              <div className="mt-3 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={resendingVerification || resendCooldown > 0}
                  onClick={async () => {
                    setResendingVerification(true);
                    setVerifyFeedback(null);
                    try {
                      const sent = await resendVerificationEmail();
                      if (sent) {
                        setResendCooldown(45);
                        setVerifyFeedback({
                          type: 'success',
                          text: 'تم إعادة إرسال رابط التأكيد بنجاح. تفقد بريدك الآن.',
                        });
                      }
                    } finally {
                      setResendingVerification(false);
                    }
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {resendingVerification
                      ? 'جاري الإرسال...'
                      : resendCooldown > 0
                        ? `إعادة الإرسال (${resendCooldown}ث)`
                        : 'إعادة إرسال الرابط'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-[12.5px] font-bold text-slate-600 transition hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>خروج</span>
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </MotionConfig>
    );
  }

  // 3. Signed-in verified user awaiting role activation
  if (user) {
    const email = user.email || '';
    const isDisabledTeacher = Boolean(identity?.isDisabledTeacher);
    const isArchivedStudent = Boolean(identity?.isArchivedStudent);

    const statusTitle = isDisabledTeacher
      ? 'حساب المعلم موقوف مؤقتاً'
      : isArchivedStudent
        ? 'ملف الطالب مؤرشف حالياً'
        : 'حسابك بانتظار التفعيل';

    const statusBody = isDisabledTeacher
      ? 'تم إيقاف صلاحية الدخول لهذا الحساب مؤقتاً. يرجى التواصل مع إدارة المنصة لإعادة تفعيله.'
      : isArchivedStudent
        ? 'ملفك الدراسي مؤرشف حالياً. يرجى التواصل مع معلمك أو الإدارة لإعادة تفعيل الحساب.'
        : 'تم تسجيل دخولك بنجاح، وبقي فقط اعتماد بريدك في المنصة. انسخ بريدك وأرسله للإدارة أو لمعلمك لتفعيله فوراً.';

    const handleCopyEmail = async () => {
      if (!email) return;
      try {
        await navigator.clipboard.writeText(email);
        setCopiedEmail(true);
        window.setTimeout(() => setCopiedEmail(false), 2200);
      } catch {
        // Ignore clipboard fallback
      }
    };

    const handleShareActivation = async () => {
      if (!email) return;
      const msg = `السلام عليكم، سجلت دخولي في أكاديمية حَقَّ تِلَاوَتِهِ وأرجو تفعيل حسابي بهذا البريد: ${email}`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'طلب تفعيل حساب - أكاديمية حَقَّ تِلَاوَتِهِ', text: msg });
          return;
        } catch {
          // User cancelled share or unsupported — fall back to copying the message
        }
      }
      try {
        await navigator.clipboard.writeText(msg);
        setCopiedRequest(true);
        window.setTimeout(() => setCopiedRequest(false), 2400);
      } catch {
        // Ignore clipboard fallback
      }
    };

    return (
      <MotionConfig reducedMotion="user">
        <div
          id="academy-auth-gate"
          dir="rtl"
          className="fixed inset-0 z-40 overflow-y-auto bg-transparent text-white"
          style={{ fontFamily: BRAND_FONT }}
        >
          <SeamlessBrandCanvas />

          <div className="relative z-10 flex min-h-dvh w-full flex-col items-center justify-center px-5 py-10">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="mb-7"
            >
              <SafaraTypographyLogo size="sm" diacriticsStyle="calligraphic" showEmblem showTagline={false} interactive={false} />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.44, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[430px] rounded-[28px] bg-white p-7 text-center text-slate-900 shadow-[0_28px_72px_-16px_rgba(2,14,72,0.58)] sm:p-9"
            >
              <div
                className="mx-auto mb-4 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 text-lg font-bold"
                style={{ borderColor: BRAND_AMBER, color: BRAND_BLUE }}
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (user.displayName || email || '؟').slice(0, 1)
                )}
              </div>

              <h1 className="text-[22px] font-bold" style={{ color: BRAND_NAVY_TEXT }}>
                {statusTitle}
              </h1>
              <p className="mt-2 text-[14px] font-medium leading-relaxed text-slate-500">
                {statusBody}
              </p>

              {inviteNotice && (
                <div
                  role="alert"
                  className={`mt-4 flex items-start justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-right text-[12.5px] font-bold leading-relaxed ${
                    inviteNotice.type === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <span>{inviteNotice.text}</span>
                  <button
                    type="button"
                    onClick={clearInviteNotice}
                    className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                    aria-label="إغلاق التنبيه"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {email && (
                <div className="mt-5 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <code dir="ltr" className="truncate font-mono text-[13px] font-semibold text-slate-800">
                    {email}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold transition hover:bg-blue-50 cursor-pointer"
                    style={{ color: BRAND_BLUE }}
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span className="text-emerald-700">تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={async () => {
                    setRefreshing(true);
                    try {
                      await refreshIdentity();
                    } finally {
                      setRefreshing(false);
                    }
                  }}
                  className={`${BRAND_BUTTON_CLASS} flex-1 px-4 py-3 text-[13.5px] font-bold whitespace-nowrap shadow-[0_12px_26px_-10px_rgba(11,71,224,0.65)]`}
                  style={{
                    background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})`,
                  }}
                >
                  <RefreshCw className={`h-4 w-4 shrink-0 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{refreshing ? 'جاري التحقق...' : 'تحديث الحالة'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[13.5px] font-bold text-slate-600 transition hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>خروج</span>
                </button>
              </div>

              {email && !isDisabledTeacher && !isArchivedStudent && (
                <button
                  type="button"
                  onClick={() => void handleShareActivation()}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                >
                  {copiedRequest ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">تم نسخ رسالة طلب التفعيل</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>مشاركة أو نسخ رسالة طلب التفعيل</span>
                    </>
                  )}
                </button>
              )}
            </motion.div>
          </div>
        </div>
      </MotionConfig>
    );
  }

  // 4. Serene, Balanced Two-Column Sign-In Gate (Google-only)
  const cardHeading = pendingInviteToken ? 'دعوة دخول خاصة' : 'تسجيل الدخول';

  const cardSubtitle = pendingInviteToken
    ? 'اضغط على زر Google للدخول وتفعيل حسابك فوراً بدون كلمة مرور'
    : 'ادخل إلى بوابتك بضغطة واحدة عبر حساب Google';

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="academy-auth-gate"
        dir="rtl"
        className="fixed inset-0 z-40 overflow-x-hidden overflow-y-auto bg-transparent text-white selection:bg-[#F59E0B]/30 selection:text-white"
        style={{ fontFamily: BRAND_FONT }}
      >
        <SeamlessBrandCanvas />

        <div className="relative z-10 flex min-h-dvh flex-col">
          <main className="mx-auto flex w-full max-w-[1120px] flex-1 items-center px-6 py-8 sm:px-10 lg:px-12">
            <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
              {/* =================================================================
                  RIGHT COLUMN (7 Cols): Steady Brand Mark + Quiet Verse Showcase
                 ================================================================= */}
              <section
                onMouseEnter={() => setVersePaused(true)}
                onMouseLeave={() => setVersePaused(false)}
                className="flex flex-col items-center text-center lg:col-span-7 lg:items-start lg:text-right"
              >
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.44, delay: 0, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col items-center gap-[9px]"
                >
                  <span
                    className="text-[17px] font-bold leading-[1.15] text-[#E2EEFF]/95 [text-shadow:0_1px_2px_rgba(2,14,72,0.18)]"
                    style={{ fontFamily: "'Zain', 'Almarai', 'Cairo', sans-serif" }}
                  >
                    أكاديمية
                  </span>
                  <SafaraTypographyLogo
                    size="lg"
                    diacriticsStyle="calligraphic"
                    showEmblem
                    showTagline={false}
                    interactive={false}
                    animateEntrance={false}
                    className="[&_.haqq-tilawat-lockup]:!text-[clamp(44px,4.8vw,64px)]"
                    instanceId="auth-gate-brand-logo"
                  />
                </motion.div>

                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-4 max-w-[500px] text-[15.5px] font-medium leading-relaxed text-blue-100/85 [text-wrap:balance] sm:text-[17px]"
                >
                  المنصة القرآنية التفاعلية لإتقان التلاوة والتجويد وإدارة الحلقات
                </motion.p>

                {/* Desktop Quiet Illuminated Verse */}
                <div className="mt-9 hidden w-full lg:block">
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.44, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <QuietVerseShowcase slideIdx={verseIdx} onSelect={setVerseIdx} />
                  </motion.div>

                  <motion.p
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.38, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="mt-7 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12.5px] font-medium text-blue-100/70"
                  >
                    {PLATFORM_PILLARS.map((label, idx) => (
                      <React.Fragment key={label}>
                        {idx > 0 && (
                          <span className="text-white/25" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span>{label}</span>
                      </React.Fragment>
                    ))}
                  </motion.p>
                </div>
              </section>

              {/* =================================================================
                  LEFT COLUMN (5 Cols): Complete Multi-Method White Auth Card
                 ================================================================= */}
              <section className="flex flex-col items-center lg:col-span-5 lg:items-end">
                <motion.div
                  initial={{ opacity: 0, y: 14, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.46, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-[436px] rounded-[28px] bg-white px-6 py-7 text-right text-slate-900 shadow-[0_28px_72px_-16px_rgba(2,14,72,0.58)] sm:px-8 sm:py-8"
                >
                  {/* Card Header */}
                  <div className="text-center">
                    <h1
                      className="text-[23px] font-extrabold tracking-tight [text-wrap:balance] sm:text-[25px]"
                      style={{
                        color: BRAND_NAVY_TEXT,
                        fontFamily: DISPLAY_FONT,
                      }}
                    >
                      {cardHeading}
                    </h1>
                    <p className="mt-1.5 text-[13px] font-medium leading-relaxed text-slate-500">
                      {cardSubtitle}
                    </p>
                  </div>

                  {/* Pending Invite Banner */}
                  {pendingInviteToken && (
                    <div
                      role="status"
                      className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-right text-[12px] font-bold leading-relaxed text-emerald-900"
                    >
                      <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>
                        رابط الدعوة المباشر جاهز — سيتم ربط حسابك وتفعيل البوابة تلقائياً فور الدخول.
                      </span>
                    </div>
                  )}

                  {/* In-App Browser Notice */}
                  {isInAppBrowser && (
                    <div
                      role="status"
                      className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-right text-[11.5px] font-medium leading-relaxed text-amber-900"
                    >
                      <p>
                        فتحت الرابط داخل تطبيق مراسلة. انسخ الرابط وافتحه في متصفح Chrome أو Safari لإتمام الدخول عبر Google بسهولة.
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(window.location.href);
                            setCopiedUrl(true);
                            window.setTimeout(() => setCopiedUrl(false), 2200);
                          } catch {
                            // Ignore clipboard fallback
                          }
                        }}
                        className="mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-amber-950 underline underline-offset-4 cursor-pointer"
                      >
                        {copiedUrl ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                            <span className="text-emerald-800">تم نسخ الرابط</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>نسخ الرابط لفتحه في المتصفح</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Error Alert */}
                  <AnimatePresence>
                    {displayedError && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        role="alert"
                        className="mt-4 flex items-start justify-between gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-right text-[12.5px] font-semibold leading-relaxed text-rose-900"
                      >
                        <div className="flex items-start gap-2">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                          <span>{displayedError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleDismissError}
                          className="rounded-lg p-0.5 text-rose-500 transition hover:bg-rose-100 hover:text-rose-800 cursor-pointer"
                          aria-label="إغلاق التنبيه"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Single Prominent Google Sign-In Action */}
                  <div className="mt-6 space-y-2.5">
                    <button
                      type="button"
                      id="academy-google-signin-btn"
                      disabled={isBusy}
                      onClick={() => void handleGoogleSignIn()}
                      className="inline-flex h-[54px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-[#003BE0]/20 bg-white px-5 text-[15px] font-bold text-slate-900 shadow-[0_14px_30px_-14px_rgba(0,59,224,0.45)] transition duration-150 hover:border-[#003BE0]/45 hover:bg-[#F5F9FF] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003BE0]/40 disabled:pointer-events-none disabled:opacity-60"
                    >
                      {signingInWithGoogle ? (
                        <RefreshCw
                          className="h-4.5 w-4.5 animate-spin"
                          style={{ color: BRAND_BLUE }}
                          aria-hidden="true"
                        />
                      ) : (
                        <GoogleMark />
                      )}
                      <span>
                        {signingInWithGoogle
                          ? 'جاري فتح نافذة Google...'
                          : pendingInviteToken
                            ? 'المتابعة وتفعيل الحساب عبر Google'
                            : 'المتابعة بحساب Google'}
                      </span>
                    </button>

                    <p className="text-center text-[11.5px] font-semibold text-emerald-700">
                      دخول سريع وآمن بضغطة واحدة — بدون كلمة مرور
                    </p>
                  </div>

                  {/* Footer inside Card */}
                  <div className="mt-6 border-t border-slate-100 pt-4 text-center">
                    <p className="text-[12px] font-bold text-slate-700" aria-label="البوابات المدعومة">
                      <span>بوابة الطالب</span>
                      <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                      <span>المعلم</span>
                      <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                      <span>الإدارة</span>
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                      {pendingInviteToken
                        ? 'الدخول متاح للحسابات المفعّلة فقط'
                        : 'لديك دعوة خاصة؟ افتح الرابط المرسل من الإدارة'}
                    </p>
                    {onBackToHome && (
                      <button
                        type="button"
                        onClick={onBackToHome}
                        className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-bold transition hover:underline underline-offset-4 focus-visible:outline-none focus-visible:underline"
                        style={{ color: BRAND_BLUE }}
                      >
                        <span>العودة إلى الصفحة الرئيسية</span>
                      </button>
                    )}
                  </div>
                </motion.div>

                {/* Mobile / Tablet Quiet Verse Showcase below the Auth Card */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.44, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-8 w-full max-w-[460px] lg:hidden"
                >
                  <QuietVerseShowcase slideIdx={verseIdx} onSelect={setVerseIdx} />
                </motion.div>
              </section>
            </div>
          </main>

          {/* Quiet Minimal Footer */}
          <motion.footer
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto flex w-full max-w-[1120px] items-center justify-center border-t border-white/10 px-6 py-4 text-[12px] font-medium text-blue-100/65 sm:px-10 lg:px-12"
          >
            <span>أكاديمية حَقَّ تِلَاوَتِهِ</span>
            <span className="mx-2 text-white/25" aria-hidden="true">·</span>
            <span>تعليم القرآن الكريم والتجويد</span>
          </motion.footer>
        </div>
      </div>
    </MotionConfig>
  );
};

export default AcademyAuthGate;
