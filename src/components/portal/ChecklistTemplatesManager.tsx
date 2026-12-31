import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  CHECKLIST_TRACK_LABELS,
  DEFAULT_CHECKLIST_TEMPLATE_ITEMS,
  saveAcademyChecklistTemplate,
  type ChecklistTemplateItem,
  type ChecklistTrack,
} from '../../firebase/academyStore';
import { useFirebaseAuth } from '../../firebase/FirebaseProvider';
import { toArabicDigits } from '../../utils/mushafData';

const TRACK_DESCRIPTIONS: Record<ChecklistTrack, string> = {
  memorization: 'تظهر تلقائياً للمعلم في تقارير طلاب الحفظ والمراجعة والتجويد معاً.',
  foundation: 'تظهر تلقائياً للمعلم في تقارير طلاب التأسيس القرائي.',
};

export const ChecklistTemplatesManager: React.FC = () => {
  const { user, academyChecklistTemplates } = useFirebaseAuth();
  const [activeTrack, setActiveTrack] = useState<ChecklistTrack>('memorization');
  const [draftItems, setDraftItems] = useState<ChecklistTemplateItem[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const serverItems = academyChecklistTemplates[activeTrack]?.items ?? [];
    setDraftItems(serverItems.map((item) => ({ ...item })));
    setDirty(false);
    setFeedback(null);
  }, [activeTrack, academyChecklistTemplates]);

  const showMsg = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim().slice(0, 140);
    if (!label) return;
    if (draftItems.length >= 20) {
      showMsg('error', 'الحد الأقصى للمهام في المسار الواحد هو ٢٠ مهمة.');
      return;
    }
    const id = `${activeTrack === 'foundation' ? 'fnd' : 'mem'}_${Date.now().toString(36)}`;
    setDraftItems((prev) => [...prev, { id, label, enabled: true }]);
    setNewLabel('');
    setDirty(true);
  };

  const handleRename = (id: string, label: string) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, label: label.slice(0, 140) } : item))
    );
    setDirty(true);
  };

  const handleToggleEnabled = (id: string) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
    setDirty(true);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftItems.length) return;
    setDraftItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setDirty(true);
  };

  const handleRemove = (id: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    setDirty(true);
  };

  const handleResetDefaults = () => {
    setDraftItems(DEFAULT_CHECKLIST_TEMPLATE_ITEMS[activeTrack].map((i) => ({ ...i })));
    setDirty(true);
    showMsg('success', 'تمت استعادة المهام الافتراضية للمعاينة — اضغط «حفظ التعديلات» لتطبيقها.');
  };

  const handleSave = async () => {
    const clean = draftItems.filter((item) => item.label.trim().length > 0);
    if (clean.length === 0) {
      showMsg('error', 'يرجى إضافة مهمة واحدة على الأقل قبل الحفظ.');
      return;
    }
    setSaving(true);
    try {
      await saveAcademyChecklistTemplate(activeTrack, clean, user?.email || '');
      setDirty(false);
      showMsg(
        'success',
        `تم حفظ مهام مسار «${CHECKLIST_TRACK_LABELS[activeTrack]}» وستظهر فوراً للمعلمين في التقارير الجديدة.`
      );
    } catch (err) {
      showMsg('error', err instanceof Error ? err.message : 'تعذّر حفظ قائمة المهام.');
    } finally {
      setSaving(false);
    }
  };

  const enabledCount = draftItems.filter((i) => i.enabled).length;

  return (
    <div className="space-y-5">
      {/* Header & Track Tabs */}
      <section className="rounded-[22px] bg-white p-5 shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className="flex items-center gap-2 text-[20px] font-extrabold text-[#00238F]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <ClipboardList className="h-5 w-5 text-[#0047FF]" aria-hidden="true" />
              <span>إدارة مهام المعلمين الداخلية</span>
            </h2>
            <p className="mt-1 text-[13px] font-medium text-slate-600">
              عدّل المهام أو أضف أو أوقف أي مهمة بدون التأثير على التقارير القديمة. المهام مفصولة
              تماماً عن ولي الأمر ولا تظهر له أو في الـ PDF.
            </p>
          </div>

          <div className="inline-flex shrink-0 rounded-xl bg-[#EEF4FF] p-1">
            {(['memorization', 'foundation'] as ChecklistTrack[]).map((track) => {
              const active = activeTrack === track;
              const count = (academyChecklistTemplates[track]?.items ?? []).filter(
                (i) => i.enabled
              ).length;
              return (
                <button
                  key={track}
                  type="button"
                  onClick={() => setActiveTrack(track)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-4 py-2 text-[13px] font-extrabold transition ${
                    active
                      ? 'bg-gradient-to-l from-[#0032C4] to-[#0047FF] text-white shadow-xs'
                      : 'text-[#00238F] hover:bg-white/70'
                  }`}
                >
                  {CHECKLIST_TRACK_LABELS[track]} ({toArabicDigits(count)})
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6FAFF] px-4 py-2.5 text-[12.5px] font-semibold text-slate-600">
          <span>{TRACK_DESCRIPTIONS[activeTrack]}</span>
          <span className="font-extrabold text-[#0032C4]">
            المهام المفعّلة: {toArabicDigits(enabledCount)} من {toArabicDigits(draftItems.length)}
          </span>
        </div>
      </section>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-[13px] font-bold ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Task Editor */}
      <section className="rounded-[22px] bg-white p-5 shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
        <form onSubmit={handleAdd} className="mb-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            maxLength={140}
            placeholder={`أضف مهمة جديدة لمسار ${CHECKLIST_TRACK_LABELS[activeTrack]}...`}
            className="flex-1 rounded-xl border border-[#C9DBFA] bg-[#F7FAFF] px-4 py-2.5 text-[13.5px] font-semibold text-[#0A192F] focus:border-[#0047FF] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newLabel.trim()}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#EEF4FF] px-4 py-2.5 text-[13px] font-extrabold text-[#0032C4] transition hover:bg-[#DCE9FF] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>إضافة مهمة</span>
          </button>
        </form>

        {draftItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C9DBFA] bg-[#F8FBFF] px-4 py-10 text-center text-[13.5px] font-semibold text-slate-500">
            لا توجد مهام مضافة في هذا المسار حالياً.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {draftItems.map((item, idx) => (
              <li
                key={item.id}
                className={`flex flex-col gap-2.5 rounded-xl border p-3 transition sm:flex-row sm:items-center ${
                  item.enabled
                    ? 'border-[#DCE7FA] bg-[#FAFCFF]'
                    : 'border-slate-200 bg-slate-50/80 opacity-75'
                }`}
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E8F0FF] text-[12px] font-extrabold tabular-nums text-[#0032C4]">
                  {toArabicDigits(idx + 1)}
                </span>

                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => handleRename(item.id, e.target.value)}
                  maxLength={140}
                  aria-label={`نص المهمة ${idx + 1}`}
                  className="flex-1 rounded-lg border border-transparent bg-white px-3 py-2 text-[13.5px] font-bold text-[#0A192F] shadow-[0_1px_2px_rgba(0,18,86,0.05)] focus:border-[#0047FF] focus:outline-none"
                />

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="تحريك لأعلى"
                    className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-[#E8F0FF] hover:text-[#0032C4] disabled:opacity-35"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draftItems.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="تحريك لأسفل"
                    className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-[#E8F0FF] hover:text-[#0032C4] disabled:opacity-35"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleEnabled(item.id)}
                    title={item.enabled ? 'إيقاف مؤقت بدون حذف' : 'إعادة تفعيل المهمة'}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-extrabold transition ${
                      item.enabled
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                    }`}
                  >
                    {item.enabled ? (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>مفعّلة</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>موقوفة</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    title="حذف المهمة"
                    className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8F0FC] pt-4">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE7FA] bg-white px-3.5 py-2 text-[12.5px] font-bold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>استعادة المهام الافتراضية</span>
          </button>

          <button
            type="button"
            disabled={saving || !dirty}
            onClick={() => void handleSave()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#0032C4] to-[#0047FF] px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
          </button>
        </div>
      </section>
    </div>
  );
};

export default ChecklistTemplatesManager;
