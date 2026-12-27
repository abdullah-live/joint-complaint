'use client';

import { createContext, useContext } from 'react';
import { messages, type Messages } from './i18n';
import type { Locale } from './schemas';

export const LocaleContext = createContext<Locale>('en');
export const useLocale = () => useContext(LocaleContext);
export const useMessages = (): Messages => messages[useLocale()];

type Answer<T> = { ok: true; data: T } | { ok: false; code: keyof Messages['errors'] };

/** Calls the app's own API and turns every failure into a known error code. */
export async function send<T = object>(url: string, method: string, body?: unknown): Promise<Answer<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({ error: 'server' }));
    if (response.ok) return { ok: true, data };
    return { ok: false, code: data.error in messages.en.errors ? data.error : 'server' };
  } catch {
    return { ok: false, code: 'network' };
  }
}
