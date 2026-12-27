import { ApiError, ok, readBody, route } from '@/lib/http';
import { cleanSignaturePng } from '@/lib/png';
import { clientNetworks } from '@/lib/client-ip';
import { allow, forClient, LIMITS, reserve } from '@/lib/rate-limit';
import { signSchema } from '@/lib/schemas';
import { addSignature, signRefusal } from '@/lib/store';
import { isPrintable } from '@/lib/text';
import { allowSignRequest } from '@/lib/view-limit';

type Context = { params: Promise<{ slug: string }> };
const STATUS = { missing: 404, closed: 409, full: 409, changed: 409 } as const;

/** Checks the request without counting it: only signatures that can be stored use up the limits. */
async function readSignature(request: Request, slug: string) {
  const input = await readBody(request, signSchema);
  if (!isPrintable(input.name + input.unit)) throw new ApiError(400, 'letters');
  const png = cleanSignaturePng(input.signature);
  if (!png) throw new ApiError(400, 'signature');
  const refusal = await signRefusal(slug, input.version);
  if (refusal) throw new ApiError(STATUS[refusal], refusal);
  return { input, png };
}

export const POST = route<Context>({ organiser: false }, async (request, { params }) => {
  const { slug } = await params;
  const client = clientNetworks(request.headers);
  // Floods stop here, in memory.
  if (!allowSignRequest(client)) throw new ApiError(429, 'tooMany');

  const { input, png } = await readSignature(request, slug).catch(async (error: unknown) => {
    const refused = error instanceof ApiError && !(await allow(forClient(LIMITS.signInvalid, client)));
    throw refused ? new ApiError(429, 'tooMany') : error;
  });

  const undo = await reserve([...forClient(LIMITS.sign, client), [LIMITS.signComplaint, slug]]);
  if (!undo) throw new ApiError(429, 'tooMany');
  let stored = false;
  try {
    const result = await addSignature(slug, input, png);
    if (!result.ok) throw new ApiError(STATUS[result.reason], result.reason);
    stored = true;
    return ok({ token: result.token }, 201);
  } finally {
    if (!stored) await undo();
  }
});
