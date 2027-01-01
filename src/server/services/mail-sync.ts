import "server-only";
import { waitUntil } from "@vercel/functions";
import axios from "axios";
import Account from "@/lib/account";
import { decodeCursor, encodeCursor, runSync } from "@/lib/sync-run";
import { indexEmails, saveEmails } from "@/lib/sync-to-db";
import type { EmailMessage } from "@/lib/types";
import { db } from "@/server/db";

/**
 * Keeps mail flowing even when provider webhooks don't arrive.
 *
 * Background: the original code registered Aurinko webhooks to a hard-coded
 * temporary dev tunnel, so production never received notifications and
 * mailboxes silently stopped syncing. Two safeguards:
 *  1. `ensureMailWebhook` points the account's subscription at this deployment
 *     and removes subscriptions aimed anywhere else.
 *  2. `scheduleCatchUp` runs an incremental sync in the background whenever
 *     the app is open and the account hasn't synced for a couple of minutes.
 *
 * Every sync, whoever starts it, goes through `syncAccountNow`, which lets one
 * run at a time per mailbox. Several at once (the connect callback, the open
 * app and webhooks) used up Google's per-minute limit for the user.
 */

const STALE_MS = 2 * 60 * 1000;
const RESET_AFTER_DAYS = 14;

function webhookTarget() {
  const base = process.env.AURINKO_WEBHOOK_BASE_URL ?? process.env.NEXT_PUBLIC_URL;
  if (!base || /localhost|127\.0\.0\.1/.test(base)) return null;
  return `${base.replace(/\/$/, "")}/api/aurinko/webhook`;
}

export async function ensureMailWebhook(accountId: string) {
  const target = webhookTarget();
  if (!target) return { changed: false, reason: "No public URL configured" };
  const acc = await Account.forId(accountId);
  const { records } = await acc.getWebhooks();
  const mail = records.filter((r) => r.resource === "/email/messages");
  let changed = false;
  for (const r of mail) {
    if (r.notificationUrl !== target) {
      await acc.deleteWebhook(String(r.id)).catch(() => undefined);
      changed = true;
    }
  }
  if (!mail.some((r) => r.notificationUrl === target && r.active !== false)) {
    await acc.createWebhook("/email/messages", target);
    changed = true;
  }
  return { changed };
}

/** How long a run may work when its route has Vercel's 60 s limit. */
const SHORT_BUDGET_MS = 35_000;

export type SyncResult = "done" | "paused" | "preparing" | "limited" | "busy";

const WAITING: Partial<Record<SyncResult, string>> = {
  paused: "Still bringing in your mail. It continues by itself while the app is open.",
  preparing: "Your mail provider is preparing the mailbox. Sync continues by itself in a few minutes.",
  limited:
    "Your mail provider limits how fast mail can be read. What has arrived is saved, and sync continues by itself in a few minutes.",
};
/** What to tell someone whose sync has not finished. */
export const syncMessage = (result: SyncResult) =>
  result === "busy" ? "This account is already syncing. New mail will appear by itself." : WAITING[result];

/**
 * Claim the mailbox. A run holds it while `status` is "syncing" and `lastSyncedAt` is fresh (each
 * request renews it), so a run that dies frees it after STALE_MS. A run stopped by the provider's limit
 * leaves it held on purpose: nobody asks again until the limit has had time to clear.
 */
async function claim(accountId: string) {
  const { count } = await db.account.updateMany({
    where: {
      id: accountId,
      status: { not: "needs_reauth" },
      OR: [
        { status: { not: "syncing" } },
        { lastSyncedAt: null },
        { lastSyncedAt: { lt: new Date(Date.now() - STALE_MS) } },
      ],
    },
    data: { status: "syncing", statusMessage: null, lastSyncedAt: new Date() },
  });
  return count > 0;
}

function describeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as { message?: string; code?: string } | undefined;
    return `Mail provider error${status ? ` (${status})` : ""}: ${data?.message ?? data?.code ?? error.message}`;
  }
  return error instanceof Error ? error.message : "Sync failed";
}

/**
 * Bring a mailbox up to date, from wherever the last sync stopped, and record how it went on the
 * account. Throws only on a real failure ("TOKEN_EXPIRED" when the account must be reconnected).
 *
 * If the newest stored mail is very old (the mailbox stopped syncing long ago), start over from the
 * last INITIAL_SYNC_DAYS instead of replaying months of changes.
 */
export async function syncAccountNow(
  accountId: string,
  opts: { neverSynced?: boolean; budgetMs?: number } = {},
): Promise<SyncResult> {
  if (!(await claim(accountId))) return "busy";
  const seen: EmailMessage[] = [];
  let fresh = false; // new mail on top of a synced mailbox, not its first import
  try {
    if (opts.neverSynced) {
      const newest = await db.email.findFirst({
        where: { thread: { accountId } },
        orderBy: { sentAt: "desc" },
        select: { sentAt: true },
      });
      if (!newest || Date.now() - newest.sentAt.getTime() > RESET_AFTER_DAYS * 864e5) {
        await db.account.update({ where: { id: accountId }, data: { nextDeltaToken: null } });
      }
    }
    const row = await db.account.findUniqueOrThrow({ where: { id: accountId }, select: { nextDeltaToken: true } });
    const cursor = decodeCursor(row.nextDeltaToken);
    fresh = !!cursor && !cursor.initial;
    const acc = await Account.forId(accountId);
    const days = Number(process.env.INITIAL_SYNC_DAYS ?? 14);

    const renew = () => db.account.update({ where: { id: accountId }, data: { lastSyncedAt: new Date() } });

    const outcome = await runSync(cursor, {
      budgetMs: opts.budgetMs ?? SHORT_BUDGET_MS,
      start: async () => {
        fresh = false;
        await renew();
        return acc.startSync(days);
      },
      fetchPage: async (params) => {
        await renew();
        return acc.getUpdatedEmails(params);
      },
      save: async (emails) => {
        await saveEmails(emails, accountId);
        seen.push(...emails);
      },
      persist: async (next) => {
        await db.account.update({
          where: { id: accountId },
          data: { nextDeltaToken: next && encodeCursor(next), lastSyncedAt: new Date() },
        });
      },
    });

    await db.account.update({
      where: { id: accountId },
      data:
        outcome === "done"
          ? { status: "active", statusMessage: null, lastSyncedAt: new Date() }
          : {
              statusMessage: WAITING[outcome],
              // Out of time only: let the next catch-up carry on straight away.
              lastSyncedAt: new Date(outcome === "paused" ? Date.now() - STALE_MS - 1_000 : Date.now()),
            },
    });
    return outcome;
  } catch (error) {
    const message = describeError(error);
    await db.account
      .update({
        where: { id: accountId },
        data:
          message === "TOKEN_EXPIRED"
            ? { status: "needs_reauth", statusMessage: "Access expired or was revoked. Reconnect this account." }
            : { status: "error", statusMessage: message.slice(0, 300) },
      })
      .catch(() => undefined);
    throw new Error(message);
  } finally {
    // For whatever arrived, even if the run was cut short. Neither may fail the sync.
    if (seen.length) {
      await indexEmails(seen, accountId);
      if (fresh) {
        const { runOnNewMail } = await import("@/server/organizer/run");
        await runOnNewMail(accountId, seen.map((e) => e.id)).catch((error) =>
          console.error("Auto-organize after sync failed:", (error as Error).message),
        );
      }
    }
  }
}

/** Accounts (owned by the user) that are due a catch-up sync. */
export async function dueForSync(userId: string, accountIds: string[]) {
  return db.account.findMany({
    where: {
      id: { in: accountIds },
      userId,
      status: { not: "needs_reauth" },
      OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: new Date(Date.now() - STALE_MS) } }],
    },
    select: { id: true, lastSyncedAt: true },
  });
}

/** Start catch-up syncs in the background (after the response is sent). */
export async function scheduleCatchUp(accounts: { id: string; lastSyncedAt: Date | null }[]) {
  if (!accounts.length) return 0;
  waitUntil(
    Promise.allSettled(
      accounts.map(async (a) => {
        try {
          // First catch-up for an account: also repair its webhook subscription.
          if (!a.lastSyncedAt) {
            await ensureMailWebhook(a.id).catch((e) =>
              console.warn(`Webhook repair failed for ${a.id}:`, (e as Error).message),
            );
          }
          await syncAccountNow(a.id, { neverSynced: !a.lastSyncedAt });
        } catch (error) {
          console.error(`Catch-up sync failed for ${a.id}:`, (error as Error).message);
        }
      }),
    ),
  );
  return accounts.length;
}
