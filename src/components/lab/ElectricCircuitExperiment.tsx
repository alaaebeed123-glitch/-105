import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Circle,
  Lightbulb,
  Power,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Wrench,
  Zap,
} from 'lucide-react';
import { playChime, playTabSwitch, triggerConfetti } from '../../utils/feedbackEffects';
import { toArabicDigits } from '../../utils/mushafData';

type BatteryCells = 0 | 1 | 2 | 3;

export type TestMaterialId =
  | 'copper_wire'
  | 'metal_spoon'
  | 'iron_key'
  | 'wood_block'
  | 'rubber_eraser'
  | 'plastic_ruler';

interface TestMaterialDef {
  id: TestMaterialId;
  name: string;
  categoryLabel: string;
  isConductive: boolean;
  conductivity: number; // 0 for insulator, 0.75 - 1.0 for conductor
  color: string;
  accentColor: string;
  explanation: string;
}

const TEST_MATERIALS: ReadonlyArray<TestMaterialDef> = [
  {
    id: 'copper_wire',
    name: 'سلك نحاسي',
    categoryLabel: 'معدن موصّل',
    isConductive: true,
    conductivity: 1,
    color: '#D97706',
    accentColor: '#FDE68A',
    explanation: 'النحاس من أفضل المعادن الموصّلة للكهرباء؛ لذلك نستخدمه في أسلاك البيوت والأجهزة.',
  },
  {
    id: 'metal_spoon',
    name: 'ملعقة معدنية',
    categoryLabel: 'معدن موصّل',
    isConductive: true,
    conductivity: 0.92,
    color: '#94A3B8',
    accentColor: '#E2E8F0',
    explanation: 'المعادن تسمح بمرور الشحنات الكهربائية بسهولة، فأكملت الدائرة وأضاء المصباح.',
  },
  {
    id: 'iron_key',
    name: 'مفتاح حديدي',
    categoryLabel: 'معدن موصّل',
    isConductive: true,
    conductivity: 0.85,
    color: '#64748B',
    accentColor: '#CBD5E1',
    explanation: 'الحديد مادة موصّلة للكهرباء، فمَرّ التيار من خلال المفتاح إلى المصباح.',
  },
  {
    id: 'wood_block',
    name: 'قطعة خشب',
    categoryLabel: 'مادة عازلة',
    isConductive: false,
    conductivity: 0,
    color: '#92400E',
    accentColor: '#D97706',
    explanation: 'الخشب الجاف مادة عازلة لا تسمح بمرور الكهرباء، لذلك توقف التيار وانطفأ المصباح.',
  },
  {
    id: 'rubber_eraser',
    name: 'ممحاة مطاط',
    categoryLabel: 'مادة عازلة',
    isConductive: false,
    conductivity: 0,
    color: '#E11D48',
    accentColor: '#FDA4AF',
    explanation: 'المطاط مادة عازلة تحمينا من الكهرباء، ولهذا تُغلَّف به المقابض والأسلاك.',
  },
  {
    id: 'plastic_ruler',
    name: 'مسطرة بلاستيك',
    categoryLabel: 'مادة عازلة',
    isConductive: false,
    conductivity: 0,
    color: '#0284C7',
    accentColor: '#7DD3FC',
    explanation: 'البلاستيك عازل كهربائي يمنع مرور التيار؛ جرّب استبداله بسلك نحاسي أو معدن.',
  },
];

type DragPayload =
  | { kind: 'battery'; cells: 1 | 2 | 3 }
  | { kind: 'bulb' }
  | { kind: 'switch' }
  | { kind: 'material'; materialId: TestMaterialId };

type SlotName = 'battery' | 'bulb' | 'switch' | 'material';

interface ElectricCircuitExperimentProps {
  isActive: boolean;
}

const LOOP_PATH_D = 'M 108 164 L 108 86 L 264 86 M 376 86 L 532 86 L 532 164 M 532 258 L 532 336 L 386 336 M 254 336 L 108 336 L 108 258';
const ELECTRON_LOOP_PATH = 'M 108 210 L 108 86 L 532 86 L 532 336 L 108 336 Z';

function formatArabicDecimal(num: number): string {
  const formatted = num % 1 === 0 ? String(num) : num.toFixed(1);
  return toArabicDigits(formatted).replace('.', '٫');
}

export const ElectricCircuitExperiment: React.FC<ElectricCircuitExperimentProps> = ({
  isActive,
}) => {
  const [batteryCells, setBatteryCells] = useState<BatteryCells>(0);
  const [hasBulb, setHasBulb] = useState(false);
  const [hasSwitch, setHasSwitch] = useState(false);
  const [switchClosed, setSwitchClosed] = useState(false);
  const [materialId, setMaterialId] = useState<TestMaterialId | null>(null);

  const [dragOverSlot, setDragOverSlot] = useState<SlotName | null>(null);
  const [activeHintSlot, setActiveHintSlot] = useState<SlotName | null>(null);

  // Mission progress tracking
  const [missionLitDone, setMissionLitDone] = useState(false);
  const [missionBoostDone, setMissionBoostDone] = useState(false);
  const [testedConductor, setTestedConductor] = useState(false);
  const [testedInsulator, setTestedInsulator] = useState(false);
  const [celebratedAll, setCelebratedAll] = useState(false);

  const prevLitRef = useRef(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const currentMaterial = useMemo(
    () => TEST_MATERIALS.find((m) => m.id === materialId) ?? null,
    [materialId]
  );

  const voltage = batteryCells * 1.5;
  const allPartsInstalled = batteryCells > 0 && hasBulb && hasSwitch && currentMaterial !== null;
  const isCircuitClosed = allPartsInstalled && switchClosed;
  const isConducting = isCircuitClosed && Boolean(currentMaterial?.isConductive);
  const brightness = isConducting && currentMaterial
    ? Math.min(1, (batteryCells / 3) * currentMaterial.conductivity)
    : 0;

  const electronDurationSec = batteryCells === 3 ? 2.1 : batteryCells === 2 ? 3.2 : 4.8;

  const missionMaterialsDone = testedConductor && testedInsulator;
  const completedMissionsCount =
    (missionLitDone ? 1 : 0) + (missionBoostDone ? 1 : 0) + (missionMaterialsDone ? 1 : 0);

  // Sound & mission milestone checks
  useEffect(() => {
    if (!isActive) return;

    if (isConducting && !prevLitRef.current) {
      playChime(true);
    }
    prevLitRef.current = isConducting;

    if (isConducting) {
      if (!missionLitDone) setMissionLitDone(true);
      if (batteryCells >= 2 && !missionBoostDone) {
        setMissionBoostDone(true);
        playChime(true);
      }
      if (currentMaterial?.isConductive && !testedConductor) {
        setTestedConductor(true);
      }
    } else if (isCircuitClosed && currentMaterial && !currentMaterial.isConductive) {
      if (!testedInsulator) {
        setTestedInsulator(true);
        playChime(false);
      }
    }
  }, [
    isActive,
    isConducting,
    isCircuitClosed,
    batteryCells,
    currentMaterial,
    missionLitDone,
    missionBoostDone,
    testedConductor,
    testedInsulator,
  ]);

  // Trigger confetti once when all 3 missions are completed
  useEffect(() => {
    if (!isActive) return;
    if (completedMissionsCount === 3 && !celebratedAll) {
      setCelebratedAll(true);
      triggerConfetti();
    }
  }, [completedMissionsCount, celebratedAll, isActive]);

  const statusInfo = useMemo(() => {
    if (isConducting) {
      const levelText =
        batteryCells === 3
          ? 'إضاءة قوية جداً'
          : batteryCells === 2
          ? 'إضاءة ساطعة'
          : 'إضاءة دافئة هادئة';
      return {
        tone: 'lit' as const,
        headline: `المصباح مضيء — ${levelText}`,
        detail: currentMaterial
          ? currentMaterial.explanation
          : 'أغلقت الدائرة بنجاح فسَرى التيار الكهربائي من البطارية إلى المصباح.',
      };
    }
    if (!allPartsInstalled) {
      const missing: string[] = [];
      if (batteryCells === 0) missing.push('البطارية');
      if (!hasBulb) missing.push('المصباح');
      if (!hasSwitch) missing.push('المفتاح');
      if (!currentMaterial) missing.push('سلك أو مادة في خانة الاختبار');
      return {
        tone: 'incomplete' as const,
        headline: 'الدائرة غير مكتملة بعد',
        detail: `أضف القطع الناقصة من صندوق القطع: ${missing.join('، ')}.`,
      };
    }
    if (!switchClosed) {
      return {
        tone: 'open' as const,
        headline: 'الدائرة مفتوحة — المفتاح مفصول',
        detail:
          'جميع القطع راكبة في مكانها! اضغط على المفتاح لإغلاق المسار حتى تمر الكهرباء إلى المصباح.',
      };
    }
    if (currentMaterial && !currentMaterial.isConductive) {
      return {
        tone: 'insulator' as const,
        headline: `${currentMaterial.name} مادة عازلة — لم يمر التيار`,
        detail: currentMaterial.explanation,
      };
    }
    return {
      tone: 'incomplete' as const,
      headline: 'جاهز للتجربة',
      detail: 'ركّب القطع في أماكنها على اللوحة وابدأ الاكتشاف.',
    };
  }, [isConducting, allPartsInstalled, switchClosed, batteryCells, hasBulb, hasSwitch, currentMaterial]);

  const handleInstallBattery = (cells: 1 | 2 | 3) => {
    playTabSwitch();
    setBatteryCells(cells);
    setActiveHintSlot(null);
  };

  const handleToggleInstallBulb = () => {
    playTabSwitch();
    setHasBulb((prev) => !prev);
    setActiveHintSlot(null);
  };

  const handleToggleInstallSwitch = () => {
    playTabSwitch();
    setHasSwitch((prev) => {
      if (prev) setSwitchClosed(false);
      return !prev;
    });
    setActiveHintSlot(null);
  };

  const handleFlipSwitch = () => {
    if (!hasSwitch) {
      playTabSwitch();
      setHasSwitch(true);
      setSwitchClosed(true);
      return;
    }
    playTabSwitch();
    setSwitchClosed((prev) => !prev);
  };

  const handleSelectMaterial = (id: TestMaterialId) => {
    playTabSwitch();
    setMaterialId(id);
    setActiveHintSlot(null);
  };

  const handleQuickDemoSetup = () => {
    playTabSwitch();
    setBatteryCells(2);
    setHasBulb(true);
    setHasSwitch(true);
    setMaterialId('copper_wire');
    setSwitchClosed(true);
    setActiveHintSlot(null);
  };

  const handleResetBoard = () => {
    playTabSwitch();
    setBatteryCells(0);
    setHasBulb(false);
    setHasSwitch(false);
    setSwitchClosed(false);
    setMaterialId(null);
    setActiveHintSlot(null);
  };

  // Drag & Drop support for desktop learners
  const handleDragStart = (e: React.DragEvent, payload: DragPayload) => {
    e.dataTransfer.setData('application/json', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleSlotDragOver = (e: React.DragEvent, slot: SlotName) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (dragOverSlot !== slot) setDragOverSlot(slot);
  };

  const handleSlotDrop = (e: React.DragEvent, targetSlot: SlotName) => {
    e.preventDefault();
    setDragOverSlot(null);
    try {
      const raw = e.dataTransfer.getData('application/json');
      if (!raw) return;
      const payload = JSON.parse(raw) as DragPayload;
      if (payload.kind === 'battery' && targetSlot === 'battery') {
        handleInstallBattery(payload.cells);
      } else if (payload.kind === 'bulb' && targetSlot === 'bulb') {
        playTabSwitch();
        setHasBulb(true);
      } else if (payload.kind === 'switch' && targetSlot === 'switch') {
        playTabSwitch();
        setHasSwitch(true);
      } else if (payload.kind === 'material' && targetSlot === 'material') {
        handleSelectMaterial(payload.materialId);
      }
    } catch {
      // Ignore invalid drop payload
    }
  };

  const wireStrokeColor = isConducting
    ? '#F59E0B'
    : allPartsInstalled && switchClosed
    ? '#B45309'
    : '#92400E';

  const electronOffsets = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84];

  return (
    <div className="space-y-4">
      {/* Compact Header & Live Readings Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
            <span>التجربة ١</span>
            <span aria-hidden="true">·</span>
            <span>الكهرباء والموصّلات</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-emerald-700">
              المهام المكتملة {toArabicDigits(completedMissionsCount)} / {toArabicDigits(3)}
            </span>
          </div>
          <h2
            className="mt-1 text-lg font-extrabold text-slate-900 sm:text-xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            الدائرة الكهربائية والمصباح
          </h2>
        </div>

        {/* Unboxed Live Telemetry Readings + Quick Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-700 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Zap
                className={`h-3.5 w-3.5 ${isConducting ? 'text-amber-500' : 'text-slate-400'}`}
                aria-hidden="true"
              />
              <span>{formatArabicDecimal(voltage)} فولت</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className={isConducting ? 'text-emerald-700' : 'text-slate-500'}>
              {isConducting ? 'تيار نشط' : 'التيار متوقف'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleQuickDemoSetup}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#0032C4] transition hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0032C4]"
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>تركيب الدائرة</span>
            </button>
            <button
              type="button"
              onClick={handleResetBoard}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>إعادة الترتيب</span>
            </button>
          </div>
        </div>
      </div>

      {/* Two-Zone Sandbox Layout: 65% Interactive Workbench Stage + 35% Control & Mission Deck */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* LEFT / PRIMARY ZONE: Interactive Workbench Stage (lg:col-span-8) */}
        <section
          aria-label="طاولة التجربة التفاعلية"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-8"
        >
          {/* Live Status Banner (Dual-coded: Icon + Explicit Text, never hue-only) */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-sm transition-colors sm:px-5 ${
              statusInfo.tone === 'lit'
                ? 'border-amber-200 bg-amber-50/80 text-amber-950'
                : statusInfo.tone === 'insulator'
                ? 'border-rose-200 bg-rose-50/80 text-rose-950'
                : statusInfo.tone === 'open'
                ? 'border-blue-200 bg-blue-50/75 text-blue-950'
                : 'border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {statusInfo.tone === 'lit' ? (
                <Lightbulb className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              ) : statusInfo.tone === 'insulator' ? (
                <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
              ) : statusInfo.tone === 'open' ? (
                <ToggleLeft className="h-5 w-5 shrink-0 text-[#0032C4]" aria-hidden="true" />
              ) : (
                <Zap className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="font-extrabold leading-snug">{statusInfo.headline}</p>
                <p className="mt-0.5 text-xs font-medium opacity-85">{statusInfo.detail}</p>
              </div>
            </div>

            {hasSwitch && (
              <button
                type="button"
                onClick={handleFlipSwitch}
                className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  switchClosed
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-emerald-600'
                    : 'bg-slate-900 text-white hover:bg-slate-800 focus-visible:outline-slate-900'
                }`}
              >
                {switchClosed ? (
                  <ToggleRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ToggleLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{switchClosed ? 'إطفاء المفتاح' : 'تشغيل المفتاح'}</span>
              </button>
            )}
          </div>

          {/* Interactive SVG Laboratory Bench */}
          <div className="relative bg-[#0F172A] p-3 sm:p-5">
            <svg
              viewBox="0 0 640 420"
              className="mx-auto block h-auto w-full max-w-[740px] select-none"
              role="img"
              aria-label="لوحة الدائرة الكهربائية التفاعلية: بطارية، مصباح، مفتاح، وخانة اختبار المواد"
            >
              <defs>
                {/* Blueprint subtle dot grid */}
                <pattern id="labBenchGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <circle cx="12" cy="12" r="1" fill="rgba(148, 163, 184, 0.16)" />
                </pattern>

                {/* Bulb radial illumination aura */}
                <radialGradient id="bulbAuraGrad" cx="50%" cy="48%" r="50%">
                  <stop offset="0%" stopColor="#FEF08A" stopOpacity={0.95 * brightness} />
                  <stop offset="38%" stopColor="#FACC15" stopOpacity={0.55 * brightness} />
                  <stop offset="72%" stopColor="#F59E0B" stopOpacity={0.18 * brightness} />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                </radialGradient>

                {/* Glass dome sheen */}
                <radialGradient id="bulbGlassGrad" cx="38%" cy="30%" r="65%">
                  <stop
                    offset="0%"
                    stopColor={isConducting ? '#FFFBEB' : '#F8FAFC'}
                    stopOpacity={isConducting ? 0.96 : 0.42}
                  />
                  <stop
                    offset="55%"
                    stopColor={isConducting ? '#FDE047' : '#CBD5E1'}
                    stopOpacity={isConducting ? 0.85 : 0.2}
                  />
                  <stop
                    offset="100%"
                    stopColor={isConducting ? '#F59E0B' : '#64748B'}
                    stopOpacity={isConducting ? 0.55 : 0.18}
                  />
                </radialGradient>

                {/* Copper wire gradient */}
                <linearGradient id="copperTrace" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={wireStrokeColor} />
                  <stop offset="50%" stopColor={isConducting ? '#FDE047' : '#D97706'} />
                  <stop offset="100%" stopColor={wireStrokeColor} />
                </linearGradient>

                {/* Battery metallic jacket */}
                <linearGradient id="batteryBodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0F766E" />
                  <stop offset="40%" stopColor="#14B8A6" />
                  <stop offset="100%" stopColor="#115E59" />
                </linearGradient>
              </defs>

              {/* Laboratory Mat Backdrop */}
              <rect
                x="8"
                y="8"
                width="624"
                height="404"
                rx="22"
                fill="#111C33"
                stroke="rgba(148, 163, 184, 0.22)"
                strokeWidth="1.5"
              />
              <rect x="8" y="8" width="624" height="404" rx="22" fill="url(#labBenchGrid)" />

              {/* Soft Radiant Light Spread when Bulb is Lit */}
              {isConducting && (
                <circle
                  cx="320"
                  cy="86"
                  r={76 + brightness * 74}
                  fill="url(#bulbAuraGrad)"
                  style={{ transition: 'r 200ms ease-out' }}
                />
              )}

              {/* Copper Circuit Base Traces */}
              <path
                d={LOOP_PATH_D}
                fill="none"
                stroke="#1E293B"
                strokeWidth="12"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={LOOP_PATH_D}
                fill="none"
                stroke="url(#copperTrace)"
                strokeWidth={isConducting ? 6.5 : 5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={isConducting ? 1 : 0.78}
              />

              {/* Brass Terminal Junction Nuts at 4 Corners */}
              {[
                [108, 86],
                [532, 86],
                [532, 336],
                [108, 336],
              ].map(([cx, cy], idx) => (
                <g key={idx}>
                  <circle cx={cx} cy={cy} r="7" fill="#334155" stroke="#D97706" strokeWidth="2" />
                  <circle cx={cx} cy={cy} r="2.6" fill={isConducting ? '#FEF08A' : '#94A3B8'} />
                </g>
              ))}

              {/* Flowing Golden Electron Pulses (live physics when conducting) */}
              {isConducting && !reducedMotion && (
                <g aria-hidden="true">
                  {electronOffsets.map((fraction, idx) => (
                    <g key={`${batteryCells}-${idx}`}>
                      <circle r="5.5" fill="#FEF08A" opacity="0.35">
                        <animateMotion
                          dur={`${electronDurationSec}s`}
                          repeatCount="indefinite"
                          begin={`${-(fraction * electronDurationSec)}s`}
                          path={ELECTRON_LOOP_PATH}
                        />
                      </circle>
                      <circle r="3" fill="#FFFBEB">
                        <animateMotion
                          dur={`${electronDurationSec}s`}
                          repeatCount="indefinite"
                          begin={`${-(fraction * electronDurationSec)}s`}
                          path={ELECTRON_LOOP_PATH}
                        />
                      </circle>
                    </g>
                  ))}
                </g>
              )}

              {/* Static directional current arrows for reduced-motion accessibility */}
              {isConducting && reducedMotion && (
                <g fill="#FEF08A" opacity="0.9">
                  <polygon points="200,86 188,80 188,92" />
                  <polygon points="445,86 433,80 433,92" />
                  <polygon points="445,336 457,330 457,342" />
                  <polygon points="195,336 207,330 207,342" />
                </g>
              )}

              {/* ==================== SLOT 1: BATTERY (LEFT) ==================== */}
              <g
                role="button"
                tabIndex={0}
                aria-label={
                  batteryCells > 0
                    ? `البطارية راكبة بقوة ${formatArabicDecimal(voltage)} فولت — اضغط للتغيير`
                    : 'خانة البطارية فارغة — اضغط لتركيب بطارية'
                }
                className="cursor-pointer focus:outline-none"
                onClick={() => {
                  if (batteryCells === 0) {
                    handleInstallBattery(1);
                  } else if (batteryCells < 3) {
                    handleInstallBattery((batteryCells + 1) as 1 | 2 | 3);
                  } else {
                    playTabSwitch();
                    setBatteryCells(0);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleInstallBattery(batteryCells === 3 ? 1 : ((batteryCells + 1) as 1 | 2 | 3));
                  }
                }}
                onDragOver={(e) => handleSlotDragOver(e, 'battery')}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleSlotDrop(e, 'battery')}
              >
                <rect
                  x="44"
                  y="150"
                  width="128"
                  height="120"
                  rx="16"
                  fill={
                    dragOverSlot === 'battery'
                      ? 'rgba(20, 184, 166, 0.22)'
                      : activeHintSlot === 'battery'
                      ? 'rgba(56, 189, 248, 0.16)'
                      : 'rgba(15, 23, 42, 0.85)'
                  }
                  stroke={
                    dragOverSlot === 'battery'
                      ? '#2DD4BF'
                      : batteryCells > 0
                      ? '#14B8A6'
                      : 'rgba(148, 163, 184, 0.45)'
                  }
                  strokeWidth={dragOverSlot === 'battery' ? 2.5 : 1.8}
                  strokeDasharray={batteryCells > 0 ? undefined : '6 5'}
                />

                {batteryCells === 0 ? (
                  <g>
                    <rect
                      x="86"
                      y="175"
                      width="44"
                      height="52"
                      rx="8"
                      fill="none"
                      stroke="#64748B"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <rect x="98" y="168" width="20" height="7" rx="2" fill="#475569" />
                    <text
                      x="108"
                      y="246"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="12.5"
                      fontWeight="700"
                    >
                      + ركّب البطارية
                    </text>
                  </g>
                ) : (
                  <g>
                    {/* Visual stacked battery cells (1, 2, or 3 cells) */}
                    {Array.from({ length: batteryCells }).map((_, idx) => {
                      const totalW = batteryCells * 28 + (batteryCells - 1) * 6;
                      const startX = 108 - totalW / 2;
                      const bx = startX + idx * 34;
                      return (
                        <g key={idx}>
                          {/* Positive Brass Cap */}
                          <rect x={bx + 8} y="167" width="12" height="6" rx="2" fill="#FBBF24" />
                          {/* Main Cylinder */}
                          <rect
                            x={bx}
                            y="173"
                            width="28"
                            height="58"
                            rx="5"
                            fill="url(#batteryBodyGrad)"
                            stroke="#5EEAD4"
                            strokeWidth="1"
                          />
                          {/* Dark label stripe */}
                          <rect x={bx} y="190" width="28" height="22" fill="#0F172A" opacity="0.45" />
                          <text
                            x={bx + 14}
                            y="186"
                            textAnchor="middle"
                            fill="#FEF08A"
                            fontSize="11"
                            fontWeight="800"
                          >
                            +
                          </text>
                          <text
                            x={bx + 14}
                            y="224"
                            textAnchor="middle"
                            fill="#CBD5E1"
                            fontSize="11"
                            fontWeight="800"
                          >
                            -
                          </text>
                        </g>
                      );
                    })}
                    <text
                      x="108"
                      y="252"
                      textAnchor="middle"
                      fill="#5EEAD4"
                      fontSize="12.5"
                      fontWeight="800"
                    >
                      {formatArabicDecimal(voltage)} فولت
                    </text>
                  </g>
                )}
              </g>

              {/* ==================== SLOT 2: LIGHT BULB (TOP CENTER) ==================== */}
              <g
                role="button"
                tabIndex={0}
                aria-label={
                  hasBulb
                    ? 'المصباح راكب في الدائرة — اضغط للإزالة'
                    : 'خانة المصباح فارغة — اضغط لتركيب المصباح'
                }
                className="cursor-pointer focus:outline-none"
                onClick={handleToggleInstallBulb}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleInstallBulb();
                  }
                }}
                onDragOver={(e) => handleSlotDragOver(e, 'bulb')}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleSlotDrop(e, 'bulb')}
              >
                <rect
                  x="252"
                  y="24"
                  width="136"
                  height="122"
                  rx="18"
                  fill={
                    dragOverSlot === 'bulb'
                      ? 'rgba(250, 204, 21, 0.2)'
                      : 'rgba(15, 23, 42, 0.72)'
                  }
                  stroke={
                    dragOverSlot === 'bulb'
                      ? '#FACC15'
                      : isConducting
                      ? '#FACC15'
                      : hasBulb
                      ? '#94A3B8'
                      : 'rgba(148, 163, 184, 0.45)'
                  }
                  strokeWidth={dragOverSlot === 'bulb' || isConducting ? 2.4 : 1.8}
                  strokeDasharray={hasBulb ? undefined : '6 5'}
                />

                {!hasBulb ? (
                  <g>
                    <circle
                      cx="320"
                      cy="74"
                      r="22"
                      fill="none"
                      stroke="#64748B"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <rect x="309" y="96" width="22" height="10" rx="3" fill="#475569" />
                    <text
                      x="320"
                      y="130"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="12.5"
                      fontWeight="700"
                    >
                      + ركّب المصباح
                    </text>
                  </g>
                ) : (
                  <g>
                    {/* Light Rays when Lit */}
                    {isConducting && (
                      <g
                        stroke="#FDE047"
                        strokeWidth={1.8 + brightness * 1.4}
                        strokeLinecap="round"
                        opacity={0.45 + brightness * 0.55}
                      >
                        <line x1="320" y1="30" x2="320" y2="39" />
                        <line x1="278" y1="44" x2="286" y2="51" />
                        <line x1="362" y1="44" x2="354" y2="51" />
                        <line x1="268" y1="74" x2="278" y2="74" />
                        <line x1="372" y1="74" x2="362" y2="74" />
                      </g>
                    )}

                    {/* Glass Bulb Dome */}
                    <path
                      d="M 304 94 C 294 86 292 64 303 52 C 312 42 328 42 337 52 C 348 64 346 86 336 94 Z"
                      fill="url(#bulbGlassGrad)"
                      stroke={isConducting ? '#FEF08A' : '#94A3B8'}
                      strokeWidth="1.8"
                    />

                    {/* Tungsten Filament Wires */}
                    <path
                      d="M 312 95 L 312 76 L 316 70 L 320 77 L 324 70 L 328 76 L 328 95"
                      fill="none"
                      stroke={isConducting ? '#FFFBEB' : '#64748B'}
                      strokeWidth={isConducting ? 2.6 : 1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Metallic Screw Base */}
                    <rect x="307" y="95" width="26" height="14" rx="4" fill="#94A3B8" />
                    <line x1="309" y1="100" x2="331" y2="100" stroke="#475569" strokeWidth="1.6" />
                    <line x1="309" y1="104.5" x2="331" y2="104.5" stroke="#475569" strokeWidth="1.6" />
                    <path d="M 314 109 H 326 L 323 114 H 317 Z" fill="#334155" />

                    <text
                      x="320"
                      y="134"
                      textAnchor="middle"
                      fill={isConducting ? '#FEF08A' : '#CBD5E1'}
                      fontSize="12"
                      fontWeight="800"
                    >
                      {isConducting ? 'المصباح مضيء' : 'المصباح مطفأ'}
                    </text>
                  </g>
                )}
              </g>

              {/* ==================== SLOT 3: SWITCH (RIGHT) ==================== */}
              <g
                role="button"
                tabIndex={0}
                aria-label={
                  !hasSwitch
                    ? 'خانة المفتاح فارغة — اضغط لتركيب المفتاح الكهربائي'
                    : switchClosed
                    ? 'المفتاح مغلق وموصّل — اضغط لفتحه وفصل التيار'
                    : 'المفتاح مفتوح ومفصول — اضغط لإغلاقه وتشغيل الدائرة'
                }
                className="cursor-pointer focus:outline-none"
                onClick={handleFlipSwitch}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleFlipSwitch();
                  }
                }}
                onDragOver={(e) => handleSlotDragOver(e, 'switch')}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleSlotDrop(e, 'switch')}
              >
                <rect
                  x="468"
                  y="150"
                  width="128"
                  height="120"
                  rx="16"
                  fill={
                    dragOverSlot === 'switch'
                      ? 'rgba(59, 130, 246, 0.24)'
                      : 'rgba(15, 23, 42, 0.85)'
                  }
                  stroke={
                    dragOverSlot === 'switch'
                      ? '#60A5FA'
                      : hasSwitch
                      ? switchClosed
                        ? '#10B981'
                        : '#60A5FA'
                      : 'rgba(148, 163, 184, 0.45)'
                  }
                  strokeWidth={dragOverSlot === 'switch' ? 2.5 : 1.8}
                  strokeDasharray={hasSwitch ? undefined : '6 5'}
                />

                {!hasSwitch ? (
                  <g>
                    <circle cx="532" cy="184" r="5" fill="#475569" />
                    <circle cx="532" cy="226" r="5" fill="#475569" />
                    <line
                      x1="532"
                      y1="226"
                      x2="554"
                      y2="188"
                      stroke="#64748B"
                      strokeWidth="3"
                      strokeDasharray="4 4"
                      strokeLinecap="round"
                    />
                    <text
                      x="532"
                      y="252"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="12.5"
                      fontWeight="700"
                    >
                      + ركّب المفتاح
                    </text>
                  </g>
                ) : (
                  <g>
                    {/* Base plate */}
                    <rect x="514" y="170" width="36" height="66" rx="8" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
                    {/* Top and bottom brass terminals */}
                    <circle cx="532" cy="182" r="6" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
                    <circle cx="532" cy="224" r="6" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />

                    {/* Pivoting Knife Blade */}
                    <g
                      style={{
                        transformOrigin: '532px 224px',
                        transform: switchClosed ? 'rotate(0deg)' : 'rotate(34deg)',
                        transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    >
                      <line
                        x1="532"
                        y1="224"
                        x2="532"
                        y2="181"
                        stroke={switchClosed ? '#34D399' : '#E2E8F0'}
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                      {/* Insulated handle knob */}
                      <circle
                        cx="532"
                        cy="181"
                        r="7.5"
                        fill={switchClosed ? '#10B981' : '#EF4444'}
                        stroke="#FFFFFF"
                        strokeWidth="1.6"
                      />
                    </g>

                    <text
                      x="532"
                      y="255"
                      textAnchor="middle"
                      fill={switchClosed ? '#6EE7B7' : '#FCA5A5'}
                      fontSize="12"
                      fontWeight="800"
                    >
                      {switchClosed ? 'مغلق (موصّل)' : 'مفتوح (اضغط للغلق)'}
                    </text>
                  </g>
                )}
              </g>

              {/* ==================== SLOT 4: TEST MATERIAL BRIDGE (BOTTOM CENTER) ==================== */}
              <g
                role="button"
                tabIndex={0}
                aria-label={
                  currentMaterial
                    ? `خانة الاختبار تحتوي على ${currentMaterial.name} — اضغط للتبديل`
                    : 'خانة اختبار الموصلات فارغة — اضغط لتركيب سلك نحاسي'
                }
                className="cursor-pointer focus:outline-none"
                onClick={() => {
                  if (!materialId) {
                    handleSelectMaterial('copper_wire');
                  } else {
                    const idx = TEST_MATERIALS.findIndex((m) => m.id === materialId);
                    const next = TEST_MATERIALS[(idx + 1) % TEST_MATERIALS.length];
                    handleSelectMaterial(next.id);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    const idx = TEST_MATERIALS.findIndex((m) => m.id === materialId);
                    const next = TEST_MATERIALS[(idx + 1) % TEST_MATERIALS.length];
                    handleSelectMaterial(next.id);
                  }
                }}
                onDragOver={(e) => handleSlotDragOver(e, 'material')}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleSlotDrop(e, 'material')}
              >
                <rect
                  x="228"
                  y="286"
                  width="184"
                  height="100"
                  rx="16"
                  fill={
                    dragOverSlot === 'material'
                      ? 'rgba(245, 158, 11, 0.2)'
                      : 'rgba(15, 23, 42, 0.88)'
                  }
                  stroke={
                    dragOverSlot === 'material'
                      ? '#FBBF24'
                      : currentMaterial
                      ? currentMaterial.isConductive
                        ? '#F59E0B'
                        : '#FB7185'
                      : 'rgba(148, 163, 184, 0.45)'
                  }
                  strokeWidth={dragOverSlot === 'material' ? 2.5 : 1.8}
                  strokeDasharray={currentMaterial ? undefined : '6 5'}
                />

                {/* Two Alligator Clip Jaws */}
                <polygon points="248,336 266,327 266,345" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="1" />
                <polygon points="392,336 374,327 374,345" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="1" />

                {!currentMaterial ? (
                  <g>
                    <line
                      x1="272"
                      y1="336"
                      x2="368"
                      y2="336"
                      stroke="#64748B"
                      strokeWidth="3"
                      strokeDasharray="5 5"
                    />
                    <text
                      x="320"
                      y="372"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="12"
                      fontWeight="700"
                    >
                      + ركّب سلكاً أو مادة للاختبار
                    </text>
                  </g>
                ) : (
                  <g>
                    {/* Visual Material Specimen */}
                    {currentMaterial.id === 'copper_wire' && (
                      <path
                        d="M 264 336 Q 292 322 320 336 T 376 336"
                        fill="none"
                        stroke={isConducting ? '#FDE047' : '#D97706'}
                        strokeWidth="6.5"
                        strokeLinecap="round"
                      />
                    )}
                    {currentMaterial.id === 'metal_spoon' && (
                      <g>
                        <rect x="266" y="331" width="72" height="10" rx="5" fill="#CBD5E1" />
                        <ellipse cx="356" cy="336" rx="20" ry="12" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" />
                      </g>
                    )}
                    {currentMaterial.id === 'iron_key' && (
                      <g>
                        <circle cx="282" cy="336" r="13" fill="none" stroke="#CBD5E1" strokeWidth="4.5" />
                        <rect x="294" y="332" width="76" height="8" rx="3" fill="#CBD5E1" />
                        <rect x="348" y="340" width="6" height="8" rx="1" fill="#CBD5E1" />
                        <rect x="360" y="340" width="6" height="10" rx="1" fill="#CBD5E1" />
                      </g>
                    )}
                    {currentMaterial.id === 'wood_block' && (
                      <g>
                        <rect x="268" y="321" width="104" height="30" rx="5" fill="#92400E" stroke="#D97706" strokeWidth="1.5" />
                        <line x1="276" y1="330" x2="364" y2="330" stroke="#78350F" strokeWidth="1.5" />
                        <line x1="280" y1="341" x2="358" y2="341" stroke="#78350F" strokeWidth="1.5" />
                      </g>
                    )}
                    {currentMaterial.id === 'rubber_eraser' && (
                      <g>
                        <rect x="276" y="321" width="58" height="30" rx="5" fill="#FB7185" />
                        <rect x="330" y="321" width="34" height="30" rx="5" fill="#3B82F6" />
                      </g>
                    )}
                    {currentMaterial.id === 'plastic_ruler' && (
                      <g>
                        <rect x="266" y="323" width="108" height="26" rx="4" fill="#38BDF8" fillOpacity="0.88" stroke="#BAE6FD" strokeWidth="1.4" />
                        {[280, 294, 308, 322, 336, 350, 364].map((x) => (
                          <line key={x} x1={x} y1="323" x2={x} y2="331" stroke="#0369A1" strokeWidth="1.5" />
                        ))}
                      </g>
                    )}

                    <text
                      x="320"
                      y="374"
                      textAnchor="middle"
                      fill={currentMaterial.isConductive ? '#FDE68A' : '#FDA4AF'}
                      fontSize="12"
                      fontWeight="800"
                    >
                      {currentMaterial.name} · {currentMaterial.categoryLabel}
                    </text>
                  </g>
                )}
              </g>

              {/* Center subtle label inside circuit loop */}
              <g pointerEvents="none">
                <text
                  x="320"
                  y="206"
                  textAnchor="middle"
                  fill={isConducting ? '#FEF08A' : '#64748B'}
                  fontSize="14"
                  fontWeight="800"
                >
                  {isConducting ? 'الدائرة مغلقة ومضيئة' : 'مسار الدائرة الكهربائية'}
                </text>
                <text
                  x="320"
                  y="228"
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  اضغط على أي قطعة لتبديلها أو اسحبها من الصندوق
                </text>
              </g>
            </svg>
          </div>

          {/* Parts Tray Directly Below Workbench */}
          <div className="border-t border-slate-200 bg-slate-50/75 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                صندوق القطع — اضغط أو اسحب للتركيب
              </h3>
              <span className="text-xs font-medium text-slate-500">
                ٤ خانات أساسية لتكوين الدائرة
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Battery Selector Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <BatteryCharging className="h-4 w-4 text-teal-600" aria-hidden="true" />
                    <span>١. البطارية (مصدر الطاقة)</span>
                  </span>
                  <span className="tabular-nums text-teal-700">
                    {batteryCells > 0 ? `${formatArabicDecimal(voltage)} فولت` : 'غير راكبة'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((cells) => {
                    const active = batteryCells === cells;
                    return (
                      <button
                        key={cells}
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, { kind: 'battery', cells })}
                        onClick={() => handleInstallBattery(cells)}
                        className={`min-h-[42px] cursor-pointer rounded-lg border px-2 py-2 text-xs font-extrabold transition tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                          active
                            ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-300 hover:bg-teal-50/60'
                        }`}
                      >
                        {formatArabicDecimal(cells * 1.5)} فولت
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bulb & Switch Quick Snap */}
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>٢ و ٣. المصباح والمفتاح</span>
                  <span className="text-slate-500">
                    {hasBulb && hasSwitch ? 'راكبان' : 'اضغط للتركيب'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(e, { kind: 'bulb' })}
                    onClick={handleToggleInstallBulb}
                    className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                      hasBulb
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-amber-300 hover:bg-amber-50/60'
                    }`}
                  >
                    <Lightbulb className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    <span>{hasBulb ? 'المصباح راكب ✓' : 'تركيب المصباح'}</span>
                  </button>

                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(e, { kind: 'switch' })}
                    onClick={handleToggleInstallSwitch}
                    className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0032C4] ${
                      hasSwitch
                        ? 'border-blue-500 bg-blue-50 text-blue-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-300 hover:bg-blue-50/60'
                    }`}
                  >
                    <Power className="h-4 w-4 shrink-0 text-[#0032C4]" aria-hidden="true" />
                    <span>{hasSwitch ? 'المفتاح راكب ✓' : 'تركيب المفتاح'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Materials Tester Tray (Slot 4) */}
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                <span>٤. خانة الاختبار — جرّب أي مادة مكان السلك</span>
                <span className="text-slate-500">اكتشف الفرق بين الموصّل والعازل</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {TEST_MATERIALS.map((mat) => {
                  const selected = materialId === mat.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      draggable
                      onDragStart={(e) =>
                        handleDragStart(e, { kind: 'material', materialId: mat.id })
                      }
                      onClick={() => handleSelectMaterial(mat.id)}
                      className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0032C4] ${
                        selected
                          ? mat.isConductive
                            ? 'border-amber-500 bg-amber-50 text-amber-950'
                            : 'border-rose-400 bg-rose-50 text-rose-950'
                          : 'border-slate-200 bg-slate-50/80 text-slate-800 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <span className="truncate font-extrabold">{mat.name}</span>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: mat.color }}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT / SECONDARY ZONE: Guided Missions & Discovery Deck (lg:col-span-4) */}
        <aside className="space-y-4 lg:col-span-4" aria-label="تحديات التجربة والاكتشاف">
          {/* Guided 3-Stage Missions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3
                className="text-base font-extrabold text-slate-900"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                مهام المستكشف الصغير
              </h3>
              <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                {toArabicDigits(completedMissionsCount)} من {toArabicDigits(3)}
              </span>
            </div>

            <ol className="mt-3 space-y-2.5">
              <li
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                  missionLitDone
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700'
                }`}
              >
                {missionLitDone ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <div>
                  <p className="font-extrabold">١. أضئ المصباح لأول مرة</p>
                  <p className="mt-0.5 leading-relaxed opacity-85">
                    ركّب البطارية والمصباح والمفتاح وسلكاً نحاسياً ثم أغلق المفتاح.
                  </p>
                </div>
              </li>

              <li
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                  missionBoostDone
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700'
                }`}
              >
                {missionBoostDone ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <div>
                  <p className="font-extrabold">٢. اجعل الإضاءة أقوى</p>
                  <p className="mt-0.5 leading-relaxed opacity-85">
                    ارفع قوة البطارية إلى ٣ فولت أو ٤٫٥ فولت ولاحظ زيادة السطوع وسرعة التيار.
                  </p>
                </div>
              </li>

              <li
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                  missionMaterialsDone
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700'
                }`}
              >
                {missionMaterialsDone ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <div>
                  <p className="font-extrabold">٣. فرّق بين الموصّل والعازل</p>
                  <p className="mt-0.5 leading-relaxed opacity-85">
                    جرّب مادة موصّلة (نحاس أو معدن) ومادة عازلة (خشب أو مطاط) داخل الدائرة المغلقة.
                  </p>
                </div>
              </li>
            </ol>

            {completedMissionsCount === 3 && (
              <div className="mt-3.5 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-extrabold text-amber-950">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>أحسنت يا بطل! أتممت جميع تحديات تجربة الدائرة الكهربائية بنجاح.</span>
              </div>
            )}
          </div>

          {/* Bite-Sized Scientific Concept Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3
              className="text-sm font-extrabold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              كيف تعمل الدائرة الكهربائية؟
            </h3>
            <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-600">
              <li>
                <strong className="text-slate-900">البطارية:</strong> تدفع الشحنات الكهربائية لتتحرك
                في المسار.
              </li>
              <li>
                <strong className="text-slate-900">المفتاح:</strong> يعمل كجسرٍ نتحكم به؛ إذا أُغلق
                مرّت الكهرباء، وإذا فُتح توقّفت.
              </li>
              <li>
                <strong className="text-slate-900">الموصّلات والعوازل:</strong> المعادن كالنحاس
                والحديد تمرّر الكهرباء، أما الخشب والمطاط والبلاستيك فتحجزها وتحمينا.
              </li>
            </ul>

            <div className="mt-3.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-700">
              <p className="font-extrabold text-[#0032C4]">ومضة تفكّر</p>
              <p className="mt-1">
                انظر كيف سخّر الله لنا قوانين دقيقة في الكون؛ لا يُضيء المصباح إلا بمسارٍ مكتمل
                ومتصل — وكذلك القلب يستنير حين يتصل بكتاب الله ومداومة تلاوته.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
