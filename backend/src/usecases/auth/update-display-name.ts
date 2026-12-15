import { requireSession } from '../../core/auth/require-session.ts';
import { user } from '../../db/user.ts';

import type { ProfileResult } from '../../shared/profile-result.ts';

export async function updateDisplayName(sessionId: string, displayName: string): Promise<ProfileResult> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) {
    return { success: false, error: auth.message };
  }

  try {
    await user.update({ where: { username: auth.value }, data: { displayName } });
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update display name',
    };
  }
}
