import { ApiError, ok, readBody, route } from '@/lib/http';
import { complaintSchema } from '@/lib/schemas';
import { createComplaint, deadlineAllowed } from '@/lib/store';

export const POST = route({ organiser: true }, async (request) => {
  const input = await readBody(request, complaintSchema);
  if (!deadlineAllowed(input.deadline)) throw new ApiError(400, 'deadline');
  return ok({ id: await createComplaint(input) }, 201);
});
