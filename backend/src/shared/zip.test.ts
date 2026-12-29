import { describe, it, expect } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { readZip, ZipLimitError, type ZipLimits } from './zip.ts';

function makeStoredZip(filename: string, content: Uint8Array): Uint8Array {
  const encoder = new TextEncoder();
  const nameBytes = encoder.encode(filename);
  const nameLen = nameBytes.length;
  const dataLen = content.length;

  const localHeader = new Uint8Array(30 + nameLen + dataLen);
  const lv = new DataView(localHeader.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(6, 0, true);
  lv.setUint16(8, 0, true);
  lv.setUint16(10, 0, true);
  lv.setUint16(12, 0, true);
  lv.setUint32(14, 0, true);
  lv.setUint32(18, dataLen, true);
  lv.setUint32(22, dataLen, true);
  lv.setUint16(26, nameLen, true);
  lv.setUint16(28, 0, true);
  localHeader.set(nameBytes, 30);
  localHeader.set(content, 30 + nameLen);

  const cdEntry = new Uint8Array(46 + nameLen);
  const cv = new DataView(cdEntry.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0, true);
  cv.setUint16(10, 0, true);
  cv.setUint16(12, 0, true);
  cv.setUint16(14, 0, true);
  cv.setUint32(16, 0, true);
  cv.setUint32(20, dataLen, true);
  cv.setUint32(24, dataLen, true);
  cv.setUint16(28, nameLen, true);
  cv.setUint16(30, 0, true);
  cv.setUint16(32, 0, true);
  cv.setUint16(34, 0, true);
  cv.setUint16(36, 0, true);
  cv.setUint32(38, 0, true);
  cv.setUint32(42, 0, true);
  cdEntry.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, cdEntry.length, true);
  ev.setUint32(16, localHeader.length, true);
  ev.setUint16(20, 0, true);

  const total = localHeader.length + cdEntry.length + eocd.length;
  const out = new Uint8Array(total);
  out.set(localHeader, 0);
  out.set(cdEntry, localHeader.length);
  out.set(eocd, localHeader.length + cdEntry.length);
  return out;
}

type ZipEntry = { name: string; content: Uint8Array; deflate?: boolean; declaredSize?: number };

function makeZipEntries(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const raw = entry.deflate ? new Uint8Array(deflateRawSync(entry.content)) : entry.content;
    const method = entry.deflate ? 8 : 0;
    const uncompSize = entry.declaredSize ?? entry.content.length;

    const localHeader = new Uint8Array(30 + nameBytes.length + raw.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, raw.length, true);
    lv.setUint32(22, uncompSize, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);
    localHeader.set(raw, 30 + nameBytes.length);
    localParts.push(localHeader);

    const cdEntry = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdEntry.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, raw.length, true);
    cv.setUint32(24, uncompSize, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cdEntry.set(nameBytes, 46);
    cdParts.push(cdEntry);

    offset += localHeader.length;
  }

  const localLength = localParts.reduce((sum, part) => sum + part.length, 0);
  const cdLength = cdParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdLength, true);
  ev.setUint32(16, localLength, true);

  const out = new Uint8Array(localLength + cdLength + eocd.length);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of cdParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

const limits = (overrides: Partial<ZipLimits> = {}): ZipLimits => ({
  maxFiles: 10,
  maxFileBytes: 100,
  maxTotalBytes: 200,
  ...overrides,
});

describe('readZip', () => {
  it('empty buffer returns empty record', async () => {
    const result = await readZip(new Uint8Array(0));
    expect(result).toEqual({});
  });

  it('stored file is returned unchanged', async () => {
    const content = new TextEncoder().encode('hello');
    const zip = makeStoredZip('index.html', content);
    const result = await readZip(zip);
    expect(Object.keys(result)).toEqual(['index.html']);
    expect(result['index.html']).toEqual(content);
  });

  it('directory entry is skipped', async () => {
    const content = new Uint8Array(0);
    const zip = makeStoredZip('subdir/', content);
    const result = await readZip(zip);
    expect(Object.keys(result)).toEqual([]);
  });

  it('rejects a zip with too many entries', async () => {
    const zip = makeZipEntries([
      { name: 'a.txt', content: new TextEncoder().encode('a') },
      { name: 'b.txt', content: new TextEncoder().encode('b') },
    ]);
    await expect(readZip(zip, limits({ maxFiles: 1 }))).rejects.toThrow(ZipLimitError);
  });

  it('rejects a stored entry over the per-file or total cap', async () => {
    const zip = makeZipEntries([{ name: 'a.txt', content: new Uint8Array(12) }]);
    await expect(readZip(zip, limits({ maxFileBytes: 10 }))).rejects.toThrow(ZipLimitError);
    await expect(readZip(zip, limits({ maxTotalBytes: 10 }))).rejects.toThrow(ZipLimitError);
  });

  it('caps decompressed output even when the central directory lies', async () => {
    const zip = makeZipEntries([
      {
        name: 'bomb.html',
        content: new TextEncoder().encode('a'.repeat(1000)),
        deflate: true,
        declaredSize: 1,
      },
    ]);
    await expect(readZip(zip, limits({ maxFileBytes: 20 }))).rejects.toThrow(ZipLimitError);
  });

  it('caps total decompressed output across entries', async () => {
    const chunk = new TextEncoder().encode('a'.repeat(30));
    const zip = makeZipEntries([
      { name: 'a.txt', content: chunk, deflate: true },
      { name: 'b.txt', content: chunk, deflate: true },
    ]);
    await expect(readZip(zip, limits({ maxTotalBytes: 50 }))).rejects.toThrow(ZipLimitError);
  });
});
