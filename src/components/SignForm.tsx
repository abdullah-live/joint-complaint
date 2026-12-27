'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { send, useMessages } from '@/lib/client';
import type { ReceiptData } from '@/lib/pdf';
import { cleanLine, isPrintable } from '@/lib/text';
import { CopyLink } from './CopyLink';
import { Icon } from './Icon';
import { SignaturePad, type SignaturePadHandle } from './SignaturePad';

type Props = { slug: string; version: number; full: boolean; letter: Omit<ReceiptData, 'name' | 'signedAt' | 'withdrawUrl'> };

export function SignForm({ slug, version, full, letter }: Props) {
  const { sign: t, errors } = useMessages();
  const router = useRouter();
  const pad = useRef<SignaturePadHandle>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Fields with letters the PDF cannot print, such as Arabic or Chinese ones
  const [unprintable, setUnprintable] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const saved = useRef<HTMLElement>(null);

  // The form is much taller than the confirmation that replaces it, so the page could be left
  // scrolled past the private link, which is shown only once.
  useEffect(() => {
    if (!receipt) return;
    saved.current?.focus({ preventScroll: true });
    saved.current?.scrollIntoView({ block: 'start' });
  }, [receipt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const name = cleanLine(String(form.get('name')));
    const unit = cleanLine(String(form.get('unit')));
    const wrong = Object.entries({ name, unit }).filter(([, text]) => !isPrintable(text)).map(([field]) => field);
    setUnprintable(wrong);
    if (wrong[0]) {
      setError('');
      return element.querySelector<HTMLInputElement>(`#${wrong[0]}`)?.focus();
    }
    const signature = pad.current?.toPng();
    if (name.length < 2 || !unit || !signature || !form.get('consent')) return setError(t.incomplete);
    setBusy(true);
    setError('');
    const answer = await send<{ token: string }>(`/api/sign/${slug}`, 'POST', { name, unit, signature, version, consent: true });
    setBusy(false);
    if (!answer.ok) return setError(errors[answer.code]);
    // After "#", so browsers never send the secret to the server when the link is opened.
    const signedAt = new Date().toLocaleString(letter.lang === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    setReceipt({ ...letter, name, signedAt, withdrawUrl: `${location.origin}/withdraw#${answer.data.token}` });
    router.refresh();
  }

  async function download() {
    setBusy(true);
    setError('');
    try {
      const { downloadReceipt } = await import('@/lib/pdf-download');
      await downloadReceipt(receipt!);
    } catch {
      setError(errors.server);
    }
    setBusy(false);
  }

  const lettersProps = (field: 'name' | 'unit') => ({
    'aria-invalid': unprintable.includes(field),
    'aria-describedby': `${field}-error`,
    onChange: () => setUnprintable((fields) => fields.filter((f) => f !== field)),
  });

  if (receipt) {
    return (
      <section ref={saved} className="saved" tabIndex={-1} aria-labelledby="saved-title">
        <h2 id="saved-title">{t.done}</h2>
        <p className="sub">{t.keep}</p>
        <CopyLink url={receipt.withdrawUrl} label={t.keep} />
        <button type="button" className="button secondary wide" disabled={busy} onClick={download}><Icon name="download" />{t.receipt}</button>
        <small className="receipt">{t.receiptText}</small>
        <p className="error" role="alert">{error}</p>
      </section>
    );
  }

  // Checked after the receipt, so that the last person who can sign still gets theirs.
  if (full) return <p className="notice">{t.full}</p>;

  return (
    <form method="post" onSubmit={submit} noValidate>
      <h2>{t.title}</h2>
      <p className="sub">{t.intro}</p>
      <div className="field">
        <label htmlFor="name">{t.name}</label>
        <input id="name" name="name" autoComplete="name" placeholder={t.nameExample} maxLength={100} required {...lettersProps('name')} />
        <p id="name-error" className="error" role="alert">{unprintable.includes('name') && t.nameLetters}</p>
      </div>
      <div className="field">
        <label htmlFor="unit">{t.unit}</label>
        <input id="unit" name="unit" autoComplete="street-address" placeholder={t.unitExample} maxLength={100} required {...lettersProps('unit')} />
        <p id="unit-error" className="error" role="alert">{unprintable.includes('unit') && t.unitLetters}</p>
      </div>
      <div className="field">
        <div className="row">
          <span className="label">{t.signature}</span>
          <button type="button" className="action" onClick={() => pad.current?.clear()}>{t.clear}</button>
        </div>
        <SignaturePad ref={pad} label={t.signature} placeholder={t.here} describedBy="pad-hint" />
        <small id="pad-hint">{t.hint}</small>
      </div>
      <label className="check">
        <input type="checkbox" name="consent" required />
        <span>{t.consent} <a href={`/c/${slug}/privacy`} target="_blank">{t.privacy}</a></span>
      </label>
      <p className="error" role="alert">{error}</p>
      <button className="button wide" disabled={busy}><Icon name="pen" />{busy ? t.sending : t.submit}</button>
      <small>{t.hidden}</small>
    </form>
  );
}
