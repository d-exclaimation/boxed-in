/* How the bots say what they feel: a word in brackets before the line, like "[annoyed] Again with the Rhystic Study?".
   `prompts/table-talk.md` tells them these words. */
export const MOODS = {
  happy: "happy", excited: "cheer", laughing: "laugh", smug: "smug", proud: "proud", angry: "angry", annoyed: "annoyed",
  sad: "sad", worried: "worried", shocked: "shocked", confused: "ask", bored: "bored", sorry: "sorry",
} as const;
export type Mood = keyof typeof MOODS;
/* Words that aren't on the list but plainly mean one that is. */
const NEAR: Record<string, Mood> = {
  amused: "laughing", laugh: "laughing", joking: "laughing", joy: "happy", pleased: "happy", glad: "happy", hyped: "excited", confident: "smug", cocky: "smug", furious: "angry", mad: "angry", rage: "angry",
  irritated: "annoyed", frustrated: "annoyed", unhappy: "sad", upset: "sad", disappointed: "sad", nervous: "worried", scared: "worried", surprised: "shocked", curious: "confused", tired: "bored", apologetic: "sorry",
};
/* An emote, like in a game: a word between asterisks, with a line or on its own, like "*facepalm*" or "*points at Claude*". */
export const EMOTE_WORDS = ["wave", "laugh", "clap", "facepalm", "slam", "dance", "shrug", "cry", "gasp", "bow", "flex", "cheer", "sleep", "taunt", "point", "poke", "scared"] as const;
export type EmoteWord = (typeof EMOTE_WORDS)[number];
const LIKE: Record<string, EmoteWord> = {
  cries: "cry", sob: "cry", weep: "cry", giggle: "laugh", chuckle: "laugh", cackle: "laugh", applaud: "clap", snore: "sleep", yawn: "sleep", pound: "slam", bang: "slam", celebrate: "cheer",
  prod: "poke", nudge: "poke",
  hide: "scared", cower: "scared", tremble: "scared", shiver: "scared", panic: "scared", terrified: "scared", afraid: "scared",
};
const emoteIn = (words: string) => {
  for (const word of words.toLowerCase().match(/[a-z]+/g) ?? []) {
    const stems = [word, word.replace(/s$/, ""), word.replace(/es$/, "")];
    const emote = EMOTE_WORDS.find((one) => stems.includes(one)) ?? stems.map((stem) => LIKE[stem]).find(Boolean);
    if (emote) return emote;
  }
  return null;
};
/* `at` is what was between the asterisks, which may say who it's aimed at. */
export function readEmote(line: string): { emote: EmoteWord | null; at: string; text: string } {
  for (const found of line.matchAll(/\*([^*]{3,40})\*/g)) {
    // In the middle of a sentence it's only a word being stressed.
    const before = line.slice(0, found.index).trim(), after = line.slice(found.index + found[0].length).trim();
    if (before && after && /[\p{L}\p{N}]$/u.test(before)) continue;
    const emote = emoteIn(found[1]);
    if (!emote) continue;
    const text = `${before} ${after}`.trim();
    // A mood with nothing said after it has nothing to add to an emote.
    return { emote, at: found[1], text: /^\[[a-z]+\]$/i.test(text) ? "" : text };
  }
  return { emote: null, at: "", text: line };
}
/* Splits a line into the mood it opens with, if any, and what's said. */
export function readMood(line: string): { mood: Mood | null; text: string } {
  const [all, word] = /^\s*\[([a-z]{2,16})\]\s*/i.exec(line) ?? [];
  if (!all || all.length >= line.length) return { mood: null, text: line };
  const said = word.toLowerCase(), mood = NEAR[said] ?? said;
  return { mood: mood in MOODS ? mood as Mood : null, text: line.slice(all.length) };
}
