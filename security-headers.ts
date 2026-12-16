/**
 * One place for the Content-Security-Policy. Used by vite.config.ts (as a
 * <meta> tag in the build) and mirrored in public/_headers and nginx.conf.
 * scripts/check-headers.ts fails the build if those copies drift.
 *
 * - script-src 'self': no inline or third-party scripts.
 * - style-src 'unsafe-inline': Radix UI and framer-motion set inline style
 *   attributes; that is all it allows (no script execution).
 * - connect-src: our own origin plus the optional, off-by-default Have I Been
 *   Pwned range API. Nothing else can be fetched.
 * - frame-ancestors 'none': refuse to be framed (header-only directive).
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://api.pwnedpasswords.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");
