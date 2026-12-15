import { VALID_CUSTOM_DOMAIN, MAX_CUSTOM_DOMAIN_LENGTH } from './paths.ts';

export function requireCustomDomain(customDomain: string | undefined): string | undefined {
  if (!customDomain) return;
  const normalized = customDomain.trim().toLowerCase();
  if (normalized.length > MAX_CUSTOM_DOMAIN_LENGTH || !VALID_CUSTOM_DOMAIN.test(normalized)) return;
  return normalized;
}
