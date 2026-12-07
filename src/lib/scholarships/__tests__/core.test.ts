import { describe, expect, it } from "vitest";
import { applyFilters, deadlineStatus, isRoundup, parseFeed, parseIsoDate, relevance } from "../core";

describe("parseFeed", () => {
  it("reads RSS items with CDATA and entities", () => {
    const xml = `<rss><channel><item><title><![CDATA[Chevening Scholarships 2027&#8211;28 in UK]]></title><link>https://example.org/chevening/</link>
      <pubDate>Mon, 07 Dec 2026 10:01:00 +0000</pubDate><description><![CDATA[<p>Fully funded <b>masters</b> in the UK.</p>]]></description></item>
      <item><title>No link</title></item></channel></rss>`;
    const items = parseFeed(xml);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Chevening Scholarships 2027–28 in UK", url: "https://example.org/chevening/", summary: "Fully funded masters in the UK." });
    expect(items[0]!.publishedAt?.toISOString().slice(0, 10)).toBe("2026-12-07");
  });
});

describe("helpers", () => {
  it("spots roundup posts", () => {
    expect(isRoundup("New Scholarships in Australia, Korea, Denmark and the Commonwealth")).toBe(true);
    expect(isRoundup("Top 10 Scholarships in Australia for International Students")).toBe(true);
    expect(isRoundup("The PPS Pioneer Scholarship 2027 for young South Africans")).toBe(false);
    expect(isRoundup("Mastercard Foundation Scholars Program at University of Toronto 2027")).toBe(false);
  });
  it("gives deadline status, keeping rolling offers and dropping expired ones", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(deadlineStatus("2026-12-15", null, now)).toEqual({ kind: "closing", days: 9 });
    expect(deadlineStatus("2027-03-01", null, now).kind).toBe("open");
    expect(deadlineStatus("2026-12-01", null, now).kind).toBe("expired");
    expect(deadlineStatus(null, "Rolling admissions", now).kind).toBe("rolling");
    expect(deadlineStatus(null, null, now).kind).toBe("unknown");
  });
  it("only accepts real ISO dates", () => {
    expect(parseIsoDate("2027-01-31")?.toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(parseIsoDate("31 January")).toBeNull();
  });
  it("scores cheap relevance", () => {
    const p = { levels: ["masters"], fields: ["Public Health"], studyCountries: ["United Kingdom", "Canada"] };
    expect(relevance("Fully funded MSc in Public Health at a United Kingdom university", p)).toBe(1);
    expect(relevance("PhD in Physics in Japan", p)).toBe(0);
    expect(relevance("Masters scholarships in any field, worldwide", p)).toBe(1);
    expect(relevance("anything", { levels: [], fields: [], studyCountries: [] })).toBe(1);
  });
});

describe("applyFilters", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const base = { provider: null, fields: [], hostCountries: [], deadlineNote: null, eligible: "yes" };
  const items = [
    { ...base, title: "A", levels: ["masters"], funding: "Full", hostCountries: ["United Kingdom"], deadline: "2026-12-20", matchScore: 85 },
    { ...base, title: "B", levels: ["phd"], funding: "Partial", hostCountries: ["Germany"], deadline: "2027-04-01", matchScore: 60 },
    { ...base, title: "C", levels: ["masters"], funding: "Full", hostCountries: ["Canada"], deadline: null, matchScore: 40, eligible: "no" },
  ];
  it("combines every filter", () => {
    expect(applyFilters(items, { level: "masters", funding: "Full" }, now).map((s) => s.title)).toEqual(["A", "C"]);
    expect(applyFilters(items, { closingWithin: 30 }, now).map((s) => s.title)).toEqual(["A"]);
    expect(applyFilters(items, { minMatch: 50, eligibleOnly: true }, now).map((s) => s.title)).toEqual(["A", "B"]);
    expect(applyFilters(items, { country: "germ" }, now).map((s) => s.title)).toEqual(["B"]);
  });
});
