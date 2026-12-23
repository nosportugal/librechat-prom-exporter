import { describe, expect, it } from "vitest";

import {
  extractWebSearchStats,
  scheduleHourLabel,
  summarizeSchedules,
  sumCreditsByEmailDomain,
} from "./advancedMetrics.js";

describe("scheduleHourLabel", () => {
  it("uses the configured hour for structured cadences", () => {
    expect(scheduleHourLabel({ frequency: "daily", hour: 9 })).toBe("9");
    expect(scheduleHourLabel({ frequency: "weekdays", hour: 0 })).toBe("0");
    expect(scheduleHourLabel({ frequency: "weekly", hour: 23 })).toBe("23");
  });

  it("labels hourly cadences as every hour", () => {
    expect(scheduleHourLabel({ frequency: "hourly", hour: 4 })).toBe("every");
  });

  it("reads the hour field of cron expressions", () => {
    expect(scheduleHourLabel({ frequency: "cron", expression: "30 07 * * 1-5" })).toBe("7");
    expect(scheduleHourLabel({ frequency: "cron", expression: "0 * * * *" })).toBe("every");
    expect(scheduleHourLabel({ frequency: "cron", expression: "0 9,17 * * *" })).toBe("multiple");
    expect(scheduleHourLabel({ frequency: "cron", expression: "0 */2 * * *" })).toBe("multiple");
    expect(scheduleHourLabel({ frequency: "cron", expression: "0 9-17 * * *" })).toBe("multiple");
  });

  it("returns unknown for missing or invalid data", () => {
    expect(scheduleHourLabel(undefined)).toBe("unknown");
    expect(scheduleHourLabel({ frequency: "daily" })).toBe("unknown");
    expect(scheduleHourLabel({ frequency: "daily", hour: 24 })).toBe("unknown");
    expect(scheduleHourLabel({ frequency: "cron", expression: "0" })).toBe("unknown");
  });
});

describe("summarizeSchedules", () => {
  it("counts every task but buckets only enabled ones by hour and frequency", () => {
    const summary = summarizeSchedules([
      { enabled: true, cadence: { frequency: "daily", hour: 9 } },
      { enabled: true, cadence: { frequency: "daily", hour: 9 } },
      { enabled: true, cadence: { frequency: "weekly", hour: 9 } },
      { enabled: true, cadence: { frequency: "cron", expression: "0 18 * * *" } },
      { enabled: false, cadence: { frequency: "daily", hour: 9 } },
    ]);

    expect(summary.total).toBe(5);
    expect(summary.byHour).toEqual(
      expect.arrayContaining([
        { hour: "9", frequency: "daily", count: 2 },
        { hour: "9", frequency: "weekly", count: 1 },
        { hour: "18", frequency: "cron", count: 1 },
      ]),
    );
    expect(summary.byHour).toHaveLength(3);
  });

  it("bounds unexpected frequencies to 'unknown'", () => {
    expect(summarizeSchedules([{ enabled: true, cadence: { frequency: "user-supplied", hour: 3 } }]).byHour).toEqual([
      { hour: "3", frequency: "unknown", count: 1 },
    ]);
  });

  it("returns zero for deployments without scheduled tasks", () => {
    expect(summarizeSchedules([])).toEqual({ total: 0, byHour: [] });
  });
});

describe("sumCreditsByEmailDomain", () => {
  it("sums tokenCredits per email domain", () => {
    const userIdToEmail = new Map([
      ["u1", "alice@acme.com"],
      ["u2", "bob@acme.com"],
      ["u3", "carol@other.io"],
    ]);
    const balances = [
      { user: "u1", tokenCredits: 1000 },
      { user: "u2", tokenCredits: 500 },
      { user: "u3", tokenCredits: 250 },
    ];

    const byDomain = new Map(sumCreditsByEmailDomain(balances, userIdToEmail).map((r) => [r.domain, r.credits]));

    expect(byDomain.get("acme.com")).toBe(1500);
    expect(byDomain.get("other.io")).toBe(250);
  });

  it("buckets users with an unmapped id under 'unknown'", () => {
    const balances = [
      { user: "ghost1", tokenCredits: 10 },
      { user: "ghost2", tokenCredits: 5 },
    ];

    expect(sumCreditsByEmailDomain(balances, new Map())).toEqual([{ domain: "unknown", credits: 15 }]);
  });

  it("treats null or undefined tokenCredits as zero", () => {
    const userIdToEmail = new Map([["u1", "a@x.com"]]);
    const balances = [
      { user: "u1", tokenCredits: null },
      { user: "u1", tokenCredits: undefined },
    ];

    expect(sumCreditsByEmailDomain(balances, userIdToEmail)).toEqual([{ domain: "x.com", credits: 0 }]);
  });

  it("returns an empty array when there are no balances", () => {
    expect(sumCreditsByEmailDomain([], new Map())).toEqual([]);
  });
});

describe("extractWebSearchStats", () => {
  it("maps populated total and uniqueUsers branches", () => {
    const facetResult = [{ total: [{ count: 42 }], uniqueUsers: [{ count: 7 }] }];

    expect(extractWebSearchStats(facetResult)).toEqual({ total: 42, uniqueUsers: 7 });
  });

  it("returns zeros when no web search calls match (empty branches)", () => {
    expect(extractWebSearchStats([{ total: [], uniqueUsers: [] }])).toEqual({ total: 0, uniqueUsers: 0 });
  });

  it("tolerates an empty facet result array", () => {
    expect(extractWebSearchStats([])).toEqual({ total: 0, uniqueUsers: 0 });
  });

  it("tolerates missing branches and undefined input", () => {
    expect(extractWebSearchStats([{}])).toEqual({ total: 0, uniqueUsers: 0 });
    expect(extractWebSearchStats(undefined)).toEqual({ total: 0, uniqueUsers: 0 });
  });
});
