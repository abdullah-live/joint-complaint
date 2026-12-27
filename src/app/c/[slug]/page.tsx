import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Letter } from '@/components/Letter';
import { Goal } from '@/components/Goal';
import { SignForm } from '@/components/SignForm';
import { formatDay } from '@/lib/dates';
import { env } from '@/lib/env';
import { getMessages } from '@/lib/locale';
import { getPublicComplaint } from '@/lib/public-complaint';
import { acceptsSignatures, countSignatures, stageOf } from '@/lib/store';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await getPublicComplaint((await params).slug))?.subject };
}

export default async function SignPage({ params }: Props) {
  const complaint = await getPublicComplaint((await params).slug);
  if (!complaint) notFound();
  const { locale, t: { sign: t, stages } } = await getMessages();
  const { lang, subject, recipient, place, letter } = complaint;
  const count = await countSignatures(complaint._id);
  return (
    <div className="grid">
      <Letter complaint={complaint} heading="h1" />
      <div className="panel">
        {complaint.status === 'draft' ? <p className="notice">{t.draft}</p> : <>
          {acceptsSignatures(complaint)
            ? <SignForm slug={complaint.slug} version={complaint.version} full={count >= env().MAX_SIGNATURES} letter={{ lang, subject, recipient, place, letter, statusUrl: `${env().APP_URL}/c/${complaint.slug}` }} />
            : <p className="notice">{t.closed}</p>}
          {complaint.sentOn && <p className="sub">{t.sentOn(formatDay(complaint.sentOn, locale))} <b>{stages[stageOf(complaint)]}</b></p>}
          {complaint.goal ? <Goal count={count} goal={complaint.goal} deadline={complaint.deadline} open={acceptsSignatures(complaint)} /> : <p className="total">{t.count(count)}</p>}
        </>}
      </div>
    </div>
  );
}
