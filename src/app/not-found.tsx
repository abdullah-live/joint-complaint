import Link from 'next/link';
import { getMessages } from '@/lib/locale';

export default async function NotFound() {
  const { t: { notFound: t } } = await getMessages();
  return (
    <div className="center not-found">
      <p className="tag">404</p>
      <section className="panel">
        <h1>{t.title}</h1>
        <p className="sub">{t.text}</p>
        <Link className="button wide" href="/">{t.button}</Link>
      </section>
    </div>
  );
}
