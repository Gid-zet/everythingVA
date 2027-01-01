import { db } from "@/server/db";
import { syncCalendarList } from "@/server/services/calendar-sync";
import { ensureMailWebhook, syncAccountNow, type SyncResult } from "@/server/services/mail-sync";

/**
 * First sync after an account is connected (runs in the background from the
 * OAuth callback). `syncAccountNow` records how it went on the account, which
 * the account settings page shows.
 */
export async function performInitialSync(
  userId: string,
  accountId: string,
  opts: { budgetMs?: number } = {},
): Promise<SyncResult> {
  const dbAccount = await db.account.findFirst({ where: { id: accountId, userId }, select: { id: true } });
  if (!dbAccount) throw new Error("ACCOUNT_NOT_FOUND");

  // Webhooks are an optimisation; polling still keeps the inbox current.
  await ensureMailWebhook(accountId).catch((error) =>
    console.warn(`Could not register mail webhook for ${accountId}:`, (error as Error).message),
  );
  const result = await syncAccountNow(accountId, opts);

  // Calendars are optional (IMAP has none); failures don't fail the mail sync.
  await syncCalendarList(accountId).catch((error) =>
    console.warn(`Calendar list sync failed for ${accountId}:`, (error as Error).message),
  );
  return result;
}
