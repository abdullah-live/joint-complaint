import type { Locale } from './schemas';

export const DAY = 86_400_000;

/** Calendar day (YYYY-MM-DD) in the given time zone. */
export function dayIn(timeZone: string, date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function formatDate(date: Date, locale: Locale, timeZone: string): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-DE' : 'en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** Formats a plain calendar day without shifting it between time zones. */
export const formatDay = (day: string, locale: Locale) =>
  formatDate(new Date(`${day}T00:00:00Z`), locale, 'UTC');
