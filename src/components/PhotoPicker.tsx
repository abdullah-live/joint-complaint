'use client';

import { useEffect, useRef, useState } from 'react';
import { useMessages } from '@/lib/client';
import { Icon } from './Icon';

/**
 * The browser's own file field lies invisibly on top, so clicking, dropping a file,
 * the keyboard and the "required" check all keep working.
 */
export function PhotoPicker() {
  const { photos: t } = useMessages();
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<{ name: string; url?: string } | null>(null);

  useEffect(() => () => { if (chosen?.url) URL.revokeObjectURL(chosen.url); }, [chosen]);
  useEffect(() => {
    const form = input.current?.form;
    const clear = () => setChosen(null);
    form?.addEventListener('reset', clear);
    return () => form?.removeEventListener('reset', clear);
  }, []);

  async function choose(file?: File) {
    setChosen(file ? { name: file.name } : null);
    if (!file) return;
    // Only real pictures get a preview; anything else is refused when it is added.
    const picture = await createImageBitmap(file).catch(() => null);
    picture?.close();
    if (picture && input.current?.files?.[0] === file) setChosen({ name: file.name, url: URL.createObjectURL(file) });
  }

  return (
    <>
      <label htmlFor="photo">{t.file}</label>
      <div className={chosen ? 'picker chosen' : 'picker'}>
        <input ref={input} id="photo" name="photo" type="file" accept="image/*" required aria-describedby="photo-name"
          onChange={(e) => void choose(e.target.files?.[0])} />
        {chosen?.url ? <img src={chosen.url} alt="" /> : <Icon name="photo" />}
        <span id="photo-name">{chosen?.name ?? t.choose}</span>
        {chosen && <b>{t.change}</b>}
      </div>
    </>
  );
}
