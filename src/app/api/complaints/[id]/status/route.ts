import { ApiError, ok, readBody, route } from '@/lib/http';
import { statusSchema } from '@/lib/schemas';
import { setStatus } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>({ organiser: true }, async (request, { params }) => {
  const { status } = await readBody(request, statusSchema);
  const result = await setStatus((await params).id, status);
  if (result !== 'ok') throw new ApiError(result === 'missing' ? 404 : 409, result);
  return ok();
});
