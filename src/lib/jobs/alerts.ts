/**
 * Jobs from the alert emails job sites already send you, and from public
 * social posts found by web search (pure; tested). Nothing here signs in to or
 * fetches a social site: alerts come from your own mailbox, posts from the
 * search engine's results, and both link to the original.
 */
import { htmlToText } from "../leads/web";

const SITES: { root: string; name: string }[] = [
  { root: "linkedin.com", name: "LinkedIn" },
  { root: "indeed.com", name: "Indeed" },
  { root: "indeedemail.com", name: "Indeed" },
  { root: "glassdoor.com", name: "Glassdoor" },
  { root: "ziprecruiter.com", name: "ZipRecruiter" },
  { root: "jobberman.com", name: "Jobberman" },
  { root: "jobberman.com.gh", name: "Jobberman" },
  { root: "jobbank.gc.ca", name: "Job Bank Canada" },
  { root: "monster.com", name: "Monster" },
  { root: "reed.co.uk", name: "Reed" },
  { root: "totaljobs.com", name: "Totaljobs" },
];
export const ALERT_DOMAINS = SITES.map((s) => s.root);

const under = (host: string, root: string) => host === root || host.endsWith(`.${root}`);
const siteOf = (host: string) => SITES.find((s) => under(host.toLowerCase(), s.root)) ?? null;

/** The job site behind an alert email, or null if it's some other mail (applications, messages, news). */
export function alertSite(from: string, subject: string): string | null {
  const [local = "", host = ""] = from.toLowerCase().split("@");
  const site = siteOf(host);
  if (!site) return null;
  if (/\b(your application|you applied|application (was|has been)|interview|invoice|password|security|verify)\b/i.test(subject)) return null;
  if (/job.?alert|alert/.test(local)) return site.name;
  // LinkedIn also mails about people and posts; only its job senders count.
  if (site.name === "LinkedIn") return /^jobs?[-_]/.test(local) ? site.name : null;
  return /\b(jobs?|roles?|vacanc(y|ies)|hiring|openings?|positions?)\b/i.test(subject) ? site.name : null;
}

const unescapeUrl = (s: string) => s.replace(/&amp;/gi, "&").replace(/&#x3d;|&#61;/gi, "=").trim();

/** A link in an alert email → a clean link to that one job, or null if it isn't one. */
export function alertJobUrl(href: string, site: string): string | null {
  let u: URL;
  try {
    u = new URL(unescapeUrl(href));
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const from = siteOf(u.hostname);
  if (from?.name !== site) return null;
  if (site === "LinkedIn") {
    const id = u.pathname.match(/^\/(?:comm\/)?jobs\/view\/(?:[^/]*-)?(\d{6,})\/?$/)?.[1];
    return id ? `https://www.linkedin.com/jobs/view/${id}` : null;
  }
  if (site === "Job Bank Canada") {
    const id = u.pathname.match(/\/jobposting\/(\d+)/)?.[1];
    return id ? `https://www.jobbank.gc.ca/jobsearch/jobposting/${id}` : null;
  }
  const jk = site === "Indeed" ? u.searchParams.get("jk") : null;
  if (jk && /^[0-9a-f]{8,32}$/i.test(jk)) return `https://${under(u.hostname, "indeed.com") && !/^(cts|click|engage)\./.test(u.hostname) ? u.hostname : "www.indeed.com"}/viewjob?jk=${jk}`;
  if (/unsubscribe|preferences|settings|privacy|help|terms/i.test(u.pathname) || u.pathname === "/") return null;
  u.hash = "";
  return u.href.length <= 900 ? u.href : null;
}

/**
 * The email as text, with each job link shown as a number: "HR Manager [2]".
 * AI answers with numbers, so the links we save always come from the email.
 */
export function alertText(html: string, site: string) {
  const links: string[] = [];
  const marked = html.replace(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (_m, a: string | undefined, b: string | undefined, inner: string) => {
    const url = alertJobUrl(a ?? b ?? "", site);
    if (!url || /unsubscribe|manage (your )?alerts?|see all|view all|privacy/i.test(inner)) return ` ${inner} `;
    let i = links.indexOf(url);
    if (i < 0) i = links.push(url) - 1;
    return ` ${inner} [${i + 1}] `;
  });
  return { text: htmlToText(marked, 14_000), links };
}

export type Network = "LinkedIn" | "X" | "Instagram";
export const SOCIAL_SITES = ["linkedin.com/posts", "x.com", "instagram.com/p"];

/** Is this search result one public post? Profiles, hashtags and home pages aren't. */
export function socialPost(url: string): { network: Network; url: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (under(host, "linkedin.com") && /^\/(posts\/[^/]+|feed\/update\/[^/]+)\/?$/.test(u.pathname)) return { network: "LinkedIn", url: `https://www.linkedin.com${u.pathname.replace(/\/$/, "")}` };
  if (under(host, "x.com") || under(host, "twitter.com")) {
    const m = u.pathname.match(/^\/(\w{1,20})\/status\/(\d+)/);
    return m ? { network: "X", url: `https://x.com/${m[1]}/status/${m[2]}` } : null;
  }
  if (under(host, "instagram.com")) {
    const m = u.pathname.match(/^\/(?:[\w.]+\/)?(p|reel)\/([\w-]+)/);
    return m ? { network: "Instagram", url: `https://www.instagram.com/${m[1]}/${m[2]}` } : null;
  }
  return null;
}

/** Does the text really contain most of this title's words? (AI output check.) */
export function mentions(text: string, title: string) {
  const w = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(Boolean);
  const have = new Set(w(text));
  const want = w(title);
  return want.length > 0 && want.filter((x) => have.has(x)).length / want.length >= 0.6;
}
