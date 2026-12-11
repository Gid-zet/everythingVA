"use client";
import { toast } from "@/components/liquid-glass/glass-toast";
import { api, type RouterInputs, type RouterOutputs } from "@/trpc/react";

export type Overview = RouterOutputs["scholarships"]["overview"];
export type Item = Overview["items"][number];
export type Detail = RouterOutputs["scholarships"]["get"];
export type Essay = RouterOutputs["scholarships"]["getEssay"];
export type EssayRow = Overview["essays"][number];
export type Profile = RouterOutputs["scholarships"]["profile"];
export type Stage = Item["stage"];
export type ProfileInput = RouterInputs["scholarships"]["saveProfile"];
export type UpdateInput = RouterInputs["scholarships"]["update"];
export type CreateInput = RouterInputs["scholarships"]["create"];
export type WriteInput = RouterInputs["scholarships"]["writeEssay"];
export type RunResult = RouterOutputs["scholarships"]["discoverNow"];
export type Requirement = { text: string; done: boolean };

/** Everything the scholarship screens need: the live tRPC store, or an in-memory one for previews. */
export type ScholarshipsStore = {
  data: Overview | undefined;
  loading: boolean;
  updatedAt: number;
  refreshing: boolean;
  useDetail: (id: string | null) => Detail | undefined;
  useProfile: (enabled: boolean) => Profile | undefined;
  useEssay: (id: string | null) => Essay | undefined;
  saveProfile: (input: ProfileInput) => Promise<void>;
  discoverNow: () => Promise<RunResult | undefined>;
  addFromUrl: (url: string) => Promise<Item | undefined>;
  create: (input: CreateInput) => Promise<Item | undefined>;
  update: (input: UpdateInput) => void;
  dismiss: (ids: string[]) => void;
  remove: (ids: string[]) => void;
  rescore: (id: string) => Promise<void>;
  writeEssay: (input: WriteInput) => Promise<Essay | undefined>;
  saveEssay: (input: { id: string; title: string; content: string }) => Promise<void>;
  deleteEssay: (id: string) => void;
  addTask: (s: Item, title: string, dueDate: string) => Promise<void>;
};

export const STAGES: { id: Stage; label: string; dot: string; tone: string }[] = [
  { id: "saved", label: "Saved", dot: "bg-neutral-400", tone: "bg-neutral-200 text-neutral-700 dark:bg-neutral-500/15 dark:text-neutral-300" },
  { id: "preparing", label: "Preparing", dot: "bg-violet-500", tone: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  { id: "applied", label: "Applied", dot: "bg-sky-500", tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
  { id: "shortlisted", label: "Shortlisted", dot: "bg-amber-500", tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  { id: "awarded", label: "Awarded", dot: "bg-emerald-500", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  { id: "rejected", label: "Not selected", dot: "bg-rose-400", tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  { id: "withdrawn", label: "Withdrawn", dot: "bg-neutral-400", tone: "bg-neutral-200 text-neutral-600 dark:bg-neutral-500/15 dark:text-neutral-300" },
];
export const stageInfo = (s: Stage) => STAGES.find((x) => x.id === s) ?? { id: s, label: s === "found" ? "Found" : "Dismissed", dot: "bg-neutral-300", tone: "bg-muted text-muted-foreground" };
export const BOARD: Stage[] = ["saved", "preparing", "applied", "shortlisted", "awarded"];
export const CLOSED: Stage[] = ["rejected", "withdrawn"];
export const LEVEL_OPTIONS = ["bachelors", "masters", "phd", "postdoc", "short course", "fellowship", "high school"];
export const ESSAY_KINDS: { id: WriteInput["kind"]; label: string }[] = [
  { id: "personal_statement", label: "Personal statement" },
  { id: "motivation_letter", label: "Motivation letter" },
  { id: "essay", label: "Essay answer" },
  { id: "recommendation_request", label: "Recommendation request" },
];

export function useTrpcScholarshipsStore(): ScholarshipsStore {
  const utils = api.useUtils();
  const q = api.scholarships.overview.useQuery(undefined, { staleTime: 15_000, refetchOnWindowFocus: true, refetchInterval: 30_000, refetchIntervalInBackground: false });
  const onError = (e: { message: string }) => toast.error(e.message);
  const invalidate = () => Promise.all([utils.scholarships.overview.invalidate(), utils.scholarships.get.invalidate()]);
  const patch = (fn: (i: Item[]) => Item[]) => utils.scholarships.overview.setData(undefined, (old) => (old ? { ...old, items: fn(old.items) } : old));

  const profileM = api.scholarships.saveProfile.useMutation({ onError });
  const discM = api.scholarships.discoverNow.useMutation({ onError });
  const urlM = api.scholarships.addFromUrl.useMutation({ onError });
  const createM = api.scholarships.create.useMutation({ onError });
  const updateM = api.scholarships.update.useMutation({ onError: (e) => (onError(e), void invalidate()), onSuccess: () => void invalidate() });
  const dismissM = api.scholarships.dismiss.useMutation({ onError, onSettled: () => void invalidate() });
  const removeM = api.scholarships.remove.useMutation({ onError, onSettled: () => void invalidate() });
  const rescoreM = api.scholarships.rescore.useMutation({ onError });
  const writeM = api.scholarships.writeEssay.useMutation({ onError });
  const saveEssayM = api.scholarships.saveEssay.useMutation({ onError });
  const delEssayM = api.scholarships.deleteEssay.useMutation({ onError, onSettled: () => void invalidate() });
  const taskM = api.tasks.create.useMutation({ onError });

  return {
    data: q.data,
    loading: q.isLoading,
    updatedAt: q.dataUpdatedAt,
    refreshing: q.isFetching,
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useDetail: (id) => api.scholarships.get.useQuery({ id: id ?? "" }, { enabled: !!id }).data,
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useProfile: (enabled) => api.scholarships.profile.useQuery(undefined, { enabled }).data,
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEssay: (id) => api.scholarships.getEssay.useQuery({ id: id ?? "" }, { enabled: !!id }).data,
    saveProfile: async (input) => {
      await profileM.mutateAsync(input);
      await Promise.all([invalidate(), utils.scholarships.profile.invalidate()]);
    },
    discoverNow: async () => {
      const r = await discM.mutateAsync().catch(() => undefined);
      await invalidate();
      return r;
    },
    addFromUrl: async (url) => {
      const s = await urlM.mutateAsync({ url }).catch(() => undefined);
      await invalidate();
      return s;
    },
    create: async (input) => {
      const s = await createM.mutateAsync(input).catch(() => undefined);
      await invalidate();
      return s;
    },
    update: (input) => {
      patch((items) => items.map((i) => (i.id === input.id ? ({ ...i, ...input } as Item) : i)));
      updateM.mutate(input);
    },
    dismiss: (ids) => {
      patch((items) => items.filter((i) => !ids.includes(i.id)));
      dismissM.mutate({ ids });
    },
    remove: (ids) => {
      patch((items) => items.filter((i) => !ids.includes(i.id)));
      removeM.mutate({ ids });
    },
    rescore: async (id) => {
      await rescoreM.mutateAsync({ id }).catch(() => null);
      await invalidate();
    },
    writeEssay: async (input) => {
      const e = await writeM.mutateAsync(input).catch(() => undefined);
      await invalidate();
      return e;
    },
    saveEssay: async (input) => {
      await saveEssayM.mutateAsync(input);
      await Promise.all([invalidate(), utils.scholarships.getEssay.invalidate()]);
    },
    deleteEssay: (id) => delEssayM.mutate({ id }),
    addTask: async (s, title, dueDate) => {
      await taskM.mutateAsync({ title, description: s.url.startsWith("http") ? s.url : undefined, dueDate, priority: "high", labels: ["scholarship"], projectName: "Scholarships" });
      toast.success("Added to Tasks");
    },
  };
}
