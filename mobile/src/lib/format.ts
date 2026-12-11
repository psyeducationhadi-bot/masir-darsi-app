import { isoToJalali, JALALI_MONTHS, WEEKDAYS_FA, weekdayIndex } from './jalali';

const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function faNumber(value: number | string, maximumFractionDigits = 0) {
  if (typeof value === 'number') {
    return new Intl.NumberFormat('fa-IR', { maximumFractionDigits }).format(value);
  }
  return String(value).replace(/\d/g, (digit) => persianDigits[Number(digit)]);
}

export function formatMinutes(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${faNumber(rest)} دقیقه`;
  if (rest === 0) return `${faNumber(hours)} ساعت`;
  return `${faNumber(hours)} ساعت و ${faNumber(rest)} دقیقه`;
}

export function formatClock(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  return `${faNumber(Math.floor(safe / 60)).padStart(2, '۰')}:${faNumber(safe % 60).padStart(2, '۰')}`;
}

export function todayIso() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days, 12));
  return date.toISOString().slice(0, 10);
}

export function daysBetweenIso(fromIso: string, toIso: string) {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

export function persianDateForIso(isoDate: string) {
  const { jy, jm, jd } = isoToJalali(isoDate);
  return faNumber(`${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`);
}

export function persianLongDate(isoDate: string) {
  const { jy, jm, jd } = isoToJalali(isoDate);
  return `${faNumber(jd)} ${JALALI_MONTHS[jm - 1]} ${faNumber(jy)}`;
}

export function persianShortDate(isoDate: string) {
  const { jm, jd } = isoToJalali(isoDate);
  return `${faNumber(jd)} ${JALALI_MONTHS[jm - 1]}`;
}

export function weekdayName(isoDate: string) {
  return WEEKDAYS_FA[weekdayIndex(isoDate)];
}

export function shortTaskTitle(description: string) {
  return description
    .replace(/^ایستگاه جبرانی و تثبیت —\s*/, '')
    .replace(/^\[[^\]]+\]\s*/, '')
    .split('،')[0]
    .trim();
}

export function csvEscape(value: unknown) {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

