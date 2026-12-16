import { describe, expect, it, vi } from "vitest";
import { analyze, buildResult, naiveUpperBoundBits } from "./estimate";
import { estimateQuantum, SHOR_NOTE } from "./quantum";
import { quantumRating, classicalRating } from "./rating";
import { estimateCrackTimes, formatDuration } from "./crackTime";
import { ATTACKER_SCENARIOS, RATING_THRESHOLDS } from "./config";

describe("analyze: known weak passwords", () => {
  const weak = [
    "password",
    "P@ssw0rd!",
    "qwerty123",
    "19901231", // date
    "1990-12-31", // date with separators
    "john1990", // name + year
    "aaaaaaaaaa", // single-character repeat
    "abcabcabc", // block repeat
    "lovelove",
  ];
  it.each(weak)("%s scores ≤ 1 and under 40 bits", async (pw) => {
    const r = await analyze(pw);
    expect(r.score).toBeLessThanOrEqual(1);
    expect(r.bits).toBeLessThan(40);
    expect(r.quantumRating.id).toBe("weak");
  });

  it("detects the pattern types", async () => {
    expect((await analyze("19901231")).sequence.map((m) => m.pattern)).toContain("date");
    expect((await analyze("abcabcabc")).sequence.map((m) => m.pattern)).toContain("repeat");
    expect((await analyze("zxcdewsxcvfr")).sequence.map((m) => m.pattern)).toContain("spatial");
    const leet = await analyze("P@ssw0rd!");
    expect(leet.feedback.warning).toBeTruthy();
  });

  it("uses userInputs as a dictionary", async () => {
    const without = await analyze("dolores-umbridge-77");
    const withInputs = await analyze("dolores-umbridge-77", ["dolores", "umbridge"]);
    expect(withInputs.bits).toBeLessThan(without.bits);
  });
});

describe("analyze: random passwords", () => {
  it("scores 4 for a random 20-char password from a 94-symbol set (~131 bits)", async () => {
    const r = await analyze("x7#Kp2$mQ9!vL4@nR8&w");
    expect(r.score).toBe(4);
    // zxcvbn's brute-force model is conservative for random strings: it
    // reports far fewer bits than the true 131, never more.
    expect(r.bits).toBeLessThan(r.naiveUpperBoundBits);
  });

  it("bits = log2(guesses)", async () => {
    const r = await analyze("correct horse battery staple");
    expect(r.bits).toBeCloseTo(Math.log2(r.guesses), 6);
  });
});

describe("naive upper bound", () => {
  it("is length × log2(pool)", () => {
    expect(naiveUpperBoundBits("abcd")).toBeCloseTo(4 * Math.log2(26));
    expect(naiveUpperBoundBits("aB3!")).toBeCloseTo(4 * Math.log2(95));
    expect(naiveUpperBoundBits("")).toBe(0);
  });
});

describe("classical crack times", () => {
  it("covers the four documented scenarios with time = guesses / rate", () => {
    const t = estimateCrackTimes(1e12);
    expect(t.map((x) => x.scenario)).toEqual([
      "onlineThrottled",
      "onlineUnthrottled",
      "offlineSlowHash",
      "offlineFastHash",
    ]);
    const fast = t.find((x) => x.scenario === "offlineFastHash")!;
    expect(fast.seconds.min).toBeCloseTo(1e12 / 1e12);
    expect(fast.seconds.max).toBeCloseTo(1e12 / 1e11);
    const throttled = t.find((x) => x.scenario === "onlineThrottled")!;
    expect(throttled.seconds.min).toBeCloseTo(1e12 / (10 / 3600));
  });

  it("reads every rate from config", () => {
    for (const s of ATTACKER_SCENARIOS) expect(s.source.length).toBeGreaterThan(0);
  });

  it("formats durations", () => {
    expect(formatDuration(0.1)).toBe("less than a second");
    expect(formatDuration(120)).toBe("2 minutes");
    expect(formatDuration(1e30)).toMatch(/age of the universe/);
  });
});

describe("quantum model", () => {
  it("Grover halves the effective bits", () => {
    for (const bits of [20, 64, 128, 200]) {
      const guesses = 2 ** bits;
      const q = estimateQuantum(guesses, bits);
      expect(q.postQuantumBits).toBe(bits / 2);
      expect(Math.log2(q.groverIterations)).toBeCloseTo(bits / 2 + Math.log2(Math.PI / 4), 6);
    }
  });

  it("gives a time range, not a single number", () => {
    const q = estimateQuantum(2 ** 100, 100);
    expect(q.seconds.max).toBeGreaterThan(q.seconds.min);
  });

  it("parallelising over M machines only gains √M", () => {
    const one = estimateQuantum(2 ** 80, 80, { parallelMachines: 1 });
    const many = estimateQuantum(2 ** 80, 80, { parallelMachines: 10_000 });
    expect(one.seconds.min / many.seconds.min).toBeCloseTo(100, 6);
  });

  it("flags when classical GPUs beat the hypothetical quantum machine", () => {
    expect(estimateQuantum(1e6, Math.log2(1e6)).classicalIsFaster).toBe(true);
    expect(estimateQuantum(2 ** 128, 128).classicalIsFaster).toBe(false);
  });

  it("includes the Shor note and no Shor time", async () => {
    const r = await analyze("anything");
    expect(r.quantum.shorNote).toBe(SHOR_NOTE);
    expect(r.quantum.shorNote).toMatch(/public-key/);
    expect(r.quantum.shorNote).toMatch(/does not/);
    expect(Object.keys(r.quantum).filter((k) => /shor/i.test(k))).toEqual(["shorNote"]);
  });
});

describe("ratings", () => {
  it("uses the configured thresholds", () => {
    const t = RATING_THRESHOLDS;
    expect(quantumRating(t.classicalOk - 0.1).id).toBe("weak");
    expect(quantumRating(t.classicalOk).id).toBe("classicalOnly");
    expect(quantumRating(t.strong - 0.1).id).toBe("classicalOnly");
    expect(quantumRating(t.strong).id).toBe("strong");
    expect(quantumRating(t.quantumResistant - 0.1).id).toBe("strong");
    expect(quantumRating(t.quantumResistant).id).toBe("quantumResistant");
  });

  it("maps zxcvbn scores to classical labels", () => {
    expect(classicalRating(0).id).toBe("veryWeak");
    expect(classicalRating(4).id).toBe("veryStrong");
  });

  it("buildResult is consistent", () => {
    const r = buildResult(
      { score: 4, guesses: 2 ** 130, guessesLog10: 130 * Math.log10(2), sequence: [], feedback: { warning: "", suggestions: [] } },
      "irrelevant",
    );
    expect(r.bits).toBeCloseTo(130, 6);
    expect(r.quantum.postQuantumBits).toBeCloseTo(65, 6);
    expect(r.quantumRating.id).toBe("quantumResistant");
    expect(r.feedback.warning).toBeNull();
  });
});

describe("privacy", () => {
  it("makes no network requests while analysing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await analyze("hunter2-is-my-password");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
