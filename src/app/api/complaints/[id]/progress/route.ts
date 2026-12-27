import { ApiError, ok, readBody, route } from '@/lib/http';
import { progressSchema } from '@/lib/schemas';
import { recordProgress } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };
const STATUS = { missing: 404, changed: 409, dates: 400 } as const;

export const POST = route<Context>({ organiser: true }, async (request, { params }) => {
  const input = await readBody(request, progressSchema);
  const result = await recordProgress((await params).id, input);
  if (result !== 'ok') throw new ApiError(STATUS[result], result);
  return ok();
});
