import { requireSession } from '../../core/auth/require-session.ts';
import { session as sessionTable } from '../../db/session.ts';
import { toSessionInfo } from '../../shared/to-session-info.ts';

import type { SessionInfo } from '../../shared/session-info.ts';

import type { Result } from '../../shared/errors.ts';

export async function listSessions(sessionId: string): Promise<Result<SessionInfo[]>> {
  const auth = await requireSession(sessionId);
  if (!auth.ok) return auth;
  const user = auth.value;

  const userSessions = await sessionTable.findMany({
    where: { username: user },
    orderBy: { createdAt: 'desc' },
  });
  return { ok: true, value: userSessions.map(toSessionInfo) };
}
