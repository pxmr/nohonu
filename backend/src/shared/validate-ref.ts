const MAX_REF_LENGTH = 255;
const REF_CHARS = /^[A-Za-z0-9._/-]+$/;

// Accept ordinary branch names (including slash-separated names) while
// rejecting the revision syntax that can escape or alter the archive URL.
export function validateRef(ref: unknown): ref is string {
  if (typeof ref !== 'string' || ref.length === 0 || ref.length > MAX_REF_LENGTH) return false;
  if (!REF_CHARS.test(ref)) return false;
  if (ref === '@' || ref.startsWith('/') || ref.endsWith('/') || ref.endsWith('.') || ref.includes('//')) return false;
  if (ref.includes('..') || ref.includes('@{') || ref.includes('\\')) return false;
  return ref.split('/').every((part) => part.length > 0 && !part.startsWith('.') && !part.endsWith('.lock'));
}
