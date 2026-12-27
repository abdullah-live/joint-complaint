import Link from 'next/link';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { DeleteComplaint, NoticeForm, PdfForm, StatusButton } from '@/components/ComplaintActions';
import { CopyComplaint } from '@/components/CopyComplaint';
import { CopyLink } from '@/components/CopyLink';
import { DeleteSignature } from '@/components/DeleteSignature';
import { Goal } from '@/components/Goal';
import { Icon } from '@/components/Icon';
import { Letter } from '@/components/Letter';
import { PhotoManager } from '@/components/PhotoManager';
import { ProgressPanel } from '@/components/ProgressPanel';
import { StatusText } from '@/components/StatusText';
import { dayIn, formatDate, formatDay } from '@/lib/dates';
import { findDuplicates } from '@/lib/duplicates';
import { env } from '@/lib/env';
import { getMessages } from '@/lib/locale';
import { isPrintable } from '@/lib/text';
import { requireOrganiserPage } from '@/lib/session';
import { acceptsSignatures, getComplaint, listSignatures, relatedComplaints } from '@/lib/store';

export default async function ManageComplaint({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganiserPage();
  const { id } = await params;
  const complaint = await getComplaint(id);
  if (!complaint) notFound();
  const { locale, t: { admin: t, sign, copy } } = await getMessages();
  const day = (date: Date) => formatDate(date, locale, env().TIME_ZONE);
  const signatures = (await listSignatures(complaint._id)).map((s) => ({
    id: s._id.toHexString(),
    name: s.name,
    unit: s.unit,
    date: day(s.signedAt),
  }));
  const duplicates = findDuplicates(signatures);
  const unprintable = [
    complaint.subject, complaint.recipient, complaint.place, complaint.organiser, complaint.letter, ...complaint.photos.map((p) => p.caption),
    ...signatures.flatMap((s) => [s.name, s.unit]),
  ].filter((text) => !isPrintable(text)).map((text) => text.slice(0, 60));
  const url = `${env().APP_URL}/c/${complaint.slug}`;
  const qr = await QRCode.toDataURL(url, { margin: 0, width: 400, color: { dark: '#17243c' } });
  const draft = complaint.status === 'draft';
  const accepting = acceptsSignatures(complaint);
  const max = env().MAX_SIGNATURES;
  const limit = !accepting ? null : signatures.length >= max ? t.full(max) : (complaint.goal ?? 0) > max ? t.goalTooHigh(max) : null;
  const zone = env().TIME_ZONE;
  const { origin, newer } = await relatedComplaints(complaint);
  const photos = (
    <PhotoManager
      id={id}
      photos={complaint.photos.map((p) => ({ id: p.id.toHexString(), src: `/api/photos/${complaint.slug}/${p.id.toHexString()}`, caption: p.caption }))}
    />
  );
  const warning = unprintable.length > 0 && <p className="notice">{t.unprintable} {unprintable.join(' · ')}</p>;

  return (
    <>
      <Link className="back" href="/admin"><Icon name="back" />{t.back}</Link>
      <div className="row top">
        <div>
          <StatusText complaint={complaint} />
          <h1>{complaint.subject}</h1>
          <p className="sub">{sign.to} {complaint.recipient.trim().split('\n')[0]} · {complaint.place}</p>
          {complaint.locked && <p className="sub">{t.locked}</p>}
          {origin && <p className="sub">{copy.from[complaint.basedOn!.kind]}: <Link href={`/admin/complaints/${origin._id.toHexString()}`}>{origin.subject}</Link></p>}
          {newer.map((c) => (
            <p className="sub" key={c._id.toHexString()}>{copy.to[c.basedOn!.kind]}: <Link href={`/admin/complaints/${c._id.toHexString()}`}>{c.subject}</Link></p>
          ))}
        </div>
        <div className="buttons">
          {!complaint.locked && <Link className="button secondary" href={`/admin/complaints/${id}/edit`}><Icon name="pen" />{t.edit}</Link>}
          {complaint.locked && <CopyComplaint id={id} kind="revision" />}
          {!draft && !complaint.sentOn && <StatusButton id={id} status={complaint.status} />}
        </div>
      </div>

      {draft ? (
        <div className="grid">
          <Letter complaint={complaint} heading="h2" />
          <div className="stack">
            <section className="panel">
              <h2>{t.publishTitle}</h2>
              <p className="sub">{t.draftText}</p>
              {warning}
              <StatusButton id={id} status="draft" />
              <hr />
              <div className="row">
                <a className="action" href={`/c/${complaint.slug}`} target="_blank">{t.preview}</a>
                <a className="action" href={`/c/${complaint.slug}/privacy`} target="_blank">{sign.privacy}</a>
              </div>
            </section>
            {photos}
            <section className="panel">
              <h2>{t.pdfTitle}</h2>
              <PdfForm id={id} secondary photoCount={complaint.photos.length} />
            </section>
          </div>
        </div>
      ) : (
        <div className="grid admin">
          <section className="list signatures">
            <h2>{t.list} <span className="count">{String(signatures.length).padStart(2, '0')}</span></h2>
            {complaint.goal && <Goal count={signatures.length} goal={complaint.goal} deadline={complaint.deadline} open={accepting} />}
            {limit && <p className="notice">{limit}</p>}
            {signatures.length === 0 ? <p className="empty">{t.none}</p> : (
              <>
                <div className="entry head" aria-hidden="true">
                  <span>{t.name}</span><span>{t.address}</span><span>{t.signature}</span><span>{t.signedOn}</span>
                </div>
                <ul>
                  {signatures.map((s) => (
                    <li key={s.id} className="entry">
                      <span><b>{s.name}</b>{duplicates.has(s.id) && <small className="flag">{t.duplicate}</small>}</span>
                      <small>{s.unit}</small>
                      <img src={`/api/complaints/${id}/signatures/${s.id}`} alt="" loading="lazy" />
                      <time>{s.date}</time>
                      <DeleteSignature url={`/api/complaints/${id}/signatures/${s.id}`} name={s.name} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <div className="stack">
            {!accepting && (
              <ProgressPanel
                id={id}
                sentOn={complaint.sentOn && formatDay(complaint.sentOn, locale)}
                outcome={complaint.outcome}
                firstDay={dayIn(zone, complaint.createdAt)}
                today={dayIn(zone)}
              />
            )}
            <section className="panel share">
              <h2>{t.share}</h2>
              <p className="sub">{accepting ? t.shareText : t.shareClosed}</p>
              <CopyLink url={url} label={t.share} />
              {!accepting && <a className="action" href={url} target="_blank">{t.view}</a>}
              {accepting && <div className="scan">
                <img src={qr} alt="QR code" />
                <div>
                  <b>{t.scan}</b>
                  <small>{t.scanText}</small>
                  <a className="action" href={url} target="_blank">{t.view}</a>
                </div>
              </div>}
              {accepting && <><hr /><NoticeForm notice={{
                lang: complaint.lang,
                subject: complaint.subject,
                recipient: complaint.recipient,
                deadline: complaint.deadline && formatDay(complaint.deadline, complaint.lang),
                url,
                signed: signatures.length,
                today: formatDate(new Date(), complaint.lang, zone),
              }} /></>}
            </section>
            <section className="panel">
              <h2>{t.pdfTitle}</h2>
              <p className="sub">{t.pdfText(signatures.length)}</p>
              {warning}
              <PdfForm id={id} secondary={false} photoCount={complaint.photos.length} />
            </section>
            {!complaint.locked && accepting && photos}
          </div>
        </div>
      )}
      <hr />
      <div className="row"><small>{t.expires(day(complaint.expiresAt))}</small><DeleteComplaint id={id} subject={complaint.subject} signatureCount={signatures.length} /></div>
    </>
  );
}
