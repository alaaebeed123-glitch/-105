import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  Palette,
  Share2,
} from 'lucide-react';
import { domToCanvas } from 'modern-screenshot';
import { jsPDF } from 'jspdf';
import {
  FathaMark,
  HaqqMushafIcon,
  SafaraTypographyLogo,
  ShaddaFathaMark,
} from '../SafaraTypographyLogo';
import { SilkWaveBackground } from '../SilkWaveBackground';
import { DEFAULT_ACADEMY_WHATSAPP_DISPLAY } from '../../config/academyContact';
import { playTabSwitch } from '../../utils/feedbackEffects';

type BrandTab = 'avatar' | 'logos' | 'certificate' | 'social' | 'guidelines';
type AvatarPreset = 'silk' | 'navy' | 'light';
type AvatarMode = 'stacked' | 'stacked-right';
type CertPresetId = 'quran' | 'competition' | 'habits' | 'tajweed';
type SocialTemplate = 'verse' | 'feature' | 'congrats';
type SocialFormat = 'square' | 'story';

const BRAND_BLUE = '#003BE0';
const BRAND_BLUE_DARK = '#002294';
const BRAND_NAVY = '#081C5C';
const BRAND_AMBER = '#F59E0B';
const BRAND_FONT = "'Almarai', 'Cairo', sans-serif";
const MUSHAF_FONT = "'Amiri', 'Traditional Arabic', serif";

const TABS: ReadonlyArray<{
  id: BrandTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'avatar', label: 'أيقونة البروفايل', icon: ImageIcon },
  { id: 'logos', label: 'الشعارات الكاملة', icon: Layers },
  { id: 'certificate', label: 'شهادة التقدير', icon: Award },
  { id: 'social', label: 'بوستات السوشيال', icon: Share2 },
  { id: 'guidelines', label: 'دليل الألوان والخطوط', icon: Palette },
];

const CERT_PRESETS: Record<
  CertPresetId,
  {
    label: string;
    subtitle: string;
    body: string;
    verse: string;
    verseRef: string;
  }
> = {
  quran: {
    label: 'إتمام حفظ ومراجعة',
    subtitle: 'شهادة تقدير لإتمام مرحلة حفظ القرآن الكريم',
    body: 'تقديراً لاجتهاده والتزامه بالخطة الشهرية وإتمامه حفظ ومراجعة المقرر المحدّد بإتقان وثبات.',
    verse: '﴿خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ﴾',
    verseRef: 'حديث شريف · رواه البخاري',
  },
  competition: {
    label: 'مسابقة شرعية',
    subtitle: 'شهادة تميّز في مسابقة العقيدة والفقه المبسّط',
    body: 'تقديراً لتفوقه وحسن استيعابه ومشاركته المتميزة في المسابقة الشرعية للأكاديمية.',
    verse: '﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾',
    verseRef: 'سورة طه · الآية ١١٤',
  },
  habits: {
    label: 'تحدي العادات ٩٠ يوماً',
    subtitle: 'شهادة إتمام برنامج بناء العادات اليومية',
    body: 'تقديراً لانضباطه ومتابعته اليومية وإتمامه مرحلة ترسيخ العادة العملية بنجاح لمدة ٩٠ يوماً.',
    verse: '﴿وَأَنْ لَيْسَ لِلْإِنسَانِ إِلَّا مَا سَعَىٰ﴾',
    verseRef: 'سورة النجم · الآية ٣٩',
  },
  tajweed: {
    label: 'إتقان التجويد والتلاوة',
    subtitle: 'شهادة تقدير في إتقان مخارج الحروف وأحكام التلاوة',
    body: 'تقديراً لتقدمه الملموس في ضبط المخارج وتطبيق أحكام التجويد أثناء التلاوة العملية.',
    verse: '﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾',
    verseRef: 'سورة المزمل · الآية ٤',
  },
};

const BRAND_SWATCHES: ReadonlyArray<{
  name: string;
  hex: string;
  role: string;
  darkText?: boolean;
}> = [
  { name: 'الأزرق الملكي الأساسي', hex: '#003BE0', role: 'الخلفيات الرئيسية والعناوين والهوية' },
  { name: 'الأزرق العميق', hex: '#002294', role: 'التدرجات والأزرار الرسمية وتذييل البطاقات' },
  { name: 'الكحلي المهيب', hex: '#081C5C', role: 'العناوين الرئيسية فوق الخلفية البيضاء' },
  { name: 'الذهبي الكهرماني', hex: '#F59E0B', role: 'شريط المصحف ولمسات التميّز وزر الحجز الأساسي', darkText: true },
  { name: 'الأبيض الخزفي', hex: '#FFFFFF', role: 'مساحات القراءة والتقارير والشهادات والبطاقات', darkText: true },
  { name: 'الأزرق الضبابي الهادئ', hex: '#F5F8FF', role: 'خلفيات التمييز الخفيفة داخل التقارير', darkText: true },
  { name: 'الأخضر الهادئ', hex: '#059669', role: 'مؤشرات الإنجاز والالتزام والتواصل عبر واتساب' },
];

function getArabicToday(): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return '١٤٤٨ هـ';
  }
}

async function captureElementToCanvas(el: HTMLElement, scale = 3): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  return domToCanvas(el, {
    scale,
    backgroundColor: undefined,
    maximumCanvasSize: 16384,
    timeout: 15000,
    style: {
      margin: '0',
      transform: 'none',
    },
  });
}

function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Reusable geometric rosette seal for official certificates (minimal, dignified).
 */
const CertificateSeal: React.FC = () => (
  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-[#D97706] bg-gradient-to-br from-[#FFFBEB] via-[#FDE68A]/50 to-[#F59E0B]/25 shadow-inner">
    <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border border-dashed border-[#B45309]/70 text-center">
      <span className="text-[8px] font-extrabold tracking-wide text-[#92400E]">مُعْتَمَدَة</span>
      <span className="mt-0.5 text-[11px] font-extrabold text-[#081C5C]" style={{ fontFamily: "'Zain', 'Almarai', sans-serif" }}>
        حَقَّ تِلَاوَتِهِ
      </span>
    </div>
  </div>
);

const HaqqStackedWordmark: React.FC<{
  inkColor: string;
  markColor: string;
  isLight: boolean;
  scale?: number;
  showBook?: boolean;
  align?: 'center' | 'right';
}> = ({ inkColor, markColor, isLight, scale = 1, showBook = false, align = 'center' }) => {
  const wordFs = showBook ? 50 : 60;
  return (
    <div
      className="haqq-brand-container is-original-preset is-calligraphic-diacritics size-lg relative z-10 flex flex-col items-center justify-center select-none"
      dir="rtl"
      aria-label="حَقَّ تِلَاوَتِهِ"
      style={{
        width: '280px',
        height: '280px',
        transform: scale !== 1 ? `scale(${scale})` : undefined,
        transformOrigin: 'center center',
        flexShrink: 0,
      }}
    >
      {showBook && (
        <HaqqMushafIcon
          inkColor={inkColor}
          ribbonColor={markColor}
          style={{
            width: '54px',
            height: '38px',
            display: 'block',
            top: 0,
            marginBottom: '20px',
            flexShrink: 0,
          }}
        />
      )}
      <div
        className={`flex flex-col justify-center ${align === 'right' ? 'items-start' : 'items-center'}`}
        style={{
          fontFamily: "'Zain', 'Almarai', 'Cairo', sans-serif",
          fontWeight: 800,
          fontSize: `${wordFs}px`,
          lineHeight: 1,
          color: inkColor,
          gap: showBook ? '11px' : '14px',
          paddingTop: showBook ? '0px' : '16px',
          paddingBottom: '2px',
          filter: !isLight
            ? 'drop-shadow(0 5px 11px rgba(0, 11, 56, 0.34))'
            : 'drop-shadow(0 2px 4px rgba(8, 28, 92, 0.10))',
        }}
      >
        <span className="haqq-tilawat-word is-haqq">
          حق
          <FathaMark
            className="is-haqq-ha"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
          <ShaddaFathaMark
            className="is-haqq-qaf"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
        </span>
        <span className="haqq-tilawat-word is-tilawat">
          تلاوته
          <FathaMark
            className="is-tilawat-ta1"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
          <FathaMark
            className="is-tilawat-lam"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
          <FathaMark
            className="is-tilawat-waw"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
          <FathaMark
            className="is-tilawat-ta2"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
          <FathaMark
            className="is-tilawat-ha"
            color={markColor}
            calligraphic
            useGradient
            opticalLarge
            isLight={isLight}
          />
        </span>
      </div>
    </div>
  );
};

export const BrandKitStudio: React.FC = () => {
  const [activeTab, setActiveTab] = useState<BrandTab>('avatar');
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState('');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // Avatar state
  const [avatarMode, setAvatarMode] = useState<AvatarMode>('stacked');
  const [avatarPreset, setAvatarPreset] = useState<AvatarPreset>('silk');
  const [avatarShowBook, setAvatarShowBook] = useState(false);
  const [avatarRounded, setAvatarRounded] = useState(true);
  const avatarRef = useRef<HTMLDivElement>(null);
  const stackedDarkRef = useRef<HTMLDivElement>(null);
  const stackedLightRef = useRef<HTMLDivElement>(null);
  const stackedOnlyDarkRef = useRef<HTMLDivElement>(null);
  const stackedOnlyLightRef = useRef<HTMLDivElement>(null);

  // Certificate state
  const [certPreset, setCertPreset] = useState<CertPresetId>('quran');
  const [certStudent, setCertStudent] = useState('عمر أحمد محمد');
  const [certTitle, setCertTitle] = useState(CERT_PRESETS.quran.subtitle);
  const [certBody, setCertBody] = useState(CERT_PRESETS.quran.body);
  const [certDate, setCertDate] = useState(getArabicToday);
  const [certSigner, setCertSigner] = useState('إدارة أكاديمية حَقَّ تِلَاوَتِهِ');
  const certRef = useRef<HTMLDivElement>(null);

  // Social post state
  const [socialTemplate, setSocialTemplate] = useState<SocialTemplate>('verse');
  const [socialFormat, setSocialFormat] = useState<SocialFormat>('square');
  const [socialTitle, setSocialTitle] = useState('﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾');
  const [socialBody, setSocialBody] = useState(
    'خطوة ثابتة كل يوم، وخطة شهرية واضحة، ومتابعة هادئة مع الأسرة حتى يرسخ الحفظ وتُتقَن التلاوة.'
  );
  const [socialFooter, setSocialFooter] = useState('احجز حصة تجريبية مجانية · حلقات فردية أونلاين');
  const socialRef = useRef<HTMLDivElement>(null);

  const activeCertMeta = useMemo(() => CERT_PRESETS[certPreset], [certPreset]);

  const handleCertPresetChange = (next: CertPresetId) => {
    setCertPreset(next);
    setCertTitle(CERT_PRESETS[next].subtitle);
    setCertBody(CERT_PRESETS[next].body);
  };

  const handleSocialTemplateChange = (next: SocialTemplate) => {
    setSocialTemplate(next);
    if (next === 'verse') {
      setSocialTitle('﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾');
      setSocialBody(
        'خطوة ثابتة كل يوم، وخطة شهرية واضحة، ومتابعة هادئة مع الأسرة حتى يرسخ الحفظ وتُتقَن التلاوة.'
      );
      setSocialFooter('احجز حصة تجريبية مجانية · حلقات فردية أونلاين');
    } else if (next === 'feature') {
      setSocialTitle('متابعة حقيقية بعد كل حصة');
      setSocialBody(
        'كل درس مسجّل للرجوع إليه في أي وقت، مع تقرير مكتوب يوضح الحفظ والمراجعة وملاحظات المعلم والمطلوب للحصة القادمة.'
      );
      setSocialFooter(`للحجز والاستفسار: ${DEFAULT_ACADEMY_WHATSAPP_DISPLAY}`);
    } else {
      setSocialTitle('مبارك التفوّق والالتزام');
      setSocialBody('تبارك أكاديمية حَقَّ تِلَاوَتِهِ لطالبنا المتميّز إتمام هدف الشهر بثبات وإتقان، سائلين الله له دوام التوفيق.');
      setSocialFooter('أكاديمية حَقَّ تِلَاوَتِهِ · نحو تربية قرآنية راسخة');
    }
  };

  const handleExportPng = async (
    ref: React.RefObject<HTMLDivElement | null>,
    filename: string,
    key: string,
    targetWidthPx: number
  ) => {
    const el = ref.current;
    if (!el) return;
    setExportError('');
    setExporting(key);
    try {
      const renderedWidth = el.getBoundingClientRect().width || 360;
      const scale = Math.max(2, Math.min(4, targetWidthPx / renderedWidth));
      const canvas = await captureElementToCanvas(el, scale);
      downloadDataUrl(canvas.toDataURL('image/png'), filename);
    } catch {
      setExportError('تعذّر تصدير الصورة الآن. جرّب مرة أخرى بعد لحظات.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportCertPdf = async () => {
    const el = certRef.current;
    if (!el) return;
    setExportError('');
    setExporting('cert-pdf');
    try {
      const renderedWidth = el.getBoundingClientRect().width || 760;
      const scale = Math.max(2, Math.min(3.5, 2246 / renderedWidth));
      const canvas = await captureElementToCanvas(el, scale);
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 297, 210, undefined, 'FAST');
      pdf.save(`شهادة-حق-تلاوته-${(certStudent || 'طالب').trim().replace(/\s+/g, '-')}.pdf`);
    } catch {
      setExportError('تعذّر تصدير ملف PDF الآن. جرّب تحميلها كصورة PNG.');
    } finally {
      setExporting(null);
    }
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const avatarInk = avatarPreset === 'light' ? '#003BE0' : '#FFFFFF';
  const avatarRibbon = avatarPreset === 'light' ? '#D97706' : '#F59E0B';
  const isLightAvatar = avatarPreset === 'light';

  const renderAvatarContent = (boxPx: number, overrideAlign?: 'center' | 'right') => {
    const scale = boxPx / 280;
    const align = overrideAlign ?? (avatarMode === 'stacked-right' ? 'right' : 'center');
    return (
      <HaqqStackedWordmark
        inkColor={avatarInk}
        markColor={avatarRibbon}
        isLight={isLightAvatar}
        scale={scale}
        showBook={avatarShowBook}
        align={align}
      />
    );
  };

  return (
    <div className="space-y-6" dir="rtl" style={{ fontFamily: BRAND_FONT }}>
      {/* Clean Page Header on Silk Waves */}
      <section className="flex flex-col justify-between gap-4 px-1 text-white sm:flex-row sm:items-end">
        <div>
          <p className="text-[13px] font-bold text-amber-200/95">
            الهوية الموحّدة للأكاديمية
          </p>
          <h2
            className="mt-0.5 text-[25px] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.35)] sm:text-[29px]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            استوديو الهوية البصرية والشهادات
          </h2>
          <p className="mt-1 max-w-[60ch] text-[13.5px] font-medium text-blue-100/85">
            كل أدوات البراند جاهزة بنفس الألوان والخطوط: أيقونة البروفايل، شهادة التقدير، بوستات السوشيال، ودليل الهوية.
          </p>
        </div>
      </section>

      {/* Main Porcelain Studio Sheet */}
      <section className="overflow-hidden rounded-[26px] bg-white text-slate-900 shadow-[0_24px_64px_-20px_rgba(2,14,72,0.5)]">
        {/* Tabs Strip */}
        <div
          className="flex flex-wrap items-center gap-1.5 border-b border-[#E5EEFC] bg-[#F6F9FF] px-4 py-3 sm:px-6"
          role="tablist"
          aria-label="أدوات الهوية البصرية"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playTabSwitch();
                  setActiveTab(tab.id);
                  setExportError('');
                }}
                className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-[13.5px] font-extrabold transition ${
                  active
                    ? 'bg-[#003BE0] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-[#00238F]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {exportError && (
          <div className="mx-6 mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-bold text-rose-800">
            {exportError}
          </div>
        )}

        <div className="p-5 sm:p-8">
          {/* ===============================================================
              TAB 1: UNIFIED PROFILE AVATAR (WhatsApp / Instagram / Facebook)
             =============================================================== */}
          {activeTab === 'avatar' && (
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              {/* Live Preview Column */}
              <div className="flex flex-col items-center gap-6 rounded-2xl border border-[#DCE7FA] bg-[#F6F9FF] p-6 sm:p-8 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-center gap-8">
                  {/* Primary Exportable Square / Circle */}
                  <div className="flex flex-col items-center gap-2.5">
                    <div
                      id="brand-kit-avatar-root"
                      ref={avatarRef}
                      className={`relative flex h-[280px] w-[280px] shrink-0 flex-col items-center justify-center overflow-hidden shadow-[0_24px_54px_-16px_rgba(2,14,72,0.5)] ${
                        avatarRounded ? 'rounded-[56px]' : 'rounded-none'
                      }`}
                      style={{
                        background:
                          avatarPreset === 'silk'
                            ? '#002DB3'
                            : avatarPreset === 'navy'
                            ? 'linear-gradient(145deg, #04134A 0%, #00238F 65%, #0038CC 100%)'
                            : '#FFFFFF',
                        border:
                          avatarPreset === 'light' ? '6px solid #E8F0FC' : 'none',
                      }}
                    >
                      {avatarPreset === 'silk' && (
                        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                          <SilkWaveBackground variant="section" />
                        </div>
                      )}

                      {/* Subtle prestige inner frame */}
                      <div
                        className={`pointer-events-none absolute inset-4 border ${
                          avatarRounded ? 'rounded-[42px]' : 'rounded-[18px]'
                        }`}
                        style={{
                          borderColor:
                            avatarPreset === 'light'
                              ? 'rgba(0, 59, 224, 0.14)'
                              : 'rgba(255, 255, 255, 0.22)',
                        }}
                        aria-hidden="true"
                      />

                      {renderAvatarContent(280)}
                    </div>
                    <span className="text-[12px] font-bold text-slate-500">
                      ملف التصدير (١٠٨٠×١٠٨٠)
                    </span>
                  </div>

                  {/* Simulated Circle Crop Preview (WhatsApp / Instagram) */}
                  <div className="flex flex-col items-center gap-2.5">
                    <div
                      id="brand-kit-avatar-circle"
                      className="relative flex h-[120px] w-[120px] flex-col items-center justify-center overflow-hidden rounded-full ring-4 ring-white shadow-[0_14px_30px_-10px_rgba(2,14,72,0.4)]"
                      style={{
                        background:
                          avatarPreset === 'silk'
                            ? '#002DB3'
                            : avatarPreset === 'navy'
                            ? 'linear-gradient(145deg, #04134A 0%, #00238F 65%, #0038CC 100%)'
                            : '#FFFFFF',
                        border: avatarPreset === 'light' ? '2px solid #DCE7FA' : 'none',
                      }}
                    >
                      {avatarPreset === 'silk' && (
                        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                          <SilkWaveBackground variant="section" />
                        </div>
                      )}
                      {renderAvatarContent(120)}
                    </div>
                    <span className="text-[12px] font-bold text-slate-500">
                      شكلها الدائري في واتساب
                    </span>
                  </div>
                </div>

                {/* Live tiny WhatsApp list-row preview (48px real phone size) */}
                <div className="flex items-center gap-3 rounded-2xl border border-[#DCE7FA] bg-white px-4 py-2.5 shadow-xs">
                  <div
                    className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full"
                    style={{
                      background:
                        avatarPreset === 'silk'
                          ? '#002DB3'
                          : avatarPreset === 'navy'
                          ? 'linear-gradient(145deg, #04134A 0%, #00238F 65%, #0038CC 100%)'
                          : '#FFFFFF',
                      border: avatarPreset === 'light' ? '1px solid #DCE7FA' : 'none',
                    }}
                  >
                    {avatarPreset === 'silk' && (
                      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                        <SilkWaveBackground variant="section" />
                      </div>
                    )}
                    {renderAvatarContent(48)}
                  </div>
                  <div className="text-right leading-tight">
                    <p className="text-[13.5px] font-extrabold text-slate-900">أكاديمية حَقَّ تِلَاوَتِهِ</p>
                    <p className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                      معاينة بالحجم الفعلي في قائمة واتساب (48px)
                    </p>
                  </div>
                </div>

                {/* Direct Side-by-Side Comparison: Adopted Centered vs Right-Aligned */}
                <div className="w-full space-y-3 border-t border-[#DCE7FA] pt-5">
                  <div className="text-center text-[12.5px] font-extrabold text-[#00238F]">
                    مقارنة مباشرة: المعتمد (متوسط) مقابل «حَقَّ» بمحاذاة اليمين
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        {
                          mode: 'stacked' as const,
                          align: 'center' as const,
                          title: 'المعتمد (متوسط)',
                          badge: 'معتمد',
                        },
                        {
                          mode: 'stacked-right' as const,
                          align: 'right' as const,
                          title: 'محاذاة لليمين',
                          badge: 'للمقارنة',
                        },
                      ] as const
                    ).map((card) => {
                      const active = avatarMode === card.mode;
                      return (
                        <button
                          key={card.mode}
                          type="button"
                          onClick={() => setAvatarMode(card.mode)}
                          className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border p-3 transition ${
                            active
                              ? 'border-[#003BE0] bg-white shadow-sm ring-2 ring-[#003BE0]/15'
                              : 'border-[#DCE7FA] bg-white/75 hover:bg-white'
                          }`}
                        >
                          <div
                            className="relative flex h-[112px] w-[112px] items-center justify-center overflow-hidden rounded-[22px] shadow-sm"
                            style={{
                              background:
                                avatarPreset === 'silk'
                                  ? '#002DB3'
                                  : avatarPreset === 'navy'
                                  ? 'linear-gradient(145deg, #04134A 0%, #00238F 65%, #0038CC 100%)'
                                  : '#FFFFFF',
                              border: avatarPreset === 'light' ? '1.5px solid #DCE7FA' : 'none',
                            }}
                          >
                            {avatarPreset === 'silk' && (
                              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                                <SilkWaveBackground variant="section" />
                              </div>
                            )}
                            {renderAvatarContent(112, card.align)}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12px] font-extrabold text-[#081C5C]">
                              {card.title}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                                card.mode === 'stacked'
                                  ? 'bg-[#EFF4FF] text-[#003BE0]'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {card.badge}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Approved Pure Horizontal Wordmark (No Shaddah Emblem) */}
                <div className="w-full space-y-2.5 border-t border-[#DCE7FA] pt-5">
                  <div className="text-center text-[12.5px] font-extrabold text-[#00238F]">
                    الشعار الرئيسي المعتمد للموقع والشهادات («حَقَّ تِلَاوَتِهِ»)
                  </div>
                  <div
                    className="flex h-[84px] w-full items-center justify-center gap-3 rounded-2xl px-4 shadow-sm"
                    dir="rtl"
                    style={{
                      background:
                        avatarPreset === 'silk'
                          ? 'linear-gradient(135deg, #0035C8 0%, #00238F 100%)'
                          : avatarPreset === 'navy'
                          ? 'linear-gradient(145deg, #04134A 0%, #00238F 65%, #0038CC 100%)'
                          : '#FFFFFF',
                      border:
                        avatarPreset === 'light' ? '1px solid #DCE7FA' : 'none',
                    }}
                  >
                    <SafaraTypographyLogo
                      size="md"
                      variant={isLightAvatar ? 'onLight' : 'original'}
                      showTagline={false}
                      interactive={false}
                      instanceId="brand-lockup-wordmark-approved"
                    />
                  </div>
                </div>
              </div>

              {/* Controls Column */}
              <div className="space-y-5 lg:col-span-5">
                <div>
                  <h3 className="text-[19px] font-extrabold" style={{ color: BRAND_NAVY }}>
                    {avatarMode === 'stacked'
                      ? 'أيقونة «حَقَّ» فوق «تِلَاوَتِهِ» (المعتمدة)'
                      : 'نسخة المقارنة — «حَقَّ» بمحاذاة اليمين'}
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-[1.75] text-slate-600">
                    {avatarMode === 'stacked'
                      ? 'الأيقونة الرسمية المعتمدة لصور البروفايل والسوشيال ميديا: كلمتا «حَقَّ» و«تِلَاوَتِهِ» بنفس الحجم الطبيعي وتوسيط متزن وتشكيل ذهبي صافٍ.'
                      : 'نسخة للمقارنة البصرية فقط بحيث تبدأ كلمة «حَقَّ» بمحاذاة اليمين فوق بداية «تِلَاوَتِهِ» بأسلوب خطي حديث.'}
                  </p>
                </div>

                <div>
                  <span className="mb-2 block text-[13px] font-extrabold text-slate-700">
                    اختر النسخة للمعاينة والتحميل
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'stacked' as const, label: 'المعتمد (متوسط) ✓' },
                      { id: 'stacked-right' as const, label: 'للمقارنة (محاذاة يمين)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarMode(opt.id)}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-[12.5px] font-extrabold transition ${
                          avatarMode === opt.id
                            ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-[13px] font-extrabold text-slate-700">
                    اختر نمط الخلفية
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'silk' as const, label: 'الموجات الملكية' },
                      { id: 'navy' as const, label: 'الكحلي المهيب' },
                      { id: 'light' as const, label: 'الأبيض النقي' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarPreset(opt.id)}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-[12.5px] font-extrabold transition ${
                          avatarPreset === opt.id
                            ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAvatarShowBook((v) => !v)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-[12.5px] font-extrabold transition ${
                      avatarShowBook
                        ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {avatarShowBook ? 'مع أيقونة المصحف ✓' : 'الاسم فقط (معتمد)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarRounded((v) => !v)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-[12.5px] font-extrabold transition ${
                      avatarRounded
                        ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {avatarRounded ? 'زوايا دائرية ✓' : 'مربع كامل للرفع'}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={exporting === 'avatar'}
                  onClick={() =>
                    void handleExportPng(
                      avatarRef,
                      `haqq-tilawatihi-icon-${avatarMode === 'stacked-right' ? 'right-' : ''}${avatarShowBook ? 'book-' : ''}${avatarPreset}.png`,
                      'avatar',
                      1080
                    )
                  }
                  className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[14.5px] font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-70"
                  style={{ background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})` }}
                >
                  <Download className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  <span>
                    {exporting === 'avatar'
                      ? 'جارٍ تجهيز الصورة...'
                      : avatarMode === 'stacked'
                      ? 'تحميل الأيقونة المعتمدة PNG (١٠٨٠×١٠٨٠)'
                      : 'تحميل نسخة المقارنة (يمين) PNG (١٠٨٠×١٠٨٠)'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ===============================================================
              TAB 2: PRESERVED FULL OFFICIAL LOGOS & ARCHIVE (SVG / PNG Downloads)
             =============================================================== */}
          {activeTab === 'logos' && (
            <div className="space-y-8">
              <div className="rounded-2xl border border-[#DCE7FA] bg-[#F6F9FF] p-5">
                <h3 className="text-[19px] font-extrabold" style={{ color: BRAND_NAVY }}>
                  الشعارات الكاملة الرسمية والأرشيف الأصلي
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.8] text-slate-600">
                  الشعار الرأسي المعتمد («حَقَّ» فوق «تِلَاوَتِهِ») للأيقونات وصور البروفايل، بجانب الشعارات الأفقية الرسمية وأرشيف أيقونة المصحف الأولى.
                </p>
              </div>

              {/* Restored Stacked Vertical Logos: حَقَّ on top, تِلَاوَتِهِ below */}
              <div className="space-y-4">
                <h4 className="text-[16px] font-extrabold text-[#081C5C]">
                  الشعار الرأسي («حَقَّ» فوق «تِلَاوَتِهِ»)
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      key: 'stacked-text-dark',
                      ref: stackedOnlyDarkRef,
                      title: 'أيقونة الاسم — أبيض على أزرق',
                      filename: 'haqq-stacked-text-dark.png',
                      darkBg: true,
                      showBook: false,
                    },
                    {
                      key: 'stacked-text-light',
                      ref: stackedOnlyLightRef,
                      title: 'أيقونة الاسم — أزرق على أبيض',
                      filename: 'haqq-stacked-text-light.png',
                      darkBg: false,
                      showBook: false,
                    },
                    {
                      key: 'stacked-book-dark',
                      ref: stackedDarkRef,
                      title: 'مع المصحف — أبيض على أزرق',
                      filename: 'haqq-stacked-book-dark.png',
                      darkBg: true,
                      showBook: true,
                    },
                    {
                      key: 'stacked-book-light',
                      ref: stackedLightRef,
                      title: 'مع المصحف — أزرق على أبيض',
                      filename: 'haqq-stacked-book-light.png',
                      darkBg: false,
                      showBook: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                    >
                      <div className="flex items-center justify-center bg-[#F6F9FF] p-4">
                        <div
                          ref={item.ref}
                          className="relative flex h-[200px] w-[200px] shrink-0 items-center justify-center overflow-hidden rounded-[34px] shadow-[0_14px_30px_-14px_rgba(2,14,72,0.35)]"
                          style={{
                            background: item.darkBg ? '#002DB3' : '#FFFFFF',
                            border: item.darkBg ? 'none' : '2px solid #E5EEFC',
                          }}
                        >
                          {item.darkBg && (
                            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                              <SilkWaveBackground variant="section" />
                            </div>
                          )}
                          {item.darkBg && (
                            <div
                              className="pointer-events-none absolute inset-2.5 rounded-[26px] border"
                              style={{ borderColor: 'rgba(255, 255, 255, 0.22)' }}
                              aria-hidden="true"
                            />
                          )}
                          <HaqqStackedWordmark
                            inkColor={item.darkBg ? '#FFFFFF' : '#003BE0'}
                            markColor={item.darkBg ? '#F59E0B' : '#D97706'}
                            isLight={!item.darkBg}
                            scale={200 / 280}
                            showBook={item.showBook}
                          />
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                        <p className="text-[13.5px] font-extrabold text-[#081C5C]">
                          {item.title}
                        </p>
                        <button
                          type="button"
                          disabled={exporting === item.key}
                          onClick={() =>
                            void handleExportPng(item.ref, item.filename, item.key, 1080)
                          }
                          className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-extrabold text-white transition hover:brightness-110 disabled:opacity-70"
                          style={{
                            background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})`,
                          }}
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {exporting === item.key ? 'جارٍ التجهيز...' : 'تحميل PNG (١٠٨٠×١٠٨٠)'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Original Full-Name Horizontal Logos */}
              <div className="space-y-4 border-t border-slate-200 pt-7">
                <h4 className="text-[16px] font-extrabold text-[#081C5C]">
                  الشعار الكامل باسم المنصة (أفقي)
                </h4>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {[
                    {
                      title: 'الشعار الكامل — أزرق (للخلفيات البيضاء)',
                      desc: 'مناسب للشهادات، الأوراق الرسمية، والفواتير.',
                      src: '/brand/horizontal-blue.svg',
                      filename: 'haqq-tilawatihi-horizontal-blue.svg',
                      darkBg: false,
                    },
                    {
                      title: 'الشعار الكامل — أبيض (للخلفيات الزرقاء)',
                      desc: 'مناسب للبوستات، البنرات، والخلفيات الداكنة.',
                      src: '/brand/horizontal-white.svg',
                      filename: 'haqq-tilawatihi-horizontal-white.svg',
                      darkBg: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.src}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                    >
                      <div
                        className="flex h-[156px] w-full items-center justify-center p-6"
                        style={{
                          background: item.darkBg
                            ? 'linear-gradient(135deg, #0035C8 0%, #00238F 100%)'
                            : '#FFFFFF',
                          borderBottom: item.darkBg ? 'none' : '1px solid #E5EEFC',
                        }}
                      >
                        <img
                          src={item.src}
                          alt={item.title}
                          className="max-h-full max-w-full object-contain"
                          loading="lazy"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                        <div>
                          <p className="text-[15px] font-extrabold text-[#081C5C]">
                            {item.title}
                          </p>
                          <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                            {item.desc}
                          </p>
                        </div>
                        <a
                          href={item.src}
                          download={item.filename}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-extrabold text-white transition hover:brightness-110"
                          style={{
                            background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})`,
                          }}
                        >
                          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>تحميل الملف الأصلي (SVG)</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Standalone Vector Icons: Adopted Stacked Mark vs Original v1 Book Archive */}
              <div className="space-y-4 border-t border-slate-200 pt-7">
                <h4 className="text-[16px] font-extrabold text-[#081C5C]">
                  الأيقونات المستقلة (SVG — المعتمدة والأرشيف الأصلي)
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      title: 'حَقَّ / تِلَاوَتِهِ (داكن)',
                      badge: 'المعتمدة',
                      src: '/brand/icon-white.svg?v=12',
                      filename: 'haqq-tilawatihi-icon-white.svg',
                      darkBg: true,
                    },
                    {
                      title: 'حَقَّ / تِلَاوَتِهِ (فاتح)',
                      badge: 'المعتمدة',
                      src: '/brand/icon-blue.svg?v=12',
                      filename: 'haqq-tilawatihi-icon-blue.svg',
                      darkBg: false,
                    },
                    {
                      title: 'أيقونة المصحف v1 (داكن)',
                      badge: 'الأصلية',
                      src: '/brand/backups/v1-original/icon-white.svg',
                      filename: 'haqq-icon-original-v1-white.svg',
                      darkBg: true,
                    },
                    {
                      title: 'أيقونة المصحف v1 (فاتح)',
                      badge: 'الأصلية',
                      src: '/brand/backups/v1-original/icon-blue.svg',
                      filename: 'haqq-icon-original-v1-blue.svg',
                      darkBg: false,
                    },
                  ].map((item) => (
                    <div
                      key={item.src}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                    >
                      <div
                        className="relative flex h-[132px] w-full items-center justify-center overflow-hidden p-5"
                        style={{
                          background: item.darkBg ? '#002DB3' : '#F8FAFF',
                          borderBottom: item.darkBg ? 'none' : '1px solid #E5EEFC',
                        }}
                      >
                        {item.darkBg && (
                          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                            <SilkWaveBackground variant="section" />
                          </div>
                        )}
                        <span
                          className={`absolute top-2.5 right-2.5 z-10 rounded-lg px-2 py-0.5 text-[10.5px] font-extrabold ${
                            item.darkBg
                              ? 'bg-white/15 text-amber-200'
                              : 'bg-[#EFF4FF] text-[#00238F]'
                          }`}
                        >
                          {item.badge}
                        </span>
                        <img
                          src={item.src}
                          alt={item.title}
                          className="relative z-10 h-16 w-16 object-contain"
                          loading="lazy"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                        <p className="text-[13.5px] font-extrabold text-[#081C5C]">
                          {item.title}
                        </p>
                        <a
                          href={item.src}
                          download={item.filename}
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#DCE7FA] bg-[#F6F9FF] px-3 py-2 text-[12.5px] font-extrabold text-[#00238F] transition hover:bg-[#EFF4FF]"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>تحميل SVG</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===============================================================
              TAB 3: OFFICIAL CERTIFICATE TEMPLATE (A4 Landscape PNG / PDF)
             =============================================================== */}
          {activeTab === 'certificate' && (
            <div className="space-y-6">
              {/* Customization Controls */}
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#DCE7FA] bg-[#F6F9FF] p-5 md:grid-cols-2 lg:grid-cols-4">
                <div className="lg:col-span-4">
                  <span className="mb-2 block text-[12.5px] font-extrabold text-slate-700">
                    نوع الشهادة
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(CERT_PRESETS) as CertPresetId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleCertPresetChange(id)}
                        className={`cursor-pointer rounded-xl border px-3.5 py-2 text-[12.5px] font-extrabold transition ${
                          certPreset === id
                            ? 'border-[#003BE0] bg-[#003BE0] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {CERT_PRESETS[id].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="cert-student" className="mb-1 block text-[12px] font-bold text-slate-600">
                    اسم الطالب
                  </label>
                  <input
                    id="cert-student"
                    type="text"
                    value={certStudent}
                    onChange={(e) => setCertStudent(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] font-bold text-slate-900 focus:border-[#003BE0] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cert-date" className="mb-1 block text-[12px] font-bold text-slate-600">
                    التاريخ
                  </label>
                  <input
                    id="cert-date"
                    type="text"
                    value={certDate}
                    onChange={(e) => setCertDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] font-bold text-slate-900 focus:border-[#003BE0] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cert-signer" className="mb-1 block text-[12px] font-bold text-slate-600">
                    التوقيع / المشرف
                  </label>
                  <input
                    id="cert-signer"
                    type="text"
                    value={certSigner}
                    onChange={(e) => setCertSigner(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] font-bold text-slate-900 focus:border-[#003BE0] focus:outline-none"
                  />
                </div>

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    disabled={!!exporting}
                    onClick={() =>
                      void handleExportPng(
                        certRef,
                        `شهادة-حق-تلاوته-${(certStudent || 'طالب').trim().replace(/\s+/g, '-')}.png`,
                        'cert-png',
                        2246
                      )
                    }
                    className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#003BE0] px-3 text-[12.5px] font-extrabold text-white transition hover:bg-[#002294] disabled:opacity-70"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{exporting === 'cert-png' ? '...' : 'صورة PNG'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!!exporting}
                    onClick={() => void handleExportCertPdf()}
                    className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F59E0B] px-3 text-[12.5px] font-extrabold text-[#061854] transition hover:brightness-105 disabled:opacity-70"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{exporting === 'cert-pdf' ? '...' : 'ملف PDF'}</span>
                  </button>
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="cert-title" className="mb-1 block text-[12px] font-bold text-slate-600">
                    عنوان الشهادة
                  </label>
                  <input
                    id="cert-title"
                    type="text"
                    value={certTitle}
                    onChange={(e) => setCertTitle(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] text-slate-900 focus:border-[#003BE0] focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="cert-body" className="mb-1 block text-[12px] font-bold text-slate-600">
                    نص التكريم والإنجاز
                  </label>
                  <input
                    id="cert-body"
                    type="text"
                    value={certBody}
                    onChange={(e) => setCertBody(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] text-slate-900 focus:border-[#003BE0] focus:outline-none"
                  />
                </div>
              </div>

              {/* Scrollable preview wrapper for smaller screens */}
              <div className="overflow-x-auto pb-2">
                <div
                  ref={certRef}
                  className="relative mx-auto flex aspect-[1123/794] min-w-[700px] max-w-[920px] flex-col justify-between overflow-hidden bg-white p-8 shadow-[0_28px_70px_-22px_rgba(2,14,72,0.42)]"
                  style={{ border: '14px solid #00238F' }}
                >
                  {/* Gold hairline inner frame */}
                  <div
                    className="pointer-events-none absolute inset-3 border-2 border-[#D97706]/70"
                    aria-hidden="true"
                  />
                  {/* Subtle top royal accent bar */}
                  <div
                    className="pointer-events-none absolute inset-x-3 top-3 h-1.5 bg-gradient-to-l from-[#003BE0] via-[#F59E0B] to-[#003BE0]"
                    aria-hidden="true"
                  />

                  {/* Certificate Header */}
                  <div className="relative z-10 flex items-start justify-between px-4 pt-3">
                    <SafaraTypographyLogo
                      size="sm"
                      variant="onLight"
                      showTagline={false}
                      interactive={false}
                      className="[&_.haqq-tilawat-lockup]:!text-[30px]"
                      instanceId="brand-kit-cert-logo"
                    />
                    <div className="text-left">
                      <p className="text-[11px] font-bold text-[#B45309]">
                        أكاديمية تعليم القرآن والتجويد والتربية
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {certDate}
                      </p>
                    </div>
                  </div>

                  {/* Certificate Body */}
                  <div className="relative z-10 flex flex-col items-center px-10 text-center">
                    <p
                      className="text-[19px] text-[#003BE0]"
                      style={{ fontFamily: MUSHAF_FONT }}
                    >
                      {activeCertMeta.verse}
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                      {activeCertMeta.verseRef}
                    </p>

                    <h3
                      className="mt-5 text-[22px] font-extrabold"
                      style={{ color: BRAND_NAVY }}
                    >
                      {certTitle || 'شهادة تقدير وتكريم'}
                    </h3>

                    <p className="mt-4 text-[13.5px] font-semibold text-slate-500">
                      تتشرف إدارة أكاديمية حَقَّ تِلَاوَتِهِ بمنح هذه الشهادة للطالب/ة المتميّز/ة
                    </p>

                    <div className="mt-2 border-b-2 border-[#F59E0B] px-10 pb-2">
                      <p
                        className="text-[36px] font-extrabold leading-tight"
                        style={{ color: BRAND_NAVY, fontFamily: MUSHAF_FONT }}
                      >
                        {certStudent || 'اسم الطالب'}
                      </p>
                    </div>

                    <p className="mt-4 max-w-[60ch] text-[15px] font-semibold leading-[1.8] text-slate-700">
                      {certBody}
                    </p>
                  </div>

                  {/* Certificate Footer Signatures & Seal */}
                  <div className="relative z-10 flex items-end justify-between px-8 pb-3">
                    <div className="text-center">
                      <div className="mx-auto mb-1.5 h-[1px] w-44 bg-slate-300" />
                      <p className="text-[13px] font-extrabold text-[#081C5C]">
                        {certSigner || 'إدارة الأكاديمية'}
                      </p>
                      <p className="text-[10.5px] font-semibold text-slate-500">
                        اعتماد المعلم والإشراف
                      </p>
                    </div>

                    <CertificateSeal />

                    <div className="text-center">
                      <div className="mx-auto mb-1.5 h-[1px] w-44 bg-slate-300" />
                      <p className="text-[13px] font-extrabold text-[#081C5C]" dir="ltr">
                        {DEFAULT_ACADEMY_WHATSAPP_DISPLAY}
                      </p>
                      <p className="text-[10.5px] font-semibold text-slate-500">
                        أكاديمية حَقَّ تِلَاوَتِهِ
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===============================================================
              TAB 3: SOCIAL MEDIA POST TEMPLATES (Square 1:1 / Story 9:16)
             =============================================================== */}
          {activeTab === 'social' && (
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              {/* Live Exportable Post */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE7FA] bg-[#F6F9FF] p-4 sm:p-6 lg:col-span-7">
                <div
                  ref={socialRef}
                  className={`relative flex flex-col justify-between overflow-hidden shadow-[0_28px_64px_-20px_rgba(2,14,72,0.5)] ${
                    socialFormat === 'story'
                      ? 'aspect-[9/16] w-full max-w-[300px]'
                      : 'aspect-square w-full max-w-[380px]'
                  }`}
                  style={{
                    background:
                      socialTemplate === 'feature'
                        ? '#FFFFFF'
                        : socialTemplate === 'congrats'
                        ? 'linear-gradient(155deg, #04134A 0%, #00238F 60%, #0038CC 100%)'
                        : '#002DB3',
                    border: socialTemplate === 'feature' ? '1px solid #DCE7FA' : 'none',
                  }}
                >
                  {socialTemplate === 'verse' && (
                    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                      <SilkWaveBackground variant="section" />
                    </div>
                  )}

                  {socialTemplate === 'feature' && (
                    <div
                      className="h-3 w-full bg-gradient-to-l from-[#002294] via-[#003BE0] to-[#F59E0B]"
                      aria-hidden="true"
                    />
                  )}

                  {/* Top Brand Mark */}
                  <div className="relative z-10 flex items-center justify-between px-6 pt-6">
                    <SafaraTypographyLogo
                      size="sm"
                      variant={socialTemplate === 'feature' ? 'onLight' : 'original'}
                      showTagline={false}
                      interactive={false}
                      className="[&_.haqq-tilawat-lockup]:!text-[24px]"
                      instanceId="brand-kit-social-logo"
                    />
                    {socialTemplate === 'congrats' && (
                      <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-300 ring-1 ring-amber-300/40">
                        تهنئة تميّز
                      </span>
                    )}
                  </div>

                  {/* Main Message */}
                  <div className="relative z-10 px-7 py-6 text-right">
                    {socialTemplate === 'congrats' && (
                      <div className="mb-3 h-1 w-12 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                    )}
                    <h4
                      className={`leading-[1.45] ${
                        socialTemplate === 'verse'
                          ? 'text-[26px] font-normal text-white'
                          : socialTemplate === 'feature'
                          ? 'text-[23px] font-extrabold text-[#081C5C]'
                          : 'text-[25px] font-extrabold text-amber-200'
                      }`}
                      style={socialTemplate === 'verse' ? { fontFamily: MUSHAF_FONT } : undefined}
                    >
                      {socialTitle}
                    </h4>
                    <p
                      className={`mt-4 text-[14px] font-medium leading-[1.9] ${
                        socialTemplate === 'feature'
                          ? 'text-slate-600'
                          : 'text-blue-100/95'
                      }`}
                    >
                      {socialBody}
                    </p>
                  </div>

                  {/* Bottom Strip */}
                  <div
                    className={`relative z-10 border-t px-6 py-4 text-right ${
                      socialTemplate === 'feature'
                        ? 'border-slate-100 bg-[#F6F9FF] text-[#00238F]'
                        : 'border-white/15 bg-black/15 text-amber-200'
                    }`}
                  >
                    <p className="text-[12px] font-extrabold">{socialFooter}</p>
                  </div>
                </div>
              </div>

              {/* Social Controls */}
              <div className="space-y-4 lg:col-span-5">
                <div>
                  <h3 className="text-[19px] font-extrabold" style={{ color: BRAND_NAVY }}>
                    تصاميم جاهزة للسوشيال ميديا وحالة واتساب
                  </h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
                    عدّل الكلام ونزّل التصميم فوراً بنفس ألوان وخطوط الأكاديمية بدون فتح برامج تصميم.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'verse' as const, label: 'آية وخاطرة' },
                    { id: 'feature' as const, label: 'ميزة ونظام' },
                    { id: 'congrats' as const, label: 'تهنئة طالب' },
                  ].map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSocialTemplateChange(tpl.id)}
                      className={`cursor-pointer rounded-xl border px-2 py-2.5 text-[12.5px] font-extrabold transition ${
                        socialTemplate === tpl.id
                          ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSocialFormat('square')}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-[12.5px] font-extrabold transition ${
                      socialFormat === 'square'
                        ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    بوست مربع (١:١)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSocialFormat('story')}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-[12.5px] font-extrabold transition ${
                      socialFormat === 'story'
                        ? 'border-[#003BE0] bg-[#EFF4FF] text-[#00238F]'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    ستوري / واتساب (٩:١٦)
                  </button>
                </div>

                <div>
                  <label htmlFor="social-title" className="mb-1 block text-[12px] font-bold text-slate-600">
                    العنوان أو الآية
                  </label>
                  <input
                    id="social-title"
                    type="text"
                    value={socialTitle}
                    onChange={(e) => setSocialTitle(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-[13.5px] font-bold text-slate-900 focus:border-[#003BE0] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="social-body" className="mb-1 block text-[12px] font-bold text-slate-600">
                    النص
                  </label>
                  <textarea
                    id="social-body"
                    rows={3}
                    value={socialBody}
                    onChange={(e) => setSocialBody(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-900 focus:border-[#003BE0] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="social-footer" className="mb-1 block text-[12px] font-bold text-slate-600">
                    السطر الختامي / التواصل
                  </label>
                  <input
                    id="social-footer"
                    type="text"
                    value={socialFooter}
                    onChange={(e) => setSocialFooter(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-[13.5px] font-bold text-slate-900 focus:border-[#003BE0] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={exporting === 'social'}
                  onClick={() =>
                    void handleExportPng(
                      socialRef,
                      `haqq-tilawatihi-${socialTemplate}-${socialFormat}.png`,
                      'social',
                      1080
                    )
                  }
                  className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[14.5px] font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-70"
                  style={{ background: `linear-gradient(to left, ${BRAND_BLUE_DARK}, ${BRAND_BLUE})` }}
                >
                  <Download className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  <span>
                    {exporting === 'social' ? 'جارٍ تجهيز التصميم...' : 'تحميل التصميم كصورة PNG'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ===============================================================
              TAB 4: BRAND COLORS, FONTS & USAGE GUIDELINES
             =============================================================== */}
          {activeTab === 'guidelines' && (
            <div className="space-y-8">
              <div>
                <h3 className="text-[19px] font-extrabold" style={{ color: BRAND_NAVY }}>
                  لوحة الألوان الرسمية (اضغط لنسخ كود اللون)
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {BRAND_SWATCHES.map((sw) => {
                    const isCopied = copiedHex === sw.hex;
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => void handleCopyHex(sw.hex)}
                        className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-right shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div
                          className="flex h-20 w-full items-start justify-between p-3"
                          style={{ backgroundColor: sw.hex }}
                        >
                          <span
                            dir="ltr"
                            className={`rounded-lg px-2 py-0.5 font-mono text-[11.5px] font-bold ${
                              sw.darkText
                                ? 'bg-slate-900/8 text-slate-800'
                                : 'bg-white/20 text-white'
                            }`}
                          >
                            {sw.hex}
                          </span>
                          {isCopied ? (
                            <Check
                              className={`h-4 w-4 ${sw.darkText ? 'text-emerald-700' : 'text-amber-200'}`}
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy
                              className={`h-4 w-4 opacity-60 transition group-hover:opacity-100 ${
                                sw.darkText ? 'text-slate-700' : 'text-white'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <div className="p-3.5">
                          <p className="text-[13.5px] font-extrabold text-[#081C5C]">
                            {sw.name}
                          </p>
                          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
                            {isCopied ? 'تم نسخ كود اللون بنجاح' : sw.role}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-7 lg:grid-cols-2">
                {/* Typography */}
                <div className="rounded-2xl border border-[#DCE7FA] bg-[#F6F9FF] p-5">
                  <h4 className="text-[16px] font-extrabold text-[#081C5C]">
                    الخطوط المعتمدة
                  </h4>
                  <div className="mt-4 divide-y divide-[#DCE7FA]">
                    <div className="py-3">
                      <span className="text-[11.5px] font-bold text-[#003BE0]">الشعار الرسمي فقط · Zain 800</span>
                      <p className="mt-1 text-[24px] font-extrabold text-[#081C5C]" style={{ fontFamily: "'Zain', sans-serif" }}>
                        حَقَّ تِلَاوَتِهِ
                      </p>
                    </div>
                    <div className="py-3">
                      <span className="text-[11.5px] font-bold text-[#003BE0]">صفحة الهبوط والعناوين · Almarai</span>
                      <p className="mt-1 text-[18px] font-extrabold text-[#081C5C]" style={{ fontFamily: BRAND_FONT }}>
                        تلاوةٌ متقنة وحفظٌ راسخ في حصص فردية هادئة
                      </p>
                    </div>
                    <div className="py-3">
                      <span className="text-[11.5px] font-bold text-[#003BE0]">الآيات القرآنية والشهادات · Amiri</span>
                      <p className="mt-1 text-[22px] text-[#081C5C]" style={{ fontFamily: MUSHAF_FONT }}>
                        ﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾
                      </p>
                    </div>
                  </div>
                </div>

                {/* Usage Rules */}
                <div className="rounded-2xl border border-[#DCE7FA] bg-[#F6F9FF] p-5">
                  <h4 className="text-[16px] font-extrabold text-[#081C5C]">
                    قواعد موحّدة للحفاظ على هيبة البراند
                  </h4>
                  <ul className="mt-4 space-y-3 text-[13.5px] leading-[1.8] text-slate-700">
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#003BE0]" aria-hidden="true" />
                      <span>استخدم الشعار الأبيض + الشريط الذهبي فوق الخلفيات الزرقاء، والشعار الأزرق فقط فوق الشهادات والأوراق البيضاء.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                      <span>اللون الذهبي ({BRAND_AMBER}) للتميّز الهادئ فقط (شريط المصحف، زر الحجز الرئيسي، وختم الشهادة) — لا تغرق به التصميم.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#059669]" aria-hidden="true" />
                      <span>تجنّب أسلوب الخصومات العشوائية أو المبالغات في بوستات السوشيال؛ اجعل كل رسالة هادئة وصادقة وواضحة.</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default BrandKitStudio;
