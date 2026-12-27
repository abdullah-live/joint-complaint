import 'server-only';
import { DAY, dayIn } from './dates';
import { env } from './env';
import { MAX_OPEN_DAYS } from './store';

/** First and last day that the date picker offers. */
export function deadlineRange() {
  const zone = env().TIME_ZONE;
  return { minDate: dayIn(zone), maxDate: dayIn(zone, new Date(Date.now() + MAX_OPEN_DAYS * DAY)) };
}
