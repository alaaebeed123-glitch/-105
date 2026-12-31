import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Inbox,
  MessageCircle,
  Phone,
  Search,
  Trash2,
} from 'lucide-react';
import {
  buildLeadWhatsAppUrl,
  deleteTrialBooking,
  TRIAL_BOOKING_STATUS_LABELS,
  updateTrialBooking,
  type TrialBookingRecord,
  type TrialBookingStatus,
} from '../../firebase/trialBookingsStore';
import { toArabicDigits } from '../../utils/mushafData';

interface TrialBookingsPanelProps {
  bookings: TrialBookingRecord[];
  loading: boolean;
}

type StatusFilter = 'all' | TrialBookingStatus;

const STATUS_BADGE_CLASSES: Record<TrialBookingStatus, string> = {
  new: 'bg-amber-50 text-amber-800 ring-amber-200',
  contacted: 'bg-sky-50 text-sky-800 ring-sky-200',
  booked: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  archived: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function formatRequestDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const TrialBookingsPanel: React.FC<TrialBookingsPanelProps> = ({
  bookings,
  loading,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      all: bookings.length,
      new: 0,
      contacted: 0,
      booked: 0,
      archived: 0,
    };
    for (const b of bookings) {
      map[b.status] += 1;
    }
    return map;
  }, [bookings]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.studentName.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        b.track.toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleCopyPhone = async (booking: TrialBookingRecord) => {
    try {
      await navigator.clipboard.writeText(booking.phone);
      setCopiedId(booking.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === booking.id ? null : prev));
      }, 2200);
    } catch {
      notify('error', 'تعذّر نسخ الرقم.');
    }
  };

  const handleStatusChange = async (
    booking: TrialBookingRecord,
    nextStatus: TrialBookingStatus
  ) => {
    if (booking.status === nextStatus) return;
    setBusyId(booking.id);
    try {
      await updateTrialBooking(booking.id, { status: nextStatus });
      notify(
        'success',
        `تم تحديث حالة طلب "${booking.studentName}" إلى ${TRIAL_BOOKING_STATUS_LABELS[nextStatus]}.`
      );
    } catch {
      notify('error', 'تعذّر تحديث حالة الطلب.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (booking: TrialBookingRecord) => {
    setBusyId(booking.id);
    try {
      await deleteTrialBooking(booking.id);
      setConfirmDeleteId(null);
      notify('success', `تم حذف طلب "${booking.studentName}".`);
    } catch {
      notify('error', 'تعذّر حذف الطلب.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <section className="flex flex-col justify-between gap-4 px-1 text-white sm:flex-row sm:items-end">
        <div>
          <div className="text-[13px] font-bold text-amber-200/95">
            واردة من صفحة الهبوط
          </div>
          <h2
            className="mt-0.5 text-[24px] font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,12,64,0.35)] sm:text-[28px]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            طلبات الحصص التجريبية ({toArabicDigits(counts.new)} جديد)
          </h2>
        </div>

        <div className="relative w-full sm:w-[270px]">
          <Search
            className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم أو الرقم..."
            className="h-11 w-full rounded-xl border border-white/25 bg-white pr-10 pl-3.5 text-[13.5px] font-medium text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/40"
          />
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-[13.5px] font-bold shadow-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Porcelain Card */}
      <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_14px_34px_-14px_rgba(0,16,74,0.36)]">
        {/* Status Filter Strip */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8F0FC] bg-[#F8FBFF] px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'new', 'contacted', 'booked', 'archived'] as StatusFilter[]).map(
              (key) => {
                const active = statusFilter === key;
                const label =
                  key === 'all' ? 'الكل' : TRIAL_BOOKING_STATUS_LABELS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-extrabold transition ${
                      active
                        ? 'bg-[#003BE0] text-white shadow-xs'
                        : 'bg-white text-slate-600 ring-1 ring-[#DCE7FA] hover:bg-[#EFF5FF] hover:text-[#00238F]'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`tabular-nums text-[11.5px] ${
                        active ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {toArabicDigits(counts[key])}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        </header>

        {loading ? (
          <div className="px-5 py-12 text-center text-[14px] font-semibold text-slate-500">
            جارٍ تحميل طلبات الحجز...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-5 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0F5FF] text-[#003BE0]">
              <Inbox className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-1 text-[15px] font-extrabold text-[#00238F]">
              {bookings.length === 0
                ? 'لا توجد طلبات حجز تجريبي حتى الآن'
                : 'لا توجد طلبات مطابقة للبحث أو الفلتر'}
            </p>
            <p className="max-w-md text-[13px] font-medium text-slate-500">
              أي زائر يملأ نموذج الحصة التجريبية في صفحة الهبوط سيظهر طلبه هنا فوراً حتى لو لم يفتح تطبيق واتساب عنده.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFF4FC]">
            {filtered.map((booking) => {
              const isBusy = busyId === booking.id;
              const isConfirming = confirmDeleteId === booking.id;
              const telHref = `tel:${booking.phone.replace(/\s+/g, '')}`;
              const waHref = buildLeadWhatsAppUrl(
                booking.phone,
                booking.studentName,
                booking.track
              );

              return (
                <article
                  key={booking.id}
                  className="flex flex-col gap-4 px-4 py-4 transition hover:bg-[#FAFCFF] sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  {/* Lead Info */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15.5px] font-extrabold text-[#0A192F]">
                        {booking.studentName}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11.5px] font-extrabold ring-1 ring-inset ${
                          STATUS_BADGE_CLASSES[booking.status]
                        }`}
                      >
                        {TRIAL_BOOKING_STATUS_LABELS[booking.status]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-slate-600">
                      <span className="text-[#0032C4]">{booking.track}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span>{booking.ageGroup}</span>
                      {booking.preferredTime && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span>الوقت: {booking.preferredTime}</span>
                        </>
                      )}
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[12px] text-slate-400">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatRequestDate(booking.createdAt)}
                      </span>
                    </div>

                    {/* Phone with 1-click Copy */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span
                        dir="ltr"
                        className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[13px] font-bold text-slate-800 tabular-nums"
                      >
                        {booking.phone}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyPhone(booking)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11.5px] font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                      >
                        {copiedId === booking.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            <span className="text-emerald-700">تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>نسخ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#16A34A] px-3 text-[12.5px] font-extrabold text-white transition hover:bg-[#15803D]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>واتساب</span>
                    </a>

                    <a
                      href={telHref}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE7FA] bg-[#F5F9FF] px-3 text-[12.5px] font-extrabold text-[#0032C4] transition hover:bg-[#E8F1FF]"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>اتصال</span>
                    </a>

                    <select
                      aria-label={`تحديث حالة طلب ${booking.studentName}`}
                      value={booking.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleStatusChange(
                          booking,
                          e.target.value as TrialBookingStatus
                        )
                      }
                      className="h-9 w-auto cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 py-0 text-[12.5px] font-bold text-slate-700 transition focus:border-[#003BE0] focus:outline-none disabled:opacity-60"
                    >
                      <option value="new">جديد</option>
                      <option value="contacted">تم التواصل</option>
                      <option value="booked">تم الحجز</option>
                      <option value="archived">مؤرشف</option>
                    </select>

                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(booking)}
                          className="h-9 cursor-pointer rounded-xl bg-rose-600 px-3 text-[12px] font-extrabold text-white transition hover:bg-rose-700 disabled:opacity-60"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 text-[12px] font-bold text-slate-600 hover:bg-slate-50"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(booking.id)}
                        title="حذف الطلب"
                        aria-label={`حذف طلب ${booking.studentName}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default TrialBookingsPanel;
