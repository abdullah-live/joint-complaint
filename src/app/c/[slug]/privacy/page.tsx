import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { formatDate } from '@/lib/dates';
import { env } from '@/lib/env';
import { getMessages } from '@/lib/locale';
import { getPublicComplaint } from '@/lib/public-complaint';

/** Turns email addresses into links. The contact is free text and can also be a postal address. */
const EMAIL = /([^\s,;:<>()"?&]+@[^\s,;:<>()"?&]+\.\p{L}{2,})/u;
const withLinks = (text: string) =>
  text.split(EMAIL).map((part, i) => (i % 2 ? <a key={i} href={`mailto:${part}`}>{part}</a> : part));

export default async function PrivacyPage({ params }: { params: Promise<{ slug: string }> }) {
  const complaint = await getPublicComplaint((await params).slug);
  if (!complaint) notFound();
  const { locale, t: { privacy: t } } = await getMessages();
  const sections = [
    [t.controller, <>{complaint.organiser}{'\n'}{withLinks(complaint.contact)}</>],
    [t.purpose, t.purposeText],
    [t.data, t.dataText],
    [t.basis, t.basisText],
    [t.recipients, `${t.recipientsText} ${env().DATA_PROCESSORS}\n${complaint.recipient}`],
    [t.storage, t.storageText(formatDate(complaint.expiresAt, locale, env().TIME_ZONE))],
    [t.rights, t.rightsText],
    [t.cookies, t.cookiesText],
  ] as const;
  return (
    <article className="privacy">
      <Link className="back" href={`/c/${complaint.slug}`}><Icon name="back" />{t.back}</Link>
      <h1>{t.title}</h1>
      <p>{t.about} <b lang={complaint.lang}>{t.quoted(complaint.subject)}</b></p>
      <div className="panel">
        {sections.map(([title, text]) => <section key={title}><h2>{title}</h2><p className="lines">{text}</p></section>)}
      </div>
    </article>
  );
}
