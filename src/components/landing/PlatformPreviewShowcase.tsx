import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  CalendarCheck,
  Check,
  ClipboardCheck,
  Sparkles,
  Video,
} from 'lucide-react';

const BRAND_BLUE = '#003BE0';
const BRAND_NAVY = '#081C5C';
const MUSHAF_FONT = "'Amiri', 'Traditional Arabic', serif";

type PreviewTab = 'mushaf' | 'report' | 'habits';

const PREVIEW_TABS: readonly {
  id: PreviewTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'mushaf', label: 'المصحف التفاعلي الملوّن', icon: BookOpen },
  { id: 'report', label: 'تقرير ولي الأمر', icon: ClipboardCheck },
  { id: 'habits', label: 'برنامج العادات ٩٠ يوماً', icon: CalendarCheck },
];

const HABIT_DAYS = [
  { label: 'س', done: true },
  { label: 'ح', done: true },
  { label: 'ن', done: true },
  { label: 'ث', done: true },
  { label: 'ر', done: false },
  { label: 'خ', done: true },
  { label: 'ج', done: true },
] as const;

/**
 * Interactive miniature preview illustrating the real tools inside Haqq Tilawatihi.
 * Explicitly framed as an illustrative interface preview (no fabricated student reviews).
 */
export const PlatformPreviewShowcase: React.FC = () => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('mushaf');
  const [highlightTajweed, setHighlightTajweed] = useState(true);

  return (
    <div className="w-full overflow-hidden rounded-[26px] border border-[#DCE7FA] bg-[#F5F8FF] shadow-[0_24px_60px_-24px_rgba(2,14,72,0.3)]">
      {/* Top Preview Window Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE7FA] bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="معاينة أدوات المنصة">
          {PREVIEW_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-[12.5px] font-extrabold transition sm:text-[13px] ${
                  active
                    ? 'bg-[#003BE0] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-[#EFF4FF] hover:text-[#00238F]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-[11.5px] font-bold text-slate-400">
          نموذج حي من أدوات المنصة
        </span>
      </div>

      {/* Preview Body */}
      <div className="min-h-[290px] p-5 sm:p-8">
        <AnimatePresence mode="wait">
          {activeTab === 'mushaf' && (
            <motion.div
              key="mushaf"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12"
            >
              {/* Simulated Mushaf Page Card */}
              <div className="rounded-2xl border border-[#E6DFC8] bg-[#FFFDF7] p-6 text-center shadow-sm lg:col-span-8 sm:p-8">
                <div className="mb-4 flex items-center justify-between border-b border-[#EFE8D1] pb-2.5 text-[12px] font-bold text-[#7C6A42]">
                  <span>سورة الحجر</span>
                  <span>صفحة ٢٦٢</span>
                </div>
                <p
                  className="text-[clamp(1.6rem,3vw,2.25rem)] leading-[2.15] text-[#1E293B]"
                  style={{ fontFamily: MUSHAF_FONT }}
                >
                  <span>إِ</span>
                  <span className={highlightTajweed ? 'font-bold text-[#00A846]' : ''}>
                    نَّ
                  </span>
                  <span>ا نَحْنُ نَزَّلْنَا </span>
                  <span className={highlightTajweed ? 'text-[#94A3B8]' : ''}>ال</span>
                  <span className={highlightTajweed ? 'font-bold text-[#C27803]' : ''}>
                    ذِّ
                  </span>
                  <span>كْرَ وَإِ</span>
                  <span className={highlightTajweed ? 'font-bold text-[#00A846]' : ''}>
                    نَّ
                  </span>
                  <span>ا لَهُ لَحَافِظُونَ </span>
                  <span className="text-[0.75em] text-[#B45309]">﴿٩﴾</span>
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#EFE8D1] pt-3 text-[12px] font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#00A846]" aria-hidden="true" />
                    غُنّة مشدّدة
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C27803]" aria-hidden="true" />
                    حرف لثوي
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" aria-hidden="true" />
                    لام شمسية لا تُلفظ
                  </span>
                </div>
              </div>

              {/* Controls Explanation */}
              <div className="space-y-4 lg:col-span-4">
                <h4
                  className="text-[18px] font-extrabold leading-snug"
                  style={{ color: BRAND_NAVY }}
                >
                  يتعلّم الطالب الحكم وهو يرى الحرف نفسه ملوّناً
                </h4>
                <p className="text-[14px] leading-[1.8] text-slate-600">
                  المعلم يشارك المصحف التفاعلي مباشرةً أثناء الحصة، ويشرح القاعدة بتطبيق فوري على الآيات — ثم يُفعّل الاختبار لإخفاء الألوان وقياس الإتقان الحقيقي.
                </p>
                <button
                  type="button"
                  onClick={() => setHighlightTajweed((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#C9DAF9] bg-white px-4 py-2.5 text-[13px] font-extrabold transition hover:bg-[#EFF4FF]"
                  style={{ color: BRAND_BLUE }}
                >
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {highlightTajweed ? 'جرّب إخفاء الألوان للاختبار' : 'إظهار ألوان التجويد'}
                  </span>
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'report' && (
            <motion.div
              key="report"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12"
            >
              {/* Simulated Report Card */}
              <div className="overflow-hidden rounded-2xl border border-[#DCE7FA] bg-white shadow-sm lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F0FC] bg-[#00238F] px-5 py-3.5 text-white">
                  <div>
                    <p className="text-[11.5px] font-semibold text-blue-200">
                      نموذج تقرير الحصة
                    </p>
                    <p className="text-[15px] font-extrabold">متابعة الطالب — خطة الشهر الحالي</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[12px] font-bold text-amber-200">
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    الحصة مسجّلة
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F6F9FF] p-3.5">
                    <p className="text-[11.5px] font-bold text-slate-500">الحفظ الجديد اليوم</p>
                    <p className="mt-1 text-[14px] font-extrabold text-[#081C5C]">
                      تسميع متقن للوجه المحدّد في الخطة
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F6F9FF] p-3.5">
                    <p className="text-[11.5px] font-bold text-slate-500">المراجعة والتجويد</p>
                    <p className="mt-1 text-[14px] font-extrabold text-[#081C5C]">
                      تثبيت الماضي + تطبيق الغنة والقلقلة
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-3.5 sm:col-span-2">
                    <p className="text-[11.5px] font-bold text-emerald-800">ملاحظة المعلم والمطلوب للقادمة</p>
                    <p className="mt-1 text-[13.5px] font-medium leading-relaxed text-emerald-950">
                      تحسّن واضح في مخارج الحروف اللثوية؛ المطلوب للحصة القادمة مراجعة الصفحة السابقة وتثبيت الوجه الجديد قبل الدرس بعشر دقائق.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-4">
                <h4
                  className="text-[18px] font-extrabold leading-snug"
                  style={{ color: BRAND_NAVY }}
                >
                  تعرف مستوى ابنك بعد كل حصة بدون تخمين
                </h4>
                <p className="text-[14px] leading-[1.8] text-slate-600">
                  كل درس يُوثَّق بتقرير واضح يظهر فيه الحفظ الجديد، المراجعة، ملاحظات التجويد، والمطلوب للحصة القادمة — مع خطة شهرية محددة الأهداف وتسجيل الحصة للرجوع إليها وقت ما تشاء.
                </p>
              </div>
            </motion.div>
          )}

          {activeTab === 'habits' && (
            <motion.div
              key="habits"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12"
            >
              {/* Simulated 90-Day Habit Tracker */}
              <div className="rounded-2xl border border-[#DCE7FA] bg-white p-5 shadow-sm sm:p-6 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-[12px] font-bold text-[#003BE0]">برنامج التربية وبناء العادات</p>
                    <h5 className="mt-0.5 text-[17px] font-extrabold text-[#081C5C]">
                      المرحلة ١: ترتيب السرير يومياً (٩٠ يوماً)
                    </h5>
                  </div>
                  <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[12px] font-extrabold text-amber-800 ring-1 ring-amber-200">
                    متابعة يومية مع الأسرة
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="mt-5">
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px] font-bold">
                    <span className="text-slate-600">تثبيت العادة الحالية</span>
                    <span className="tabular-nums text-[#003BE0]">اليوم ١٨ من ٩٠</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8F0FC]">
                    <div className="h-full w-[22%] rounded-full bg-[#003BE0]" />
                  </div>
                </div>

                {/* Weekly Grid */}
                <div className="mt-6 grid grid-cols-7 gap-2">
                  {HABIT_DAYS.map((day, idx) => (
                    <div
                      key={`${day.label}-${idx}`}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border py-3 ${
                        day.done
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <span className="text-[12px] font-bold">{day.label}</span>
                      {day.done ? (
                        <Check className="h-4 w-4 stroke-[2.6]" aria-hidden="true" />
                      ) : (
                        <span className="text-[11px] font-extrabold">متابعة</span>
                      )}
                    </div>
                  ))}
                </div>

                <p className="mt-4 text-[12.5px] font-semibold text-slate-500">
                  المرحلة التالية بعد ثبات العادة: إضافة عادة جديدة (مثل تفريش الأسنان) دون التفريط في الأولى.
                </p>
              </div>

              <div className="space-y-3 lg:col-span-4">
                <h4
                  className="text-[18px] font-extrabold leading-snug"
                  style={{ color: BRAND_NAVY }}
                >
                  نربّي العادة والسلوك جنباً إلى جنب مع القرآن
                </h4>
                <p className="text-[14px] leading-[1.8] text-slate-600">
                  لا نكتفي بالحفظ فقط؛ نساعد طفلك على بناء عادة عملية واحدة لمدة 3 أشهر بتسجيل يومي واضح. وعند أي تعثّر نرصد السبب ونتواصل مع الأسرة لتقويمه بلطف واستمرارية.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default PlatformPreviewShowcase;
