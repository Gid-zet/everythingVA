import { describe, expect, it } from "vitest";
import { canadianProvinces, fromJobBank, jobBankFeedUrl, jobBankSearchUrl } from "../jobbank";

describe("Job Bank Canada", () => {
  it("works out provinces from locations", () => {
    expect(canadianProvinces(["Toronto, ON", "Calgary", "Remote"])).toEqual(["ON", "AB"]);
    expect(canadianProvinces(["Montréal"])).toEqual(["QC"]);
    expect(canadianProvinces(["Vancouver, Canada"])).toEqual(["BC"]);
    expect(canadianProvinces(["London, ON, Canada"])).toEqual(["ON"]);
    expect(canadianProvinces(["Accra", "Canada"])).toEqual([]);
    for (const l of [[], ["Accra, Ghana"], ["Austin, TX"], ["Vancouver, WA"], ["Los Angeles, CA"], ["Remote"], ["London"]]) expect(canadianProvinces(l)).toBeNull();
  });
  it("builds the feed address", () => {
    expect(jobBankFeedUrl("requested", ["ON", "AB"])).toBe("https://www.jobbank.gc.ca/jobsearch/feed/jobSearchRSSfeed?rows=100&fskl=101010&sort=M&fprov=ON&fprov=AB");
    expect(jobBankSearchUrl("HR Manager", "approved", [])).toBe("https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=HR+Manager&fskl=101020&sort=M");
  });
  it("reads the feed", () => {
    const entry = (t: string, loc: string) => `<entry><title type="html"><![CDATA[${t}]]></title><link rel="alternate" type="text/html" href="https://www.jobbank.gc.ca/jobsearch/jobposting/50981679"/><id>x?id=1</id><updated>2026-12-23T06:12:00Z</updated><summary type="html"><![CDATA[<strong>Job number:</strong> 1<br /><strong>Location:</strong> ${loc}  <br /><strong>Employer:</strong> Smith & Sons<br /><strong>Salary:</strong> $27.00 to $35.00 hourly (to be negotiated)]]></summary></entry>`;
    const out = fromJobBank(`<feed><title><![CDATA[x - Job Bank]]></title>${entry("human resources manager", "Winnipeg (MB)")}${entry("chef", "Not Available")}<entry><title>no link</title></entry></feed>`, "approved");
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ url: "https://www.jobbank.gc.ca/jobsearch/jobposting/50981679", title: "Human resources manager", company: "Smith & Sons", location: "Winnipeg (MB)", salary: "$27.00 to $35.00 hourly (to be negotiated)", source: "Job Bank Canada (LMIA approved)" });
    expect(out[0]!.postedAt?.toISOString()).toBe("2026-12-23T06:12:00.000Z");
    expect(out[1]!.location).toBeNull();
  });
});
