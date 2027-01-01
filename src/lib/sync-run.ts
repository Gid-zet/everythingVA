import type { EmailMessage, SyncResponse, SyncUpdatedResponse } from "./types";

/**
 * One mailbox sync, page by page. Every page is saved, and the place reached is stored, before the
 * next one is asked for, so a sync that is cut short (a provider limit, the server's time limit)
 * carries on from there instead of reading the whole mailbox again.
 *
 * Plain logic with everything it talks to passed in; src/server/services/mail-sync.ts wires it up.
 */

/** Where a sync has got to. Kept in `Account.nextDeltaToken`. */
export type SyncCursor = {
  /** Changes since this point. */
  delta: string;
  /** The next page of those changes, when stopped part-way. */
  page?: string;
  /** Still bringing in the mailbox for the first time. */
  initial?: boolean;
};

const PREFIX = "json:";

/** A finished sync is stored as the bare delta token, as it always was. */
export function encodeCursor(cursor: SyncCursor): string {
  return cursor.page || cursor.initial ? PREFIX + JSON.stringify(cursor) : cursor.delta;
}

export function decodeCursor(stored: string | null): SyncCursor | null {
  if (!stored) return null;
  if (!stored.startsWith(PREFIX)) return { delta: stored };
  try {
    const cursor = JSON.parse(stored.slice(PREFIX.length)) as SyncCursor;
    return typeof cursor.delta === "string" ? cursor : null;
  } catch {
    return null;
  }
}

type HttpError = { message?: string; response?: { status?: number; data?: unknown; headers?: unknown } };
const http = (error: unknown) => (error as HttpError | null)?.response;
const bodyOf = (error: unknown) => {
  const data = http(error)?.data;
  return typeof data === "string" ? data : JSON.stringify(data ?? "");
};

/** The provider asked us to slow down. Google says so with a 429, or a 403 that mentions a quota. */
export function isRateLimited(error: unknown): boolean {
  const status = http(error)?.status;
  return status === 429 || (status === 403 && /quota|rate.?limit/i.test(bodyOf(error)));
}

function isBadToken(error: unknown, cursor: SyncCursor): boolean {
  const status = http(error)?.status;
  if (/token\.notValid|sync token is not valid/i.test(bodyOf(error))) return true;
  // A page token that has gone stale: start that round of changes again.
  return !!cursor.page && (status === 400 || status === 404 || status === 410);
}

function retryAfterMs(error: unknown): number | null {
  const seconds = Number((http(error)?.headers as Record<string, unknown> | undefined)?.["retry-after"]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

export type SyncDeps = {
  /** Ask the provider to prepare the mailbox. Called again until it is ready. */
  start: () => Promise<SyncResponse>;
  fetchPage: (params: { deltaToken?: string; pageToken?: string }) => Promise<SyncUpdatedResponse>;
  save: (emails: EmailMessage[]) => Promise<void>;
  /** Store the place reached (null: start over). */
  persist: (cursor: SyncCursor | null) => Promise<void>;
  /** Stop starting new work after this long. */
  budgetMs: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * `done`: everything is in. `paused`: out of time, carry on whenever. `preparing`: the provider is
 * still getting the mailbox ready. `limited`: the provider's limit was reached, wait before carrying on.
 */
export type SyncOutcome = "done" | "paused" | "preparing" | "limited";

/** Google's limit is per minute, so the waits add up to more than one. */
const LIMIT_WAITS = [15_000, 30_000, 60_000];
/** Pause between pages once the limit has been hit. */
const SLOW_GAP = 4_000;

class OutOfTime extends Error {}

export async function runSync(from: SyncCursor | null, deps: SyncDeps): Promise<SyncOutcome> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const end = now() + deps.budgetMs;
  let limited = false;

  const call = async <T>(request: () => Promise<T>): Promise<T> => {
    for (let waits = 0, failures = 0; ; ) {
      try {
        return await request();
      } catch (error) {
        const status = http(error)?.status ?? 0;
        if (isRateLimited(error)) {
          limited = true;
          const wait = Math.max(retryAfterMs(error) ?? 0, LIMIT_WAITS[waits] ?? Infinity);
          waits++;
          if (now() + wait >= end) throw new OutOfTime();
          await sleep(wait);
        } else if (status >= 500 && failures < 2) {
          await sleep(1_000 * 2 ** failures++);
        } else throw error;
      }
    }
  };

  let cursor = from;
  let restarts = 0;
  try {
    for (;;) {
      if (!cursor) {
        let response = await call(deps.start);
        for (let wait = 1_500; !response.ready; wait = Math.min(wait * 1.5, 8_000)) {
          if (now() + wait >= end) return "preparing";
          await sleep(wait);
          response = await call(deps.start);
        }
        cursor = { delta: response.syncUpdatedToken, initial: true };
        await deps.persist(cursor);
      }

      const at: SyncCursor = cursor;
      let page: SyncUpdatedResponse;
      try {
        page = await call(() => deps.fetchPage(at.page ? { pageToken: at.page } : { deltaToken: at.delta }));
      } catch (error) {
        if (error instanceof OutOfTime || restarts >= 2 || !isBadToken(error, at)) throw error;
        restarts++;
        // A stale page: reread this round. A stale delta: begin again.
        cursor = at.page ? { delta: at.delta, initial: at.initial } : null;
        await deps.persist(cursor);
        continue;
      }

      await deps.save(page.records);
      if (!page.nextPageToken) {
        await deps.persist({ delta: page.nextDeltaToken || at.delta });
        return "done";
      }
      cursor = { delta: at.delta, page: page.nextPageToken, initial: at.initial };
      await deps.persist(cursor);

      const gap = limited ? SLOW_GAP : 0;
      if (now() + gap >= end) return "paused";
      if (gap) await sleep(gap);
    }
  } catch (error) {
    if (error instanceof OutOfTime) return "limited";
    throw error;
  }
}
