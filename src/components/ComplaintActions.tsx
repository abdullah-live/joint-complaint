'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { send, useMessages } from '@/lib/client';
import type { NoticeData } from '@/lib/pdf';
import type { ExportData } from '@/lib/pdf-download';
import { MAX_BLANK_ROWS, MAX_HEADLINE } from '@/lib/schemas';
import { Icon } from './Icon';

export function useAction() {
  const { errors } = useMessages();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(work: () => Promise<keyof typeof errors | null>) {
    setBusy(true);
    setError('');
    const code = await work().catch(() => 'server' as const);
    setBusy(false);
    if (code) setError(errors[code]);
  }
  return { busy, error, setError, run };
}

export function StatusButton({ id, status }: { id: string; status: 'draft' | 'open' | 'closed' }) {
  const { admin: t } = useMessages();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const change = () =>
    run(async () => {
      const answer = await send(`/api/complaints/${id}/status`, 'POST', { status: status === 'open' ? 'closed' : 'open' });
      if (!answer.ok) return answer.code;
      router.refresh();
      return null;
    });
  return (
    <>
      <button type="button" className={status === 'draft' ? 'button wide' : 'button secondary'} disabled={busy} onClick={change}>
        {status === 'draft' ? t.publish : status === 'open' ? t.close : t.reopen}
      </button>
      <p className="error" role="alert">{error}</p>
    </>
  );
}

export function PdfForm({ id, secondary, photoCount }: { id: string; secondary: boolean; photoCount: number }) {
  const { admin: t } = useMessages();
  const { busy, error, run } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const blankRows = Number(form.get('blank'));
    const withPhotos = form.has('photos');
    void run(async () => {
      const answer = await send<{ pdf: ExportData }>(`/api/complaints/${id}/export`, 'GET');
      if (!answer.ok) return answer.code;
      const { downloadPdf } = await import('@/lib/pdf-download');
      await downloadPdf(id, { ...answer.data.pdf, photos: withPhotos ? answer.data.pdf.photos : [], blankRows });
      return null;
    });
  };
  return (
    <form method="post" onSubmit={submit}>
      <div className="blank">
        <label htmlFor="blank">{t.blankRows}</label>
        <input id="blank" name="blank" type="number" inputMode="numeric" min={0} max={MAX_BLANK_ROWS} step={1} defaultValue={0} required aria-describedby="blank-hint" />
      </div>
      <small id="blank-hint">{t.blankHint}</small>
      {photoCount > 0 && <label className="check"><input type="checkbox" name="photos" defaultChecked /><span>{t.pdfPhotos(photoCount)}</span></label>}
      <button className={secondary ? 'button secondary wide' : 'button wide'} disabled={busy}>
        <Icon name="download" />{busy ? t.preparing : t.pdf}
      </button>
      <p className="error" role="alert">{error}</p>
    </form>
  );
}

export function NoticeForm({ notice }: { notice: Omit<NoticeData, 'headline' | 'signed'> & { signed: number; today: string } }) {
  const { admin: t } = useMessages();
  const { busy, error, run } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const { downloadNotice } = await import('@/lib/pdf-download');
      const { signed, today, ...rest } = notice;
      await downloadNotice({
        ...rest,
        headline: String(form.get('headline')).trim(),
        signed: form.has('signed') ? { count: signed, day: today } : null,
      });
      return null;
    });
  };
  return (
    <form method="post" onSubmit={submit}>
      <h3>{t.noticeTitle}</h3>
      <small>{t.noticeText}</small>
      <label htmlFor="headline">{t.headline}</label>
      <input id="headline" name="headline" maxLength={MAX_HEADLINE} placeholder={t.headlineExample} />
      {notice.signed > 0 && <label className="check"><input type="checkbox" name="signed" defaultChecked /><span>{t.showCount(notice.signed)}</span></label>}
      <button className="button secondary wide" disabled={busy}><Icon name="download" />{busy ? t.preparing : t.notice}</button>
      <p className="error" role="alert">{error}</p>
    </form>
  );
}

export function DeleteComplaint({ id, subject, signatureCount }: { id: string; subject: string; signatureCount: number }) {
  const { admin: t } = useMessages();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, error, setError, run } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('subject'));
    void run(async () => {
      const answer = await send(`/api/complaints/${id}`, 'DELETE', { subject: typed });
      if (!answer.ok) return answer.code;
      router.replace('/admin');
      router.refresh();
      return null;
    });
  };
  return (
    <>
      <button
        type="button"
        className="action danger"
        onClick={() => {
          setError('');
          dialog.current?.querySelector('form')?.reset();
          dialog.current?.showModal();
        }}
      >
        <Icon name="trash" />{t.remove}
      </button>
      <dialog ref={dialog} aria-labelledby="delete-title">
        <form method="post" onSubmit={submit}>
          <h2 id="delete-title">{t.removeTitle}</h2>
          <p className="sub">{t.removeText(signatureCount)}</p>
          <label htmlFor="delete-subject">{t.removeLabel}</label>
          <p className="sub typed" id="delete-hint">{subject}</p>
          <input id="delete-subject" name="subject" autoComplete="off" aria-describedby="delete-hint" required />
          <p className="error" role="alert">{error}</p>
          <div className="row">
            <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>{t.cancel}</button>
            <button className="button red" disabled={busy}>{t.removeButton}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
