import type { Request as ExpressReq, Response as ExpressRes } from 'express';
import { siteIdFrom, usernameFrom } from '../../../shared/express/domain-from.ts';
import { json } from '../../../shared/express/http.ts';
import { sendUsecaseError } from '../../../shared/express/errors.ts';
import { requireSession } from '../../../core/auth/require-session.ts';
import { getSiteVisitors as getSiteVisitorsUsecase } from '../../../usecases/sites/get-site-visitors.ts';

function anonymizeIp(ip: string): string {
  if (ip.includes(':')) {
    const parts = ip.split(':');
    return `${parts.slice(0, 3).join(':')}:****`;
  }
  const parts = ip.split('.');
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
  return 'unknown';
}

export async function getSiteVisitors(req: ExpressReq, res: ExpressRes): Promise<void> {
  const sessionId = req.get('X-Session-Id') || '';
  const auth = await requireSession(sessionId);
  if (!auth.ok) {
    sendUsecaseError(res, auth);
    return;
  }
  const username = usernameFrom(req);
  if (auth.value !== username) {
    json(res, { error: 'Forbidden' }, 403);
    return;
  }

  const siteId = siteIdFrom(req);
  const visitors = getSiteVisitorsUsecase(username, siteId).map((v) => ({
    ...v,
    ip: anonymizeIp(v.ip),
  }));
  json(res, { siteId, visitors });
}
