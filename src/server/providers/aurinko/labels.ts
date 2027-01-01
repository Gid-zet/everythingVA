import type { AurinkoClient } from "./http";

type GmailLabel = { id: string; name: string; type?: string };
type Client = Pick<AurinkoClient, "get" | "post">;

const LABELS = "/direct/gmail/v1/users/me/labels";
/** Gmail treats label names as the same whatever their case. */
const key = (name: string) => name.trim().toLowerCase();

/**
 * Gmail labels messages by label id, so names have to be looked up first.
 * The list is read once and shared by every call on the same mailbox.
 */
export function gmailLabels(client: Client) {
  let known: Promise<Map<string, string>> | null = null;

  const load = () => {
    known = client.get<{ labels?: GmailLabel[] }>(LABELS).then(
      // Only the person's own labels: a rule called "Spam" must not match Gmail's Spam.
      (r) => new Map((r.labels ?? []).filter((l) => l.type !== "system").map((l) => [key(l.name), l.id])),
    );
    // A failed read must not stick for the next call.
    known.catch(() => (known = null));
    return known;
  };

  /** Ids of labels that exist; names Gmail doesn't know are left out. */
  const find = async (names: string[]) => {
    if (!names.length) return [];
    const map = await (known ?? load());
    return names.flatMap((n) => map.get(key(n)) ?? []);
  };

  /** Ids for every name, creating the labels that are missing. */
  const ensure = async (names: string[]) => {
    if (!names.length) return [];
    const map = await (known ?? load());
    const ids: string[] = [];
    for (const name of names) {
      let id = map.get(key(name));
      if (!id) {
        try {
          const made = await client.post<GmailLabel>(LABELS, {
            name: name.trim(),
            labelListVisibility: "labelShow",
            messageListVisibility: "show",
          });
          id = made.id;
        } catch (error) {
          // Another run may have created it a moment ago.
          id = (await load()).get(key(name));
          if (!id) throw error;
        }
        map.set(key(name), id);
      }
      ids.push(id);
    }
    return [...new Set(ids)];
  };

  return { find, ensure };
}

/** Outlook categories after a change, keeping the ones the person added themselves. */
export function mergeCategories(current: string[], add: string[], remove: string[]): string[] {
  const drop = new Set(remove.map(key));
  const out = current.filter((c) => !drop.has(key(c)));
  for (const a of add) if (!out.some((c) => key(c) === key(a))) out.push(a);
  return out;
}
