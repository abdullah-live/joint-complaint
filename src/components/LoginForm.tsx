'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { send, useMessages } from '@/lib/client';
import { Icon } from './Icon';

export function LoginForm() {
  const { login: t, errors } = useMessages();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    setError('');
    const answer = await send('/api/session', 'POST', { password });
    if (answer.ok) {
      router.replace('/admin');
      return router.refresh();
    }
    setBusy(false);
    setError(errors[answer.code]);
  }

  return (
    <div className="center">
      <Link className="back" href="/"><Icon name="back" />{t.home}</Link>
      <form className="panel" method="post" onSubmit={submit}>
        <h1>{t.title}</h1>
      <p className="sub">{t.text}</p>
      <div className="field">
        <label htmlFor="password">{t.password}</label>
        <input id="password" name="password" type="password" autoComplete="current-password" maxLength={200} required />
      </div>
      <p className="error" role="alert">{error}</p>
      <button className="button wide" disabled={busy}><Icon name="forward" />{t.button}</button>
      </form>
    </div>
  );
}
