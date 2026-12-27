import 'server-only';
import { isIP } from 'node:net';
import { env } from './env';

/**
 * One internet connection gets a huge range of IPv6 addresses and can change between them at will.
 * The first half of the address (/64) stays the same, so only that part counts. IPv4 stays as it is.
 */
export function network(address: string): string {
  const ip = address.split('%')[0]!;
  if (isIP(ip) !== 6) return address;
  // The URL parser brings every spelling of an address into the same short form.
  const [start = '', end] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split('::');
  const [head, tail] = [start, end ?? ''].map((part) => (part ? part.split(':') : []));
  const groups = [...head!, ...Array<string>(8 - head!.length - tail!.length).fill('0'), ...tail!];
  if (groups.slice(0, 5).every((g) => g === '0') && groups[5] === 'ffff') {
    // An IPv4 address written as IPv6
    return groups.slice(6).flatMap((g) => [parseInt(g, 16) >> 8, parseInt(g, 16) & 255]).join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

/** A network that is counted as one, and how many times the normal limit it may use. */
export type Network = { id: string; times: number };

/**
 * Many internet connections get several /64 networks, so the wider ranges count as well. Their limits
 * are generous, because some providers put many customers into one /56 or /48.
 */
export function networks(address: string): Network[] {
  const id = network(address);
  if (!id.endsWith('/64')) return [{ id, times: 1 }];
  const [a, b, c, d] = id.split(':');
  const half = (parseInt(d!, 16) & 0xff00).toString(16);
  return [{ id, times: 1 }, { id: `${a}:${b}:${c}:${half}::/56`, times: 5 }, { id: `${a}:${b}:${c}::/48`, times: 20 }];
}

/**
 * The last address in a header. That is the one the nearest proxy added; the client can invent the
 * others. A port is removed, and anything that is not an IP address counts as unknown.
 */
export function lastAddress(value: string | null): string {
  const last = value?.split(',').at(-1)?.trim() ?? '';
  const address = /^\[(.+)\](?::\d+)?$/.exec(last)?.[1] ?? /^([\d.]+):\d+$/.exec(last)?.[1] ?? last;
  return isIP(address) ? address : 'unknown';
}

/** The client's networks, taken only from a header that the client cannot simply invent. */
export function clientNetworks(headers: Headers): Network[] {
  const name = env().TRUSTED_IP_HEADER ?? (process.env.VERCEL ? 'x-vercel-forwarded-for' : 'x-forwarded-for');
  return networks(lastAddress(headers.get(name)));
}
