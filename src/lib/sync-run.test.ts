import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, isRateLimited, runSync, type SyncCursor, type SyncDeps } from "./sync-run";
import type { EmailMessage } from "./types";

const fail = (status: number, data: unknown = {}, headers = {}) =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status, data, headers } });
const quota = () => fail(429, { message: '{"error":{"code":403,"message":"Quota exceeded"}}' });

/** A mailbox of `pages` pages (one mail each) on a fake clock; `refuse` may throw before a page is served. */
function mailbox(pages: number, refuse: (call: number, key: string) => void = () => undefined) {
  let clock = 0;
  let calls = 0;
  const box = {
    saved: [] as string[],
    stored: null as SyncCursor | null,
    fetched: [] as string[],
    starts: 0,
    waited: [] as number[],
    deps: (over: Partial<SyncDeps> = {}): SyncDeps => ({
      budgetMs: 200_000,
      now: () => clock,
      sleep: async (ms) => {
        box.waited.push(ms);
        clock += ms;
      },
      start: async () => {
        box.starts++;
        return { ready: true, syncUpdatedToken: "d0", syncDeletedToken: "x" };
      },
      fetchPage: async ({ deltaToken, pageToken }) => {
        clock += 1_000;
        const key = pageToken ?? deltaToken!;
        refuse(++calls, key);
        box.fetched.push(key);
        const n = pageToken ? Number(pageToken.slice(1)) : 1;
        return {
          records: [{ id: `m${n}` } as EmailMessage],
          nextPageToken: n < pages ? `p${n + 1}` : undefined,
          nextDeltaToken: n < pages ? "" : "d1",
        };
      },
      save: async (emails) => void box.saved.push(...emails.map((e) => e.id)),
      persist: async (cursor) => void (box.stored = cursor),
      ...over,
    }),
  };
  return box;
}

describe("sync cursor", () => {
  it("round-trips, and reads the plain tokens already stored", () => {
    for (const c of [{ delta: "a" }, { delta: "a", page: "p" }, { delta: "a", initial: true }])
      expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(encodeCursor({ delta: "a" })).toBe("a");
    expect(decodeCursor("old-token")).toEqual({ delta: "old-token" });
    expect(decodeCursor("json:broken")).toBeNull();
    expect(decodeCursor(null)).toBeNull();
  });
});

describe("rate limit detection", () => {
  it("knows a quota from lost access", () => {
    expect(isRateLimited(quota())).toBe(true);
    expect(isRateLimited(fail(403, { message: "Quota exceeded for quota metric" }))).toBe(true);
    expect(isRateLimited(fail(403, { message: "Access denied" }))).toBe(false);
    expect(isRateLimited(new Error("TOKEN_EXPIRED"))).toBe(false);
  });
});

describe("runSync", () => {
  it("brings in a new mailbox", async () => {
    const box = mailbox(3);
    expect(await runSync(null, box.deps())).toBe("done");
    expect(box.saved).toEqual(["m1", "m2", "m3"]);
    expect(box.stored).toEqual({ delta: "d1" });
  });

  it("waits out a limit, then slows down", async () => {
    const box = mailbox(4, (call) => {
      if (call === 2 || call === 3) throw quota();
    });
    expect(await runSync(null, box.deps())).toBe("done");
    expect(box.saved).toEqual(["m1", "m2", "m3", "m4"]);
    expect(box.waited).toEqual([15_000, 30_000, 4_000, 4_000]);
  });

  it("honours Retry-After", async () => {
    const box = mailbox(1, (call) => {
      if (call === 1) throw fail(429, {}, { "retry-after": "40" });
    });
    await runSync(null, box.deps());
    expect(box.waited).toEqual([40_000]);
  });

  it("keeps its place when the limit outlasts the time it has, and resumes there", async () => {
    let blocked = true;
    const box = mailbox(4, (_call, key) => {
      if (blocked && key === "p3") throw quota();
    });
    expect(await runSync(null, box.deps({ budgetMs: 35_000 }))).toBe("limited");
    expect(box.saved).toEqual(["m1", "m2"]);
    expect(box.stored).toEqual({ delta: "d0", page: "p3", initial: true });

    blocked = false;
    expect(await runSync(decodeCursor(encodeCursor(box.stored!)), box.deps())).toBe("done");
    expect(box.saved).toEqual(["m1", "m2", "m3", "m4"]);
    expect(box.fetched).toEqual(["d0", "p2", "p3", "p4"]);
    expect(box.starts).toBe(1);
  });

  it("stops in time on a big mailbox", async () => {
    const box = mailbox(100);
    expect(await runSync(null, box.deps({ budgetMs: 10_000 }))).toBe("paused");
    expect(box.saved).toHaveLength(10);
    expect(box.stored?.page).toBe("p11");
  });

  it("rereads the round when a page token has gone stale", async () => {
    const box = mailbox(2, (call, key) => {
      if (call === 1 && key === "p2") throw fail(400);
    });
    expect(await runSync({ delta: "d0", page: "p2" }, box.deps())).toBe("done");
    expect(box.fetched).toEqual(["d0", "p2"]);
  });

  it("begins again when the delta token is no longer valid", async () => {
    const box = mailbox(1, (_call, key) => {
      if (key === "old") throw fail(400, { code: "token.notValid" });
    });
    expect(await runSync({ delta: "old" }, box.deps())).toBe("done");
    expect(box.starts).toBe(1);
  });

  it("does not move on when saving fails", async () => {
    const box = mailbox(2);
    const deps = box.deps({ save: () => Promise.reject(new Error("db down")) });
    await expect(runSync({ delta: "d0" }, deps)).rejects.toThrow("db down");
    expect(box.stored).toBeNull();
  });

  it("gives up on a mailbox that is not ready in time", async () => {
    const box = mailbox(1);
    const start = async () => ({ ready: false, syncUpdatedToken: "", syncDeletedToken: "" });
    expect(await runSync(null, box.deps({ start, budgetMs: 30_000 }))).toBe("preparing");
  });
});
