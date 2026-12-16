/**
 * Optional Have I Been Pwned "Pwned Passwords" check using the k-anonymity
 * range API (https://haveibeenpwned.com/API/v3#PwnedPasswords).
 *
 * Only the first 5 hex characters of the password's SHA-1 hash leave the
 * browser. The API returns every hash suffix that shares that prefix (hundreds,
 * plus random padding entries), and we look for ours locally. The password and
 * its full hash are never sent.
 *
 * This is OFF by default. It runs only after the user turns it on and clicks "Check".
 */

export const HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range/";

/** True unless the build sets VITE_ENABLE_HIBP=false. */
export const HIBP_AVAILABLE = import.meta.env.VITE_ENABLE_HIBP !== "false";

export async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export interface PwnedResult {
  /** How many times this password appears in known breaches (0 = not found). */
  count: number;
}

export async function checkPwned(
  password: string,
  fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<PwnedResult> {
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  const res = await fetchImpl(HIBP_RANGE_URL + prefix, {
    method: "GET",
    headers: { "Add-Padding": "true" }, // padded responses hide the real result count
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Have I Been Pwned returned HTTP ${res.status}`);

  const body = await res.text();
  for (const line of body.split("\n")) {
    const [s, c] = line.trim().split(":");
    if (s === suffix) return { count: Number.parseInt(c, 10) || 0 }; // padding rows have count 0
  }
  return { count: 0 };
}
