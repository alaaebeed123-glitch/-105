import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';

export type TrialBookingAgeGroup = 'طفل (4-12)' | 'شاب (13-18)' | 'كبير';
export type TrialBookingTrack =
  | 'تأسيس وقراءة'
  | 'حفظ ومراجعة'
  | 'تجويد ومخارج'
  | 'تصحيح تلاوة';
export type TrialBookingStatus = 'new' | 'contacted' | 'booked' | 'archived';

export interface TrialBookingRecord {
  id: string;
  studentName: string;
  phone: string;
  ageGroup: TrialBookingAgeGroup;
  track: TrialBookingTrack;
  preferredTime: string;
  status: TrialBookingStatus;
  adminNote: string;
  source: 'landing_page';
  createdAt: number;
  updatedAt: number;
}

export const TRIAL_BOOKING_STATUS_LABELS: Record<TrialBookingStatus, string> = {
  new: 'جديد',
  contacted: 'تم التواصل',
  booked: 'تم الحجز',
  archived: 'مؤرشف',
};

const VALID_AGE_GROUPS = new Set<TrialBookingAgeGroup>([
  'طفل (4-12)',
  'شاب (13-18)',
  'كبير',
]);

const VALID_TRACKS = new Set<TrialBookingTrack>([
  'تأسيس وقراءة',
  'حفظ ومراجعة',
  'تجويد ومخارج',
  'تصحيح تلاوة',
]);

const PHONE_REGEX = /^[+0-9\s\-()]{7,24}$/;

function toMillis(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function normalizePhoneInput(raw: string): string {
  // Convert Arabic-Indic digits (٠-٩) and Persian digits (۰-۹) to ASCII digits
  const ascii = raw
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
  return ascii.replace(/[^+0-9\s\-()]/g, '').trim().slice(0, 24);
}

export function isValidLeadPhone(raw: string): boolean {
  const cleaned = normalizePhoneInput(raw);
  const digits = cleaned.replace(/\D+/g, '');
  return PHONE_REGEX.test(cleaned) && digits.length >= 8 && digits.length <= 16;
}

export function buildLeadWhatsAppUrl(
  phoneRaw: string,
  studentName: string,
  track: string
): string {
  let digits = normalizePhoneInput(phoneRaw).replace(/\D+/g, '');
  // Convert local Egyptian 01xxxxxxxxx -> 201xxxxxxxxx automatically
  if (digits.length === 11 && digits.startsWith('01')) {
    digits = `2${digits}`;
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  const msg = `السلام عليكم، معك أكاديمية حَقَّ تِلَاوَتِهِ بخصوص طلب الحصة التجريبية للطالب ${studentName} في مسار ${track}`
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .trim();
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

function generateBookingId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `tb_${Date.now()}_${rand}`;
}

export interface CreateTrialBookingInput {
  studentName: string;
  phone: string;
  ageGroup: TrialBookingAgeGroup;
  track: TrialBookingTrack;
  preferredTime?: string;
}

/**
 * Public create-only submission from the academy landing page.
 * Validates all fields against firebase-blueprint.json bounds before writing.
 */
export async function createTrialBooking(
  input: CreateTrialBookingInput
): Promise<string> {
  const cleanName = input.studentName.trim().slice(0, 120);
  const cleanPhone = normalizePhoneInput(input.phone);
  const cleanTime = (input.preferredTime || '').trim().slice(0, 160);

  if (cleanName.length < 2) {
    throw new Error('من فضلك أدخل اسم الطالب أو ولي الأمر.');
  }
  if (!isValidLeadPhone(cleanPhone)) {
    throw new Error('من فضلك أدخل رقم هاتف أو واتساب صحيح.');
  }
  if (!VALID_AGE_GROUPS.has(input.ageGroup) || !VALID_TRACKS.has(input.track)) {
    throw new Error('البيانات المختارة غير صالحة، يرجى المحاولة مرة أخرى.');
  }

  const bookingId = generateBookingId();
  const path = `trialBookings/${bookingId}`;
  try {
    await setDoc(doc(db, 'trialBookings', bookingId), {
      id: bookingId,
      studentName: cleanName,
      phone: cleanPhone,
      ageGroup: input.ageGroup,
      track: input.track,
      preferredTime: cleanTime,
      status: 'new',
      adminNote: '',
      source: 'landing_page',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return bookingId;
  } catch (error) {
    console.error('[trialBookings] Failed to save booking request:', error);
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export function subscribeTrialBookings(
  onChange: (items: TrialBookingRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'trialBookings'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: TrialBookingRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: typeof d.id === 'string' ? d.id : snap.id,
          studentName: typeof d.studentName === 'string' ? d.studentName : '',
          phone: typeof d.phone === 'string' ? d.phone : '',
          ageGroup: VALID_AGE_GROUPS.has(d.ageGroup)
            ? (d.ageGroup as TrialBookingAgeGroup)
            : 'طفل (4-12)',
          track: VALID_TRACKS.has(d.track)
            ? (d.track as TrialBookingTrack)
            : 'حفظ ومراجعة',
          preferredTime: typeof d.preferredTime === 'string' ? d.preferredTime : '',
          status:
            d.status === 'contacted' || d.status === 'booked' || d.status === 'archived'
              ? d.status
              : 'new',
          adminNote: typeof d.adminNote === 'string' ? d.adminNote : '',
          source: 'landing_page',
          createdAt: toMillis(d.createdAt),
          updatedAt: toMillis(d.updatedAt),
        };
      });
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'trialBookings');
      onError?.(error);
    }
  );
}

export async function updateTrialBooking(
  id: string,
  patch: { status?: TrialBookingStatus; adminNote?: string }
): Promise<void> {
  const cleanId = id.trim();
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status) payload.status = patch.status;
  if (typeof patch.adminNote === 'string') {
    payload.adminNote = patch.adminNote.trim().slice(0, 500);
  }
  try {
    await updateDoc(doc(db, 'trialBookings', cleanId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trialBookings/${cleanId}`);
    throw error;
  }
}

export async function deleteTrialBooking(id: string): Promise<void> {
  const cleanId = id.trim();
  try {
    await deleteDoc(doc(db, 'trialBookings', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trialBookings/${cleanId}`);
    throw error;
  }
}
