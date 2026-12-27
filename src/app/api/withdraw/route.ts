import { ApiError, ok, readBody, route } from '@/lib/http';
import { clientNetworks } from '@/lib/client-ip';
import { allow, forClient, LIMITS } from '@/lib/rate-limit';
import { withdrawSchema } from '@/lib/schemas';
import { withdrawSignature } from '@/lib/store';

export const POST = route({ organiser: false }, async (request) => {
  const { token } = await readBody(request, withdrawSchema);
  // A valid code always works, also while others on the same connection are blocked.
  if (await withdrawSignature(token)) return ok();
  const allowed = await allow(forClient(LIMITS.withdraw, clientNetworks(request.headers)));
  throw allowed ? new ApiError(404, 'missing') : new ApiError(429, 'tooMany');
});
