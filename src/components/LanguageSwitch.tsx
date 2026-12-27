'use client';

import { useRouter } from 'next/navigation';
import { useLocale, useMessages } from '@/lib/client';
import { LOCALES } from '@/lib/schemas';

const NAMES = { de: 'Deutsch', en: 'English' };

export function LanguageSwitch() {
  const router = useRouter();
  const current = useLocale();
  const t = useMessages();
  return (
    <div className="languages" role="group" aria-label={t.language}>
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={locale === current}
          onClick={() => {
            document.cookie = `lang=${locale}; path=/; max-age=31536000; samesite=lax`;
            router.refresh();
          }}
        >
          {NAMES[locale]}
        </button>
      ))}
    </div>
  );
}
