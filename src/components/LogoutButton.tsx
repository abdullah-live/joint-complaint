'use client';

import { useRouter } from 'next/navigation';
import { send, useMessages } from '@/lib/client';
import { Icon } from './Icon';

export function LogoutButton() {
  const router = useRouter();
  const t = useMessages();
  return (
    <button
      type="button"
      className="action"
      onClick={async () => {
        await send('/api/session', 'DELETE');
        router.replace('/');
        router.refresh();
      }}
    >
      <Icon name="leave" />{t.login.logout}
    </button>
  );
}
