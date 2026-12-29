import type { Request as ExpressReq, Response as ExpressRes } from 'express';
import { json } from '../../../shared/express/http.ts';
import { sendUsecaseError } from '../../../shared/express/errors.ts';
import { extractGithubParams } from '../../../shared/express/extract-github-params.ts';
import { uploadVersionFromGithub } from '../../../usecases/sites/upload-version-from-github.ts';

export async function fetchGithub(req: ExpressReq, res: ExpressRes): Promise<void> {
  const params = await extractGithubParams(req);
  if (!params) {
    json(res, { error: 'Invalid repo or branch. Use owner/repo and a valid branch' }, 400);
    return;
  }

  const result = await uploadVersionFromGithub(params.sessionId, params.siteId, params.repo, params.ref);
  if (!result.ok) {
    sendUsecaseError(res, result);
    return;
  }
  const value = result.value;
  json(res, { siteId: params.siteId, index: value.index, repo: value.repo, branch: value.branch });
}
