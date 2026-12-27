'use client';

import { useState } from 'react';
import { send, useMessages } from '@/lib/client';
import { Icon } from './Icon';

export function WithdrawForm() {
  const { withdraw: t, errors } = useMessages();
  const [state, setState] = useState<'ready' | 'busy' | 'done'>('ready');
  const [error, setError] = useState('');

  async function withdraw() {
    const token = location.hash.slice(1);
    if (!/^[\w-]{43}$/.test(token)) return setError(t.invalid);
    setState('busy');
    setError('');
    const answer = await send('/api/withdraw', 'POST', { token });
    if (answer.ok) {
      history.replaceState(null, '', '/withdraw');
      return setState('done');
    }
    setState('ready');
    setError(answer.code === 'missing' ? t.invalid : errors[answer.code]);
  }

  return (
    <section className="panel center">
      <h1>{t.title}</h1>
      {state === 'done' ? (
        <p className="sub" role="status">{t.done}</p>
      ) : (
        <>
          <p className="sub">{t.text}</p>
          <p className="error" role="alert">{error}</p>
          <button className="button red wide" disabled={state === 'busy'} onClick={withdraw}><Icon name="trash" />{t.button}</button>
        </>
      )}
    </section>
  );
}
