import { readSiteMetadata } from '../../core/sites/read-site-metadata.ts';
import { invalidateExtractedSite } from '../../core/sites/invalidate-extracted-site.ts';
import { repoHistory as repoHistoryTable } from '../../db/repo-history.ts';
import { versionsDir, versionPath, isValidSiteId } from '../../shared/paths.ts';
import { fetchGithubArchiveZip } from '../../shared/github-archive.ts';
import { validateRef } from '../../shared/validate-ref.ts';
import { syncVersions } from '../../core/sites/sync-versions.ts';
import { upsertSite } from '../../core/sites/upsert-site.ts';
import { requireSession } from '../../core/auth/require-session.ts';

import * as fs from 'node:fs/promises';




import type { Result } from '../../shared/errors.ts';


export async function uploadVersionFromGithub(
  sessionId: string,
  siteId: string,
  repo: string,
  ref: string,
): Promise<Result<{ index: number; repo: string; branch: string }>> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) return auth;
  const user = auth.value;
  if (!isValidSiteId(siteId)) return { ok: false, code: 'invalid', message: 'Invalid siteId' };
  if (!validateRef(ref)) return { ok: false, code: 'invalid', message: 'Invalid branch or ref' };

  // Check if siteId exists
  const existingData = await readSiteMetadata(user, siteId);
  if (!existingData) {
    return { ok: false, code: 'not_found', message: 'Site not found' };
  }

  const archive = await fetchGithubArchiveZip(repo, ref);
  if (!archive.ok) return archive;
  const zipData = archive.value;

  const data = existingData;
  const filtered = data.repoHistory.filter((h) => {
    return !(h.repo === repo && h.branch === ref);
  });
  filtered.unshift({ repo, branch: ref, lastUsed: Date.now() });
  data.repoHistory = filtered.slice(0, 10);
  const index = data.nextIndex;
  data.nextIndex = index + 1;
  data.versions[String(index)] = { source: { type: 'github', repo, branch: ref }, createdAt: Date.now() };
  data.currentIndex = index;
  data.lastDeployedAt = Date.now();

  await fs.mkdir(versionsDir(user, siteId), { recursive: true });
  await fs.writeFile(versionPath(user, siteId, index), zipData);
  await invalidateExtractedSite(user, siteId);
  const siteRowId = await upsertSite(user, siteId, data);
  if (!siteRowId) {
    return { ok: false, code: 'internal', message: 'Failed to save site' };
  }
  await syncVersions(siteRowId, data.versions);
  await repoHistoryTable.deleteMany({ where: { siteId: siteRowId } });
  if (data.repoHistory.length > 0) {
    await repoHistoryTable.createMany({
      data: data.repoHistory.map((r) => ({ repo: r.repo, branch: r.branch, lastUsed: r.lastUsed, siteId: siteRowId })),
    });
  }

  return { ok: true, value: { index, repo, branch: ref } };
}


