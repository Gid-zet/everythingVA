import { describe, expect, it } from "vitest";
import { countLabels, groupByLabelSet, labelOfTab, labelTab, labelsByThread } from "./mail-labels";

const rows = [
  { threadId: "t1", customLabels: ["Receipts", "finance"] },
  { threadId: "t1", customLabels: ["finance"] },
  { threadId: "t2", customLabels: ["finance"] },
];

describe("mail labels", () => {
  it("counts conversations, not messages", () => {
    expect(countLabels(rows)).toEqual([
      { name: "finance", count: 2 },
      { name: "Receipts", count: 1 },
    ]);
    expect(countLabels([])).toEqual([]);
  });

  it("joins the labels of a conversation's messages", () => {
    expect(labelsByThread(rows).get("t1")).toEqual(["Receipts", "finance"]);
  });

  it("groups messages that need the same labels", () => {
    expect(
      groupByLabelSet([
        { id: "1", labels: ["B", "A"] },
        { id: "2", labels: ["A", "B", "A"] },
        { id: "3", labels: ["A"] },
        { id: "4", labels: [] },
      ]),
    ).toEqual([
      { ids: ["1", "2"], labels: ["A", "B"] },
      { ids: ["3"], labels: ["A"] },
    ]);
  });

  it("reads a label back from its tab, whatever its name", () => {
    for (const name of ["Finance", "inbox", "To: do"]) expect(labelOfTab(labelTab(name))).toBe(name);
    expect(labelOfTab("inbox")).toBeNull();
  });
});
