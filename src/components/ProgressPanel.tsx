'use client';

import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';
import { send, useMessages } from '@/lib/client';
import type { ProgressInput } from '@/lib/schemas';
import { useAction } from './ComplaintActions';
import { CopyComplaint } from './CopyComplaint';

type Props = { id: string; sentOn: string | null; outcome: 'resolved' | 'unresolved' | null; firstDay: string; today: string };

/** Everything that happens after collecting: sending the letter and its result. */
export function ProgressPanel({ id, sentOn, outcome, firstDay, today }: Props) {
  const { progress: t } = useMessages();
  const router = useRouter();
  const { busy, error, run } = useAction();

  const record = (input: ProgressInput) =>
    run(async () => {
      const answer = await send(`/api/complaints/${id}/progress`, 'POST', input);
      if (!answer.ok) return answer.code;
      router.refresh();
      return null;
    });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void record({ action: 'sent', day: String(new FormData(event.currentTarget).get('day')) });
  };

  if (!sentOn) {
    return (
      <section className="panel">
        <h2>{t.sendTitle}</h2>
        <p className="sub">{t.sendText}</p>
        <form method="post" onSubmit={submit}>
          <label htmlFor="day">{t.sentOn}</label>
          <input id="day" name="day" type="date" required min={firstDay} max={today} defaultValue={today} />
          <p className="error" role="alert">{error}</p>
          <button className="button secondary wide" disabled={busy}>{t.markSent}</button>
        </form>
      </section>
    );
  }
  return (
    <section className="panel">
      <h2>{t.title}</h2>
      <p className="sub">{t.text(sentOn)}</p>
      <div className="steps-row">
        {outcome !== 'resolved' && <button type="button" className="button" disabled={busy} onClick={() => record({ action: 'resolved' })}>{t.resolved}</button>}
        {!outcome && <button type="button" className="button secondary" disabled={busy} onClick={() => record({ action: 'unresolved' })}>{t.unresolved}</button>}
      </div>
      <p className="error" role="alert">{error}</p>
      <div className="row">
        {outcome !== 'resolved' && <CopyComplaint id={id} kind="followup" />}
        <button type="button" className="action" disabled={busy} onClick={() => record({ action: 'undo' })}>{t.undo}</button>
      </div>
    </section>
  );
}
