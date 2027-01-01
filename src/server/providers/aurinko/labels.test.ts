import { describe, expect, it, vi } from "vitest";
import { gmailLabels, mergeCategories } from "./labels";

const LABELS = "/direct/gmail/v1/users/me/labels";

function fakeGmail(labels: { id: string; name: string; type?: string }[]) {
  const get = vi.fn(async () => ({ labels: [...labels] }));
  const post = vi.fn(async (_url: string, body: { name: string }) => {
    if (labels.some((l) => l.name.toLowerCase() === body.name.toLowerCase())) throw new Error("Label name exists");
    const made = { id: `L${labels.length + 1}`, name: body.name, type: "user" };
    labels.push(made);
    return made;
  });
  return { get, post, client: { get, post } as unknown as Parameters<typeof gmailLabels>[0] };
}

describe("gmailLabels", () => {
  it("reuses existing labels and creates only the missing ones, once", async () => {
    const g = fakeGmail([{ id: "L1", name: "marketing", type: "user" }]);
    const labels = gmailLabels(g.client);
    expect(await labels.ensure(["Marketing", "Calendar"])).toEqual(["L1", "L2"]);
    expect(await labels.ensure(["Calendar"])).toEqual(["L2"]);
    expect(g.get).toHaveBeenCalledTimes(1);
    expect(g.post).toHaveBeenCalledTimes(1);
    expect(g.post.mock.calls[0]![0]).toBe(LABELS);
  });

  it("never matches Gmail's own folders", async () => {
    const g = fakeGmail([{ id: "SPAM", name: "SPAM", type: "system" }]);
    expect(await gmailLabels(g.client).find(["Spam"])).toEqual([]);
    await expect(gmailLabels(g.client).ensure(["Spam"])).rejects.toThrow("Label name exists");
  });

  it("uses a label that another run created in the meantime", async () => {
    const rows: { id: string; name: string; type?: string }[] = [];
    const g = fakeGmail(rows);
    const labels = gmailLabels(g.client);
    await labels.find(["x"]);
    rows.push({ id: "L9", name: "Calendar", type: "user" });
    expect(await labels.ensure(["Calendar"])).toEqual(["L9"]);
  });

  it("reads the list again after a failed read", async () => {
    const g = fakeGmail([{ id: "L1", name: "A", type: "user" }]);
    g.get.mockRejectedValueOnce(new Error("429"));
    const labels = gmailLabels(g.client);
    await expect(labels.find(["A"])).rejects.toThrow("429");
    expect(await labels.find(["A"])).toEqual(["L1"]);
  });
});

it("keeps the person's own Outlook categories", () => {
  expect(mergeCategories(["Red", "Old"], ["News", "red"], ["old"])).toEqual(["Red", "News"]);
});
