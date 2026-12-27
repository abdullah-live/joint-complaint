import { ApiError, ok, readBody, route } from '@/lib/http';
import { complaintSchema, deleteSchema } from '@/lib/schemas';
import { deadlineAllowed, deleteComplaint, updateComplaint } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

export const PUT = route<Context>({ organiser: true }, async (request, { params }) => {
  const input = await readBody(request, complaintSchema);
  if (!deadlineAllowed(input.deadline)) throw new ApiError(400, 'deadline');
  const result = await updateComplaint((await params).id, input);
  if (result !== 'ok') throw new ApiError(result === 'missing' ? 404 : 409, result);
  return ok();
});

export const DELETE = route<Context>({ organiser: true }, async (request, { params }) => {
  const { subject } = await readBody(request, deleteSchema);
  const result = await deleteComplaint((await params).id, subject);
  if (result !== 'ok') throw new ApiError(result === 'missing' ? 404 : 400, result);
  return ok();
});
