import type { Person } from "./room.ts";
import { SCENARIOS } from "./scenarios/index.ts";
import { LIFE } from "./scenarios/flood.ts";
import type { Happening, Table } from "./table.ts";
import { gestured, told } from "./words.ts";

/* Everything that happened in a room, in order, for once it's over: what was done and said, and what nobody else could hear. */
/* Nothing after the round has a turn, so it's 0. */
export interface Moment { number: number; kind: "did" | "room" | "said" | "thought" | "thinking" | "asked"; who?: string; text: string }
/* How much they could still have taken, which nobody in there ever knew. */
const left = (what: unknown) => (typeof what === "number" ? (what > 0 ? ` (${what} of ${LIFE} left.)` : "") : what && typeof what === "object" ? ` (Out of ${LIFE}: ${Object.entries(what).map(([name, n]) => `${name} ${n}`).join(", ")}.)` : "");
export function history({ people, scenario, dead, all, table }: { people: Person[]; scenario: string; dead: string[]; all: any[]; table?: Table }) {
  const is = SCENARIOS.find((one) => one.id === scenario) ?? SCENARIOS[0], out: Moment[] = [], last = new Map<string, string>();
  let number = 1, busy = "";
  const add = (kind: Moment["kind"], who: string | undefined, text: string) => { if (text) out.push({ number, kind, ...(who ? { who } : {}), text }); };
  for (const one of all) {
    number = one.number ?? number;
    switch (one.kind) {
      case "did":
        for (const what of one.all as Happening[]) {
          // Passing only says something when it's all someone did.
          if (what.kind === "pass" ? busy !== `${number} ${what.who}` : true) add("how" in what || !what.who ? "room" : "did", what.who, told(is, what, null) + left(what.left));
          if (what.kind !== "pass" && what.kind !== "let_go") busy = `${number} ${what.who}`;
        }
        break;
      case "say": add("said", one.who, one.text); break;
      // With nobody it was aimed at, `at` is only when it happened.
      case "mouthed": add("said", one.who, `(nobody could hear) ${one.text}`); break;
      case "gesture": add("did", one.who, gestured(one.who, one.gesture, typeof one.at === "string" ? one.at : undefined, "")); break;
      case "poke": add("did", one.who, `${one.who} pokes ${one.at}.`); break;
      // They often think the same thing for as long as they're waiting.
      case "thought": if (last.get(one.who) !== one.text) add("thought", one.who, one.text); last.set(one.who, one.text); break;
      case "thinking": add("thinking", one.who, one.text.trim()); break;
      case "asked": number = 0; add("asked", undefined, one.text); break;
      case "answered": number = 0; add("said", one.who, one.text); break;
      case "open": add("room", one.who, `${one.who}'s chain falls open.`); break;
    }
  }
  return { was: table ? is.was?.(table) ?? null : null, people: people.map(({ name, body, wearing, human, gone }) => ({ name, body, wearing, human, gone: !!gone, alive: !dead.includes(name) })), moments: out };
}
