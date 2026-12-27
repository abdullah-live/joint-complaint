import { DAY, dayIn } from '@/lib/dates';
import { env } from '@/lib/env';
import { getMessages } from '@/lib/locale';

export async function Goal({ count, goal, deadline, open }: { count: number; goal: number; deadline: string | null; open: boolean }) {
  const { t: { goal: t } } = await getMessages();
  const days = deadline && Math.round((Date.parse(deadline) - Date.parse(dayIn(env().TIME_ZONE))) / DAY);
  const parts = [count >= goal ? t.reached : t.missing(goal - count), ...(typeof days === 'number' && days >= 0 ? [t.days(days)] : [])];
  return (
    <div className="goal">
      <b>{t.of(count, goal)}</b>
      <progress value={Math.min(count, goal)} max={goal} aria-label={t.of(count, goal)} />
      {open && <small>{parts.join(' · ')}</small>}
    </div>
  );
}
