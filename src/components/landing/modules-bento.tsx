import React from "react";
import { Bell, CalendarDays, Check, Flame, Inbox, Landmark, Link2, ListTodo, ShieldCheck, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { CountIn, FillBar, Reveal, Stagger, StaggerItem } from "./motion";

/**
 * Second white canvas: the connected parts of the app as flat grey cards of
 * different widths, each with a small, honest preview of what it does.
 */
export function ModulesBento() {
  return (
    <section id="modules" className="scroll-mt-20 px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="rounded-[20px] bg-white px-5 py-16 text-neutral-950 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-[1120px]">
          <Reveal>
            <h2 className="max-w-[20ch] text-balance font-serif text-[clamp(2.25rem,5vw,3.75rem)] font-normal leading-[1.05] tracking-[-0.02em]">
              Mail, calendar, tasks and bids, <em>each linked to the others.</em>
            </h2>
          </Reveal>
          <Reveal delay={0.06}>
            <p className="mt-5 max-w-[58ch] text-pretty text-[18px] leading-[1.55] text-neutral-600">
              An email becomes a task. A meeting gets a prep reminder. A tender lands on your list with its deadline. Everything links back to
              where it came from.
            </p>
          </Reveal>

          <Stagger className="mt-12 grid gap-3 md:grid-cols-6">
            <Card className="md:col-span-3" icon={Inbox} title="Mail that sorts itself" text="Rules and AI file, label and archive for you, draft replies in your voice, and unsubscribe in one click.">
              <div className="space-y-1.5">
                {[
                  ["Needs reply", "bg-rose-100 text-rose-700", "Workshop dates, from Dana Ruiz"],
                  ["Receipts", "bg-emerald-100 text-emerald-700", "Your invoice, from Stripe"],
                  ["Newsletter", "bg-neutral-200 text-neutral-600", "Archived automatically"],
                ].map(([label, tone, text]) => (
                  <div key={text} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[12px] ring-1 ring-neutral-200">
                    <span className={cn("rounded px-1.5 py-px text-[10px] font-semibold", tone)}>{label}</span>
                    <span className="truncate text-neutral-600">{text}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="md:col-span-3" icon={CalendarDays} title="A calendar beside your inbox" text="Day, week, month and agenda views across accounts. Turn any event into a task with one click.">
              <div className="grid grid-cols-5 gap-1.5">
                {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, i) => (
                  <div key={d} className="rounded-xl bg-white p-1.5 ring-1 ring-neutral-200">
                    <p className="text-center text-[10px] text-neutral-500">{d}</p>
                    {i === 1 && <div className="mt-1 rounded-md bg-violet-100 px-1 py-1 text-[9px] font-semibold text-violet-700">Coaching</div>}
                    {i === 2 && <div className="mt-1 rounded-md bg-sky-100 px-1 py-1 text-[9px] font-semibold text-sky-700">Workshop</div>}
                    {i === 4 && <div className="mt-1 rounded-md bg-amber-100 px-1 py-1 text-[9px] font-semibold text-amber-700">Bid due</div>}
                    <div className="h-6" />
                  </div>
                ))}
              </div>
            </Card>

            <Card className="md:col-span-2" icon={ListTodo} title="Tasks you'll actually finish" text="Type “call Dana friday 2pm p1” and it's scheduled. Repeats, subtasks, board view and reminders.">
              <div className="space-y-1.5">
                {["Call Dana", "Prep slides", "Send proposal"].map((t, i) => (
                  <div key={t} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[12px] ring-1 ring-neutral-200">
                    <span className={cn("flex size-4 items-center justify-center rounded-full border-[1.5px]", i === 0 ? "border-neutral-900 bg-neutral-900" : "border-neutral-300")}>
                      {i === 0 && <Check className="size-2.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className={cn(i === 0 && "text-neutral-500 line-through")}>{t}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="md:col-span-2" icon={Trophy} title="Streaks, points and badges" text="Daily goals, levels and a streak with freezes for days off. Encouragement, never guilt.">
              <div className="flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-neutral-200">
                <span className="flex size-10 flex-col items-center justify-center rounded-full bg-orange-100 text-orange-600">
                  <Flame className="size-4" />
                  <CountIn to={6} className="text-[10px] font-bold leading-none" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold">Level 3, Achiever</p>
                  <FillBar pct={56} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-200" barClassName="h-full rounded-full bg-neutral-900" />
                </div>
              </div>
            </Card>

            <Card className="md:col-span-2" icon={Landmark} title="Bids found for you" text="Daily search of SAM.gov and CanadaBuys, with an AI fit score and a pipeline you control.">
              <div className="rounded-xl bg-white p-3 ring-1 ring-neutral-200">
                <p className="truncate text-[12px] font-semibold">Leadership Assessment Services</p>
                <div className="mt-2 flex items-center gap-2">
                  <FillBar pct={90} className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200" barClassName="h-full rounded-full bg-emerald-500" />
                  <CountIn to={90} className="text-[11px] font-bold tabular-nums" />
                </div>
                <p className="mt-1.5 text-[11px] text-neutral-500">Closes in 2 days</p>
              </div>
            </Card>
          </Stagger>

          <Stagger className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-3">
            {[
              [ShieldCheck, "AI that asks first", "Drafts and suggestions wait for your OK. Nothing is sent or decided for you."],
              [Bell, "Reminders that reach you", "Push notifications before tasks are due, and a morning email digest."],
              [Link2, "Linked both ways", "Every task links back to its email, event or opportunity."],
            ].map(([Icon, title, text]) => {
              const I = Icon as React.ElementType;
              return (
                <StaggerItem key={title as string}>
                  <I className="size-5 text-neutral-900" />
                  <p className="mt-3 text-[16px] font-semibold">{title as string}</p>
                  <p className="mt-1 text-[15px] leading-normal text-neutral-600">{text as string}</p>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </div>
    </section>
  );
}

function Card({
  icon: Icon,
  title,
  text,
  className,
  children,
}: {
  icon: React.ElementType;
  title: string;
  text: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <StaggerItem as="article" className={cn("flex flex-col rounded-[20px] bg-neutral-100 p-5 sm:p-6", className)}>
      <Icon className="size-5 text-neutral-900" aria-hidden />
      <h3 className="mt-4 text-[20px] font-bold">{title}</h3>
      <p className="mt-1.5 max-w-[46ch] text-[16px] leading-normal text-neutral-600">{text}</p>
      <div className="mt-5">{children}</div>
    </StaggerItem>
  );
}
