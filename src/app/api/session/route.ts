import { verifyPassword } from '@/lib/crypto';
import { env } from '@/lib/env';
import { ApiError, ok, readBody, route } from '@/lib/http';
import { clientNetworks } from '@/lib/client-ip';
import { forClient, LIMITS, reserve } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/schemas';
import { endSession, knownDevice, rememberDevice, startSession } from '@/lib/session';

export const POST = route({ organiser: false }, async (request) => {
  const { password } = await readBody(request, loginSchema);
  const device = await knownDevice();
  // Counted before the check, so that many guesses at the same moment cannot slip through.
  const undo = await reserve([
    ...forClient(LIMITS.login, clientNetworks(request.headers)),
    device ? [LIMITS.loginDevice, device] : [LIMITS.loginTotal, 'all'],
  ]);
  if (!undo) throw new ApiError(429, 'tooMany');
  if (!(await verifyPassword(password, env().ADMIN_PASSWORD_HASH))) throw new ApiError(401, 'password');
  await undo();
  await startSession();
  await rememberDevice(device ?? undefined);
  return ok();
});

export const DELETE = route({ organiser: false }, async () => {
  await endSession();
  return ok();
});
