import type { Request as ExpressReq, Response as ExpressRes } from 'express';
import { json } from '../../../shared/express/http.ts';
import { extractLoginParams } from '../../../shared/express/extract-login-params.ts';
import { loginResponse } from '../../../shared/express/login-response.ts';
import { login } from '../../../usecases/auth/login.ts';

const FAILURE_WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 5;
const failures = new Map<string, { count: number; resetAt: number }>();

export async function authLogin(req: ExpressReq, res: ExpressRes): Promise<void> {
  const params = await extractLoginParams(req);
  if (!params) {
    json(res, { error: 'Username and password are required' }, 400);
    return;
  }

  const now = Date.now();
  const record = failures.get(params.username);
  if (record && record.resetAt > now && record.count >= MAX_FAILURES) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((record.resetAt - now) / 1000))));
    json(res, { error: 'Too many failed login attempts, try again later' }, 429);
    return;
  }

  const result = await login(params.username, params.password, params.userAgent);
  if (result.success) {
    failures.delete(params.username);
  } else {
    const current = record && record.resetAt > now ? record : { count: 0, resetAt: now + FAILURE_WINDOW_MS };
    current.count += 1;
    failures.set(params.username, current);
  }
  loginResponse(res, result);
}
