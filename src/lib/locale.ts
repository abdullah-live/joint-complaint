import 'server-only';
import { cookies, headers } from 'next/headers';
import { messages } from './i18n';
import { LOCALES, type Locale } from './schemas';

/** The visitor's choice, otherwise the first supported language of the browser, otherwise English. */
export async function getLocale(): Promise<Locale> {
  const chosen = (await cookies()).get('lang')?.value;
  const accepted = ((await headers()).get('accept-language') ?? '').split(',').map((l) => l.trim().slice(0, 2).toLowerCase());
  return [chosen, ...accepted].map((l) => LOCALES.find((known) => known === l)).find(Boolean) ?? 'en';
}

export async function getMessages() {
  const locale = await getLocale();
  return { locale, t: messages[locale] };
}
