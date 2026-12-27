import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { StepArt } from '@/components/StepArt';
import { getMessages } from '@/lib/locale';
import { isOrganiser } from '@/lib/session';
import houses from './houses.webp';

export default async function Home() {
  const { t: { home: t } } = await getMessages();
  return (
    <>
      <div className="grid home">
        <div>
          <h1 className="hero">{t.title} <span>{t.titleEnd}</span></h1>
          <p>{t.intro}</p>
          <Link className="button" href="/admin" prefetch={false}><Icon name="forward" />{(await isOrganiser()) ? t.panelLink : t.startLink}</Link>
        </div>
        <img src={houses.src} width={houses.width} height={houses.height} alt="" />
      </div>
      <section className="how">
        <h2>{t.how}</h2>
        <ol className="steps">
          {t.steps.map(({ art, title, text }) => (
            <li key={art}>
              <StepArt name={art} />
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="asked">
        <h2>{t.signTitle}</h2>
        <p>{t.signText}</p>
      </section>
    </>
  );
}
