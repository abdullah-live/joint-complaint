import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/700.css';
import './globals.css';
import { HeaderAction } from '@/components/HeaderAction';
import { Logo } from '@/components/Icon';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { LocaleProvider } from '@/components/LocaleProvider';
import { env } from '@/lib/env';
import { getMessages } from '@/lib/locale';
import { isOrganiser } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getMessages();
  return { title: { default: t.appName, template: `%s · ${t.appName}` }, description: t.home.intro };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, t } = await getMessages();
  const imprint = env().IMPRINT_URL;
  return (
    <html lang={locale}>
      <body>
        <LocaleProvider locale={locale}>
          <header className="site-header">
            <div className="row">
              <Link href="/" className="brand"><Logo />{t.appName}</Link>
              <HeaderAction signedIn={await isOrganiser()} />
            </div>
          </header>
          <main>{children}</main>
          <footer className="site-footer">
            <LanguageSwitch />
            <Link href="/admin" prefetch={false}>{t.organiserArea}</Link>
            {imprint && <a href={imprint} rel="noreferrer">{t.imprint}</a>}
          </footer>
        </LocaleProvider>
      </body>
    </html>
  );
}
