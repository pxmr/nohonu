import type { Request as ExpressReq } from 'express';
import type { GithubParams } from '../github-params.ts';
import { validateRepo } from '../validate-repo.ts';
import { validateRef } from '../validate-ref.ts';
import { siteIdFrom } from './domain-from.ts';
import { parseJson } from './http.ts';

export async function extractGithubParams(req: ExpressReq): Promise<GithubParams | undefined> {
  const sessionId = req.get('X-Session-Id') || '';
  if (!sessionId) return;

  const body = await parseJson<{ repo?: unknown; branch?: unknown }>(req);
  if (!body || !validateRepo(body.repo)) return;
  if (body.branch !== undefined && typeof body.branch !== 'string') return;
  const branch = typeof body.branch === 'string' && body.branch.length > 0 ? body.branch : 'main';
  if (!validateRef(branch)) return;

  return {
    sessionId,
    siteId: siteIdFrom(req),
    repo: body.repo,
    ref: branch,
  };
}
