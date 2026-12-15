// Current passwords use scrypt (Node built-in, no native dependency).
// Legacy PBKDF2-SHA256 hashes are still accepted and upgraded on login.
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
const SCRYPT_MAXMEM = 128 * 1024 * 1024;

function deriveScrypt(password: string, salt: Buffer, N: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, SCRYPT_KEYLEN, { N, r, p, maxmem: SCRYPT_MAXMEM }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function isLegacyHash(storedHash: string): boolean {
  return !storedHash.startsWith('scrypt$');
}

export async function deriveHash(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const encoder = new TextEncoder();
  const passwordData = encoder.encode(password);

  const key = await crypto.subtle.importKey('raw', passwordData, 'PBKDF2', false, ['deriveBits']);

  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );

  const hash = new Uint8Array(derivedBits);
  const combined = new Uint8Array(salt.length + hash.length);
  combined.set(salt, 0);
  combined.set(hash, salt.length);

  return btoa(String.fromCharCode(...combined));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveScrypt(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

async function verifyScrypt(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltPart = parts[4];
  const hashPart = parts[5];
  if (
    saltPart === undefined || hashPart === undefined ||
    !Number.isInteger(N) || N < 16384 || N > 1_048_576 ||
    !Number.isInteger(r) || r < 1 || r > 32 ||
    !Number.isInteger(p) || p < 1 || p > 16
  ) {
    return false;
  }

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(saltPart, 'base64');
    expected = Buffer.from(hashPart, 'base64');
  } catch {
    return false;
  }
  if (salt.length < 16 || expected.length !== SCRYPT_KEYLEN) return false;

  try {
    const derived = await deriveScrypt(password, salt, N, r, p);
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

async function verifyLegacyPbkdf2(password: string, storedHash: string): Promise<boolean> {
  let combined: Buffer;
  try {
    combined = Buffer.from(storedHash, 'base64');
  } catch {
    return false;
  }
  if (combined.length !== 16 + 32) return false;
  const salt = new Uint8Array(combined.subarray(0, 16));
  const computed = Buffer.from(await deriveHash(password, salt), 'base64');
  return computed.length === combined.length && timingSafeEqual(computed, combined);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (storedHash.startsWith('scrypt$')) return verifyScrypt(password, storedHash);
  return verifyLegacyPbkdf2(password, storedHash);
}
