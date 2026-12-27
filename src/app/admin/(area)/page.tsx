import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { StatusText } from '@/components/StatusText';
import { getMessages } from '@/lib/locale';
import { requireOrganiserPage } from '@/lib/session';
import { listComplaints } from '@/lib/store';

export default async function Dashboard() {
  await requireOrganiserPage();
  const { t: { admin: t, goal } } = await getMessages();
  const complaints = await listComplaints();
  return (
    <>
      <div className="row top">
        <h1>{t.title}</h1>
        <Link className="button" href="/admin/new"><Icon name="plus" />{t.create}</Link>
      </div>
      {complaints.length === 0 ? <p className="panel">{t.empty}</p> : (
        <div className="list all">
          <div className="entry head" aria-hidden="true"><span>{t.complaint}</span><span className="state"><span>{t.status}</span><span>{t.list}</span></span></div>
          <ul>
            {complaints.map((c) => (
              <li key={c.slug}>
                <Link className="entry" href={`/admin/complaints/${c._id.toHexString()}`}>
                  <span><b>{c.subject}</b><small>{c.place}</small></span>
                  <span className="state"><StatusText complaint={c} /><small>{c.goal ? goal.of(c.signatureCount, c.goal) : t.signatures(c.signatureCount)}</small></span>
                  <Icon name="chevron" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
