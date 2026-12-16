import { describe, expect, it, vi } from "vitest";
import { checkPwned, sha1Hex, HIBP_RANGE_URL } from "./hibp";

// SHA-1("Zebra-Quokka-917") = EAF52C7B3039A6EBD71A3DD88FD7E5FAD864F533
const PW = "Zebra-Quokka-917";
const PREFIX = "EAF52";
const SUFFIX = "C7B3039A6EBD71A3DD88FD7E5FAD864F533";

function fakeFetch(body: string, status = 200) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(body, { status }));
}

describe("Have I Been Pwned (k-anonymity)", () => {
  it("hashes with SHA-1, upper-case hex", async () => {
    expect(await sha1Hex(PW)).toBe(PREFIX + SUFFIX);
  });

  it("sends only the 5-character hash prefix", async () => {
    const f = fakeFetch(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${SUFFIX}:9659365\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0`);
    const r = await checkPwned(PW, f as unknown as typeof fetch);
    expect(r.count).toBe(9659365);

    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe(HIBP_RANGE_URL + PREFIX);
    const sent = JSON.stringify([String(url), init]);
    expect(sent).not.toContain(PW);
    expect(sent.toLowerCase()).not.toContain("zebra");
    expect(sent).not.toContain(SUFFIX);
    expect(sent).not.toContain(SUFFIX.slice(0, 6));
    expect((init?.headers as Record<string, string>)["Add-Padding"]).toBe("true");
    expect(init?.credentials).toBe("omit");
  });

  it("returns 0 when the suffix is absent or only present as padding", async () => {
    expect((await checkPwned(PW, fakeFetch("ABC:3") as unknown as typeof fetch)).count).toBe(0);
    expect((await checkPwned(PW, fakeFetch(`${SUFFIX}:0`) as unknown as typeof fetch)).count).toBe(0);
  });

  it("throws on HTTP errors", async () => {
    await expect(checkPwned(PW, fakeFetch("", 503) as unknown as typeof fetch)).rejects.toThrow(/503/);
  });
});
