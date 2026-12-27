import type { ComplaintDoc } from '@/lib/db';
import { getMessages } from '@/lib/locale';
import { stageOf } from '@/lib/store';

export async function StatusText({ complaint }: { complaint: ComplaintDoc }) {
  const { t } = await getMessages();
  const stage = stageOf(complaint);
  return <span className={`status ${stage}`}>{t.stages[stage]}</span>;
}
