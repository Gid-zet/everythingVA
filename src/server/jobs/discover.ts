import "server-only";
import type { JobProfile, PrismaClient } from "@prisma/client";
import { isAiConfigured } from "@/server/ai/provider";
import { searchProvider, searchWeb } from "@/server/leads/web-search";
import { safeFetch } from "@/server/leads/crawler";
import { sendPush } from "@/server/tasks/notifications";
import { fromAdzuna, fromRemotive, fromUsajobs, isPostingUrl, normalizeJobUrl, searchRoles, skillFit, titleRelevance, type Found } from "@/lib/jobs/sources";
import { canadianProvinces, fromJobBank, jobBankFeedUrl, type Lmia } from "@/lib/jobs/jobbank";
import { postingFromApi } from "./fetch-posting";
import { fromAlertEmails, fromSocialPosts } from "./social";
import { readCvForSearch, scoreMatch } from "./ai";

/**
 * Job discovery: finds openings for your target roles and the roles your CV
 * fits, in your locations, ranks them by title and CV skills, scores the most relevant against your CV, and parks them in "Discover" until you
 * save or dismiss them. Nothing is applied to.
 *
 * Sources
 * - Company job boards (Greenhouse, Lever, Ashby) found via your web search
 *   key (Tavily / Serper / Brave), read through their public APIs.
 * - Remotive (remote jobs): no key; at most 2 calls per run and only in the
 *   daily run, per Remotive's terms (≤4/day, credit Remotive, link back).
 * - Job-alert emails (LinkedIn, Indeed…) in the connected mailbox, and public
 *   hiring posts found by web search; see social.ts.
 * - Job Bank (Government of Canada): its RSS feed, no key, LMIA jobs only; only when one of your
 *   locations is in Canada. Requests are 5 s apart, as its robots.txt asks.
 * - Adzuna: ADZUNA_APP_ID + ADZUNA_APP_KEY (ADZUNA_COUNTRY, default "us").
 * - USAJOBS: USAJOBS_API_KEY + USAJOBS_EMAIL (the email you registered with).
 */

const BOARD_SITES = ["boards.greenhouse.io", "job-boards.greenhouse.io", "jobs.lever.co", "jobs.ashbyhq.com"];
const MAX_NEW = 25;
const MAX_FROM_ALERTS = 75;
const MAX_SCORED = 6;

export const discoverySources = () => ({
  boards: !!searchProvider(),
  posts: !!searchProvider() && isAiConfigured(),
  remotive: true,
  adzuna: !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
  usajobs: !!(process.env.USAJOBS_API_KEY && process.env.USAJOBS_EMAIL),
});

async function getJson(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return res.json() as Promise<unknown>;
}

let jobBankFree = 0;
/** One Job Bank feed request every 5 seconds; gives up rather than queue for long. */
async function jobBankFeed(lmia: Lmia, provinces: string[]): Promise<Found[]> {
  const wait = Math.max(0, jobBankFree - Date.now());
  if (wait > 11_000) throw new Error("Job Bank is busy");
  jobBankFree = Date.now() + wait + 5_000;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch(jobBankFeedUrl(lmia, provinces), { headers: { Accept: "application/atom+xml" }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!res.ok) throw new Error(`jobbank.gc.ca ${res.status}`);
  return fromJobBank(await res.text(), lmia);
}

async function fromBoards(roles: string[], place: string): Promise<Found[]> {
  const hits = (await Promise.all(roles.slice(0, 3).map((r) => searchWeb(`"${r}" ${place}`.trim(), 10, BOARD_SITES).catch(() => [])))).flat();
  const urls = [...new Set(hits.map((h) => normalizeJobUrl(h.url)).filter(isPostingUrl))].slice(0, 8);
  const out = await Promise.all(
    urls.map(async (url): Promise<Found | null> => {
      const p = await postingFromApi(url).catch(() => null);
      if (!p?.title) return null;
      const company = p.company ?? new URL(url).pathname.split("/").filter(Boolean)[0]?.replace(/[-_]/g, " ") ?? "Unknown company";
      return { url, source: p.source ?? "Job board", title: p.title, company, location: p.location, workMode: p.workMode, salary: p.salary, description: p.description, postedAt: null, closesAt: null };
    }),
  );
  return out.filter((x): x is Found => !!x);
}

const noTerms = { roles: [] as string[], skills: [] as string[] };

/** Roles and skills from the CV. Read by AI once per CV, then kept until the text changes. */
async function cvTerms(db: PrismaClient, p: JobProfile) {
  if (p.cvReadAt) return { roles: p.cvRoles, skills: p.cvSkills };
  if (!isAiConfigured() || p.resumeText.trim().length < 200) return noTerms;
  const t = await readCvForSearch(p.resumeText);
  // Skip the write if the CV was replaced while we were reading it.
  await db.jobProfile.updateMany({ where: { userId: p.userId, resumeText: p.resumeText }, data: { cvRoles: t.roles, cvSkills: t.skills, cvReadAt: new Date() } });
  return t;
}

export type RunResult = { found: number; added: number; scored: number; errors: string[]; skipped?: string };

export async function runJobDiscovery(db: PrismaClient, userId: string, opts: { scheduled: boolean; remotive: { left: number }; deadline: number }): Promise<RunResult> {
  const profile = await db.jobProfile.findUnique({ where: { userId } });
  const none = { found: 0, added: 0, scored: 0, errors: [] };
  if (!profile) return { ...none, skipped: "Add your CV or target roles first (My CV)." };
  const errors: string[] = [];
  const cv = profile.discoverFromCv ? await cvTerms(db, profile).catch((e: Error) => (errors.push(`CV: ${e.message}`.slice(0, 120)), noTerms)) : noTerms;
  const wanted = [...profile.targetRoles, ...cv.roles];
  const roles = searchRoles(profile.targetRoles, cv.roles);
  if (!roles.length) {
    // Count it as today's check, so profiles with nothing to search don't hold up the daily queue.
    if (opts.scheduled) await db.jobProfile.update({ where: { userId }, data: { lastDiscoveredAt: new Date() } });
    return { ...none, errors, skipped: errors.length ? "Couldn't read your CV just now. Try again, or add target roles in My CV." : "Add your CV or target roles first (My CV)." };
  }
  const place = profile.remoteOnly ? "remote" : (profile.locations[0] ?? "");
  const remoteFriendly = profile.remoteOnly || !profile.locations.length || profile.locations.some((l) => /remote|anywhere/i.test(l));
  const src = discoverySources();
  const tasks: Promise<Found[]>[] = [];

  if (src.boards) tasks.push(fromBoards(roles, place));
  if (src.posts && profile.discoverFromPosts) tasks.push(fromSocialPosts(roles, place));
  const alertsTask = profile.discoverFromAlerts
    ? fromAlertEmails(db, profile).catch((e: Error) => ({ jobs: [] as Found[], read: [] as string[], errors: [`Alerts: ${e.message}`.slice(0, 120)] }))
    : Promise.resolve({ jobs: [] as Found[], read: [] as string[], errors: [] as string[] });
  if (opts.scheduled && remoteFriendly && opts.remotive.left > 0) {
    opts.remotive.left--;
    tasks.push(getJson(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(roles[0]!)}&limit=40`).then((j) => fromRemotive(j as Parameters<typeof fromRemotive>[0])));
  }
  // The feed doesn't say which jobs are remote, so it's skipped for "remote only".
  const provinces = profile.remoteOnly ? null : canadianProvinces(profile.locations);
  if (provinces) tasks.push(jobBankFeed("approved", provinces), jobBankFeed("requested", provinces));
  if (src.adzuna) {
    const country = (process.env.ADZUNA_COUNTRY ?? "us").toLowerCase();
    for (const r of roles.slice(0, 3)) {
      const qs = new URLSearchParams({ app_id: process.env.ADZUNA_APP_ID!, app_key: process.env.ADZUNA_APP_KEY!, what: profile.remoteOnly ? `${r} remote` : r, results_per_page: "20", max_days_old: "14", "content-type": "application/json" });
      if (!profile.remoteOnly && profile.locations[0]) qs.set("where", profile.locations[0]);
      tasks.push(getJson(`https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?${qs}`).then((j) => fromAdzuna(j as Parameters<typeof fromAdzuna>[0])));
    }
  }
  if (src.usajobs) {
    const qs = new URLSearchParams({ Keyword: roles[0]!, ResultsPerPage: "25", DatePosted: "14" });
    if (profile.remoteOnly) qs.set("RemoteIndicator", "True");
    else if (profile.locations[0]) qs.set("LocationName", profile.locations[0]);
    tasks.push(
      getJson(`https://data.usajobs.gov/api/search?${qs}`, { Host: "data.usajobs.gov", "User-Agent": process.env.USAJOBS_EMAIL!, "Authorization-Key": process.env.USAJOBS_API_KEY! }).then((j) => fromUsajobs(j as Parameters<typeof fromUsajobs>[0])),
    );
  }

  const [settled, alerts] = await Promise.all([Promise.allSettled(tasks), alertsTask]);
  errors.push(...alerts.errors);
  const alertUrls = new Set(alerts.jobs.map((j) => normalizeJobUrl(j.url)));
  const found = alerts.jobs.concat(settled.flatMap((s) => (s.status === "fulfilled" ? s.value : (errors.push(String((s.reason as Error)?.message ?? s.reason).slice(0, 120)), []))));

  // Keep fresh, relevant, new ones.
  const monthAgo = Date.now() - 30 * 86400_000;
  const [known, applied] = await Promise.all([
    db.jobDiscovery.findMany({ where: { userId }, select: { url: true } }),
    db.jobApplication.findMany({ where: { userId, url: { not: null } }, select: { url: true } }),
  ]);
  const seen = new Set([...known.map((k) => k.url), ...applied.map((a) => normalizeJobUrl(a.url!))]);
  const ranked = found
    .map((f) => ({ ...f, url: normalizeJobUrl(f.url), rel: titleRelevance(f.title, wanted), fit: skillFit(`${f.title}\n${f.description ?? ""}`, cv.skills) }))
    .filter((f) => f.url.startsWith("http") && f.title && (alertUrls.has(f.url) || f.rel >= 0.34)) // you chose the alerts, so those all count
    .filter((f) => !f.postedAt || f.postedAt.getTime() >= monthAgo)
    .filter((f) => !f.closesAt || f.closesAt.getTime() > Date.now())
    .filter((f) => !profile.remoteOnly || f.workMode === "Remote" || /remote/i.test(f.location ?? ""))
    .filter((f) => (seen.has(f.url) ? false : (seen.add(f.url), true)))
    .sort((a, b) => b.rel + b.fit - (a.rel + a.fit) || (b.postedAt?.getTime() ?? 0) - (a.postedAt?.getTime() ?? 0));
  const fresh = [...ranked.filter((f) => !alertUrls.has(f.url)).slice(0, MAX_NEW), ...ranked.filter((f) => alertUrls.has(f.url)).slice(0, MAX_FROM_ALERTS)];

  const { count: added } = await db.jobDiscovery.createMany({
    data: fresh.map(({ rel: _r, fit: _f, ...f }) => ({
      userId,
      url: f.url.slice(0, 1000),
      source: f.source.slice(0, 60),
      title: f.title.slice(0, 200),
      company: f.company.slice(0, 160),
      location: f.location,
      workMode: f.workMode,
      salary: f.salary,
      description: f.description,
      postedAt: f.postedAt,
      closesAt: f.closesAt,
    })),
    skipDuplicates: true,
  });

  // Score the most relevant new ones against the CV while time allows.
  // Alerts and post previews are too short to judge a fit from.
  const scorable = fresh.filter((f) => (f.description?.length ?? 0) >= 150 && !f.source.endsWith(" post"));
  let scored = 0;
  if (isAiConfigured() && profile.resumeText.trim().length >= 200 && scorable.length) {
    const rows = await db.jobDiscovery.findMany({ where: { userId, url: { in: scorable.slice(0, MAX_SCORED).map((f) => f.url) }, matchScore: null }, select: { id: true, title: true, company: true, location: true, description: true } });
    await Promise.all(
      rows
        .filter((r) => (r.description?.length ?? 0) >= 150)
        .map(async (r) => {
          if (Date.now() > opts.deadline - 8000) return;
          try {
            const m = await scoreMatch(profile.resumeText, r);
            await db.jobDiscovery.update({ where: { id: r.id }, data: { matchScore: m.score, matchSummary: m.summary, keywordsMatched: m.matched, keywordsMissing: m.missing } });
            scored++;
          } catch {
            /* scored on demand later */
          }
        }),
    );
  }
  await db.jobProfile.update({ where: { userId }, data: { lastDiscoveredAt: new Date(), ...(alerts.read.length ? { alertEmailsRead: [...alerts.read, ...profile.alertEmailsRead].slice(0, 200) } : {}) } });
  return { found: found.length, added, scored, errors };
}

/** Daily run for everyone who has it switched on (called from the daily cron). */
export async function discoverForAll(db: PrismaClient, deadline: number) {
  const dueBefore = new Date(Date.now() - 20 * 3600_000);
  const profiles = await db.jobProfile.findMany({
    where: { 
      discoverEnabled: true,
      AND: [
        { OR: [{ targetRoles: { isEmpty: false } }, { discoverFromCv: true, resumeText: { not: "" } }] },
        { OR: [{ lastDiscoveredAt: null }, { lastDiscoveredAt: { lt: dueBefore } }] },
      ],
    },
    orderBy: { lastDiscoveredAt: { sort: "asc", nulls: "first" } },
    take: 20,
    select: { userId: true },
  });
  const remotive = { left: 2 };
  const results: { userId: string; added: number; scored: number }[] = [];
  for (const { userId } of profiles) {
    if (Date.now() > deadline - 20_000) break;
    const r = await runJobDiscovery(db, userId, { scheduled: true, remotive, deadline }).catch(() => null);
    if (!r) continue;
    results.push({ userId, added: r.added, scored: r.scored });
    if (r.added) {
      const strong = await db.jobDiscovery.count({ where: { userId, status: "new", matchScore: { gte: 70 }, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
      await sendPush(db, userId, {
        title: strong ? `${strong} strong job ${strong === 1 ? "match" : "matches"}` : `${r.added} new ${r.added === 1 ? "job" : "jobs"} found`,
        body: strong ? "New openings that fit your CV are waiting in Jobs → Discover." : "Review them in Jobs → Discover.",
        url: "/jobs?view=discover",
        tag: "job-discovery",
      }).catch(() => null);
    }
  }
  // Tidy: forget unsaved finds after 45 days.
  await db.jobDiscovery.deleteMany({ where: { status: { in: ["new", "dismissed"] }, createdAt: { lt: new Date(Date.now() - 45 * 86400_000) } } });
  return results;
}
