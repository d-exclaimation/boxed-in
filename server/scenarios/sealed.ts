import { saying, type Deed, type Happening, type Table } from "../table.ts";

/* A sealed note on everyone's own side, beside the other one. It takes one turn to rip open and another to read, everyone sees
   both, and only whoever's it is finds out what it says. */
export interface Sealed {
  /* Whose has been ripped open, who's read theirs, and who has it in their hand. */
  ripped: string[];
  opened: string[];
  paging: string[];
}
export const shutNotes = (): Sealed => ({ ripped: [], opened: [], paging: [] });
const capital = (words: string) => words[0].toUpperCase() + words.slice(1);

/* The parts of a scenario that come with it. `inside` is what someone's says, without the full stop. */
export function sealed<More extends Sealed>(inside: (table: Table<More>, who: string) => string) {
  const full = (table: Table<More>, who: string) => (table.noting.includes(who) ? "you've got your other note in your hand, so you have to put it down first" : null);
  const deeds: Record<string, Deed<More>> = {
    rip: {
      label: "rip it open", means: () => "rip your sealed note open. Then you can read it on a later turn", how: "`rip`: rip your sealed note open. It takes both hands.",
      stops: (table, who) => (table.more.ripped.includes(who) ? "it's already open" : full(table, who)),
      does: ({ more }, who) => { more.ripped.push(who); return [{ kind: "rip", who }]; },
    },
    read_sealed: {
      label: "read it", means: ({ more }, who) => `pick up the note you ripped open and read ${more.opened.includes(who) ? "it again" : "it"}. It stays in your hand until you put it down`, how: "`read_sealed`: pick up your sealed note and read it, on a later turn than you ripped it open. It stays in your hand.",
      stops: (table, who) => (!table.more.ripped.includes(who) ? "it's still sealed, so you have to rip it open first" : table.more.paging.includes(who) ? "it's already in your hand" : full(table, who)),
      does: (table, who) => { const { more } = table; more.paging.push(who); if (!more.opened.includes(who)) more.opened.push(who); return [{ kind: "sealed", who, secret: capital(inside(table, who)) }]; },
    },
    put_down_sealed: {
      label: "put it down", means: () => "put your sealed note down, so your hands are free", how: "`put_down_sealed`: put your sealed note down again.",
      stops: ({ more }, who) => (more.paging.includes(who) ? null : "it isn't in your hand"),
      does: ({ more }, who) => { more.paging = more.paging.filter((name) => name !== who); return [{ kind: "sealed_down", who }]; },
    },
  };
  return {
    own: { deeds, about: ({ more }: Table<More>, who: string) => (more.opened.includes(who) ? "" : more.ripped.includes(who) ? "ripped open" : "sealed") },
    gone: ({ more }: Table<More>, who: string) => { more.paging = more.paging.filter((name) => name !== who); },
    full: ({ more }: Table<More>, who: string) => more.paging.includes(who),
    is: ({ more }: Table<More>, who: string) => (more.paging.includes(who) ? "sealed note open in one hand" : more.opened.includes(who) ? "sealed note read" : more.ripped.includes(who) ? "sealed note ripped open" : "sealed note still sealed"),
    says: (table: Table<More>, who: string, action: string) => (action === "read_sealed" ? `Your sealed note says:\n\n> ${capital(inside(table, who))}.` : null),
    knows: (table: Table<More>, who: string) => (table.more.opened.includes(who) ? [`Your sealed note says ${inside(table, who)}.`] : []),
    view: ({ more: { ripped, opened, paging } }: Table<More>) => ({ ripped, opened, paging }),
  };
}
export function sealedTold(one: Happening, you: string | null): string | null {
  const { who, their, does } = saying(one, you);
  switch (one.kind) {
    case "rip": return `${who} ${does("rip")} ${their} sealed note open.`;
    // Only once it's over, or to someone outside the room.
    case "sealed": return `${who} ${does("read")} ${their} sealed note.${you ? "" : ` ${one.secret}.`}`;
    case "sealed_down": return `${who} ${does("put")} ${their} sealed note down.`;
    default: return null;
  }
}
export const SEALED_MS = { rip: 1700, sealed: 1900, sealed_down: 900 };
/* Whose each of theirs is about. Nobody ever has their own. */
export function deal(people: string[], shuffled: () => string[]) { for (;;) { const to = shuffled(); if (to.every((name, i) => name !== people[i])) return Object.fromEntries(people.map((name, i) => [name, to[i]])); } }
