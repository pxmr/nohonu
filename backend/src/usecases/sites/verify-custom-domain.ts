import { readSiteMetadata } from '../../core/sites/read-site-metadata.ts';
import { customDomain as customDomainTable } from '../../db/custom-domain.ts';
import { session } from '../../db/session.ts';
import { generateVerificationToken } from '../../shared/generate-verification-token.ts';
import { resolveTxtRecords } from '../../shared/node/resolve-txt-records.ts';
import { site } from '../../db/site.ts';
import { upsertSite } from '../../core/sites/upsert-site.ts';
import { requireSession } from '../../core/auth/require-session.ts';

import type { Result } from '../../shared/errors.ts';




export async function verifyCustomDomain(
  sessionId: string,
  siteId: string,
  customDomain: string,
): Promise<Result<{ verified: boolean }>> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) return auth;
  const user = auth.value;
  const domain = customDomain.trim().toLowerCase();
  const data = await readSiteMetadata(user, siteId);
  if (!data) {
    return { ok: false, code: 'not_found', message: 'Site not found' };
  }

  if (!data.customDomains) {
    return { ok: false, code: 'not_found', message: 'Custom domain not found' };
  }

  const entry = data.customDomains.find((e) => e.domain.trim().toLowerCase() === domain);
  if (!entry) {
    return { ok: false, code: 'not_found', message: 'Custom domain not found' };
  }

  const expectedToken = await generateVerificationToken(user, siteId);
  const records = await resolveTxtRecords(`_nohonu.${domain}`);
  const isVerified = records.includes(expectedToken);
  entry.domain = domain;
  entry.verified = isVerified;

  const siteRowId = await upsertSite(user, siteId, data);
  if (!siteRowId) {
    return { ok: false, code: 'internal', message: 'Failed to save site' };
  }
  await customDomainTable.deleteMany({ where: { siteId: siteRowId } });
  await customDomainTable.createMany({
    data: data.customDomains.map((c) => ({ domain: c.domain, verified: c.verified, siteId: siteRowId })),
  });

  return { ok: true, value: { verified: isVerified } };
}
