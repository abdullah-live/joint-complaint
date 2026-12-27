'use client';

import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';
import { send, useMessages } from '@/lib/client';
import { MAX_PHOTOS } from '@/lib/schemas';
import { useAction } from './ComplaintActions';
import { Icon } from './Icon';
import { PhotoPicker } from './PhotoPicker';

export function PhotoManager({ id, photos }: { id: string; photos: { id: string; src: string; caption: string }[] }) {
  const { photos: t, admin } = useMessages();
  const router = useRouter();
  const { busy, error, run } = useAction();

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      const { toJpeg } = await import('@/lib/photo-file');
      const photo = await toJpeg(data.get('photo') as File);
      if (!photo) return 'photo';
      const answer = await send(`/api/complaints/${id}/photos`, 'POST', { photo, caption: data.get('caption') });
      if (!answer.ok) return answer.code;
      form.reset();
      router.refresh();
      return null;
    });
  };

  const remove = (photoId: string) =>
    run(async () => {
      const answer = await send(`/api/complaints/${id}/photos/${photoId}`, 'DELETE');
      if (!answer.ok) return answer.code;
      router.refresh();
      return null;
    });

  return (
    <section className="panel">
      <h2>{t.title}</h2>
      <p className="sub">{t.text}</p>
      {photos.length > 0 && (
        <ul className="photo-list">
          {photos.map((p) => (
            <li key={p.id}>
              <img src={p.src} alt="" />
              <span>{p.caption}</span>
              <button type="button" className="action danger" disabled={busy} aria-label={`${admin.delete}: ${p.caption}`}
                onClick={() => confirm(t.confirm(p.caption)) && remove(p.id)}><Icon name="trash" /></button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < MAX_PHOTOS ? (
        <form method="post" onSubmit={add}>
          <PhotoPicker />
          <label htmlFor="caption">{t.caption}</label>
          <input id="caption" name="caption" minLength={2} maxLength={150} required placeholder={t.example} />
          <button className="button secondary wide" disabled={busy}><Icon name="plus" />{busy ? t.adding : t.add}</button>
        </form>
      ) : <p className="sub">{t.full(MAX_PHOTOS)}</p>}
      <p className="error" role="alert">{error}</p>
    </section>
  );
}
