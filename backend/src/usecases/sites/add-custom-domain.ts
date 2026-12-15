import { readSiteMetadata } from '../../core/sites/read-site-metadata.ts';
import { customDomain as customDomainTable } from '../../db/custom-domain.ts';
import { session } from '../../db/session.ts';
import { site } from '../../db/site.ts';
import { upsertSite } from '../../core/sites/upsert-site.ts';
import { requireSession } from '../../core/auth/require-session.ts';
import { isValidSiteId } from '../../shared/paths.ts';

import type { Result } from '../../shared/errors.ts';



export async function addCustomDomain(sessionId: string, siteId: string, customDomain: string): Promise<Result<void>> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) return auth;
  const user = auth.value;
  if (!isValidSiteId(siteId)) return { ok: false, code: 'invalid', message: 'Invalid siteId' };
  const domain = customDomain.trim().toLowerCase();
  if (!domain) return { ok: false, code: 'invalid', message: 'Invalid custom domain' };
  const data = await readSiteMetadata(user, siteId);
  if (!data) {
    return { ok: false, code: 'not_found', message: 'Site not found' };
  }

  if (!data.customDomains) {
    data.customDomains = [];
  }

  // Check for duplicate (case-insensitive normalized) and global uniqueness.
  if (data.customDomains.some((entry) => entry.domain.trim().toLowerCase() === domain)) {
    return { ok: false, code: 'already_exists', message: 'Custom domain already exists' };
  }
  const taken = await customDomainTable.findFirst({ where: { domain }, select: { siteId: true } });
  if (taken) {
    return { ok: false, code: 'already_exists', message: 'Custom domain is already in use' };
  }

  data.customDomains.push({ domain, verified: false });
  const siteRowId = await upsertSite(user, siteId, data);
  if (!siteRowId) {
    return { ok: false, code: 'internal', message: 'Failed to save site' };
  }
  await customDomainTable.deleteMany({ where: { siteId: siteRowId } });
  await customDomainTable.createMany({
    data: data.customDomains.map((c) => ({ domain: c.domain, verified: c.verified, siteId: siteRowId })),
  });
  return { ok: true, value: undefined };
}
