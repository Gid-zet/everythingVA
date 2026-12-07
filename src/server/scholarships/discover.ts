import "server-only";
import type { Prisma, PrismaClient, ScholarshipProfile } from "@prisma/client";
import { isAiConfigured } from "@/server/ai/provider";
import { fetchAllowed, safeFetch } from "@/server/leads/crawler";
import { searchProvider, searchWeb } from "@/server/leads/web-search";
import { sendPush } from "@/server/tasks/notifications";
import { htmlToText, pageTitle } from "@/lib/leads/web";
import { normalizeJobUrl } from "@/lib/jobs/sources";
import { deadlineStatus, isRoundup, parseFeed, parseIsoDate, relevance } from "@/lib/scholarships/core";
import { extractScholarship, type Extracted } from "./ai";

/**
 * Scholarship discovery. Sources (no scraping of sites that refuse it):
 * - RSS feeds of established scholarship aggregators (robots.txt allows them):
 *   Scholars4Dev, Opportunity Desk, Opportunities for Africans.
 * - Web search (TAVILY_API_KEY / SERPER_API_KEY / BRAVE_SEARCH_API_KEY) limited
 *   to trusted scholarship sites and official programmes.
 * Each candidate page is read (robots.txt respected), AI extracts the facts and
 * judges fit; expired offers are dropped, rolling ones kept.
 */

export const FEEDS = [
  { name: "Scholars4Dev", url: "https://www.scholars4dev.com/feed/" },
  { name: "Opportunity Desk", url: "https://opportunitydesk.org/category/fellowships-and-scholarships/feed/" },
  { name: "Opportunities for Africans", url: "https://www.opportunitiesforafricans.com/category/scholarships/feed/" },
];

const TRUSTED_SITES = [
  "scholars4dev.com", "opportunitydesk.org", "opportunitiesforafricans.com", "afterschoolafrica.com",
  "chevening.org", "mastercardfdn.org", "daad.de", "cscuk.fcdo.gov.uk", "fulbrightprogram.org", "foreign.fulbrightonline.org",
  "studyinjapan.go.jp", "studyinkorea.go.kr", "erasmus-plus.ec.europa.eu", "rhodeshouse.ox.ac.uk", "gatescambridge.org",
];

const MAX_PAGES = 10;
const MIN_RELEVANCE = 0.55;

export const scholarshipSources = () => ({ feeds: FEEDS.map((f) => f.name), webSearch: !!searchProvider() });

type Candidate = { url: string; title: string; summary: string; source: string };

async function fromFeeds(): Promise<Candidate[]> {
  const lists = await Promise.all(
    FEEDS.map(async (f) => {
      const res = await safeFetch(f.url, "application/rss+xml").catch(() => null);
      if (!res) return [];
      return parseFeed(res.body)
        .filter((i) => !i.publishedAt || Date.now() - i.publishedAt.getTime() < 60 * 86400_000)
        .map((i) => ({ url: i.url, title: i.title, summary: i.summary, source: f.name }));
    }),
  );
  return lists.flat();
}

async function fromSearch(p: ScholarshipProfile): Promise<Candidate[]> {
  if (!searchProvider()) return [];
  const level = p.levels[0] ?? "masters";
  const queries = (p.fields.length ? p.fields.slice(0, 2) : ["any field"]).map(
    (f) => `${p.fullFundingOnly ? "fully funded " : ""}${level} scholarship ${f} ${p.studyCountries[0] ?? ""} ${new Date().getFullYear() + 1} international students`.replace(/\s+/g, " ").trim(),
  );
  const hits = (await Promise.all(queries.map((q) => searchWeb(q, 10, TRUSTED_SITES).catch(() => [])))).flat();
  return hits.map((h) => ({ url: h.url, title: h.title, summary: h.snippet, source: "Web search" }));
}

export type DiscoverResult = { found: number; added: number; skipped: number; errors: string[]; note?: string };

export async function runScholarshipDiscovery(db: PrismaClient, userId: string, opts: { deadline: number }): Promise<DiscoverResult> {
  const profile = await db.scholarshipProfile.findUnique({ where: { userId } });
  if (!profile || (!profile.levels.length && !profile.fields.length)) return { found: 0, added: 0, skipped: 0, errors: [], note: "Add what you want to study first (My profile)." };
  if (!isAiConfigured()) return { found: 0, added: 0, skipped: 0, errors: [], note: "AI isn't configured on the server." };

  const errors: string[] = [];
  const [feed, search] = await Promise.all([fromFeeds().catch((e: Error) => (errors.push(e.message), [])), fromSearch(profile).catch((e: Error) => (errors.push(e.message), []))]);
  const known = new Set((await db.scholarship.findMany({ where: { userId }, select: { url: true } })).map((s) => s.url));
  const seen = new Set<string>();
  const candidates = [...feed, ...search]
    .map((c) => ({ ...c, url: normalizeJobUrl(c.url) }))
    .filter((c) => !known.has(c.url) && !isRoundup(c.title) && (seen.has(c.url) ? false : (seen.add(c.url), true)))
    .map((c) => ({ ...c, rel: relevance(`${c.title} ${c.summary}`, profile) }))
    .filter((c) => c.rel >= MIN_RELEVANCE)
    .sort((a, b) => b.rel - a.rel)
    .slice(0, MAX_PAGES);

  const now = new Date();
  let added = 0;
  let skipped = 0;
  const work = async (c: Candidate) => {
    if (Date.now() > opts.deadline - 10_000) return;
    const page = await fetchAllowed(c.url).catch(() => null);
    const text = page && !page.blocked ? htmlToText(page.body, 16_000) : `${c.title}\n${c.summary}`;
    const title = page && !page.blocked ? (pageTitle(page.body) ?? c.title) : c.title;
    let x: Extracted;
    try {
      x = await extractScholarship({ url: c.url, title, text }, profile);
    } catch (e) {
      errors.push(e instanceof Error ? e.message.slice(0, 120) : "AI failed");
      return;
    }
    const deadline = parseIsoDate(x.deadline);
    if (!x.isScholarship || deadlineStatus(deadline, x.deadlineNote, now).kind === "expired" || (profile.fullFundingOnly && x.funding === "Partial")) {
      skipped++;
      return;
    }
    await db.scholarship.create({ data: scholarshipData(userId, c.url, c.source, x, deadline, text) }).then(() => added++).catch(() => skipped++);
  };
  // A few pages at a time, so one slow site doesn't stall the run.
  for (let i = 0; i < candidates.length; i += 4) await Promise.all(candidates.slice(i, i + 4).map(work));

  await db.scholarshipProfile.update({ where: { userId }, data: { lastDiscoveredAt: new Date() } });
  return { found: candidates.length, added, skipped, errors };
}

export function scholarshipData(userId: string, url: string, source: string, x: Extracted, deadline: Date | null, text: string): Prisma.ScholarshipUncheckedCreateInput {
  return {
    userId,
    url: url.slice(0, 1000),
    source: source.slice(0, 80),
    title: (x.title || "Scholarship").slice(0, 300),
    provider: x.provider?.slice(0, 200) ?? null,
    amount: x.amount?.slice(0, 300) ?? null,
    funding: x.funding,
    levels: x.levels,
    fields: x.fields.map((f) => f.slice(0, 80)),
    hostCountries: x.hostCountries.map((c) => c.slice(0, 80)),
    eligibility: x.eligibility?.slice(0, 2000) ?? null,
    deadline,
    deadlineNote: x.deadlineNote?.slice(0, 200) ?? null,
    summary: x.summary.slice(0, 1000),
    description: text.slice(0, 20_000),
    requirements: x.requirements.slice(0, 12).map((t) => ({ text: t.slice(0, 300), done: false })),
    essayPrompts: x.essayPrompts.map((q) => q.slice(0, 2000)),
    matchScore: Math.max(0, Math.min(100, Math.round(x.matchScore))),
    eligible: x.eligible,
    matchSummary: x.matchReason.slice(0, 2000),
  };
}

/** Daily: discovery for everyone who has it on, then deadline reminders. */
export async function scholarshipsDaily(db: PrismaClient, deadline: number) {
  const due = new Date(Date.now() - 20 * 3600_000);
  const profiles = await db.scholarshipProfile.findMany({
    where: { discoverEnabled: true, OR: [{ lastDiscoveredAt: null }, { lastDiscoveredAt: { lt: due } }] },
    orderBy: { lastDiscoveredAt: { sort: "asc", nulls: "first" } },
    take: 10,
    select: { userId: true },
  });
  const results: { userId: string; added: number }[] = [];
  for (const { userId } of profiles) {
    if (Date.now() > deadline - 20_000) break;
    const r = await runScholarshipDiscovery(db, userId, { deadline }).catch(() => null);
    if (!r) continue;
    results.push({ userId, added: r.added });
    if (r.added) {
      const strong = await db.scholarship.count({ where: { userId, stage: "found", matchScore: { gte: 70 }, eligible: { not: "no" }, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
      await sendPush(db, userId, {
        title: strong ? `${strong} strong scholarship ${strong === 1 ? "match" : "matches"}` : `${r.added} new ${r.added === 1 ? "scholarship" : "scholarships"} found`,
        body: "Review them in Scholarships → Discover.",
        url: "/scholarships?view=discover",
        tag: "scholarship-discovery",
      }).catch(() => null);
    }
  }

  // Deadline reminders: 7 days before, once, for anything you're still working on.
  const soon = await db.scholarship.findMany({
    where: { stage: { in: ["saved", "preparing"] }, deadlineRemindedAt: null, deadline: { gte: new Date(), lte: new Date(Date.now() + 7 * 86400_000) } },
    take: 200,
    select: { id: true, userId: true, title: true, deadline: true },
  });
  for (const s of soon) {
    const days = Math.max(0, Math.ceil((s.deadline!.getTime() - Date.now()) / 86400_000));
    await sendPush(db, s.userId, { title: `Scholarship deadline in ${days} ${days === 1 ? "day" : "days"}`, body: s.title.slice(0, 120), url: "/scholarships", tag: `scholarship-deadline-${s.id}` }).catch(() => null);
    await db.scholarship.update({ where: { id: s.id }, data: { deadlineRemindedAt: new Date() } });
  }

  // Tidy: forget unsaved finds after 60 days, and finds whose deadline passed.
  await db.scholarship.deleteMany({ where: { stage: { in: ["found", "dismissed"] }, OR: [{ createdAt: { lt: new Date(Date.now() - 60 * 86400_000) } }, { deadline: { lt: new Date(Date.now() - 86400_000) } }] } });
  return { discovered: results, reminders: soon.length };
}
