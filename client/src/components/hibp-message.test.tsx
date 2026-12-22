import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HibpMessage } from "./hibp-message";

const BOLD = "<strong class=\"font-semibold\">Have I Been Pwned’s</strong>";
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

describe("HibpMessage", () => {
  it("bolds the service name when the password is found once (singular)", () => {
    const html = renderToStaticMarkup(<HibpMessage pwned={{ count: 1 }} />);
    expect(html).toContain(BOLD);
    expect(text(html)).toContain("Found once in Have I Been Pwned’s breach corpus.");
  });

  it("bolds the service name when found many times (plural, grouped digits)", () => {
    const html = renderToStaticMarkup(<HibpMessage pwned={{ count: 12345 }} />);
    expect(html).toContain(BOLD);
    expect(text(html)).toContain("Found 12,345 times in Have I Been Pwned’s breach corpus.");
  });

  it("bolds the service name when not found", () => {
    const html = renderToStaticMarkup(<HibpMessage pwned={{ count: 0 }} />);
    expect(html).toContain(BOLD);
    expect(text(html)).toContain("Not found in Have I Been Pwned’s breach corpus.");
  });

  it("bolds the service name on error", () => {
    const html = renderToStaticMarkup(<HibpMessage pwned={{ error: true }} />);
    expect(html).toContain(BOLD);
    expect(text(html)).toContain("Have I Been Pwned’s breach check failed (network or service error).");
  });

  it("escapes rather than injects markup", () => {
    const html = renderToStaticMarkup(<HibpMessage pwned={{ count: 2 }} />);
    expect(html.match(/<strong/g)).toHaveLength(1);
  });
});
