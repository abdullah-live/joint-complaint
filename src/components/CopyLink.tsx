'use client';

import { useId, useState } from 'react';
import { useMessages } from '@/lib/client';
import { Icon } from './Icon';

export function CopyLink({ url, label }: { url: string; label: string }) {
  const t = useMessages().sign;
  const id = useId();
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy">
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} readOnly value={url} onFocus={(e) => e.target.select()} />
      <button
        type="button"
        className="button"
        onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {})}
      >
        <Icon name="copy" /><span aria-live="polite">{copied ? t.copied : t.copy}</span>
      </button>
    </div>
  );
}
