import { SITES_DIR } from '../../config.ts';
import { requireSession } from '../../core/auth/require-session.ts';
import { user } from '../../db/user.ts';
import { getProfilePicturePath } from '../../shared/paths.ts';

import * as fs from 'node:fs/promises';

import type { ProfileResult } from '../../shared/profile-result.ts';

export async function deleteProfilePicture(sessionId: string): Promise<ProfileResult> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) {
    return { success: false, error: auth.message };
  }
  const username = auth.value;

  try {
    const profilePicturePath = getProfilePicturePath(SITES_DIR, username);
    await fs.rm(profilePicturePath, { force: true });
    await user.update({ where: { username }, data: { profilePicture: null } });
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: `Failed to delete profile picture: ${message}` };
  }
}
