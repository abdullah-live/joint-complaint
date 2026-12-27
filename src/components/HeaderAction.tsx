'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMessages } from '@/lib/client';
import { Icon } from './Icon';
import { LogoutButton } from './LogoutButton';

/** The part of the header that depends on the page. */
export function HeaderAction({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  const { header: t } = useMessages();
  if (path === '/') {
    if (!signedIn) return <Link className="action" href="/admin" prefetch={false}><Icon name="leave" />{t.signIn}</Link>;
    return (
      <div className="signed-in">
        <LogoutButton />
        <Link className="button" href="/admin" prefetch={false}>{t.panel}</Link>
      </div>
    );
  }
  if (/^\/c\/[^/]+$/.test(path)) {
    // A new tab, so a half-filled form is not lost.
    return <a className="action" href={`${path}/privacy`} target="_blank"><Icon name="document" />{t.privacy}</a>;
  }
  if (path.startsWith('/admin') && path !== '/admin/login') return <LogoutButton />;
  return null;
}
