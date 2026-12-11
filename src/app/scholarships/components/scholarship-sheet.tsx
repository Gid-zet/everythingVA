"use client";
import React from "react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { CalendarPlus, Check, ExternalLink, FileText, Loader2, Plus, RefreshCw, Sparkles, Trash2, Wand2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { MatchRing } from "@/app/jobs/components/jobs-app";
import { deadlineStatus } from "@/lib/scholarships/core";
import { ESSAY_KINDS, STAGES, type Item, type Requirement, type ScholarshipsStore, type WriteInput } from "./store";
import { DeadlinePill } from "./scholarships-app";
import { EssayEditor } from "./dialogs";
import { GlassDateField, GlassSelectField } from "@/components/glass/fields";
import { Input } from "@/components/ui/input";

const field = "w-full rounded-xl bg-background px-3 py-2 text-sm outline-hidden ring-1 ring-border focus:ring-foreground/30";
const chip = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium ring-1 ring-border hover:bg-muted disabled:opacity-50";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (d: Date | string) => {
  const n = Math.floor((Date.now() - new Date(d).getTime()) / 86400_000);
  return n <= 0 ? "today" : n === 1 ? "1 day ago" : `${n} days ago`;
};

export function ScholarshipSheet({ store, item, onClose, onNeedProfile }: { store: ScholarshipsStore; item: Item | null; onClose: () => void; onNeedProfile: () => void }) {
  const detail = store.useDetail(item?.id ?? null);
  const profile = store.data?.profile ?? null;
  const library = store.data?.essays ?? [];
  const [notes, setNotes] = React.useState("");
  const [newReq, setNewReq] = React.useState("");
  const [kind, setKind] = React.useState<WriteInput["kind"]>("motivation_letter");
  const [prompt, setPrompt] = React.useState("");
  const [fromEssay, setFromEssay] = React.useState("");
  const [writing, setWriting] = React.useState(false);
  const [rescoring, setRescoring] = React.useState(false);
  const [openEssay, setOpenEssay] = React.useState<string | null>(null);

  React.useEffect(() => {
    setNotes(item?.notes ?? "");
    setPrompt(item?.essayPrompts[0] ?? "");
    setFromEssay("");
    setNewReq("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!item) return <Sheet open={false} />;
  const reqs: Requirement[] = Array.isArray(item.requirements) ? (item.requirements as Requirement[]) : [];
  const done = reqs.filter((r) => r.done).length;
  const st = deadlineStatus(item.deadline, item.deadlineNote, new Date());

  function setReqs(next: Requirement[]) {
    if (item) store.update({ id: item.id, requirements: next });
  }
  async function write() {
    if (!item) return;
    if (!profile?.hasBackground) return onNeedProfile();
    setWriting(true);
    const e = await store.writeEssay({ scholarshipId: item.id, kind, prompt: prompt.trim() || null, fromEssayId: fromEssay || undefined });
    setWriting(false);
    if (e) setOpenEssay(e.id);
  }

  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
          <div className="border-b p-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <SheetTitle className="font-tight text-xl font-bold leading-tight tracking-tight">{item.title}</SheetTitle>
                <SheetDescription>{[item.provider, item.amount].filter(Boolean).join(" · ") || "Details not listed"}</SheetDescription>
              </div>
              <MatchRing score={item.matchScore} size={48} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <DeadlinePill s={item} now={new Date()} />
              {item.funding && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{item.funding === "Full" ? "Fully funded" : "Partial funding"}</span>}
              {item.levels.map((l) => (
                <span key={l} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] capitalize text-muted-foreground">
                  {l}
                </span>
              ))}
              {item.url.startsWith("http") && (
                <a href={item.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
                  <ExternalLink className="size-3.5" /> Official page
                </a>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {STAGES.map((s) => (
                <button key={s.id} onClick={() => store.update({ id: item.id, stage: s.id })} className={cn("rounded-lg px-2 py-1 text-[11px] font-medium transition", item.stage === s.id ? s.tone : "text-muted-foreground hover:bg-muted")}>
                  {s.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
              <label className="flex items-center gap-1.5 text-muted-foreground">
                Deadline
                <GlassDateField
                  type="date"
                  value={item.deadline ? new Date(item.deadline).toISOString().slice(0, 10) : ""}
                  onChange={(e) => store.update({ id: item.id, deadline: e.target.value ? new Date(`${e.target.value}T12:00:00Z`) : null })}
                  className={cn(field, "w-40 py-1.5 text-[12px]")}
                />
              </label>
              {item.deadline && st.kind !== "expired" && (
                <button
                  onClick={() => {
                    const due = new Date(item.deadline!);
                    due.setDate(due.getDate() - 7);
                    const start = due < new Date() ? new Date() : due;
                    void store.addTask(item, `Finish application: ${item.title}`.slice(0, 200), iso(start));
                  }}
                  className={chip}
                >
                  <CalendarPlus className="size-3.5" /> Add to Tasks (a week before)
                </button>
              )}
            </div>
          </div>

          <section className="space-y-2 border-b p-5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold">Fit and eligibility</p>
              <button
                disabled={rescoring}
                onClick={async () => {
                  setRescoring(true);
                  await store.rescore(item.id);
                  setRescoring(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-violet-700 hover:bg-violet-50 disabled:opacity-50 dark:text-violet-300 dark:hover:bg-violet-500/10"
              >
                {rescoring ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Re-check
              </button>
            </div>
            {item.summary && <p className="text-[13px] leading-relaxed">{item.summary}</p>}
            {item.matchSummary && <p className="rounded-xl bg-muted/50 p-3 text-[12.5px] leading-relaxed">{item.matchSummary}</p>}
            {item.eligibility && (
              <p className="text-[12px] text-muted-foreground">
                <span className="font-medium text-foreground">Who can apply:</span> {item.eligibility}
              </p>
            )}
            {(item.fields.length > 0 || item.hostCountries.length > 0) && (
              <p className="text-[12px] text-muted-foreground">
                {[item.fields.length ? `Fields: ${item.fields.join(", ")}` : "", item.hostCountries.length ? `Study in: ${item.hostCountries.join(", ")}` : ""].filter(Boolean).join(" · ")}
              </p>
            )}
            <p className="text-[11px] text-muted-foreground">Always confirm details on the official page before applying.</p>
          </section>

          <section className="space-y-2 border-b p-5">
            <p className="flex items-center justify-between text-[13px] font-semibold">
              Requirements
              {reqs.length > 0 && (
                <span className="text-[12px] font-normal tabular-nums text-muted-foreground">
                  {done} of {reqs.length} ready
                </span>
              )}
            </p>
            {reqs.length > 0 && (
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(done / reqs.length) * 100}%` }} />
              </div>
            )}
            <ul className="space-y-1">
              {reqs.map((r, i) => (
                <li key={i} className="group flex items-center gap-2 text-[13px]">
                  <button
                    onClick={() => setReqs(reqs.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                    className={cn("flex size-4 shrink-0 items-center justify-center rounded border", r.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted-foreground/40")}
                    aria-label={r.done ? `Mark "${r.text}" not ready` : `Mark "${r.text}" ready`}
                  >
                    {r.done && <Check className="size-3" />}
                  </button>
                  <span className={cn("min-w-0 flex-1", r.done && "text-muted-foreground line-through")}>{r.text}</span>
                  <button onClick={() => setReqs(reqs.filter((_, j) => j !== i))} className="opacity-0 transition group-hover:opacity-100" aria-label="Remove requirement">
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newReq.trim()) return;
                setReqs([...reqs, { text: newReq.trim().slice(0, 300), done: false }]);
                setNewReq("");
              }}
              className="flex gap-2"
            >
              <Input value={newReq} onChange={(e) => setNewReq(e.target.value)} placeholder="Add a requirement, e.g. 2 reference letters" maxLength={300} className={cn(field, "text-[13px]")} />
              <button className={chip} aria-label="Add requirement">
                <Plus className="size-3.5" />
              </button>
            </form>
          </section>

          <section className="space-y-2.5 border-b p-5">
            <p className="text-[13px] font-semibold">Essays</p>
            {item.essayPrompts.length > 0 && (
              <div className="space-y-1">
                <p className="text-[12px] text-muted-foreground">Questions from the page:</p>
                {item.essayPrompts.map((q, i) => (
                  <button key={i} onClick={() => (setPrompt(q), setKind("essay"))} className="block w-full rounded-lg bg-muted/50 px-3 py-2 text-left text-[12px] hover:bg-muted">
                    {q}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <GlassSelectField value={kind} onChange={(e) => setKind(e.target.value as WriteInput["kind"])} className={cn(field, "text-[13px]")} aria-label="Essay type">
                {ESSAY_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </GlassSelectField>
              <GlassSelectField value={fromEssay} onChange={(e) => setFromEssay(e.target.value)} className={cn(field, "text-[13px]")} aria-label="Start from">
                <option value="">Write from scratch</option>
                {library.map((e) => (
                  <option key={e.id} value={e.id}>
                    Adapt: {e.title.slice(0, 60)}
                  </option>
                ))}
              </GlassSelectField>
            </div>
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} maxLength={2000} placeholder="Essay question (optional)" className={cn(field, "text-[13px]")} />
            <button disabled={writing} onClick={write} className="flex w-full items-center justify-center gap-2 rounded-xl bg-foreground py-2 text-[13px] font-semibold text-background hover:opacity-90 disabled:opacity-60">
              {writing ? <Loader2 className="size-4 animate-spin" /> : fromEssay ? <Wand2 className="size-4" /> : <Sparkles className="size-4" />}
              {fromEssay ? "Adapt this essay" : "Write a draft"}
            </button>
            <p className="text-[11px] text-muted-foreground">Written only from your profile background; gaps are marked [add: …] for you to fill. Read every word before submitting.</p>
            {detail?.essays.length ? (
              <ul className="space-y-1">
                {detail.essays.map((e) => (
                  <li key={e.id}>
                    <button onClick={() => setOpenEssay(e.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-muted">
                      <FileText className="size-4 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      <span className="text-[11px] text-muted-foreground">{daysAgo(e.updatedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="space-y-2 border-b p-5">
            <p className="text-[13px] font-semibold">Notes</p>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (item.notes ?? "") && store.update({ id: item.id, notes: notes || null })} rows={3} maxLength={20_000} placeholder="Referees asked, documents sent, interview notes…" className={cn(field, "text-[13px]")} />
          </section>

          <section className="p-5">
            <p className="mb-2 text-[13px] font-semibold">Activity</p>
            {!detail ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : detail.activity.length === 0 ? (
              <p className="text-[12px] text-muted-foreground">Found via {item.source}.</p>
            ) : (
              <ol className="space-y-2.5 border-l pl-4">
                {detail.activity.map((a) => (
                  <li key={a.id} className="relative text-[12px]">
                    <span className="absolute left-[-21px] top-1 size-2 rounded-full bg-muted-foreground/40 ring-2 ring-background" />
                    {a.summary} <span className="text-muted-foreground">{daysAgo(a.createdAt)}</span>
                  </li>
                ))}
              </ol>
            )}
            <button
              onClick={() => {
                if (!confirm("Delete this scholarship? Essays written for it stay in your library.")) return;
                store.remove([item.id]);
                onClose();
                toast.success("Deleted");
              }}
              className="mt-6 inline-flex items-center gap-1.5 text-[12px] text-rose-600 hover:underline"
            >
              <Trash2 className="size-3.5" /> Delete scholarship
            </button>
          </section>
        </SheetContent>
      </Sheet>
      <EssayEditor store={store} id={openEssay} onClose={() => setOpenEssay(null)} />
    </>
  );
}
