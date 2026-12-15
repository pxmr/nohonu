import type { Request as ExpressReq } from 'express';
import type { LoginParams } from '../login-params.ts';
import { parseJson } from './http.ts';

export async function extractLoginParams(req: ExpressReq): Promise<LoginParams | undefined> {
  const body = await parseJson<{ username?: unknown; password?: unknown }>(req);
  if (!body || typeof body.username !== 'string' || typeof body.password !== 'string') return undefined;
  if (!body.username || !body.password || body.username.length > 64 || body.password.length > 256) return undefined;
  return { username: body.username.toLowerCase(), password: body.password, userAgent: req.get('User-Agent') || undefined };
}
