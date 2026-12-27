import { notFound, redirect } from 'next/navigation';
import { ComplaintForm } from '@/components/ComplaintForm';
import { deadlineRange } from '@/lib/deadline-range';
import { requireOrganiserPage } from '@/lib/session';
import { getComplaint } from '@/lib/store';

export default async function EditComplaint({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganiserPage();
  const { id } = await params;
  const complaint = await getComplaint(id);
  if (!complaint) notFound();
  if (complaint.locked) redirect(`/admin/complaints/${id}`);
  const { lang, subject, recipient, place, letter, organiser, contact, deadline, goal, translations } = complaint;
  return <ComplaintForm id={id} initial={{ lang, subject, recipient, place, letter, organiser, contact, deadline, goal, translations }} {...deadlineRange()} />;
}
