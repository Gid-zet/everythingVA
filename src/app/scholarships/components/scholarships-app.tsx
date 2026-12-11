"use client";
import React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "@/components/liquid-glass/glass-toast";
import { Bookmark, CalendarClock, Columns3, ExternalLink, FileText, GraduationCap, ListTodo, Loader2, Mail, Plus, Radar, Search, Settings2, Sparkles, UserRound, X } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { cn } from "@/lib/utils";
import { TasksHeader } from "@/app/tasks/components/tasks-header";
import { MatchRing } from "@/app/jobs/components/jobs-app";
import { applyFilters, deadlineStatus, type Filters } from "@/lib/scholarships/core";
import { BOARD, CLOSED, LEVEL_OPTIONS, STAGES, stageInfo, type Item, type ScholarshipsStore, type Stage } from "./store";
import { ScholarshipSheet } from "./scholarship-sheet";
import { AddDialog, EssaysDialog, ProfileDialog } from "./dialogs";
import { GlassCheckboxField, GlassSelectField } from "@/components/glass/fields";
import { Input } from "@/components/ui/input";

type View = { kind: "discover" } | { kind: "pipeline" } | { kind: "stage"; stage: Stage } | { kind: "closing" } | { kind: "closed" };
const chip = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium ring-1 ring-border hover:bg-muted disabled:opacity-50";

export function DeadlinePill({ s, now }: { s: Pick<Item, "deadline" | "deadlineNote">; now: Date }) {
  const st = deadlineStatus(s.deadline, s.deadlineNote, now);
  if (st.kind === "unknown") return <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">No deadline listed</span>;
  if (st.kind === "rolling") return <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">{s.deadlineNote ?? "Rolling"}</span>;
  const tone =
    st.kind === "expired"
      ? "bg-neutral-200 text-neutral-600 dark:bg-neutral-500/15 dark:text-neutral-300"
      : st.kind === "closing"
        ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
        : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  const date = new Date(s.deadline!).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums", tone)}>
      {st.kind === "expired" ? `Closed ${date}` : st.days === 0 ? "Closes today" : `${date} · ${st.days}d left`}
    </span>
  );
}

function EligiblePill({ e }: { e: string | null }) {
  if (!e || e === "unclear") return <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Eligibility unclear</span>;
  return e === "yes" ? (
    <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Likely eligible</span>
  ) : (
    <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">Probably not eligible</span>
  );
}

export function ScholarshipsApp({ store }: { store: ScholarshipsStore }) {
  const [view, setView] = React.useState<View>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "discover" ? { kind: "discover" } : { kind: "pipeline" },
  );
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState<null | "profile" | "add" | "essays">(null);
  const [filters, setFilters] = React.useState<Filters>({ eligibleOnly: true });
  const [running, setRunning] = React.useState(false);
  const reduce = useReducedMotion();
  const now = new Date();

  const items = store.data?.items ?? [];
  const profile = store.data?.profile ?? null;
  const found = items.filter((i) => i.stage === "found");
  const tracked = items.filter((i) => i.stage !== "found" && i.stage !== "dismissed");
  const active = tracked.filter((i) => !CLOSED.includes(i.stage) && i.stage !== "awarded");
  const closing = active.filter((i) => {
    const st = deadlineStatus(i.deadline, i.deadlineNote, now);
    return st.days !== null && st.days >= 0 && st.days <= 30;
  });
  const awarded = tracked.filter((i) => i.stage === "awarded").length;
  const applied = tracked.filter((i) => ["applied", "shortlisted", "awarded", "rejected"].includes(i.stage)).length;

  const title = view.kind === "discover" ? "Discover" : view.kind === "pipeline" ? "Scholarships" : view.kind === "stage" ? stageInfo(view.stage).label : view.kind === "closing" ? "Closing soon" : "Closed";
  const listed =
    view.kind === "stage"
      ? tracked.filter((i) => i.stage === view.stage)
      : view.kind === "closing"
        ? closing.sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
        : view.kind === "closed"
          ? tracked.filter((i) => CLOSED.includes(i.stage))
          : [];
  const shownFound = applyFilters(found, filters, now).sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  const selected = items.find((i) => i.id === openId) ?? null;

  async function run() {
    setRunning(true);
    const r = await store.discoverNow();
    setRunning(false);
    if (!r) return;
    if (r.note) return toast(r.note);
    toast.success(r.added ? `Found ${r.added} new ${r.added === 1 ? "scholarship" : "scholarships"}` : "No new matching scholarships right now. New ones arrive daily.");
  }

  const setF = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar view={view} setView={setView} found={found.length} tracked={tracked} closing={closing.length} essays={store.data?.essays.length ?? 0} hasProfile={!!profile} onDialog={setDialog} />
      <main className="min-w-0 flex-1 bg-neutral-50 dark:bg-background">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
          <TasksHeader
            label="Scholarships"
            title={title}
            updatedAt={store.updatedAt || undefined}
            refreshing={store.refreshing}
            chips={[
              { label: "new matches", value: found.length, tone: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
              { label: "in progress", value: active.length, tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
              { label: "closing in 30 days", value: closing.length, tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
              { label: "applied", value: applied, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
              { label: "awarded", value: awarded, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
            ]}
            actions={
              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden sm:block">
                  <GlassButton material="tinted" size="sm" onClick={() => setDialog("add")} icon={<Plus />} iconPosition="start" className="bg-card text-foreground ring-1 ring-border">
                    Add
                  </GlassButton>
                </span>
                <GlassButton material="tinted" size="sm" onClick={() => setView({ kind: "discover" })} icon={<Radar />} iconPosition="start" className="bg-foreground text-background">
                  Discover
                </GlassButton>
              </div>
            }
          >
            {!profile && !store.loading && (
              <button onClick={() => setDialog("profile")} className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-card p-3.5 text-left ring-1 ring-border transition hover:ring-foreground/20">
                <span className="flex size-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                  <UserRound className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">Set up your profile</span>
                  <span className="block text-[12px] text-muted-foreground">What and where you want to study, your nationality and your background. Matching, eligibility and essays all start here.</span>
                </span>
              </button>
            )}
            <div className="-mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 md:hidden">
              {(
                [
                  [{ kind: "pipeline" }, "Pipeline"],
                  [{ kind: "discover" }, found.length ? `Discover ${found.length}` : "Discover"],
                  [{ kind: "closing" }, "Closing soon"],
                ] as [View, string][]
              ).map(([v, l]) => (
                <button key={l} onClick={() => setView(v)} className={cn("shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-medium ring-1 ring-border", JSON.stringify(v) === JSON.stringify(view) ? "bg-foreground text-background" : "bg-card")}>
                  {l}
                </button>
              ))}
              <button onClick={() => setDialog("essays")} className="shrink-0 rounded-lg bg-card px-2.5 py-1 text-[12px] font-medium ring-1 ring-border">Essays</button>
              <button onClick={() => setDialog("profile")} className="shrink-0 rounded-lg bg-card px-2.5 py-1 text-[12px] font-medium ring-1 ring-border">Profile</button>
            </div>
          </TasksHeader>

          {store.loading ? (
            <Loader2 className="mx-auto mt-16 size-5 animate-spin text-muted-foreground" />
          ) : view.kind === "discover" ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-card p-4 ring-1 ring-border">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-linear-to-br from-violet-500 to-sky-500 text-white">
                    <GraduationCap className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold">
                      {profile ? `${profile.levels.join(", ") || "Any level"} · ${profile.fields.join(", ") || "any field"}` : "Tell Discover what you want to study"}
                    </p>
                    <p className="text-[12px] text-muted-foreground">
                      {profile
                        ? `${profile.studyCountries.join(", ") || "Any country"}${profile.fullFundingOnly ? " · full funding only" : ""} · ${profile.discoverEnabled ? "checks daily" : "daily checks off"}`
                        : "Set up your profile, then Discover searches scholarship sources every day."}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => setDialog("profile")} className={chip}>
                      <Settings2 className="size-3.5" /> Profile
                    </button>
                    <button disabled={running || !profile || !profile.runsLeft} onClick={run} className="inline-flex items-center gap-1.5 rounded-xl bg-foreground px-3.5 py-2 text-[13px] font-semibold text-background hover:opacity-90 disabled:opacity-50">
                      {running ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {running ? "Searching…" : "Find scholarships now"}
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {profile ? `${profile.runsLeft} manual searches left today · ` : ""}Sources: {store.data?.sources.feeds.join(", ")}
                  {store.data?.sources.webSearch ? ", plus web search of official programmes" : ""}. Expired offers are removed automatically.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
                <div className="relative min-w-[180px] flex-1">
                  <Input start={<Search className="size-4 opacity-60" />} type="search" value={filters.q ?? ""} onChange={(e) => setF({ q: e.target.value })} placeholder="Search name, provider, field, country" className="w-full rounded-xl bg-card py-2 pl-9 pr-3 text-sm outline-hidden ring-1 ring-border focus:ring-foreground/30" />
                </div>
                <GlassSelectField value={filters.level ?? ""} onChange={(e) => setF({ level: e.target.value || undefined })} className="rounded-xl bg-card px-2.5 py-2 text-[13px] ring-1 ring-border" aria-label="Level">
                  <option value="">Any level</option>
                  {LEVEL_OPTIONS.map((l) => (
                    <option key={l} value={l}>
                      {l[0]!.toUpperCase() + l.slice(1)}
                    </option>
                  ))}
                </GlassSelectField>
                <GlassSelectField value={filters.funding ?? ""} onChange={(e) => setF({ funding: (e.target.value || "") as Filters["funding"] })} className="rounded-xl bg-card px-2.5 py-2 text-[13px] ring-1 ring-border" aria-label="Funding">
                  <option value="">Any funding</option>
                  <option value="Full">Fully funded</option>
                  <option value="Partial">Partial</option>
                </GlassSelectField>
                <Input value={filters.country ?? ""} onChange={(e) => setF({ country: e.target.value || undefined })} placeholder="Host country" className="w-32 rounded-xl bg-card px-2.5 py-2 text-[13px] ring-1 ring-border" aria-label="Host country" />
                <GlassSelectField value={filters.closingWithin ?? ""} onChange={(e) => setF({ closingWithin: Number(e.target.value) || undefined })} className="rounded-xl bg-card px-2.5 py-2 text-[13px] ring-1 ring-border" aria-label="Deadline">
                  <option value="">Any deadline</option>
                  <option value="30">Closes within 30 days</option>
                  <option value="90">Within 90 days</option>
                </GlassSelectField>
                <GlassSelectField value={filters.minMatch ?? 0} onChange={(e) => setF({ minMatch: Number(e.target.value) || undefined })} className="rounded-xl bg-card px-2.5 py-2 text-[13px] ring-1 ring-border" aria-label="Match">
                  <option value={0}>Any match</option>
                  <option value={50}>50%+ match</option>
                  <option value={70}>70%+ match</option>
                </GlassSelectField>
                <label className="flex items-center gap-1.5 text-[12px]">
                  <GlassCheckboxField checked={!!filters.eligibleOnly} onChange={(e) => setF({ eligibleOnly: e.target.checked })} className="size-4 accent-foreground" /> Hide ineligible
                </label>
              </div>

              {found.length === 0 ? (
                <div className="rounded-2xl border border-dashed px-6 py-12 text-center">
                  <Radar className="mx-auto size-6 text-muted-foreground/60" />
                  <p className="mt-3 text-sm font-medium">No new scholarships waiting</p>
                  <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">New matches for your profile appear here every day, with eligibility checked and expired offers left out.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12px] text-muted-foreground">
                    {shownFound.length} of {found.length} shown
                  </p>
                  <AnimatePresence initial={false}>
                    {shownFound.map((s) => (
                      <motion.div key={s.id} layout={reduce ? false : "position"} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl bg-card ring-1 ring-border">
                        <button onClick={() => setOpenId(s.id)} className="flex w-full items-start gap-3 p-3.5 text-left">
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold leading-snug">{s.title}</p>
                            <p className="truncate text-[12px] text-muted-foreground">{[s.provider, s.amount, s.hostCountries.join(", ")].filter(Boolean).join(" · ")}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <DeadlinePill s={s} now={now} />
                              <EligiblePill e={s.eligible} />
                              {s.funding && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{s.funding === "Full" ? "Fully funded" : "Partial funding"}</span>}
                              {s.levels.slice(0, 3).map((l) => (
                                <span key={l} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] capitalize text-muted-foreground">
                                  {l}
                                </span>
                              ))}
                              <span className="text-[11px] text-muted-foreground">via {s.source}</span>
                            </div>
                            {s.matchSummary && <p className="mt-1.5 line-clamp-2 text-[12px] text-muted-foreground">{s.matchSummary}</p>}
                          </div>
                          <MatchRing score={s.matchScore} size={40} />
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 border-t px-3.5 py-2">
                          <button onClick={() => (store.update({ id: s.id, stage: "saved" }), toast.success("Saved to your pipeline"))} className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-2.5 py-1.5 text-[12px] font-semibold text-background hover:opacity-90">
                            <Bookmark className="size-3.5" /> Save
                          </button>
                          <a href={s.url} target="_blank" rel="noreferrer noopener" className={chip}>
                            <ExternalLink className="size-3.5" /> Open
                          </a>
                          <span className="flex-1" />
                          <button onClick={() => store.dismiss([s.id])} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] text-muted-foreground hover:bg-muted hover:text-foreground">
                            <X className="size-3.5" /> Not for me
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {shownFound.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nothing matches these filters.</p>}
                </div>
              )}
            </div>
          ) : view.kind === "pipeline" ? (
            tracked.length === 0 ? (
              <div className="rounded-2xl border border-dashed px-6 py-12 text-center">
                <GraduationCap className="mx-auto size-6 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-medium">No scholarships saved yet</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Save matches from Discover, or add one from a link. Each gets a deadline countdown, a requirements checklist and AI essay help.</p>
                <div className="mt-4 flex justify-center gap-2">
                  <button onClick={() => setView({ kind: "discover" })} className="rounded-xl bg-foreground px-3.5 py-2 text-[13px] font-semibold text-background">
                    Open Discover
                  </button>
                  <button onClick={() => setDialog("add")} className={chip}>
                    Add from a link
                  </button>
                </div>
              </div>
            ) : (
              <Board items={tracked} now={now} onOpen={setOpenId} onMove={(id, stage) => store.update({ id, stage })} />
            )
          ) : (
            <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
              {listed.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing here.</p>}
              {listed.map((s) => (
                <button key={s.id} onClick={() => setOpenId(s.id)} className="flex w-full items-center gap-3 border-b px-3 py-2.5 text-left last:border-b-0 hover:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{s.title}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">{[s.provider, s.amount].filter(Boolean).join(" · ")}</span>
                  </span>
                  <DeadlinePill s={s} now={now} />
                  <span className={cn("hidden rounded-md px-1.5 py-0.5 text-[11px] font-medium sm:inline", stageInfo(s.stage).tone)}>{stageInfo(s.stage).label}</span>
                  <MatchRing score={s.matchScore} />
                </button>
              ))}
            </div>
          )}
        </div>
      </main>

      <ScholarshipSheet store={store} item={selected} onClose={() => setOpenId(null)} onNeedProfile={() => setDialog("profile")} />
      <ProfileDialog store={store} open={dialog === "profile"} onClose={() => setDialog(null)} />
      <AddDialog store={store} open={dialog === "add"} onClose={() => setDialog(null)} onCreated={(id) => setOpenId(id)} />
      <EssaysDialog store={store} open={dialog === "essays"} onClose={() => setDialog(null)} />
    </div>
  );
}

function Board({ items, now, onOpen, onMove }: { items: Item[]; now: Date; onOpen: (id: string) => void; onMove: (id: string, s: Stage) => void }) {
  const [over, setOver] = React.useState<Stage | null>(null);
  return (
    <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
      {STAGES.filter((s) => BOARD.includes(s.id)).map((c) => {
        const col = items
          .filter((i) => i.stage === c.id)
          .sort((a, b) => (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity));
        return (
          <div
            key={c.id}
            onDragOver={(e) => (e.preventDefault(), setOver(c.id))}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              const id = e.dataTransfer.getData("text/scholarship");
              setOver(null);
              if (id) onMove(id, c.id);
            }}
            className={cn("flex w-64 shrink-0 flex-col rounded-2xl bg-neutral-100/80 p-2 transition-colors dark:bg-muted/40", over === c.id && "bg-neutral-200 dark:bg-muted")}
          >
            <p className="flex items-center gap-1.5 px-1.5 pb-2 pt-1 text-[12px] font-semibold">
              <span className={cn("size-2 rounded-full", c.dot)} />
              {c.label}
              <span className="font-normal text-muted-foreground">{col.length}</span>
            </p>
            <div className="flex min-h-20 flex-col gap-2">
              {col.map((s) => {
                const reqs = Array.isArray(s.requirements) ? (s.requirements as { done: boolean }[]) : [];
                const done = reqs.filter((r) => r.done).length;
                return (
                  <motion.button
                    layout="position"
                    key={s.id}
                    draggable
                    onDragStart={(e) => (e as unknown as React.DragEvent).dataTransfer.setData("text/scholarship", s.id)}
                    onClick={() => onOpen(s.id)}
                    className="rounded-xl bg-card p-3 text-left shadow-xs ring-1 ring-border transition hover:-translate-y-0.5 hover:ring-foreground/20"
                  >
                    <span className="flex items-start gap-2">
                      <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-semibold leading-snug">{s.title}</span>
                      <MatchRing score={s.matchScore} size={28} />
                    </span>
                    {s.provider && <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{s.provider}</span>}
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      <DeadlinePill s={s} now={now} />
                      {reqs.length > 0 && (
                        <span className="text-[10px] tabular-nums text-muted-foreground">
                          {done}/{reqs.length} ready
                        </span>
                      )}
                      {s._count.essays > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                          <FileText className="size-3" />
                          {s._count.essays}
                        </span>
                      )}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Sidebar({
  view,
  setView,
  found,
  tracked,
  closing,
  essays,
  hasProfile,
  onDialog,
}: {
  view: View;
  setView: (v: View) => void;
  found: number;
  tracked: Item[];
  closing: number;
  essays: number;
  hasProfile: boolean;
  onDialog: (d: "profile" | "add" | "essays") => void;
}) {
  const is = (v: View) => JSON.stringify(v) === JSON.stringify(view);
  const item = (v: View, label: string, n: number, icon: React.ReactNode) => (
    <button
      key={label}
      onClick={() => setView(v)}
      className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors", is(v) ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {n > 0 && <span className="text-[11px] tabular-nums text-muted-foreground">{n}</span>}
    </button>
  );
  const link = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground hover:bg-muted/60 hover:text-foreground";
  return (
    <aside className="hidden w-64 shrink-0 border-r bg-card md:block">
      <div className="sticky top-0 flex max-h-screen flex-col overflow-y-auto">
        <div className="flex items-center gap-2 border-b px-4 py-3.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-foreground text-background">
            <GraduationCap className="size-4" />
          </span>
          <span className="font-tight text-[15px] font-bold tracking-tight">Scholarships</span>
        </div>
        <nav className="space-y-0.5 p-2">
          {item({ kind: "discover" }, "Discover", found, <Radar className="size-4" />)}
          {item({ kind: "pipeline" }, "Pipeline", tracked.filter((i) => !CLOSED.includes(i.stage)).length, <Columns3 className="size-4" />)}
          {item({ kind: "closing" }, "Closing soon", closing, <CalendarClock className="size-4" />)}
        </nav>
        <p className="px-4 pb-1 pt-3 text-[11px] font-medium text-muted-foreground">Stages</p>
        <nav className="space-y-0.5 px-2">
          {STAGES.filter((s) => BOARD.includes(s.id)).map((s) => item({ kind: "stage", stage: s.id }, s.label, tracked.filter((i) => i.stage === s.id).length, <span className={cn("mx-1 size-2 rounded-full", s.dot)} />))}
          {item({ kind: "closed" }, "Closed", tracked.filter((i) => CLOSED.includes(i.stage)).length, <span className="mx-1 size-2 rounded-full bg-neutral-300" />)}
        </nav>
        <div className="mt-3 space-y-0.5 border-t p-2">
          <button onClick={() => onDialog("essays")} className={link}>
            <FileText className="size-4" />
            <span className="flex-1 text-left">Essay library</span>
            {essays > 0 && <span className="text-[11px] tabular-nums">{essays}</span>}
          </button>
          <button onClick={() => onDialog("profile")} className={link}>
            <UserRound className="size-4" />
            <span className="flex-1 text-left">My profile</span>
            {!hasProfile && <span className="size-1.5 rounded-full bg-violet-500" />}
          </button>
          <Link href="/tasks" className={link}>
            <ListTodo className="size-4" /> Tasks
          </Link>
          <Link href="/mail" className={link}>
            <Mail className="size-4" /> Back to mail
          </Link>
        </div>
      </div>
    </aside>
  );
}
