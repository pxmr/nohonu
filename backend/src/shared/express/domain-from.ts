import type { Request as ExpressReq } from 'express';
import { VALID_SITE_ID } from '../paths.ts';

export function siteIdFrom(req: ExpressReq): string {
  const siteId = (req.params as Record<string, string>)['siteId'] || '';
  // Route params are URL-decoded by Express, so reject any siteId that is not
  // a plain slug before it can reach filesystem path helpers.
  return VALID_SITE_ID.test(siteId) ? siteId : '';
}

export function usernameFrom(req: ExpressReq): string {
  return (req.params as Record<string, string>)['username'] || '';
}
