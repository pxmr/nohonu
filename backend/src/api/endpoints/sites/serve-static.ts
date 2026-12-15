import type { Request as ExpressReq, Response as ExpressRes } from 'express';
import { serveRequest } from '../../../usecases/sites/serve-request.ts';

export async function serveStatic(req: ExpressReq, res: ExpressRes): Promise<void> {
  const host = req.get('Host') ?? '';
  const result = await serveRequest(host, req.path, req.ip || 'unknown', req.get('Sec-Fetch-Mode') || undefined);
  if (!result) {
    res.status(404).end();
    return;
  }

  res.set('Content-Type', result.contentType);
  res.set('X-Content-Type-Options', 'nosniff');
  if (result.contentType === 'image/svg+xml') {
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }
  res.send(Buffer.from(result.data));
}
