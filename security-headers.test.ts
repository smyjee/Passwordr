import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY } from "./security-headers";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("Content-Security-Policy stays in sync", () => {
  it("public/_headers (Netlify, Cloudflare Pages)", () => {
    expect(read("./client/public/_headers")).toContain(`Content-Security-Policy: ${CONTENT_SECURITY_POLICY}`);
  });

  it("nginx.conf (Docker)", () => {
    const conf = read("./nginx.conf");
    const occurrences = conf.split(`add_header Content-Security-Policy "${CONTENT_SECURITY_POLICY}" always;`).length - 1;
    // server block + /assets/ + / (nginx doesn't inherit add_header into locations that set their own)
    expect(occurrences).toBe(3);
  });

  it("allows no third-party scripts and only the HIBP API for fetches", () => {
    expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self';");
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe-eval/);
    const connect = CONTENT_SECURITY_POLICY.match(/connect-src ([^;]+)/)![1];
    expect(connect.split(" ")).toEqual(["'self'", "https://api.pwnedpasswords.com"]);
  });
});
