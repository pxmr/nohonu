import type { Result } from './errors.ts';
import { MAX_ZIP_BYTES } from './paths.ts';
import { validateRef } from './validate-ref.ts';
import { validateRepo } from './validate-repo.ts';

export function githubArchiveUrl(repo: string, ref: string): string {
  const encodedRef = ref.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `https://github.com/${repo}/archive/refs/heads/${encodedRef}.zip`;
}

export async function fetchGithubArchiveZip(
  repo: string,
  ref: string,
  maxBytes = MAX_ZIP_BYTES,
): Promise<Result<Uint8Array>> {
  if (!validateRepo(repo)) {
    return { ok: false, code: 'invalid', message: 'Invalid repo. Use owner/repo' };
  }
  if (!validateRef(ref)) {
    return { ok: false, code: 'invalid', message: 'Invalid branch or ref' };
  }

  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 30_000);
  try {
    const response = await fetch(githubArchiveUrl(repo, ref), { redirect: 'follow', signal: abort.signal });

    if (response.status === 404) {
      return { ok: false, code: 'not_found', message: 'Repository or branch not found' };
    }
    if (!response.ok) {
      return { ok: false, code: 'upstream_failed', message: `GitHub error: ${response.status}` };
    }

    const declaredLength = response.headers.get('content-length');
    if (declaredLength) {
      const length = Number(declaredLength);
      if (Number.isFinite(length) && length > maxBytes) {
        return { ok: false, code: 'invalid', message: `GitHub repo zip too large (max ${maxBytes} bytes)` };
      }
    }
    if (!response.body) {
      return { ok: false, code: 'upstream_failed', message: 'GitHub response has no body' };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, code: 'invalid', message: `GitHub repo zip too large (max ${maxBytes} bytes)` };
        }
        chunks.push(value);
      }
    } catch (err) {
      await reader.cancel().catch(() => undefined);
      throw err;
    }

    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, value: out };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, code: 'upstream_failed', message: 'GitHub request timed out' };
    }
    return {
      ok: false,
      code: 'upstream_failed',
      message: err instanceof Error ? err.message : 'Failed to fetch from GitHub',
    };
  } finally {
    clearTimeout(timeout);
  }
}
