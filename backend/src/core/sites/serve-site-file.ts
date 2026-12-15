import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { site } from '../../db/site.ts';
import { isSafeRelativePath } from '../../shared/is-safe-relative-path.ts';
import { getContentType } from '../../shared/mime.ts';
import { extractedDir, extractedFilePath, versionPath } from '../../shared/paths.ts';
import { fileExists } from '../../shared/node/file-exists.ts';
import { SITE_INCLUDE } from '../../shared/site-include.ts';
import { siteWhere } from '../../shared/site-where.ts';
import { toSiteUpsert } from '../../shared/site-upsert-data.ts';
import { stripCommonRoot } from '../../shared/strip-common-root.ts';
import { toSiteData } from '../../shared/to-site-data.ts';
import { readZip } from '../../shared/zip.ts';

export async function serveSiteFile(
  user: string,
  siteId: string,
  filePath: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const record = await site.findUnique({ where: siteWhere(user, siteId), include: SITE_INCLUDE });
  const siteData = record ? toSiteData(record) : undefined;
  if (!siteData || !siteData.enabled || siteData.currentIndex === null) return null;

  const root = path.resolve(extractedDir(user, siteId));
  const withinRoot = (candidate: string): string | null => {
    const resolved = path.resolve(candidate);
    return resolved === root || resolved.startsWith(root + path.sep) ? resolved : null;
  };

  const extractedReady = siteData.extracted
    && await fileExists(root)
    && withinRoot(extractedFilePath(user, siteId, 'index.html')) !== null
    && await fileExists(extractedFilePath(user, siteId, 'index.html'));
  if (!extractedReady) {
    if (siteData.extracted) {
      await site.updateMany({ where: { AND: { userUsername: user, siteId } }, data: { extracted: false } });
    }

    try {
      const zipData = await fs.readFile(versionPath(user, siteId, siteData.currentIndex));
      if (!zipData) return null;
      const files = await readZip(zipData);
      const stripped = stripCommonRoot(files);
      if (stripped === null) return null;
      await fs.mkdir(root, { recursive: true });
      for (const [relativePath, data] of Object.entries(stripped)) {
        if (!isSafeRelativePath(relativePath)) continue;
        const outPath = withinRoot(extractedFilePath(user, siteId, relativePath));
        if (!outPath) continue;
        const dir = outPath.substring(0, outPath.lastIndexOf('/'));
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(outPath, data);
      }
      const extractionRecord = await site.findUnique({ where: siteWhere(user, siteId), include: SITE_INCLUDE });
      const extractionData = extractionRecord ? toSiteData(extractionRecord) : undefined;
      if (extractionData) {
        extractionData.extracted = true;
        await site.upsert(toSiteUpsert(user, siteId, extractionData));
      }
    } catch {
      try {
        await fs.rm(extractedDir(user, siteId), { recursive: true, force: true });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Failed to delete extracted site for ${user}/${siteId}: ${message}`);
      }
      await site.updateMany({ where: { AND: { userUsername: user, siteId } }, data: { extracted: false } });
      return null;
    }
  }

  const fullPath = filePath.includes('\0') ? null : withinRoot(extractedFilePath(user, siteId, filePath));
  if (!fullPath) return null;
  let fileHandle: fs.FileHandle | undefined;
  try {
    fileHandle = await fs.open(fullPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Failed to read extracted file ${fullPath}: ${message}`);
  }
  if (!fileHandle) return null;

  const data = await fileHandle.readFile();
  await fileHandle.close();

  const parts = filePath.split('.');
  const ext = parts.pop() ?? '';
  return { data, contentType: getContentType(ext) };
}
