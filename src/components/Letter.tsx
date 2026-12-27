import { formatDay } from '@/lib/dates';
import type { ComplaintDoc } from '@/lib/db';
import { LETTER_LANGUAGES } from '@/lib/schemas';
import { getMessages } from '@/lib/locale';

const Paragraphs = ({ text }: { text: string }) =>
  text.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).map((part, i) => <p key={i} className="lines">{part}</p>);

/** The letter, and below it the photos that belong to it. */
export async function Letter({ complaint, heading: Heading }: { complaint: ComplaintDoc; heading: 'h1' | 'h2' }) {
  const { locale, t: { sign: t, photos } } = await getMessages();
  const [recipient, ...address] = complaint.recipient.trim().split(/\r?\n/);
  return (
    <div className="document">
      <article className="paper">
        <div className="row">
          <span className="tag">{t.letter}</span>
          {complaint.deadline && <small>{t.deadline} {formatDay(complaint.deadline, locale)}</small>}
        </div>
        <Heading className="subject" lang={complaint.lang}>{complaint.subject}</Heading>
        <dl>
          <dt>{t.to}</dt><dd><b>{recipient}</b>{address.length > 0 && <span className="lines">{address.join('\n')}</span>}</dd>
          <dt>{t.place}</dt><dd>{complaint.place}</dd>
        </dl>
        {complaint.translations.length > 0 && (
          <div className="translations">
            <small>{t.translations}</small>
            {complaint.translations.map((tr) => (
              <details key={tr.lang}>
                <summary lang={tr.lang}>{LETTER_LANGUAGES[tr.lang]}</summary>
                <p className="notice">{t.binding(LETTER_LANGUAGES[complaint.lang])}</p>
                <div className="letter" lang={tr.lang}>
                  <p><b>{tr.subject}</b></p>
                  <Paragraphs text={tr.letter} />
                </div>
              </details>
            ))}
          </div>
        )}
        <hr />
        <div className="letter" lang={complaint.lang}>
          <Paragraphs text={complaint.letter} />
        </div>
        <hr />
        <small>{t.from}: {complaint.organiser}</small>
      </article>
      {complaint.photos.length > 0 && (
        <section className="panel">
          <h2>{photos.enclosed}</h2>
          <ul className="photos">
            {complaint.photos.map((p) => {
              const src = `/api/photos/${complaint.slug}/${p.id.toHexString()}`;
              return (
                <li key={src}>
                  <a href={src} target="_blank"><img src={src} width={p.width} height={p.height} alt={p.caption} loading="lazy" /></a>
                  <small lang={complaint.lang}>{p.caption}</small>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
