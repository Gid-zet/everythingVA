/**
 * Scholarship helpers (pure; tested): reading RSS feeds, skipping roundup
 * posts, deadline status (expired offers are dropped, rolling ones kept),
 * a cheap relevance pre-filter, and the combined filters the UI applies.
 */
import { decodeEntities, htmlToText } from "../leads/web";

export type FeedItem = { title: string; url: string; publishedAt: Date | null; summary: string };

/** RSS 2.0 / Atom items (WordPress feeds and most others). */
export function parseFeed(xml: string): FeedItem[] {
  const strip = (s: string) => decodeEntities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).trim();
  const tag = (block: string, name: string) => block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  return items
    .map((b) => {
      const atomLink = b.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1];
      const url = strip(tag(b, "link")) || atomLink || "";
      const date = strip(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated"));
      const d = date ? new Date(date) : null;
      const raw = strip(tag(b, "content:encoded") || tag(b, "description") || tag(b, "summary"));
      return {
        title: htmlToText(strip(tag(b, "title")), 300),
        url: url.trim(),
        publishedAt: d && !Number.isNaN(d.getTime()) ? d : null,
        summary: htmlToText(raw, 1500),
      };
    })
    .filter((i) => i.title && /^https?:\/\//.test(i.url));
}

/** "Top 10 scholarships in…", "New scholarships in…": lists, not one scholarship. */
export function isRoundup(title: string) {
  return /\b(top|best)\s+\d+|^\d+\+?\s|\b(new|latest|list of|round-?up|weekly|monthly)\b.*\bscholarships\b|\bscholarships\s+(in|for)\s+[a-z ,]+and\b/i.test(title);
}

export type DeadlineStatus = { kind: "open" | "closing" | "expired" | "rolling" | "unknown"; days: number | null };

/** Days until the deadline (end of that day), closing = within 14 days. */
export function deadlineStatus(deadline: Date | string | null, note: string | null | undefined, now: Date): DeadlineStatus {
  if (!deadline) return { kind: note && /rolling|ongoing|open all year|varies/i.test(note) ? "rolling" : "unknown", days: null };
  const end = new Date(deadline);
  end.setUTCHours(23, 59, 59, 999);
  const days = Math.ceil((end.getTime() - now.getTime()) / 86400_000);
  if (days < 0) return { kind: "expired", days };
  return { kind: days <= 14 ? "closing" : "open", days };
}

/** A date the AI read off a page, only if it is a real ISO date. */
export function parseIsoDate(v: string | null | undefined) {
  if (!v || !/^\d{4}-\d{2}-\d{2}/.test(v)) return null;
  const d = new Date(`${v.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !["and", "for", "the", "with", "scholarship", "scholarships", "programme", "program", "fully", "funded"].includes(w));

const LEVEL_WORDS: Record<string, RegExp> = {
  bachelors: /\b(bachelor|undergraduate|undergrad|bsc|ba)\b/i,
  masters: /\b(master|masters|msc|mba|ma|postgraduate|graduate)\b/i,
  phd: /\b(phd|doctoral|doctorate|postdoc)\b/i,
  "short course": /\b(short course|certificate|training|summer school)\b/i,
  fellowship: /\b(fellowship|fellows)\b/i,
};

/**
 * 0–1 cheap relevance before spending AI on a page: the level and fields
 * you want, the countries you'd study in. Unknown profile parts count as a match.
 */
export function relevance(text: string, p: { levels: string[]; fields: string[]; studyCountries: string[] }) {
  const t = ` ${text.toLowerCase()} `;
  const levelHit = !p.levels.length || p.levels.some((l) => (LEVEL_WORDS[l.toLowerCase()] ?? new RegExp(`\\b${l.toLowerCase()}\\b`)).test(t));
  const fieldWords = p.fields.flatMap(words);
  const fieldHit = !fieldWords.length || fieldWords.some((w) => t.includes(w)) || /\b(all fields|any field|any subject|all subjects)\b/.test(t);
  const countryHit = !p.studyCountries.length || p.studyCountries.some((c) => t.includes(c.toLowerCase())) || /\b(any country|worldwide|international)\b/.test(t);
  return (Number(levelHit) * 0.45 + Number(fieldHit) * 0.35 + Number(countryHit) * 0.2);
}

export type Filters = {
  q?: string;
  level?: string;
  funding?: "Full" | "Partial" | "";
  country?: string;
  closingWithin?: number; // days
  minMatch?: number;
  eligibleOnly?: boolean;
};

type Filterable = {
  title: string;
  provider: string | null;
  levels: string[];
  fields: string[];
  hostCountries: string[];
  funding: string | null;
  deadline: Date | string | null;
  deadlineNote: string | null;
  matchScore: number | null;
  eligible: string | null;
};

/** Bold.org-style combined filters: every set filter must match. */
export function applyFilters<T extends Filterable>(items: T[], f: Filters, now: Date) {
  const q = f.q?.trim().toLowerCase();
  return items.filter((s) => {
    if (q && ![s.title, s.provider, ...s.fields, ...s.hostCountries].some((v) => v?.toLowerCase().includes(q))) return false;
    if (f.level && !s.levels.some((l) => l.toLowerCase() === f.level!.toLowerCase())) return false;
    if (f.funding && s.funding !== f.funding) return false;
    if (f.country && !s.hostCountries.some((c) => c.toLowerCase().includes(f.country!.toLowerCase()))) return false;
    if (f.minMatch && (s.matchScore ?? -1) < f.minMatch) return false;
    if (f.eligibleOnly && s.eligible === "no") return false;
    if (f.closingWithin) {
      const st = deadlineStatus(s.deadline, s.deadlineNote, now);
      if (st.days === null || st.days < 0 || st.days > f.closingWithin) return false;
    }
    return true;
  });
}
