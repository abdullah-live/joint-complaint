import { ComplaintForm } from '@/components/ComplaintForm';
import { deadlineRange } from '@/lib/deadline-range';
import { requireOrganiserPage } from '@/lib/session';

export default async function NewComplaint() {
  await requireOrganiserPage();
  return <ComplaintForm {...deadlineRange()} />;
}
