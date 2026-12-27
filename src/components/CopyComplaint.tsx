'use client';

import { useRouter } from 'next/navigation';
import { send, useMessages } from '@/lib/client';
import { useAction } from './ComplaintActions';
import { Icon } from './Icon';

/** Starts a new draft: a revised version, or a follow-up letter. */
export function CopyComplaint({ id, kind }: { id: string; kind: 'revision' | 'followup' }) {
  const { copy: t } = useMessages();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const create = () =>
    run(async () => {
      const answer = await send<{ id: string }>(`/api/complaints/${id}/copy`, 'POST', { kind });
      if (!answer.ok) return answer.code;
      router.push(`/admin/complaints/${answer.data.id}/edit`);
      return null;
    });
  return (
    <div>
      <button type="button" className="action" disabled={busy} onClick={create}><Icon name="pen" />{t[kind]}</button>
      <p className="error" role="alert">{error}</p>
    </div>
  );
}
