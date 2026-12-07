import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@prisma/client";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { isAiConfigured } from "@/server/ai/provider";
import { fetchAllowed } from "@/server/leads/crawler";
import { htmlToText, pageTitle } from "@/lib/leads/web";
import { boardOf } from "@/lib/jobs/posting";
import { normalizeJobUrl } from "@/lib/jobs/sources";
import { parseIsoDate } from "@/lib/scholarships/core";
import { adaptEssay, extractScholarship, writeEssay, type EssayKind } from "@/server/scholarships/ai";
import { runScholarshipDiscovery, scholarshipData, scholarshipSources } from "@/server/scholarships/discover";

const stage = z.enum(["found", "saved", "preparing", "applied", "shortlisted", "awarded", "rejected", "withdrawn", "dismissed"]);
const essayKind = z.enum(["personal_statement", "motivation_letter", "essay", "recommendation_request"]);
const str = (n: number) => z.string().trim().max(n);
const optStr = (n: number) => str(n).nullish().transform((v) => (v ? v : null));
const list = (n: number) => z.array(z.string().trim().min(1).max(80)).max(n);
const MANUAL_RUNS_PER_DAY = 3;
const today = () => new Date().toISOString().slice(0, 10);
const LABEL: Record<string, string> = { found: "Found", saved: "Saved", preparing: "Preparing", applied: "Applied", shortlisted: "Shortlisted", awarded: "Awarded", rejected: "Not selected", withdrawn: "Withdrawn", dismissed: "Dismissed" };

const listSelect = {
  id: true,
  url: true,
  source: true,
  title: true,
  provider: true,
  amount: true,
  funding: true,
  levels: true,
  fields: true,
  hostCountries: true,
  eligibility: true,
  deadline: true,
  deadlineNote: true,
  summary: true,
  requirements: true,
  essayPrompts: true,
  stage: true,
  matchScore: true,
  eligible: true,
  matchSummary: true,
  appliedAt: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { essays: true } },
} satisfies Prisma.ScholarshipSelect;

async function owned(db: PrismaClient, userId: string, id: string) {
  const s = await db.scholarship.findFirst({ where: { id, userId } });
  if (!s) throw new TRPCError({ code: "NOT_FOUND", message: "Scholarship not found" });
  return s;
}
const log = (db: PrismaClient, scholarshipId: string, action: string, summary: string) => db.scholarshipActivity.create({ data: { scholarshipId, action, summary: summary.slice(0, 500) } });

async function requireProfile(db: PrismaClient, userId: string, needBackground: boolean) {
  if (!isAiConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "AI isn't configured." });
  const p = await db.scholarshipProfile.findUnique({ where: { userId } });
  if (!p) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your profile first (My profile)." });
  if (needBackground && p.background.trim().length < 200) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Add your background or CV to your profile first." });
  return p;
}

export const scholarshipsRouter = createTRPCRouter({
  overview: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.id;
    const [items, profile, essays] = await Promise.all([
      ctx.db.scholarship.findMany({ where: { userId, stage: { not: "dismissed" } }, orderBy: [{ updatedAt: "desc" }], take: 1000, select: listSelect }),
      ctx.db.scholarshipProfile.findUnique({ where: { userId } }),
      ctx.db.scholarshipEssay.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: 200, select: { id: true, title: true, kind: true, prompt: true, scholarshipId: true, updatedAt: true } }),
    ]);
    return {
      items,
      essays,
      profile: profile
        ? {
            nationality: profile.nationality,
            residence: profile.residence,
            levels: profile.levels,
            fields: profile.fields,
            studyCountries: profile.studyCountries,
            fullFundingOnly: profile.fullFundingOnly,
            discoverEnabled: profile.discoverEnabled,
            lastDiscoveredAt: profile.lastDiscoveredAt,
            hasBackground: profile.background.trim().length >= 200,
            runsLeft: Math.max(0, MANUAL_RUNS_PER_DAY - (profile.discoverDay === today() ? profile.discoverRuns : 0)),
          }
        : null,
      sources: scholarshipSources(),
      aiConfigured: isAiConfigured(),
    };
  }),

  profile: protectedProcedure.query(({ ctx }) => ctx.db.scholarshipProfile.findUnique({ where: { userId: ctx.auth.id } })),

  saveProfile: protectedProcedure
    .input(
      z.object({
        background: str(60_000),
        nationality: optStr(80),
        residence: optStr(80),
        levels: list(8),
        fields: list(12),
        studyCountries: list(12),
        fullFundingOnly: z.boolean(),
        discoverEnabled: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.scholarshipProfile.upsert({ where: { userId: ctx.auth.id }, create: { userId: ctx.auth.id, ...input }, update: input, select: { userId: true } }),
    ),

  discoverNow: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.auth.id;
    const p = await ctx.db.scholarshipProfile.findUnique({ where: { userId }, select: { discoverDay: true, discoverRuns: true } });
    if (!p) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your profile first (My profile)." });
    const used = p.discoverDay === today() ? p.discoverRuns : 0;
    if (used >= MANUAL_RUNS_PER_DAY) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "You've searched 3 times today. New scholarships also arrive automatically every day." });
    await ctx.db.scholarshipProfile.update({ where: { userId }, data: { discoverDay: today(), discoverRuns: used + 1 } });
    return runScholarshipDiscovery(ctx.db, userId, { deadline: Date.now() + 50_000 });
  }),

  get: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const s = await ctx.db.scholarship.findFirst({
      where: { id: input.id, userId: ctx.auth.id },
      select: { ...listSelect, essays: { orderBy: { updatedAt: "desc" } }, activity: { orderBy: { createdAt: "desc" }, take: 40 } },
    });
    if (!s) throw new TRPCError({ code: "NOT_FOUND", message: "Scholarship not found" });
    return s;
  }),

  /** Paste a scholarship link: read the page (robots.txt respected) and extract it with AI. */
  addFromUrl: protectedProcedure.input(z.object({ url: z.string().trim().url().max(1000) })).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.id;
    if (!isAiConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "AI isn't configured." });
    const url = normalizeJobUrl(input.url);
    if (await ctx.db.scholarship.findUnique({ where: { userId_url: { userId, url } } })) throw new TRPCError({ code: "CONFLICT", message: "That scholarship is already in your list." });
    const page = await fetchAllowed(url);
    if (!page) throw new TRPCError({ code: "BAD_REQUEST", message: "Couldn't open that page. Add it by hand instead." });
    if (page.blocked) throw new TRPCError({ code: "BAD_REQUEST", message: "That site asks automated tools not to read its pages. Add it by hand instead." });
    const profile = await ctx.db.scholarshipProfile.findUnique({ where: { userId } });
    const text = htmlToText(page.body, 16_000);
    const x = await extractScholarship({ url, title: pageTitle(page.body) ?? url, text }, profile);
    if (!x.isScholarship) throw new TRPCError({ code: "BAD_REQUEST", message: "That page doesn't look like a single scholarship. Try the scholarship's own page." });
    const s = await ctx.db.scholarship.create({ data: { ...scholarshipData(userId, url, boardOf(url) ?? "Link", x, parseIsoDate(x.deadline), text), stage: "saved" }, select: listSelect });
    await log(ctx.db, s.id, "created", "Added from a link");
    return s;
  }),

  create: protectedProcedure
    .input(z.object({ title: str(300).min(1), provider: optStr(200), url: z.string().trim().url().max(1000).nullish(), amount: optStr(300), deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(), notes: optStr(20_000) }))
    .mutation(async ({ ctx, input }) => {
      const s = await ctx.db.scholarship.create({
        data: {
          userId: ctx.auth.id,
          url: input.url ? normalizeJobUrl(input.url) : `manual:${crypto.randomUUID()}`,
          source: "Added by hand",
          title: input.title,
          provider: input.provider,
          amount: input.amount,
          deadline: parseIsoDate(input.deadline),
          notes: input.notes,
          stage: "saved",
        },
        select: listSelect,
      });
      await log(ctx.db, s.id, "created", "Added by hand");
      return s;
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        stage: stage.optional(),
        notes: optStr(20_000).optional(),
        deadline: z.coerce.date().nullish(),
        requirements: z.array(z.object({ text: str(300).min(1), done: z.boolean() })).max(30).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const before = await owned(ctx.db, ctx.auth.id, id);
      const s = await ctx.db.scholarship.update({
        where: { id },
        data: { ...data, ...(data.stage === "applied" && !before.appliedAt ? { appliedAt: new Date() } : {}), ...(data.deadline !== undefined ? { deadlineRemindedAt: null } : {}) },
        select: listSelect,
      });
      if (data.stage && data.stage !== before.stage) await log(ctx.db, id, "stage", `${LABEL[before.stage]} → ${LABEL[data.stage]}`);
      return s;
    }),

  dismiss: protectedProcedure.input(z.object({ ids: z.array(z.string()).min(1).max(200) })).mutation(async ({ ctx, input }) => {
    const { count } = await ctx.db.scholarship.updateMany({ where: { id: { in: input.ids }, userId: ctx.auth.id, stage: "found" }, data: { stage: "dismissed" } });
    return { count };
  }),

  remove: protectedProcedure.input(z.object({ ids: z.array(z.string()).min(1).max(200) })).mutation(async ({ ctx, input }) => {
    const { count } = await ctx.db.scholarship.deleteMany({ where: { id: { in: input.ids }, userId: ctx.auth.id } });
    return { count };
  }),

  /** Re-check fit after the profile changed. */
  rescore: protectedProcedure.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    const profile = await requireProfile(ctx.db, ctx.auth.id, false);
    const s = await owned(ctx.db, ctx.auth.id, input.id);
    const x = await extractScholarship({ url: s.url, title: s.title, text: s.description ?? `${s.title}\n${s.summary ?? ""}\n${s.eligibility ?? ""}` }, profile);
    return ctx.db.scholarship.update({ where: { id: s.id }, data: { matchScore: x.matchScore, eligible: x.eligible, matchSummary: x.matchReason.slice(0, 2000) }, select: listSelect });
  }),

  /** Write a new essay, or adapt one from the library (fromEssayId) for this scholarship. */
  writeEssay: protectedProcedure
    .input(z.object({ scholarshipId: z.string().nullish(), kind: essayKind, prompt: optStr(2000), instructions: str(800).optional(), fromEssayId: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.auth.id;
      const profile = await requireProfile(ctx.db, userId, true);
      const s = input.scholarshipId ? await owned(ctx.db, userId, input.scholarshipId) : null;
      const target = s ? { title: s.title, provider: s.provider, summary: s.summary, eligibility: s.eligibility, deadline: s.deadline } : null;
      const count = await ctx.db.scholarshipEssay.count({ where: { userId } });
      if (count >= 200) throw new TRPCError({ code: "BAD_REQUEST", message: "Your essay library is full (200). Delete some first." });
      let content: string;
      if (input.fromEssayId) {
        const from = await ctx.db.scholarshipEssay.findFirst({ where: { id: input.fromEssayId, userId } });
        if (!from) throw new TRPCError({ code: "NOT_FOUND", message: "Essay not found" });
        content = await adaptEssay(profile, from.content, target, input.prompt, input.instructions);
      } else {
        content = await writeEssay(input.kind as EssayKind, profile, target, input.prompt, input.instructions);
      }
      const kindName = { personal_statement: "Personal statement", motivation_letter: "Motivation letter", essay: "Essay", recommendation_request: "Recommendation request" }[input.kind];
      const essay = await ctx.db.scholarshipEssay.create({
        data: { userId, scholarshipId: s?.id ?? null, kind: input.kind, title: `${kindName}${s ? `: ${s.title}` : ""}`.slice(0, 200), prompt: input.prompt, content },
      });
      if (s) await log(ctx.db, s.id, "essay", `${input.fromEssayId ? "Adapted" : "Wrote"} “${essay.title}”`);
      return essay;
    }),

  getEssay: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const e = await ctx.db.scholarshipEssay.findFirst({ where: { id: input.id, userId: ctx.auth.id } });
    if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Essay not found" });
    return e;
  }),

  saveEssay: protectedProcedure.input(z.object({ id: z.string(), title: str(200).min(1), content: str(60_000) })).mutation(async ({ ctx, input }) => {
    const e = await ctx.db.scholarshipEssay.findFirst({ where: { id: input.id, userId: ctx.auth.id } });
    if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Essay not found" });
    return ctx.db.scholarshipEssay.update({ where: { id: e.id }, data: { title: input.title, content: input.content } });
  }),

  deleteEssay: protectedProcedure.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    await ctx.db.scholarshipEssay.deleteMany({ where: { id: input.id, userId: ctx.auth.id } });
    return { ok: true };
  }),
});
