import { env } from '../config/env.js';

/** Parsed once from ALLOWED_COLLEGE_DOMAINS (comma-separated). */
export const allowedDomains = env.ALLOWED_COLLEGE_DOMAINS.split(',')
  .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
  .filter(Boolean);

/** True if the email's domain equals an allowed domain or is a subdomain of one. */
export function isAllowedCollegeEmail(email) {
  const at = email.lastIndexOf('@');
  if (at < 1) return false;
  const domain = email.slice(at + 1).toLowerCase();
  return allowedDomains.some((d) => domain === d || domain.endsWith(`.${d}`));
}
