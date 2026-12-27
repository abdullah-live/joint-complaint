'use client';

import { useMessages } from '@/lib/client';

export default function ErrorPage() {
  const { errorPage: t } = useMessages();
  return (
    <div className="center">
      <p className="tag">{t.tag}</p>
      <section className="panel">
        <h1>{t.title}</h1>
        <p className="sub">{t.text}</p>
        <button type="button" className="button wide" onClick={() => location.reload()}>{t.button}</button>
      </section>
    </div>
  );
}
