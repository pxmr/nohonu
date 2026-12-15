import { session } from '../../db/session.ts';
import { versionPath, isValidSiteId } from '../../shared/paths.ts';
import { fileExists } from '../../shared/node/file-exists.ts';
import { requireSession } from '../../core/auth/require-session.ts';

import * as fs from 'node:fs/promises';




import type { Result } from '../../shared/errors.ts';


export async function downloadVersion(
  sessionId: string,
  siteId: string,
  index: number,
): Promise<Result<{ data: Uint8Array; filename: string } | null>> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) return auth;
  const user = auth.value;
  if (!isValidSiteId(siteId)) return { ok: false, code: 'invalid', message: 'Invalid siteId' };
  if (!Number.isInteger(index) || index < 0) return { ok: false, code: 'invalid', message: 'Invalid version index' };
  if (!(await fileExists(versionPath(user, siteId, index)))) return { ok: true, value: null };
  const data = await fs.readFile(versionPath(user, siteId, index));
  return { ok: true, value: { data, filename: `${siteId}-${index}.zip` } };
}


