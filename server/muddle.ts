import type { Random } from "./table.ts";
import type { Person } from "./room.ts";

/* One of them wakes up with parts of their past missing. Whatever's left is still true, and they still have to get out. */
const PAST = ["job", "last", "matters"] as const, KEPT = .4;
const sentences = (text: string) => text.match(/[^.!?]+[.!?]+["”]?\s*/g)?.map((one) => one.trim()) ?? [text];
export function muddle<T extends Person>(person: T, random: Random = Math.random): T {
  const all = PAST.flatMap((part) => sentences(person[part]).map((text) => ({ part, text, by: random() }))), kept = new Set([...all].sort((a, b) => a.by - b.by).slice(0, Math.max(1, Math.round(all.length * KEPT))));
  const left = (part: string) => all.filter((one) => one.part === part).map((one) => (kept.has(one) ? one.text : "...")).filter((text, i, list) => text !== "..." || list[i - 1] !== "...").join(" ");
  // Who their human was is in the first thing they'd have remembered. Without it there's a name at most, and nobody to put it to.
  const known = kept.has(all[0]), named = new RegExp(`(^|[.!?]["”]?\\s+|)\\b${person.owner}\\b`, "g");
  return { ...person, job: left("job"), last: left("last"), matters: left("matters"), gone: true, ...(known ? {} : { owner: "your human", voice: person.voice.replace(named, (_, before, at) => `${before}${before || !at ? "Someone" : "someone"}`) }) };
}
