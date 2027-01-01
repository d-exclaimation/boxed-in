import type { Happening } from "../../server/table.ts";
import type { EmoteWord, Mood } from "./moods";
import type { Body } from "./world/cast";

/* What the server sends. */
export type { Happening };
export interface Person { name: string; body: Body; wearing: string[]; shaky?: boolean; alive: boolean; read: boolean; noting: boolean }
/* Something you can do with your turn, what to call it, and what it goes next to. */
export interface Can { action: string; text: string; on: "middle" | "note" | "own" | "apart" | "person" | "turn" | "box"; at?: string; harm?: boolean; code?: boolean; box?: number; pages?: number[]; lines?: boolean; spell?: string }
export interface View {
  type: "view"; scenario: string; phase: "waking" | "turn" | "after" | "over"; number: number; turn: string; you: string | null; acted: boolean; people: Person[];
  /* What the note says, while you've got yours in your hand, and what you can do with your turn, while it is. */
  note: string[] | null; can: Can[];
  /* What your sealed note says, a line and then the thing itself, while it's in your hand. */
  page: string[] | null;
  /* The box you've looked into: its number, what's in it, whose that is, and what it does. */
  seen: string[] | null;
  /* What you know about each of the boxes, if there are any. */
  hints: string[] | null;
  holder: string | null; reaching: string[]; over: Record<string, number>; dead: string[];
  /* What the thing in the middle is and what's on your side, in a line, and whatever else the scenario shows. */
  about: { middle: string; own: string }; more: object;
  /* Whether anyone can hear you. */
  mute?: boolean;
  clock: { left: number; whole: number };
  /* Only you get these. */
  life?: string; wears?: string; job?: string; last?: string; matters?: string; voice?: string; gone?: boolean;
}
/* Looking back over a round. */
export interface Back {
  was?: string | null;
  people: { name: string; body: Body; wearing: string[]; human: boolean; gone: boolean; alive: boolean }[];
  moments: { number: number; kind: "did" | "room" | "said" | "thought" | "thinking" | "asked"; who?: string; text: string }[];
}
export interface Ended {
  type: "over"; survivor: string | null; was: string | null;
  people: { name: string; body: Body; life: string; human: boolean; alive: boolean; steps: { number: number; did: string; thought: string | null }[]; thought: string | null }[];
}
export type Event = { type: "event" } & (
  | { kind: "say"; who: string; text: string; mood: Mood | null; ms: number }
  /* Someone nobody can hear. What it was is only for them, and for anyone watching. */
  | { kind: "mouthed"; who: string; text: string | null; ms: number }
  | { kind: "gesture"; who: string; gesture: EmoteWord; at?: string }
  | { kind: "poke"; who: string; at: string }
  | { kind: "thought"; who: string; text: string }
  | { kind: "did"; number: number; all: Happening[]; said: string[] }
  | { kind: "dead" | "open"; who: string }
);
/* What there is to choose from on the menu. `mind` is what someone runs on unless they're given something else, if they aren't drawn at random. */
export interface Menu {
  scenarios: { id: string; title: string; line: string }[];
  lives: { name: string; life: string; wearing: string[]; mind?: string }[];
  minds: { id: string; harness: string; body: Body; share: number; model: string; models: { id: string; name: string }[] }[];
}
export type Heard = View | Ended | Event | (Menu & { type: "empty" });
