'use client';

import type { ReactNode } from 'react';
import { LocaleContext } from '@/lib/client';
import type { Locale } from '@/lib/schemas';

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}
