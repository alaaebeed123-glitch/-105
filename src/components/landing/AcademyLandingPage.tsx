import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  Copy,
  Menu,
  MessageCircle,
  ShieldCheck,
  Trophy,
  Video,
  X,
} from 'lucide-react';
import { SafaraTypographyLogo } from '../SafaraTypographyLogo';
import { SilkWaveBackground } from '../SilkWaveBackground';
import { PlatformPreviewShowcase } from './PlatformPreviewShowcase';
import {
  DEFAULT_ACADEMY_WHATSAPP_DISPLAY,
  buildAcademyWhatsAppDirectUrl,
  buildAcademyWhatsAppUrl,
  getAcademyWhatsAppNumber,
} from '../../config/academyContact';
import {
  createTrialBooking,
  isValidLeadPhone,
  normalizePhoneInput,
  type TrialBookingAgeGroup,
  type TrialBookingTrack,
} from '../../firebase/trialBookingsStore';
import heroMushafImg from '../../assets/images/hero_open_mushaf_1798256260055.jpg';

const BRAND_BLUE = '#003BE0';
const BRAND_BLUE_DARK = '#002294';
const BRAND_NAVY = '#081C5C';
const BRAND_AMBER = '#F59E0B';
const BRAND_FONT = "'IBM Plex Sans Arabic', 'Cairo', sans-serif";
const DISPLAY_FONT = "'Almarai', 'IBM Plex Sans Arabic', sans-serif";
const MUSHAF_FONT = "'Amiri', 'Traditional Arabic', serif";

interface AcademyLandingPageProps {
  onOpenLogin: () => void;
}

const CORE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'متابعة شاملة من البداية للإتقان',
    body: 'نأسّس ابنك في القرآن والتجويد واللغة العربية والقرائية والمواد الشرعية بإشراف متواصل حتى لا تتشتت بين أكاديميات غير مهيأة.',
  },
  {
    icon: CalendarCheck,
    title: 'خطة شهرية محدّدة الأهداف',
    body: 'خصوصاً في القرآن الكريم؛ نضع معك خطة واضحة لكل شهر ونلتزم بالوصول إلى المحطة المتفق عليها بالثبات والمراجعة.',
  },
  {
    icon: Video,
    title: 'حصص مسجّلة وتقارير مكتوبة',
    body: 'جميع الحصص مسجّلة للرجوع إليها وقتما تشاء، ويصلك تقرير واضح بعد كل درس يوضح الحفظ والمراجعة وملاحظات المعلم.',
  },
  {
    icon: Trophy,
    title: 'مسابقات شرعية وبناء عادات ٩٠ يوماً',
    body: 'أسئلة ومسابقات مبسّطة في العقيدة والفقه، مع متابعة يومية لبناء عادة عملية لمدة ٣ أشهر قبل الانتقال للعادة التالية.',
  },
] as const;

const PROGRAMS = [
  {
    num: '01',
    title: 'تأسيس القراءة واللغة العربية',
    audience: 'القاعدة النورانية والقرائية',
    body: 'بناء نطق سليم للحروف ومخارجها وتأسيس القرائية واللغة العربية خطوةً بخطوة مع تدرّج مريح حتى يقرأ الطالب من المصحف بثقة.',
  },
  {
    num: '02',
    title: 'تحفيظ القرآن والمراجعة بخطة شهرية',
    audience: 'هدف واضح كل شهر',
    body: 'خطة حفظ ومراجعة شهرية يتفق عليها المعلم مع ولي الأمر تجمع بين الجديد وتثبيت الماضي بمتابعة مستمرة وتسميع فردي.',
  },
  {
    num: '03',
    title: 'إتقان التجويد والمخارج العملية',
    audience: 'تطبيق مباشر على الآيات',
    body: 'شرح مبسّط لأحكام النون والميم والمدود والحروف اللثوية مع تطبيق فوري على صفحات المصحف التفاعلي الملوّن واختبار الإتقان.',
  },
  {
    num: '04',
    title: 'المواد الشرعية والمسابقات وبناء العادات',
    audience: 'تربية علمية وعملية للأطفال',
    body: 'مفاهيم مبسّطة في العقيدة والفقه مع مسابقات مشجعة، بالإضافة إلى برنامج بناء عادة يومية لمدة ٩٠ يوماً بمتابعة مشتركة مع الأسرة.',
  },
  {
    num: '05',
    title: 'تصحيح التلاوة للكبار',
    audience: 'حصص فردية مرنة وهادئة',
    body: 'لقاءات فردية مخصصة لضبط القراءة اليومية ومخارج الحروف وتلاوة الأجزاء التي تقرأ بها في صلاتك بأسلوب مشجع ومريح.',
  },
] as const;

const HOW_STEPS = [
  {
    num: '01',
    title: 'احجز حصتك التجريبية المجانية',
    body: 'اترك اسمك ورقمك واختر الفئة والمسار في دقيقة؛ يُسجَّل طلبك لدينا مباشرةً مع إمكانية مراسلتنا على واتساب للتنسيق الأسرع.',
  },
  {
    num: '02',
    title: 'تقييم المستوى ووضع الخطة الشهرية',
    body: 'يجرّب الطالب حصة فردية مجانية على المصحف التفاعلي، ثم نضع مع ولي الأمر خطة بداية واضحة ومحطات محددة لكل شهر.',
  },
  {
    num: '03',
    title: 'حصص مسجّلة وتقارير ومتابعة يومية',
    body: 'بعد التفعيل تدخل بوابة المنصة لتتابع الحصص المسجّلة وتقرأ تقرير كل درس ومراحل تثبيت العادات والمسابقات بانتظام.',
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'هل الحصة التجريبية مجانية فعلاً؟',
    a: 'نعم، الحصة التجريبية مجانية بالكامل وبدون أي التزام باشتراك، حتى يتعرف الطالب وولي الأمر على أسلوب المعلم ويطمئنا قبل البدء.',
  },
  {
    q: 'هل الحصص مسجّلة وهل تصلني متابعة بعد كل درس؟',
    a: 'نعم، جميع الحصص مسجّلة للرجوع إليها ومراجعة شرح المعلم في أي وقت، كما يُوثَّق كل درس بتقرير مكتوب يوضح الحفظ والمراجعة وملاحظات التجويد والمطلوب للحصة القادمة.',
  },
  {
    q: 'كيف تعمل الخطة الشهرية وبرنامج العادات ٩٠ يوماً؟',
    a: 'في القرآن الكريم نضع هدفاً شهرياً واضحاً ونتابعه خطوةً بخطوة حتى لا يمر شهر دون إنجاز ملموس. وفي الجانب التربوي يبدأ الطالب بعادة عملية واحدة لمدة ٣ أشهر (مثل ترتيب السرير) بتسجيل يومي؛ وعند أي تعثّر نتواصل مع الأسرة لتقويمه بلطف قبل إضافة عادة جديدة.',
  },
  {
    q: 'هل تركزون على أقل سعر أم على جودة التعليم؟',
    a: 'منهجنا في أكاديمية حَقَّ تِلَاوَتِهِ هو الجودة والأمانة والمتابعة الحقيقية بقيمة عادلة تناسب العائلات المصرية والعربية والجاليات بالخارج — فلا ننجر وراء سباق الأرخص سعراً على حساب مستوى الطالب ووقته.',
  },
  {
    q: 'هل الحصص فردية وكيف أدخل بوابة المنصة؟',
    a: 'جميع الحصص فردية ومباشرة (طالب واحد مع معلم واحد). وبعد الحصة التجريبية والاتفاق على الجدول نفعّل حسابك لتدخل البوابة مباشرة بحساب Google.',
  },
] as const;

const AGE_GROUPS: readonly TrialBookingAgeGroup[] = ['طفل (4-12)', 'شاب (13-18)', 'كبير'];
const TRACK_OPTIONS: readonly TrialBookingTrack[] = [
  'تأسيس وقراءة',
  'حفظ ومراجعة',
  'تجويد ومخارج',
  'تصحيح تلاوة',
];

function resolveInitialTrack(): (typeof TRACK_OPTIONS)[number] {
  if (typeof window === 'undefined') return TRACK_OPTIONS[1];
  const raw = (new URLSearchParams(window.location.search).get('track') || '').toLowerCase();
  if (raw === 'nuraniya' || raw === 'qaida' || raw === 'reading' || raw === 'foundation') {
    return 'تأسيس وقراءة';
  }
  if (raw === 'tajweed' || raw === 'makharij') {
    return 'تجويد ومخارج';
  }
  if (raw === 'tilawa' || raw === 'correction' || raw === 'adults') {
    return 'تصحيح تلاوة';
  }
  if (raw === 'hifz' || raw === 'memorization') {
    return 'حفظ ومراجعة';
  }
  return TRACK_OPTIONS[1];
}

export const AcademyLandingPage: React.FC<AcademyLandingPageProps> = ({
  onOpenLogin,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  useEffect(() => {
    let lastScrolled = window.scrollY > 40;
    setIsScrolled(lastScrolled);
    const onScroll = () => {
      const next = window.scrollY > 40;
      if (next !== lastScrolled) {
        lastScrolled = next;
        setIsScrolled(next);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Remove global classroom body padding/border so the silk wave fills 100% edge-to-edge
  useEffect(() => {
    const prevPadding = document.body.style.padding;
    const prevBg = document.body.style.backgroundColor;
    document.body.style.padding = '0';
    document.body.style.backgroundColor = '#002DB3';
    return () => {
      document.body.style.padding = prevPadding;
      document.body.style.backgroundColor = prevBg;
    };
  }, []);

  // Trial Booking Form state
  const [studentName, setStudentName] = useState('');
  const [phone, setPhone] = useState('');
  const [ageGroup, setAgeGroup] = useState<TrialBookingAgeGroup>(AGE_GROUPS[0]);
  const [track, setTrack] = useState<TrialBookingTrack>(() =>
    resolveInitialTrack()
  );
  const [preferredTime, setPreferredTime] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedToAdmin, setSavedToAdmin] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [waCompactMessage, setWaCompactMessage] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const whatsappDigits = useMemo(() => getAcademyWhatsAppNumber(), []);

  const waBookingUrl = useMemo(() => {
    if (!waCompactMessage) return null;
    return buildAcademyWhatsAppUrl(waCompactMessage);
  }, [waCompactMessage]);

  const waDirectUrl = useMemo(() => buildAcademyWhatsAppDirectUrl(), []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = studentName.trim();
    const cleanPhone = normalizePhoneInput(phone);
    if (trimmedName.length < 2) {
      setFormError('من فضلك أدخل اسم الطالب أو ولي الأمر.');
      return;
    }
    if (!isValidLeadPhone(cleanPhone)) {
      setFormError('من فضلك أدخل رقم هاتف أو واتساب صحيح لنتواصل معك.');
      return;
    }
    setFormError('');
    setSubmitting(true);

    const trimmedTime = preferredTime.trim();
    let didSave = false;
    try {
      await createTrialBooking({
        studentName: trimmedName,
        phone: cleanPhone,
        ageGroup,
        track,
        preferredTime: trimmedTime,
      });
      didSave = true;
    } catch {
      didSave = false;
    } finally {
      setSubmitting(false);
    }

    const lines = [
      'السلام عليكم، أرغب في حجز حصة تجريبية مجانية في أكاديمية حَقَّ تِلَاوَتِهِ:',
      `- الاسم: ${trimmedName}`,
      `- الهاتف: ${cleanPhone}`,
      `- الفئة العمرية: ${ageGroup}`,
      `- المسار المطلوب: ${track}`,
    ];
    if (trimmedTime) {
      lines.push(`- الوقت المفضل: ${trimmedTime}`);
    }
    setSubmittedMessage(lines.join('\n'));

    const compactParts = [
      `السلام عليكم، حجز حصة تجريبية مجانية: ${trimmedName}`,
      cleanPhone,
      ageGroup,
      track,
    ];
    if (trimmedTime) compactParts.push(trimmedTime);
    setWaCompactMessage(compactParts.join('، '));

    setSavedToAdmin(didSave);
    setCopiedMsg(false);
    setCopiedPhone(false);
  };

  const handleCopyBookingMessage = async () => {
    if (!submittedMessage) return;
    try {
      await navigator.clipboard.writeText(submittedMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2400);
    } catch {
      // Ignore clipboard API failure
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(`+${whatsappDigits}`);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2400);
    } catch {
      // Ignore clipboard API failure
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="academy-landing-page"
        dir="rtl"
        className="relative min-h-dvh w-full overflow-x-clip bg-transparent text-white selection:bg-[#F59E0B]/30 selection:text-white"
        style={{ fontFamily: BRAND_FONT }}
      >
        {/* Single seamless full-viewport Royal Cobalt Silk Wave canvas */}
        <div
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          <SilkWaveBackground variant="section" />
        </div>
        {/* =====================================================================
            TOP BAR (Seamless Floating Header Over Pure Silk Wave Hero)
           ===================================================================== */}
        <header
          className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
            isScrolled || mobileMenuOpen
              ? 'border-b border-white/12 bg-[#00155A]/88 backdrop-blur-xl shadow-[0_8px_24px_-12px_rgba(0,12,64,0.45)]'
              : 'border-b border-transparent bg-transparent'
          }`}
        >
          <div className="flex h-[64px] w-full items-center justify-between gap-8 px-5 sm:px-8 lg:px-12 xl:px-16">
            {/* Zone 1: Brand lockup (fixed cleanly in header) */}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              aria-label="العودة إلى أعلى الصفحة"
            >
              <SafaraTypographyLogo
                size="sm"
                variant="original"
                showEmblem
                showTagline={false}
                interactive={false}
                className="[&_.haqq-tilawat-lockup]:!text-[29px]"
                instanceId="landing-header-brand-logo"
              />
            </button>

            {/* Zone 2: Clean single-line text links */}
            <nav
              aria-label="التنقل الرئيسي"
              className="hidden items-center gap-7 text-[14px] font-semibold text-white/85 md:flex"
            >
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-white focus-visible:outline-none focus-visible:text-[#FCD34D]"
              >
                المميزات
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('programs')}
                className="shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-white focus-visible:outline-none focus-visible:text-[#FCD34D]"
              >
                البرامج
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('how')}
                className="shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-white focus-visible:outline-none focus-visible:text-[#FCD34D]"
              >
                طريقة الحصة
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('faq')}
                className="shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-white focus-visible:outline-none focus-visible:text-[#FCD34D]"
              >
                الأسئلة الشائعة
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-white focus-visible:outline-none focus-visible:text-[#FCD34D]"
              >
                دخول البوابة
              </button>
            </nav>

            {/* Zone 3: Single primary action (+ mobile menu toggle) */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection('trial-booking')}
                className="hidden shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-white px-5 py-2.5 text-[13.5px] font-bold text-[#00238F] shadow-[0_8px_20px_-8px_rgba(2,14,72,0.5)] transition hover:bg-[#F3F8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#00238F] sm:inline-flex"
              >
                احجز حصة مجانية
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-white transition hover:bg-white/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] md:hidden"
                aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.nav
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                aria-label="قائمة الجوال"
                className="border-t border-white/12 bg-[#00155A]/96 px-5 py-4 text-white backdrop-blur-xl md:hidden"
              >
                <div className="flex flex-col gap-1 text-[15px] font-semibold text-white/90">
                  <button
                    type="button"
                    onClick={() => scrollToSection('features')}
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-right transition hover:bg-white/10"
                  >
                    المميزات
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('programs')}
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-right transition hover:bg-white/10"
                  >
                    البرامج
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('how')}
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-right transition hover:bg-white/10"
                  >
                    طريقة الحصة
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('faq')}
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-right transition hover:bg-white/10"
                  >
                    الأسئلة الشائعة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLogin();
                    }}
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-right text-[#FCD34D] transition hover:bg-white/10"
                  >
                    دخول البوابة
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('trial-booking')}
                    className="mt-2 cursor-pointer rounded-xl px-4 py-3 text-center text-[14.5px] font-bold text-[#061854]"
                    style={{ backgroundColor: BRAND_AMBER }}
                  >
                    احجز حصة تجريبية مجانية
                  </button>
                </div>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        <main className="relative z-10">
          {/* =================================================================
              HERO SECTION (Seamless on Single Silk Wave Canvas)
             ================================================================= */}
          <section className="relative pt-[64px] text-white">
            <div className="grid w-full grid-cols-1 items-center gap-10 px-5 py-8 sm:px-8 sm:py-11 lg:grid-cols-12 lg:gap-12 lg:px-12 lg:py-11 xl:px-16">
              {/* Text Column (7 Cols) */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-start lg:col-span-7"
              >
                <p className="text-[13px] font-semibold tracking-wide text-blue-100/85">
                  <span>حلقات فردية مباشرة أونلاين</span>
                  <span className="mx-2 text-white/35" aria-hidden="true">·</span>
                  <span>للمصريين والعرب والجاليات في كل مكان</span>
                </p>

                <h1
                  className="mt-4 max-w-[680px] text-[clamp(2.1rem,4.1vw,3.4rem)] font-extrabold leading-[1.22] tracking-tight text-white [text-wrap:balance]"
                  style={{ fontFamily: DISPLAY_FONT }}
                >
                  تلاوةٌ متقنة وحفظٌ راسخ في حصص فردية هادئة
                </h1>

                <p className="mt-5 max-w-[560px] text-[16px] font-normal leading-[1.85] text-blue-100/90 sm:text-[17px]">
                  نؤسّس الطالب في القرآن والتجويد واللغة العربية والمواد الشرعية بخطة شهرية واضحة وحصص مسجّلة وتقرير مكتوب بعد كل درس — لتدخل وأنت مطمئن على مستوى ابنك منذ اليوم الأول.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                  <button
                    type="button"
                    onClick={() => scrollToSection('trial-booking')}
                    className="group inline-flex min-h-[50px] cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-2xl px-7 py-3 text-[15px] font-bold text-[#061854] shadow-[0_16px_36px_-12px_rgba(2,14,72,0.55)] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#003BE0]"
                    style={{ backgroundColor: BRAND_AMBER }}
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>احجز حصة تجريبية مجانية</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="group inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[14.5px] font-semibold text-white/90 underline-offset-8 transition hover:text-white hover:underline focus-visible:outline-none focus-visible:underline"
                  >
                    <span>دخول الطلاب والمعلمين</span>
                    <ArrowLeft
                      className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-1"
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <p className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-white/15 pt-5 text-[13px] font-medium text-blue-100/80">
                  <span>حصة فردية ١:١</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span>خطة شهرية واضحة</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span>حصص مسجّلة</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span>تقرير بعد كل درس</span>
                </p>
              </motion.div>

              {/* Editorial Visual Column (5 Cols) */}
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.54, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-5"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[26px] border border-white/15 bg-[#0A2575] shadow-[0_32px_70px_-20px_rgba(2,14,72,0.68)]">
                  {!heroImgFailed ? (
                    <img
                      src={heroMushafImg}
                      alt="مصحف مفتوح على حامل خشبي في ضوء صباحي هادئ"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center text-white/85">
                      <BookOpen className="h-10 w-10 text-[#F59E0B]" aria-hidden="true" />
                      <p
                        className="text-[24px] leading-relaxed"
                        style={{ fontFamily: MUSHAF_FONT }}
                      >
                        ﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾
                      </p>
                    </div>
                  )}
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#03124A]/55 via-transparent to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 px-6 pb-5 pt-10 text-right">
                    <p
                      className="text-[21px] leading-snug text-white drop-shadow-sm sm:text-[23px]"
                      style={{ fontFamily: MUSHAF_FONT }}
                    >
                      ﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium text-blue-100/85">
                      سورة المزمل · الآية ٤
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* =================================================================
              SECTION 1.5: TRUST PILLARS (Direct on Silk Waves)
             ================================================================= */}
          <section id="features" className="py-12 text-white sm:py-16">
            <div className="w-full px-5 sm:px-8 lg:px-12 xl:px-16">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-[660px]">
                  <p className="text-[13px] font-bold text-[#FCD34D]">
                    لماذا يطمئن ولي الأمر؟
                  </p>
                  <h2
                    className="mt-2.5 text-[clamp(1.65rem,2.9vw,2.2rem)] font-extrabold leading-[1.3] text-white [text-wrap:balance]"
                    style={{ fontFamily: DISPLAY_FONT }}
                  >
                    أكاديمية تأسّست لتحل مشكلة ضعف المتابعة
                  </h2>
                </div>
                <p className="max-w-[440px] text-[14.5px] leading-[1.8] text-blue-100/85">
                  لا نسابق على أرخص سعر؛ نبني بيئة جادة وواضحة تراعي الله في وقت الطالب وتمنح الأسرة صورة صادقة عن كل خطوة.
                </p>
              </div>

              <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-10">
                {CORE_PILLARS.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div key={pillar.title} className="border-t border-white/22 pt-5">
                      <Icon
                        className="h-5 w-5 text-[#FCD34D]"
                        aria-hidden="true"
                      />
                      <h3
                        className="mt-3.5 text-[17px] font-extrabold leading-snug text-white"
                        style={{ fontFamily: DISPLAY_FONT }}
                      >
                        {pillar.title}
                      </h3>
                      <p className="mt-2 text-[14px] leading-[1.8] text-blue-100/85">
                        {pillar.body}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* =================================================================
              SECTION 2: LIVE PLATFORM PREVIEW + PROGRAMS (Porcelain Sheet)
             ================================================================= */}
          <section id="programs" className="px-4 py-8 sm:px-8 sm:py-12 lg:px-12 xl:px-16">
            <div className="w-full rounded-[28px] bg-white p-7 text-slate-900 shadow-[0_28px_72px_-20px_rgba(2,14,72,0.56)] sm:p-10 lg:p-14">
              {/* Interactive Live Preview from inside the platform */}
              <div className="mb-14">
                <div className="mb-6 flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <p className="text-[13px] font-bold" style={{ color: BRAND_BLUE }}>
                      نظرة حية من داخل المنصة
                    </p>
                    <h2
                      className="mt-2 text-[clamp(1.6rem,2.8vw,2.15rem)] font-extrabold leading-[1.3] [text-wrap:balance]"
                      style={{ color: BRAND_NAVY, fontFamily: DISPLAY_FONT }}
                    >
                      جرّب بنفسك كيف يتابع ابنك الدرس والعادات والتقرير
                    </h2>
                  </div>
                  <p className="max-w-[420px] text-[14px] leading-[1.75] text-slate-500">
                    بدّل بين المصحف التفاعلي وتقرير الحصة وبرنامج العادات ٩٠ يوماً لترى الصورة العملية قبل الحجز.
                  </p>
                </div>

                <PlatformPreviewShowcase />
              </div>

              <div className="grid grid-cols-1 gap-12 border-t border-slate-200 pt-12 lg:grid-cols-12 lg:gap-16">
                {/* Asymmetric Lead Column */}
                <div className="lg:col-span-4">
                  <p className="text-[13px] font-bold" style={{ color: BRAND_BLUE }}>
                    المسارات التعليمية والتربوية
                  </p>
                  <h2
                    className="mt-3 text-[clamp(1.7rem,3vw,2.3rem)] font-extrabold leading-[1.3] [text-wrap:balance]"
                    style={{ color: BRAND_NAVY, fontFamily: DISPLAY_FONT }}
                  >
                    برامج متكاملة تناسب كل مستوى وعمر
                  </h2>
                  <p className="mt-4 text-[15px] leading-[1.8] text-slate-600">
                    من أول خطوات التهجئة واللغة العربية، إلى حفظ القرآن بخطة شهرية وتأسيس العقيدة والفقه والعادات اليومية — نبدأ معك من مستواك الفعلي بخطة واضحة وهادئة.
                  </p>
                </div>

                {/* Numbered Editorial Programs List */}
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200 lg:col-span-8">
                  {PROGRAMS.map((prog) => (
                    <div
                      key={prog.num}
                      className="grid grid-cols-1 gap-3 py-6 sm:grid-cols-[56px_1fr] sm:gap-6 sm:py-7"
                    >
                      <span
                        className="text-[14px] font-bold tabular-nums"
                        style={{ color: BRAND_BLUE }}
                      >
                        {prog.num}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3
                            className="text-[19px] font-extrabold sm:text-[20px]"
                            style={{ color: BRAND_NAVY, fontFamily: DISPLAY_FONT }}
                          >
                            {prog.title}
                          </h3>
                          <span className="text-[12.5px] font-semibold text-slate-500">
                            {prog.audience}
                          </span>
                        </div>
                        <p className="mt-2 max-w-[62ch] text-[15px] leading-[1.8] text-slate-600">
                          {prog.body}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* =================================================================
              SECTION 3: HOW IT WORKS (Direct on Silk Waves — Calm Breathing Room)
             ================================================================= */}
          <section id="how" className="py-16 text-white sm:py-20">
            <div className="w-full px-5 sm:px-8 lg:px-12 xl:px-16">
              <div className="max-w-[620px]">
                <p className="text-[13px] font-bold text-[#FCD34D]">
                  خطوات البداية
                </p>
                <h2
                  className="mt-3 text-[clamp(1.7rem,3vw,2.25rem)] font-extrabold leading-[1.3] text-white [text-wrap:balance]"
                  style={{ fontFamily: DISPLAY_FONT }}
                >
                  من حجز الحصة التجريبية إلى المتابعة المنتظمة
                </h2>
              </div>

              <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-12">
                {HOW_STEPS.map((step) => (
                  <div
                    key={step.num}
                    className="border-t border-white/25 pt-6"
                  >
                    <span
                      className="text-[13px] font-bold tabular-nums"
                      style={{ color: BRAND_AMBER }}
                    >
                      {step.num}
                    </span>
                    <h3
                      className="mt-2 text-[18px] font-extrabold leading-snug text-white"
                      style={{ fontFamily: DISPLAY_FONT }}
                    >
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-[14.5px] leading-[1.8] text-blue-100/85">
                      {step.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* =================================================================
              SECTION 4: TRIAL BOOKING (Direct on Silk Waves + Porcelain Card)
             ================================================================= */}
          <section id="trial-booking" className="text-white">
            <div className="grid w-full grid-cols-1 items-center gap-12 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-12 lg:gap-16 lg:px-12 lg:py-20 xl:px-16">
              {/* Calm Reassurance Copy */}
              <div className="lg:col-span-6">
                <p className="text-[13px] font-bold text-[#FCD34D]">
                  الحصة التجريبية
                </p>
                <h2
                  className="mt-3 text-[clamp(1.85rem,3.4vw,2.65rem)] font-extrabold leading-[1.28] text-white [text-wrap:balance]"
                  style={{ fontFamily: DISPLAY_FONT }}
                >
                  احجز حصة تجريبية مجانية في دقيقة
                </h2>
                <p className="mt-4 max-w-[500px] text-[15.5px] leading-[1.85] text-blue-100/90">
                  لا يلزم تسجيل حساب مسبق ولا دفع أي رسوم. اترك اسمك ورقمك وسيصلك تواصل مباشر لتأكيد الموعد الأنسب لك أو لطفلك — أو افتح محادثة واتساب فوراً.
                </p>

                <div className="mt-9 border-t border-white/15 pt-7">
                  <p
                    className="text-[25px] leading-[1.85] text-white/95 sm:text-[27px]"
                    style={{ fontFamily: MUSHAF_FONT }}
                  >
                    ﴿وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ﴾
                  </p>
                  <p className="mt-1.5 text-[12.5px] font-medium text-blue-100/75">
                    سورة القمر · الآية ١٧
                  </p>
                </div>
              </div>

              {/* Single Crisp White Booking Card */}
              <div className="lg:col-span-6 lg:justify-self-end lg:w-full lg:max-w-[470px]">
                <div className="rounded-[28px] bg-white p-7 text-slate-900 shadow-[0_28px_72px_-16px_rgba(2,14,72,0.58)] sm:p-9">
                  {submittedMessage ? (
                    <div className="text-right">
                      <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                        <Check className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3
                        className="mt-4 text-[21px] font-extrabold"
                        style={{ color: BRAND_NAVY, fontFamily: DISPLAY_FONT }}
                      >
                        {savedToAdmin
                          ? 'تم تسجيل طلبك بنجاح'
                          : 'رسالة الحجز جاهزة للإرسال'}
                      </h3>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">
                        {savedToAdmin
                          ? 'وصلنا طلبك مباشرةً وسيتواصل معك فريق الأكاديمية قريباً لتأكيد الموعد. وإذا أحببت الرد الأسرع يمكنك مراسلتنا على واتساب الآن:'
                          : 'اضغط لفتح المحادثة مباشرةً مع رقم الأكاديمية، أو انسخ الرسالة والرقم.'}
                      </p>

                      {/* Visible academy WhatsApp number with 1-click copy */}
                      <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                        <span
                          dir="ltr"
                          className="font-mono text-[13.5px] font-bold text-slate-800 tabular-nums"
                        >
                          {DEFAULT_ACADEMY_WHATSAPP_DISPLAY}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyPhone()}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-bold transition hover:bg-emerald-50"
                          style={{ color: '#15803D' }}
                        >
                          {copiedPhone ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>نسخ الرقم</span>
                            </>
                          )}
                        </button>
                      </div>

                      <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-[13.5px] leading-[1.8] text-slate-800">
                        {submittedMessage}
                      </pre>

                      <div className="mt-5 flex flex-col gap-2.5">
                        {waBookingUrl && (
                          <a
                            href={waBookingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] px-5 py-3 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2"
                          >
                            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>إرسال عبر تطبيق واتساب</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleCopyBookingMessage()}
                          className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-[14px] font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003BE0] focus-visible:ring-offset-2"
                        >
                          {copiedMsg ? (
                            <>
                              <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                              <span className="text-emerald-700">تم نسخ رسالة الحجز</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>نسخ رسالة الحجز</span>
                            </>
                          )}
                        </button>

                        <div className="mt-1 flex items-center justify-center gap-4 pt-1 text-[13px] font-semibold">
                          <a
                            href={waDirectUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#15803D] underline-offset-4 transition hover:underline"
                          >
                            فتح الشات مباشرة بدون نص جاهز
                          </a>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSubmittedMessage(null);
                              setWaCompactMessage(null);
                            }}
                            className="cursor-pointer text-slate-500 transition hover:text-slate-800"
                          >
                            تعديل البيانات
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleBookingSubmit} noValidate className="space-y-5 text-right">
                      <div>
                        <h3
                          className="text-[22px] font-extrabold"
                          style={{ color: BRAND_NAVY, fontFamily: DISPLAY_FONT }}
                        >
                          بيانات الحجز السريع
                        </h3>
                        <p className="mt-1 text-[13.5px] text-slate-500">
                          حصة واحدة مجانية لتقييم المستوى ووضع خطة البداية
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="trial-student-name"
                          className="mb-1.5 block text-[13px] font-bold text-slate-700"
                        >
                          اسم الطالب أو ولي الأمر
                        </label>
                        <input
                          id="trial-student-name"
                          type="text"
                          value={studentName}
                          onChange={(e) => {
                            setStudentName(e.target.value);
                            if (formError) setFormError('');
                          }}
                          placeholder="مثال: أم عمر / محمد أحمد"
                          className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-[14.5px] text-slate-900 placeholder:text-slate-400 transition focus:border-[#003BE0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003BE0]/20"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="trial-phone"
                          className="mb-1.5 block text-[13px] font-bold text-slate-700"
                        >
                          رقم الهاتف أو واتساب
                        </label>
                        <input
                          id="trial-phone"
                          type="tel"
                          dir="ltr"
                          inputMode="tel"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (formError) setFormError('');
                          }}
                          placeholder="010xxxxxxxx"
                          className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-left font-mono text-[14.5px] text-slate-900 placeholder:text-slate-400 transition focus:border-[#003BE0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003BE0]/20"
                        />
                      </div>

                      <div>
                        <span className="mb-1.5 block text-[13px] font-bold text-slate-700">
                          الفئة العمرية
                        </span>
                        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                          {AGE_GROUPS.map((group) => {
                            const active = ageGroup === group;
                            return (
                              <button
                                key={group}
                                type="button"
                                onClick={() => setAgeGroup(group)}
                                className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-2.5 text-[12.5px] font-bold transition ${
                                  active
                                    ? 'bg-white text-[#003BE0] shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {group}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="trial-track"
                          className="mb-1.5 block text-[13px] font-bold text-slate-700"
                        >
                          المسار المطلوب
                        </label>
                        <select
                          id="trial-track"
                          value={track}
                          onChange={(e) =>
                            setTrack(e.target.value as (typeof TRACK_OPTIONS)[number])
                          }
                          className="h-12 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-4 text-[14.5px] font-semibold text-slate-900 transition focus:border-[#003BE0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003BE0]/20"
                        >
                          {TRACK_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="trial-preferred-time"
                          className="mb-1.5 block text-[13px] font-bold text-slate-700"
                        >
                          الوقت المفضل (اختياري)
                        </label>
                        <input
                          id="trial-preferred-time"
                          type="text"
                          value={preferredTime}
                          onChange={(e) => setPreferredTime(e.target.value)}
                          placeholder="مثال: بعد العصر أو مساءً"
                          className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-[14.5px] text-slate-900 placeholder:text-slate-400 transition focus:border-[#003BE0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003BE0]/20"
                        />
                      </div>

                      {formError && (
                        <p
                          role="alert"
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-semibold text-rose-800"
                        >
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-[15px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(0,34,148,0.65)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 disabled:opacity-70"
                        style={{
                          background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})`,
                        }}
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {submitting ? 'جارٍ تسجيل طلبك...' : 'احجز الحصة التجريبية المجانية'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* =================================================================
              SECTION 5: FAQ (Calm Porcelain Sheet Over Silk Waves)
             ================================================================= */}
          <section id="faq" className="px-4 py-12 sm:px-8 sm:py-16 lg:px-12 xl:px-16">
            <div className="w-full rounded-[28px] bg-white p-7 text-slate-900 shadow-[0_28px_72px_-20px_rgba(2,14,72,0.52)] sm:p-10 lg:p-12">
              <div className="text-center">
                <p className="text-[13px] font-bold" style={{ color: BRAND_BLUE }}>
                  الأسئلة الشائعة
                </p>
                <h2
                  className="mt-3 text-[clamp(1.65rem,3vw,2.15rem)] font-extrabold [text-wrap:balance]"
                  style={{ color: BRAND_NAVY, fontFamily: DISPLAY_FONT }}
                >
                  إجابات مختصرة قبل أن تبدأ
                </h2>
              </div>

              <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-right focus-visible:outline-none focus-visible:text-[#003BE0]"
                      >
                        <span
                          className="text-[16px] font-bold sm:text-[17px]"
                          style={{ color: BRAND_NAVY }}
                        >
                          {item.q}
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#003BE0]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <p className="pb-5 text-[15px] leading-[1.8] text-slate-600">
                              {item.a}
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </main>

        {/* Quiet Minimal Footer (Seamless on Silk Waves) */}
        <footer className="relative z-10 border-t border-white/15 py-9 text-white">
          <div className="flex w-full flex-col items-center justify-between gap-5 px-5 sm:flex-row sm:px-8 lg:px-12 xl:px-16">
            <SafaraTypographyLogo
              size="sm"
              variant="original"
              showEmblem
              showTagline={false}
              interactive={false}
              className="[&_.haqq-tilawat-lockup]:!text-[25px]"
              instanceId="landing-footer-brand-logo"
            />
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] font-semibold text-blue-100/85">
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="cursor-pointer transition hover:text-white"
              >
                المميزات
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('programs')}
                className="cursor-pointer transition hover:text-white"
              >
                البرامج
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('how')}
                className="cursor-pointer transition hover:text-white"
              >
                طريقة الحصة
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('trial-booking')}
                className="cursor-pointer transition hover:text-white"
              >
                احجز حصة مجانية
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="cursor-pointer transition hover:text-white"
              >
                دخول البوابة
              </button>
            </div>
            <div className="flex flex-col items-center gap-1 text-[12px] font-medium text-blue-100/75 sm:items-end">
              <a
                href={buildAcademyWhatsAppUrl('السلام عليكم، أستفسر عن الحصص في أكاديمية حَقَّ تِلَاوَتِهِ')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-[#FCD34D] transition hover:underline underline-offset-4"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span dir="ltr" className="tabular-nums">{DEFAULT_ACADEMY_WHATSAPP_DISPLAY}</span>
              </a>
              <p>أكاديمية حَقَّ تِلَاوَتِهِ · قرآن · تجويد · لغة عربية ومواد شرعية</p>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
};

export default AcademyLandingPage;
