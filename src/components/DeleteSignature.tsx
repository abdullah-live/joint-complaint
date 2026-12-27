'use client';

import { useRouter } from 'next/navigation';
import { send, useMessages } from '@/lib/client';
import { Icon } from './Icon';

export function DeleteSignature({ url, name }: { url: string; name: string }) {
  const { admin: t, errors } = useMessages();
  const router = useRouter();
  return (
    <button
      type="button"
      className="action danger"
      aria-label={`${t.delete}: ${name}`}
      onClick={async () => {
        if (!confirm(t.confirmRemoveOne(name))) return;
        const answer = await send(url, 'DELETE');
        if (!answer.ok) alert(errors[answer.code]);
        router.refresh();
      }}
    >
      <Icon name="trash" />
    </button>
  );
}
