import 'server-only';
import type { Network } from './client-ip';

const SPAN = 60_000;
const MAX_CLIENTS = 50_000;

/**
 * Limits how many requests one connection may send per minute. Kept in memory, so a flood never
 * reaches the database. Each server counts for itself; a hosting firewall can do more.
 */
function perMinute(max: number) {
  let window = 0;
  let seen = new Map<string, number>();
  return (client: Network[], now = Date.now()): boolean => {
    const current = Math.floor(now / SPAN);
    if (current !== window || seen.size >= MAX_CLIENTS) [window, seen] = [current, new Map()];
    // Stops at the first full network, so one blocked client does not use up the wider ranges.
    return client.every(({ id, times }) => {
      // Without an address, all visitors would share one limit.
      if (id === 'unknown') return true;
      const count = (seen.get(id) ?? 0) + 1;
      seen.set(id, count);
      return count <= max * times;
    });
  };
}

/** Pages and photos */
export const allowView = perMinute(300);
/** Attempts to sign, valid or not */
export const allowSignRequest = perMinute(60);
