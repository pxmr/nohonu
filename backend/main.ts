import { router } from './src/api/router.ts';
import { SITES_DIR } from './src/config.ts';
import { scheduleUptimeChecks } from './src/scheduler.ts';
import { loadAnalytics } from './src/usecases/sites/load-analytics.ts';
import { saveAnalytics } from './src/usecases/sites/save-analytics.ts';
import { site } from './src/db/site.ts';
import { user as userTable } from './src/db/user.ts';

import * as fs from 'node:fs/promises';
import express from 'express';
import cors from 'cors';

await fs.mkdir(SITES_DIR, { recursive: true });

const users = (await userTable.findMany({ select: { username: true } })).map((u) => u.username);
for (const user of users) {
  const domains = (await site.findMany({ where: { userUsername: user }, select: { siteId: true } })).map(
    (s) => s.siteId,
  );
  for (const siteId of domains) {
    await loadAnalytics(user, siteId);
  }
}

scheduleUptimeChecks();

const app = express();
app.disable('x-powered-by');
// Live deployment sits behind exactly one proxy (Caddy); trust its
// X-Forwarded-For so rate limits key by the real client IP.
app.set('trust proxy', 1);
app.use(cors());

const rawSmall = express.raw({ type: '*/*', limit: '256kb' });
const rawImage = express.raw({ type: '*/*', limit: '6mb' });
const rawZip = express.raw({ type: '*/*', limit: '50mb' });
app.use((req, res, next) => {
  const path = req.path;
  if (req.method === 'POST' && /^\/users\/[^/]+\/sites\/[^/]+(?:\/versions)?\/?$/.test(path)) {
    rawZip(req, res, next);
    return;
  }
  if (
    req.method === 'POST' &&
    (path === '/auth/profile-picture' || /^\/users\/[^/]+\/sites\/[^/]+\/cover\/?$/.test(path))
  ) {
    rawImage(req, res, next);
    return;
  }
  rawSmall(req, res, next);
});

app.use(router);

app.use((err: Error & { status?: number; type?: string }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err.type === 'entity.too.large' || err.status === 413) {
    res.status(413).json({ error: 'Payload too large' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = parseInt(process.env['PORT'] ?? '8080');
const server = app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

process.on('SIGTERM', async () => {
  server.close();
  const siteUsers = (await userTable.findMany({ select: { username: true } })).map((u) => u.username);
  for (const user of siteUsers) {
    const domains = (await site.findMany({ where: { userUsername: user }, select: { siteId: true } })).map(
      (s) => s.siteId,
    );
    for (const siteId of domains) {
      await saveAnalytics(user, siteId);
    }
  }
  process.exit(0);
});
