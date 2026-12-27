import 'server-only';
import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { env } from './env';
import { isOrganiser } from './session';

export type ErrorCode =
  | 'invalid' | 'signature' | 'unauthorised' | 'password' | 'forbidden' | 'missing'
  | 'closed' | 'full' | 'changed' | 'locked' | 'deadline' | 'tooLarge' | 'tooMany' | 'placeholders' | 'confirm' | 'dates' | 'photo' | 'photoLimit' | 'letters' | 'server';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: ErrorCode) {
    super(code);
  }
}

const MAX_BODY = 500_000;

export const ok = (data: object = {}, status = 200) =>
  NextResponse.json({ ok: true, ...data }, { status, headers: { 'Cache-Control': 'no-store' } });

/** Reads at most `limit` bytes and validates them. */
export async function readBody<T extends z.ZodType>(request: Request, schema: T, limit = MAX_BODY): Promise<z.output<T>> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new ApiError(415, 'invalid');
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > limit) throw new ApiError(413, 'tooLarge');
      chunks.push(chunk);
    }
  }
  let json: unknown;
  try {
    json = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'invalid');
  }
  const result = schema.safeParse(json);
  if (!result.success) throw new ApiError(400, 'invalid');
  return result.data;
}

type Handler<C> = (request: Request, context: C) => Promise<Response>;

/** Wraps every API route: same-origin check, optional sign-in check, safe error answers. */
export function route<C>(options: { organiser: boolean }, handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      if (request.method !== 'GET' && request.headers.get('origin') !== env().APP_URL) {
        throw new ApiError(403, 'forbidden');
      }
      if (options.organiser && !(await isOrganiser())) throw new ApiError(401, 'unauthorised');
      return await handler(request, context);
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError(500, 'server');
      // Only the kind of error is logged: messages could contain personal data.
      if (known.status === 500) console.error('Request failed:', error instanceof Error ? error.name : 'unknown');
      return NextResponse.json({ error: known.code }, { status: known.status, headers: { 'Cache-Control': 'no-store' } });
    }
  };
}
