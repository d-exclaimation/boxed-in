import type { Scenario } from "../table.ts";
import { boxes } from "./boxes.ts";
import { keypad } from "./keypad.ts";
import { levers } from "./levers.ts";
import { revolver } from "./revolver.ts";
import { spellbook } from "./spellbook.ts";
import { terminal } from "./terminal.ts";

/* Everything the room can be set up as. The first one's what you get if nobody says. */
export const SCENARIOS: Scenario[] = [revolver, keypad, levers, boxes, spellbook, terminal];
