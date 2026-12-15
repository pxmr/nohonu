import { session as sessionTable } from '../../db/session.ts';
import { user as userTable } from '../../db/user.ts';
import { toAuthUser } from '../../shared/auth-user.ts';
import { hashPassword, isLegacyHash, verifyPassword } from '../../shared/password.ts';

import type { LoginResult } from '../../shared/login-result.ts';

export async function login(username: string, password: string, userAgent?: string): Promise<LoginResult> {
  const user = await userTable.findUnique({ where: { username } });
  if (!user) {
    return { success: false, error: 'Invalid username or password' };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return { success: false, error: 'Invalid username or password' };
  }

  if (isLegacyHash(user.passwordHash)) {
    try {
      const passwordHash = await hashPassword(password);
      await userTable.update({ where: { username }, data: { passwordHash } });
    } catch {
      // Login should still succeed if the opportunistic rehash fails.
    }
  }

  const session = await sessionTable.create({
    data: {
      id: crypto.randomUUID(),
      username,
      userAgent: userAgent ?? null,
      deviceInfo: null,
      createdAt: Date.now(),
      lastActive: Date.now(),
    },
  });

  return { success: true, user: toAuthUser(user), session: session.id };
}
