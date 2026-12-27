import 'server-only';
import { isOrganiser } from './session';
import { getComplaintBySlug } from './store';

/** For public pages: a draft exists only for the signed-in organiser, who sees it as a preview. */
export async function getPublicComplaint(slug: string) {
  const complaint = await getComplaintBySlug(slug);
  return complaint?.status === 'draft' && !(await isOrganiser()) ? null : complaint;
}
