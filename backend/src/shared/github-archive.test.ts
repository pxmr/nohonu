import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchGithubArchiveZip, githubArchiveUrl } from './github-archive.ts';
import { validateRef } from './validate-ref.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validateRef', () => {
  it('accepts ordinary branch names', () => {
    for (const ref of ['main', 'release/v1.2.3', 'feature/foo_bar-baz']) {
      expect(validateRef(ref), ref).toBe(true);
    }
  });

  it('rejects revision syntax and URL-altering characters', () => {
    for (const ref of [
      '',
      '../main',
      'main?x=1',
      'https://evil.example/x',
      '@',
      'a//b',
      '/main',
      'main/',
      'a..b',
      'a b',
      'foo/~bar',
      'a\\b',
      '.hidden',
      'a.lock',
    ]) {
      expect(validateRef(ref), ref).toBe(false);
    }
  });
});

describe('fetchGithubArchiveZip', () => {
  it('builds an encoded archive URL for slash-separated refs', () => {
    expect(githubArchiveUrl('owner/repo', 'release/v1.0')).toBe(
      'https://github.com/owner/repo/archive/refs/heads/release/v1.0.zip',
    );
  });

  it('rejects an invalid ref before fetching', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const result = await fetchGithubArchiveZip('owner/repo', '../main');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('invalid');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects a response whose content-length exceeds the cap', async () => {
    const getReader = vi.fn(() => {
      throw new Error('should not read the body');
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        status: 200,
        ok: true,
        headers: new Headers({ 'content-length': '11' }),
        body: { getReader },
      })),
    );
    const result = await fetchGithubArchiveZip('owner/repo', 'main', 10);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('invalid');
    expect(getReader).not.toHaveBeenCalled();
  });

  it('stops reading and cancels the stream once the cap is exceeded', async () => {
    let cancelled = false;
    let chunks = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunks += 1;
        controller.enqueue(new Uint8Array(6));
        if (chunks >= 3) controller.close();
      },
      cancel() {
        cancelled = true;
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));
    const result = await fetchGithubArchiveZip('owner/repo', 'main', 10);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('invalid');
    expect(cancelled).toBe(true);
  });

  it('streams and concatenates chunks within the cap', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.enqueue(new Uint8Array([4, 5]));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));
    const result = await fetchGithubArchiveZip('owner/repo', 'main', 10);
    expect(result.ok).toBe(true);
    if (result.ok) expect([...result.value]).toEqual([1, 2, 3, 4, 5]);
  });
});
