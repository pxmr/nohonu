const textDecoder = new TextDecoder();

export const MAX_ZIP_FILES = 1000;
export const MAX_ZIP_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

export type ZipLimits = {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
};

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxFiles: MAX_ZIP_FILES,
  maxFileBytes: MAX_ZIP_FILE_BYTES,
  maxTotalBytes: MAX_ZIP_UNCOMPRESSED_BYTES,
};

export class ZipLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipLimitError';
  }
}

async function inflateEntry(
  compressed: Uint8Array,
  limits: ZipLimits,
  currentTotal: number,
): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  const writePromise = (async () => {
    await writer.write(new Uint8Array(compressed));
    await writer.close();
  })();
  writePromise.catch(() => undefined);

  const chunks: Uint8Array[] = [];
  let len = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      len += value.length;
      if (len > limits.maxFileBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ZipLimitError(`ZIP entry exceeds ${limits.maxFileBytes} bytes`);
      }
      if (currentTotal + len > limits.maxTotalBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ZipLimitError(`ZIP uncompressed size exceeds ${limits.maxTotalBytes} bytes`);
      }
      chunks.push(value);
    }
    await writePromise;
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    throw err;
  }

  const out = new Uint8Array(len);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

export async function readZip(
  data: Uint8Array,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
): Promise<Record<string, Uint8Array>> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const files: Record<string, Uint8Array> = {};

  // Find End of Central Directory record (search from end)
  let eocdOffset = -1;
  for (let i = data.length - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return {};
  }

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  if (cdOffset > data.length || cdSize > data.length - cdOffset) {
    return {};
  }

  // Walk Central Directory
  let cdPos = cdOffset;
  const cdEnd = cdOffset + cdSize;
  let fileCount = 0;
  let totalUncompressed = 0;
  while (cdPos < cdEnd) {
    if (cdPos + 46 > data.length || view.getUint32(cdPos, true) !== 0x02014b50) {
      break;
    }
    fileCount += 1;
    if (fileCount > limits.maxFiles) {
      throw new ZipLimitError(`ZIP has too many files (max ${limits.maxFiles})`);
    }

    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const uncompSize = view.getUint32(cdPos + 24, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localOffset = view.getUint32(cdPos + 42, true);
    const nameStart = cdPos + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > data.length || nameEnd + extraLen + commentLen > data.length) {
      break;
    }
    const nameBytes = data.slice(nameStart, nameEnd);
    const name = textDecoder.decode(nameBytes);
    cdPos = nameEnd + extraLen + commentLen;

    if (name.endsWith('/')) {
      continue;
    }
    if (method !== 0 && method !== 8) {
      continue;
    }
    if (uncompSize > limits.maxFileBytes || (uncompSize > 0 && totalUncompressed + uncompSize > limits.maxTotalBytes)) {
      throw new ZipLimitError(`ZIP entry exceeds limits: ${name}`);
    }

    if (localOffset + 30 > data.length) {
      continue;
    }
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + nameLen + localExtraLen;
    if (dataStart > data.length || compSize > data.length - dataStart) {
      continue;
    }
    const compressed = data.slice(dataStart, dataStart + compSize);

    if (method === 0) {
      if (compressed.length > limits.maxFileBytes) {
        throw new ZipLimitError(`ZIP entry exceeds ${limits.maxFileBytes} bytes: ${name}`);
      }
      if (totalUncompressed + compressed.length > limits.maxTotalBytes) {
        throw new ZipLimitError(`ZIP uncompressed size exceeds ${limits.maxTotalBytes} bytes`);
      }
      files[name] = compressed;
      totalUncompressed += compressed.length;
    } else if (method === 8) {
      const out = await inflateEntry(compressed, limits, totalUncompressed);
      if (totalUncompressed + out.length > limits.maxTotalBytes) {
        throw new ZipLimitError(`ZIP uncompressed size exceeds ${limits.maxTotalBytes} bytes`);
      }
      files[name] = out;
      totalUncompressed += out.length;
    }
  }
  return files;
}
