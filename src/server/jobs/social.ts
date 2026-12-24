import "server-only";
import type { JobProfile, PrismaClient } from "@prisma/client";
import { isAiConfigured } from "@/server/ai/provider";
import { searchProvider, searchWeb } from "@/server/leads/web-search";
import { ALERT_DOMAINS, SOCIAL_SITES, alertSite, alertText, mentions, socialPost } from "@/lib/jobs/alerts";
import type { Found } from "@/lib/jobs/sources";
import { readAlertJobs, readHiringPosts } from "./ai";

/**
 * Jobs from job-alert emails (LinkedIn, Indeed…) in the connected mailbox and
 * from public "we're hiring" posts. Social sites forbid automated reading of
 * feeds, so we never sign in to them or fetch their pages.
 */

const EMAILS_PER_RUN = 5;
const DAY = 86400_000;

/** Unread-by-us alert emails from the last two weeks → jobs. `read` lists the emails to remember once the jobs are saved. */
export async function fromAlertEmails(db: PrismaClient, p: Pick<JobProfile, "userId" | "alertEmailsRead">): Promise<{ jobs: Found[]; read: string[]; errors: string[] }> {
  if (!isAiConfigured()) return { jobs: [], read: [], errors: [] };
  const emails = await db.email.findMany({
    where: {
      thread: { account: { userId: p.userId } },
      id: { notIn: p.alertEmailsRead },
      emailLabel: "inbox",
      NOT: { sysLabels: { hasSome: ["junk", "trash"] } },
      sentAt: { gte: new Date(Date.now() - 14 * DAY) },
      OR: ALERT_DOMAINS.flatMap((d) => [`@${d}`, `.${d}`]).map((end) => ({ from: { address: { endsWith: end, mode: "insensitive" as const } } })),
    },
    orderBy: { sentAt: "desc" },
    take: 60,
    select: { id: true, subject: true, sentAt: true, from: { select: { address: true } } },
  });
  const alerts = emails.flatMap((e) => {
    const site = alertSite(e.from.address, e.subject);
    return site ? [{ ...e, site }] : [];
  }).slice(0, EMAILS_PER_RUN);

  const jobs: Found[] = [];
  const read: string[] = [];
  const errors: string[] = [];
  await Promise.all(
    alerts.map(async (e) => {
      try {
        const body = (await db.email.findUnique({ where: { id: e.id }, select: { body: true } }))?.body ?? "";
        const { text, links } = alertText(body, e.site);
        const found = links.length ? await readAlertJobs(text) : [];
        for (const j of found) {
          const url = links[j.link - 1];
          if (!url || !mentions(text, j.title)) continue;
          jobs.push({ url, source: `${e.site} alert`, title: j.title, company: j.company || "Unknown company", location: j.location, workMode: j.workMode, salary: j.salary, description: null, postedAt: e.sentAt, closesAt: null });
        }
        read.push(e.id);
      } catch (err) {
        errors.push(`${e.site} alert: ${(err as Error).message}`.slice(0, 120));
      }
    }),
  );
  return { jobs, read, errors };
}

/** Public hiring posts on LinkedIn, X and Instagram from the past month, as the search engine shows them. */
export async function fromSocialPosts(roles: string[], place: string): Promise<Found[]> {
  if (!searchProvider() || !isAiConfigured()) return [];
  const hits = (await Promise.all(roles.slice(0, 2).map((r) => searchWeb(`hiring "${r}" ${place}`.trim(), 15, SOCIAL_SITES, true)))).flat();
  const posts = new Map<string, { network: string; url: string; text: string }>();
  for (const h of hits) {
    const post = socialPost(h.url);
    if (post && !posts.has(post.url)) posts.set(post.url, { ...post, text: `${h.title}\n${h.snippet}`.trim().slice(0, 900) });
  }
  const list = [...posts.values()].slice(0, 20);
  if (!list.length) return [];
  const picked = await readHiringPosts(list.map((p) => p.text));
  const used = new Set<number>();
  return picked.flatMap((j) => {
    const p = list[j.post - 1];
    if (!p || used.has(j.post) || !mentions(p.text, j.title)) return [];
    used.add(j.post);
    return [{ url: p.url, source: `${p.network} post`, title: j.title, company: j.company || "Unknown company", location: j.location, workMode: j.workMode, salary: null, description: p.text, postedAt: null, closesAt: null }];
  });
}
