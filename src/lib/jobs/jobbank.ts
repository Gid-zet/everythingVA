/**
 * Job Bank (jobbank.gc.ca), the Government of Canada's job board, through the
 * RSS feed it offers on its search page (pure; tested). The feed covers about
 * the last two days and filters by province, not city. We only read the feed,
 * never the site's pages.
 */
import { htmlToText } from "../leads/web";
import type { Found } from "./sources";

const PROVINCES: [code: string, names: RegExp][] = [
  ["AB", /\b(alberta|calgary|edmonton|red deer|lethbridge)\b/],
  ["BC", /\b(british columbia|vancouver|burnaby|kelowna|kamloops|nanaimo)\b/],
  ["MB", /\b(manitoba|winnipeg|brandon)\b/],
  ["NB", /\b(new brunswick|moncton|fredericton|saint john)\b/],
  ["NL", /\b(newfoundland|labrador|st\.? john'?s)\b/],
  ["NS", /\b(nova scotia|halifax|dartmouth)\b/],
  ["NT", /\b(northwest territories|yellowknife)\b/],
  ["NU", /\b(nunavut|iqaluit)\b/],
  ["ON", /\b(ontario|toronto|ottawa|mississauga|brampton|markham|kitchener|waterloo|scarborough|north york|oshawa|barrie|sudbury|thunder bay)\b/],
  ["PE", /\b(prince edward island|charlottetown)\b/],
  ["QC", /\b(qu[eé]bec|montr[eé]al|laval|gatineau|longueuil|sherbrooke)\b/],
  ["SK", /\b(saskatchewan|saskatoon|regina)\b/],
  ["YT", /\b(yukon|whitehorse)\b/],
];
const CODE = new RegExp(`(?:^|[,(\\s])(${PROVINCES.map((p) => p[0]).join("|")})\\)?(?:,?\\s*Canada)?$`);
const US = /,\s*([A-Z]{2}|USA?|United States)$/;

/**
 * Which provinces your locations point to: codes, [] for all of Canada, or
 * null if none is in Canada (then Job Bank isn't searched).
 */
export function canadianProvinces(locations: string[]): string[] | null {
  const codes = new Set<string>();
  let all = false;
  for (const raw of locations) {
    const loc = raw.trim();
    const code = loc.match(CODE)?.[1];
    if (code) {
      codes.add(code);
      continue;
    }
    if (US.test(loc) && !/canada$/i.test(loc)) continue; // e.g. "Vancouver, WA"
    const hit = PROVINCES.find(([, names]) => names.test(loc.toLowerCase()));
    if (hit) codes.add(hit[0]);
    else if (/\bcanada\b/i.test(loc)) all = true;
  }
  return all ? [] : codes.size ? [...codes] : null;
}

export function jobBankFeedUrl(role: string, provinces: string[]) {
  const qs = new URLSearchParams({ searchstring: role, sort: "M", rows: "100" });
  for (const p of provinces) qs.append("fprov", p);
  return `https://www.jobbank.gc.ca/jobsearch/feed/jobSearchRSSfeed?${qs}`;
}

const capitalise = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

export function fromJobBank(xml: string): Found[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, e = ""]) => {
    const id = e.match(/https:\/\/www\.jobbank\.gc\.ca\/jobsearch\/jobposting\/(\d+)/)?.[1];
    const title = htmlToText(e.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] ?? "", 200);
    if (!id || !title) return [];
    const field = (name: string) => {
      const v = htmlToText(e.match(new RegExp(`<strong>${name}:</strong>([\\s\\S]*?)(?:<br|\\]\\]>|</summary>)`))?.[1] ?? "", 200);
      return v && !/^not available$/i.test(v) ? v : null;
    };
    const posted = new Date(e.match(/<updated>([^<]+)<\/updated>/)?.[1] ?? "");
    return [{
      url: `https://www.jobbank.gc.ca/jobsearch/jobposting/${id}`,
      source: "Job Bank Canada",
      title: capitalise(title),
      company: field("Employer") ?? "Unknown company",
      location: field("Location"),
      workMode: null,
      salary: field("Salary"),
      description: null,
      postedAt: Number.isNaN(posted.getTime()) ? null : posted,
      closesAt: null,
    }];
  });
}
