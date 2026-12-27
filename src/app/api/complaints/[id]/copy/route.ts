import { ApiError, ok, readBody, route } from '@/lib/http';
import { copySchema } from '@/lib/schemas';
import { copyComplaint } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>({ organiser: true }, async (request, { params }) => {
  const { kind } = await readBody(request, copySchema);
  const result = await copyComplaint((await params).id, kind);
  if (typeof result === 'string') throw new ApiError(result === 'missing' ? 404 : 409, result);
  return ok(result, 201);
});
