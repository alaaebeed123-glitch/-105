/**
 * Official WhatsApp booking configuration for Haqq Tilawatihi Academy.
 * Uses Meta's official short wa.me click-to-chat URL so both mobile and
 * desktop browsers launch the installed WhatsApp app cleanly.
 */
export const DEFAULT_ACADEMY_WHATSAPP_NUMBER = '201001522729';
export const DEFAULT_ACADEMY_WHATSAPP_DISPLAY = '+20 100 152 2729';

export function getAcademyWhatsAppNumber(): string {
  const raw =
    (import.meta.env.VITE_ACADEMY_WHATSAPP_NUMBER as string | undefined) ||
    DEFAULT_ACADEMY_WHATSAPP_NUMBER;
  return raw.replace(/\D+/g, '');
}

export function buildAcademyWhatsAppUrl(message?: string): string {
  const phone = getAcademyWhatsAppNumber();
  const base = `https://wa.me/${phone}`;
  const cleaned = message
    ?.replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics to keep URI short and safe
    .replace(/\u2013|\u2014/g, '-') // normalize en/em dashes to ASCII hyphen
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return base;
  return `${base}?text=${encodeURIComponent(cleaned)}`;
}

export function buildAcademyWhatsAppDirectUrl(): string {
  return `https://wa.me/${getAcademyWhatsAppNumber()}`;
}
