"use client";

import * as React from "react";
import { AlertTriangle, Inbox, Plus } from "lucide-react";
import { useLocalStorage } from "usehooks-ts";

import { cn } from "@/lib/utils";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { api } from "@/trpc/react";
import { ALL_ACCOUNTS } from "../use-threads";

interface AccountSwitcherProps {
  isCollapsed: boolean;
}

/** Switch between mailboxes or the unified inbox. Status comes from accounts.list. */
export function AccountSwitcher({ isCollapsed }: AccountSwitcherProps) {
  const { data } = api.accounts.list.useQuery(undefined, { refetchInterval: 60_000 });
  const accounts = data?.accounts;
  const [accountId, setAccountId] = useLocalStorage("accountId", "");
  const [, setTab] = useLocalStorage("normalhuman-tab", "inbox");
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  // Keep the selection valid: default to the unified inbox with 2+ accounts.
  React.useEffect(() => {
    if (!mounted || !accounts) return;
    if (accounts.length === 0) {
      if (accountId) setAccountId("");
      setTab("accounts");
      return;
    }
    const valid = accountId === ALL_ACCOUNTS ? accounts.length > 1 : accounts.some((a) => a.id === accountId);
    if (!valid) setAccountId(accounts.length > 1 ? ALL_ACCOUNTS : accounts[0]!.id);
  }, [accounts, accountId, mounted, setAccountId, setTab]);

  if (!accounts || !mounted) return <div className="h-9 w-full animate-pulse rounded-md bg-muted" />;

  const current = accounts.find((a) => a.id === accountId);
  const label = accountId === ALL_ACCOUNTS ? "All inboxes" : current?.emailAddress ?? "Connect an account";
  const attention = accounts.filter((a) => a.status === "needs_reauth" || a.status === "error").length;

  const pick = (v: string) => {
    if (v === "__add") {
      setTab("accounts");
      return;
    }
    setAccountId(v);
  };

  return (
    <div className="flex w-full items-center gap-2">
      <GlassDropdownMenu>
        {/* The kit wraps the content in a span: [&>span]:min-w-0 lets it shrink so the email truncates. */}
        <GlassDropdownMenuTrigger
          aria-label="Select account"
          className={cn("h-9 min-w-0 justify-start gap-2 px-1.5 text-[13px] [&>span]:min-w-0", isCollapsed ? "w-9 justify-center px-0" : "w-full flex-1")}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold uppercase text-brand-foreground">
            {accountId === ALL_ACCOUNTS ? <Inbox className="size-3.5" /> : (current?.emailAddress[0] ?? "?")}
          </span>
          {!isCollapsed && <span className="truncate font-medium">{label}</span>}
          {!isCollapsed && attention > 0 && <AlertTriangle className="size-3.5 shrink-0 text-amber-500" aria-label="An account needs attention" />}
        </GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent align="start" className="min-w-64">
          {accounts.length > 1 && (
            <>
              <GlassDropdownMenuItem onClick={() => pick(ALL_ACCOUNTS)} className="gap-2">
                <Inbox className="size-4" /> All inboxes
              </GlassDropdownMenuItem>
              <GlassDropdownMenuSeparator />
            </>
          )}
          {accounts.map((a) => (
            <GlassDropdownMenuItem key={a.id} onClick={() => pick(a.id)} className="gap-2">
              <span className={cn("truncate", a.id === accountId && "font-semibold")}>{a.emailAddress}</span>
              <span className="text-[11px] opacity-60">{a.providerLabel}</span>
              {a.status === "needs_reauth" && <span className="text-[11px] text-amber-600">Reconnect</span>}
            </GlassDropdownMenuItem>
          ))}
          <GlassDropdownMenuSeparator />
          <GlassDropdownMenuItem onClick={() => pick("__add")} className="gap-2">
            <Plus className="size-4" /> Manage accounts
          </GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    </div>
  );
}
