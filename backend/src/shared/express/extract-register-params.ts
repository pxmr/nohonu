import type { Request as ExpressReq } from 'express';
import type { RegisterParams } from '../register-params.ts';
import { VALID_USERNAME } from '../paths.ts';
import { parseJson } from './http.ts';

export async function extractRegisterParams(req: ExpressReq): Promise<RegisterParams | undefined> {
  const body = await parseJson<{ password?: unknown; username?: unknown }>(req);
  if (!body || typeof body.password !== 'string' || typeof body.username !== 'string') return undefined;
  if (body.password.length < 8 || body.password.length > 128) return undefined;
  const username = body.username.toLowerCase();
  if (!VALID_USERNAME.test(username)) return undefined;
  return { password: body.password, username, userAgent: req.get('User-Agent') || undefined };
}
