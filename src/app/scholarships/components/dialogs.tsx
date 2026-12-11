"use client";
import React from "react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { ArrowRight, Copy, Download, FileText, Link2, Loader2, Plus, Printer, Sparkles, Trash2, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { markdownToHtml } from "@/lib/jobs/markdown";
import { ESSAY_KINDS, LEVEL_OPTIONS, type ScholarshipsStore, type WriteInput } from "./store";
import { GlassCheckboxField, GlassDateField, GlassSelectField } from "@/components/glass/fields";
import { Input } from "@/components/ui/input";

const field = "w-full rounded-xl bg-background px-3 py-2 text-sm outline-hidden ring-1 ring-border focus:ring-foreground/30";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-foreground px-4 py-2 text-[13px] font-semibold text-background hover:opacity-90 disabled:opacity-50";
const ghost = "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium ring-1 ring-border hover:bg-muted disabled:opacity-50";
const chip = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium ring-1 ring-border hover:bg-muted disabled:opacity-50";

function Shell({ open, onClose, title, desc, children, wide }: { open: boolean; onClose: () => void; title: string; desc: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("max-h-[90vh] overflow-y-auto rounded-3xl", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <DialogTitle className="font-tight text-2xl font-bold tracking-[-0.03em]">{title}</DialogTitle>
        <DialogDescription>{desc}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}

const splitList = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 12);

export function ProfileDialog({ store, open, onClose }: { store: ScholarshipsStore; open: boolean; onClose: () => void }) {
  const p = store.useProfile(open);
  const [f, setF] = React.useState({ background: "", nationality: "", residence: "", fields: "", studyCountries: "", fullFundingOnly: false, discoverEnabled: true });
  const [levels, setLevels] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setF({
      background: p?.background ?? "",
      nationality: p?.nationality ?? "",
      residence: p?.residence ?? "",
      fields: p?.fields.join(", ") ?? "",
      studyCountries: p?.studyCountries.join(", ") ?? "",
      fullFundingOnly: p?.fullFundingOnly ?? false,
      discoverEnabled: p?.discoverEnabled ?? true,
    });
    setLevels(p?.levels ?? []);
  }, [open, p]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/jobs/cv", { method: "POST", body });
      const json = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !json.text) throw new Error(json.error ?? "Couldn't read that file.");
      setF((x) => ({ ...x, background: json.text! }));
      toast.success("CV read. Check the text, then save.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }
  async function save() {
    setBusy(true);
    try {
      await store.saveProfile({
        background: f.background,
        nationality: f.nationality || null,
        residence: f.residence || null,
        levels,
        fields: splitList(f.fields),
        studyCountries: splitList(f.studyCountries),
        fullFundingOnly: f.fullFundingOnly,
        discoverEnabled: f.discoverEnabled,
      });
      toast.success("Profile saved");
      onClose();
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  }
  const label = "block space-y-1 text-[13px] font-medium";

  return (
    <Shell open={open} onClose={onClose} wide title="My profile" desc="Used to find and match scholarships, check eligibility, and as the only source of facts for your essays.">
      <div>
        <p className="mb-1.5 text-[13px] font-medium">Level of study</p>
        <div className="flex flex-wrap gap-1.5">
          {LEVEL_OPTIONS.map((l) => {
            const on = levels.includes(l);
            return (
              <button key={l} type="button" onClick={() => setLevels(on ? levels.filter((x) => x !== l) : [...levels, l])} aria-pressed={on} className={cn("rounded-lg px-2.5 py-1 text-[12px] font-medium capitalize ring-1 ring-border", on ? "bg-foreground text-background" : "bg-card")}>
                {l}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Fields of study
          <Input value={f.fields} onChange={(e) => setF({ ...f, fields: e.target.value })} placeholder="Public Health, Computer Science" className={field} />
        </label>
        <label className={label}>
          Where you'd like to study
          <Input value={f.studyCountries} onChange={(e) => setF({ ...f, studyCountries: e.target.value })} placeholder="United Kingdom, Canada, Germany" className={field} />
        </label>
        <label className={label}>
          Nationality
          <Input value={f.nationality} onChange={(e) => setF({ ...f, nationality: e.target.value })} placeholder="Ghanaian" maxLength={80} className={field} />
        </label>
        <label className={label}>
          Country you live in
          <Input value={f.residence} onChange={(e) => setF({ ...f, residence: e.target.value })} placeholder="Ghana" maxLength={80} className={field} />
        </label>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium">Background: CV, achievements and goals</span>
          <label className={cn(chip, "cursor-pointer")}>
            {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />} Upload CV
            <input type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
        </div>
        <textarea value={f.background} onChange={(e) => setF({ ...f, background: e.target.value })} rows={8} maxLength={60_000} placeholder="Education, grades, work and volunteering, awards, and what you want to do after your studies" className={cn(field, "text-[12.5px] leading-relaxed")} />
      </div>
      <div className="flex flex-wrap gap-4 text-[13px]">
        <label className="flex items-center gap-2">
          <GlassCheckboxField checked={f.fullFundingOnly} onChange={(e) => setF({ ...f, fullFundingOnly: e.target.checked })} className="size-4 accent-foreground" /> Fully funded only
        </label>
        <label className="flex items-center gap-2">
          <GlassCheckboxField checked={f.discoverEnabled} onChange={(e) => setF({ ...f, discoverEnabled: e.target.checked })} className="size-4 accent-foreground" /> Search every day and notify me
        </label>
      </div>
      <div className="flex justify-end">
        <button disabled={busy || (!levels.length && !f.fields.trim())} onClick={save} className={primary}>
          {busy && <Loader2 className="size-4 animate-spin" />} Save profile
        </button>
      </div>
    </Shell>
  );
}

export function AddDialog({ store, open, onClose, onCreated }: { store: ScholarshipsStore; open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [manual, setManual] = React.useState({ title: "", provider: "", amount: "", deadline: "" });
  React.useEffect(() => {
    if (open) {
      setUrl("");
      setManual({ title: "", provider: "", amount: "", deadline: "" });
    }
  }, [open]);
  async function fromLink() {
    if (!/^https?:\/\//i.test(url.trim())) return toast.error("Paste the full link, starting with https://");
    setBusy(true);
    const s = await store.addFromUrl(url.trim());
    setBusy(false);
    if (s) {
      onClose();
      onCreated(s.id);
    }
  }
  async function byHand(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const s = await store.create({ title: manual.title, provider: manual.provider || null, amount: manual.amount || null, deadline: manual.deadline || null, url: url.trim() && /^https?:\/\//.test(url.trim()) ? url.trim() : null });
    setBusy(false);
    if (s) {
      onClose();
      onCreated(s.id);
    }
  }
  return (
    <Shell open={open} onClose={onClose} title="Add a scholarship" desc="Paste a link and AI reads the deadline, eligibility and requirements from the page, or fill it in yourself.">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input start={<Link2 className="size-4 opacity-60" />} value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), fromLink())} placeholder="https://… the scholarship's own page" className={cn(field, "pl-9")} autoFocus />
        </div>
        <button disabled={busy || !url.trim()} onClick={fromLink} className={ghost}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />} Read page
        </button>
      </div>
      <form onSubmit={byHand} className="space-y-3 border-t pt-3">
        <p className="text-[12px] text-muted-foreground">Or add it by hand</p>
        <Input value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} required maxLength={300} placeholder="Scholarship name" className={field} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Input value={manual.provider} onChange={(e) => setManual({ ...manual, provider: e.target.value })} maxLength={200} placeholder="Provider" className={field} />
          <Input value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value })} maxLength={300} placeholder="Amount" className={field} />
          <GlassDateField type="date" value={manual.deadline} onChange={(e) => setManual({ ...manual, deadline: e.target.value })} className={field} aria-label="Deadline" />
        </div>
        <div className="flex justify-end">
          <button disabled={busy || !manual.title.trim()} className={primary}>
            <Plus className="size-4" /> Add
          </button>
        </div>
      </form>
    </Shell>
  );
}

export function EssaysDialog({ store, open, onClose }: { store: ScholarshipsStore; open: boolean; onClose: () => void }) {
  const essays = store.data?.essays ?? [];
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [kind, setKind] = React.useState<WriteInput["kind"]>("personal_statement");
  const [prompt, setPrompt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const hasBackground = !!store.data?.profile?.hasBackground;
  async function write() {
    setBusy(true);
    const e = await store.writeEssay({ kind, prompt: prompt.trim() || null });
    setBusy(false);
    if (e) {
      setPrompt("");
      setOpenId(e.id);
    }
  }
  return (
    <>
      <Shell open={open && !openId} onClose={onClose} wide title="Essay library" desc="Write once, reuse everywhere: any essay here can be adapted for another scholarship from its page.">
        <div className="space-y-2 rounded-2xl bg-muted/40 p-3">
          <div className="flex gap-2">
            <GlassSelectField value={kind} onChange={(e) => setKind(e.target.value as WriteInput["kind"])} className={cn(field, "text-[13px]")} aria-label="Essay type">
              {ESSAY_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </GlassSelectField>
            <button disabled={busy || !hasBackground} onClick={write} className={cn(primary, "shrink-0")}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Write
            </button>
          </div>
          <Input value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={2000} placeholder="Question or angle (optional)" className={cn(field, "text-[13px]")} />
          {!hasBackground && <p className="text-[12px] text-muted-foreground">Add your background to your profile first.</p>}
        </div>
        {essays.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No essays yet.</p>
        ) : (
          <ul className="space-y-1">
            {essays.map((e) => (
              <li key={e.id}>
                <button onClick={() => setOpenId(e.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] hover:bg-muted">
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.title}</span>
                    {e.prompt && <span className="block truncate text-[11px] text-muted-foreground">{e.prompt}</span>}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{ESSAY_KINDS.find((k) => k.id === e.kind)?.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Shell>
      <EssayEditor store={store} id={open ? openId : null} onClose={() => setOpenId(null)} />
    </>
  );
}

/** View, edit, copy, download or print an essay. */
export function EssayEditor({ store, id, onClose }: { store: ScholarshipsStore; id: string | null; onClose: () => void }) {
  const essay = store.useEssay(id);
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [tab, setTab] = React.useState<"preview" | "edit">("preview");
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => {
    setTitle(essay?.title ?? "");
    setContent(essay?.content ?? "");
    setTab("preview");
  }, [essay?.id, essay?.title, essay?.content]);
  if (!id) return null;
  const dirty = !!essay && (title !== essay.title || content !== essay.content);
  const words = content.split(/\s+/).filter(Boolean).length;

  function print() {
    const w = window.open("", "_blank", "width=820,height=1000");
    if (!w) return toast.error("Allow pop-ups to print or save as PDF.");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/[<>&"]/g, "")}</title><style>body{font:12pt/1.6 Georgia,serif;color:#111;max-width:680px;margin:48px auto;padding:0 32px}h1{font:700 18pt system-ui,sans-serif}h2{font:700 13pt system-ui,sans-serif}p{margin:8px 0}@page{margin:18mm}</style></head><body>${markdownToHtml(content)}<script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
    a.download = `${title.replace(/[^\w\- ]+/g, "").trim() || "essay"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && (dirty && !confirm("Discard your changes?") ? null : onClose())}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-3 rounded-3xl sm:max-w-3xl">
        <DialogTitle className="sr-only">{title || "Essay"}</DialogTitle>
        {!essay ? (
          <Loader2 className="mx-auto my-12 size-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className="w-full bg-transparent pr-8 font-tight text-xl font-bold tracking-tight outline-hidden" aria-label="Title" />
            {essay.prompt && <p className="rounded-xl bg-muted/50 px-3 py-2 text-[12px] text-muted-foreground">Question: {essay.prompt}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-muted p-0.5 text-xs font-medium">
                {(["preview", "edit"] as const).map((t) => (
                  <button key={t} onClick={() => setTab(t)} className={cn("rounded-lg px-3 py-1.5 capitalize", tab === t ? "bg-card shadow-xs ring-1 ring-border" : "text-muted-foreground")}>
                    {t}
                  </button>
                ))}
              </div>
              <span className="text-[12px] tabular-nums text-muted-foreground">{words} words</span>
              <span className="flex-1" />
              <button onClick={() => navigator.clipboard.writeText(content).then(() => toast.success("Copied"))} className={chip}>
                <Copy className="size-3.5" /> Copy
              </button>
              <button onClick={download} className={chip}>
                <Download className="size-3.5" /> .md
              </button>
              <button onClick={print} className={chip}>
                <Printer className="size-3.5" /> Print / PDF
              </button>
              <button
                onClick={() => {
                  if (!confirm("Delete this essay?")) return;
                  store.deleteEssay(essay.id);
                  onClose();
                }}
                className={cn(chip, "text-rose-600")}
                aria-label="Delete essay"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            {tab === "edit" ? (
              <textarea value={content} onChange={(e) => setContent(e.target.value)} className={cn(field, "min-h-[50vh] flex-1 font-mono text-[12.5px] leading-relaxed")} />
            ) : (
              <div
                className="min-h-[50vh] flex-1 overflow-y-auto rounded-2xl bg-white p-6 text-[14px] leading-relaxed text-neutral-900 ring-1 ring-border [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:font-semibold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2.5 [&_ul]:list-disc [&_ul]:pl-5"
                // Safe: markdownToHtml escapes all input and only allows http(s)/mailto links.
                dangerouslySetInnerHTML={{ __html: markdownToHtml(content) }}
              />
            )}
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className={chip}>
                Close
              </button>
              <button
                disabled={!dirty || saving}
                onClick={async () => {
                  setSaving(true);
                  await store.saveEssay({ id: essay.id, title: title.trim() || essay.title, content }).catch(() => null);
                  setSaving(false);
                  toast.success("Saved");
                }}
                className={primary}
              >
                {saving && <Loader2 className="size-4 animate-spin" />} Save
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
