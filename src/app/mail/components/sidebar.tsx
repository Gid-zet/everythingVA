"use client";
import React from "react";
import { Nav } from "./nav";

import {
  FileText,
  Inbox,
  Send,
  Plug,
  FolderKanban,
  CalendarDays,
  AlarmClock,
  Trash2,
  MailMinus,
  Star,
  ShieldAlert, Briefcase, GraduationCap, Landmark, ListTodo, Magnet, Tag } from "lucide-react";

import { useLocalStorage } from "usehooks-ts";
import { labelTab } from "@/lib/mail-labels";
import { api } from "@/trpc/react";

type Props = { isCollapsed: boolean };

const fmt = (n?: number) =>
  n === undefined || n === 0 ? undefined : n > 999 ? "999+" : String(n);

/** Labels shown before "Show all". */
const FEW_LABELS = 6;

const SideBar = ({ isCollapsed }: Props) => {
  const [tab] = useLocalStorage("normalhuman-tab", "inbox");
  const [accountId] = useLocalStorage("accountId", "");

  // One query for all the counts (was three separate queries polling every 5s).
  const { data: counts } = api.mail.getThreadCounts.useQuery(
    { accountId },
    { enabled: !!accountId, refetchInterval: 60_000, refetchOnWindowFocus: true },
  );

  const [showAll, setShowAll] = React.useState(false);
  const labels = counts?.labels ?? [];
  // The open label always shows, even when it is far down the list.
  const shownLabels = showAll ? labels : labels.filter((l, i) => i < FEW_LABELS || tab === labelTab(l.name));

  return (
    <>
      <Nav
        isCollapsed={isCollapsed}
        links={[
          // Badge shows unread conversations, like Superhuman/Gmail, not the total.
          { title: "Inbox", label: fmt(counts?.unread), icon: Inbox, active: tab === "inbox" },
          { title: "Starred", label: fmt(counts?.starred), icon: Star, active: tab === "starred" },
          { title: "Drafts", label: fmt(counts?.drafts), icon: FileText, active: tab === "drafts" },
          { title: "Sent", label: fmt(counts?.sent), icon: Send, active: tab === "sent" },
          { title: "Snoozed", label: fmt(counts?.snoozed), icon: AlarmClock, active: tab === "snoozed" },
          { title: "Spam", label: fmt(counts?.spam), icon: ShieldAlert, active: tab === "spam" },
          { title: "Trash", icon: Trash2, active: tab === "trash" },
        ]}
      />
      {/* Labels all share one icon, so the collapsed sidebar leaves them out. */}
      {!isCollapsed && labels.length > 0 && (
        <div>
          <Nav
            isCollapsed={false}
            heading="Labels"
            links={shownLabels.map((l) => ({
              title: l.name,
              tab: labelTab(l.name),
              label: fmt(l.count),
              icon: Tag,
              active: tab === labelTab(l.name),
            }))}
          />
          {labels.length > FEW_LABELS && (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
              className="mx-2 h-8 rounded-lg px-2.5 text-[12px] text-muted-foreground outline-hidden transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showAll ? "Show fewer" : `Show all ${labels.length} labels`}
            </button>
          )}
        </div>
      )}
      <Nav
        isCollapsed={isCollapsed}
        heading="Workspace"
        links={[
          { title: "Organizer", icon: FolderKanban, active: tab === "organizer" },
          { title: "Unsubscribe", icon: MailMinus, active: tab === "unsubscribe" },
          { title: "Calendar", icon: CalendarDays, active: false, href: "/calendar" },
          { title: "Tasks", icon: ListTodo, active: false, href: "/tasks" },
          { title: "Procurement", icon: Landmark, active: false, href: "/procurement" },
          { title: "Leads", icon: Magnet, active: false, href: "/leads" },
          { title: "Jobs", icon: Briefcase, active: false, href: "/jobs" },
          { title: "Scholarships", icon: GraduationCap, active: false, href: "/scholarships" },
          {
            title: "Accounts",
            tab: "accounts",
            icon: Plug,
            active: tab === "accounts" || tab === "setup" || tab === "email setup",
          },
        ]}
      />
    </>
  );
};

export default SideBar;
