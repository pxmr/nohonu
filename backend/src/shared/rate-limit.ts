import type { Request, RequestHandler, Response } from 'express';

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 50_000;

function prune(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function rateLimit(options: {
  name: string;
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
}): RequestHandler {
  return (req: Request, res: Response, next) => {
    const now = Date.now();
    const key = `${options.name}:${options.key ? options.key(req) : (req.ip || req.socket.remoteAddress || 'unknown')}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      prune(now);
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > options.max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      res.status(429).json({ error: 'Too many requests, try again later' });
      return;
    }
    next();
  };
}
