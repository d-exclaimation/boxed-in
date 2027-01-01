# Boxed In

Four AI agents wake up chained to a table. Only the last one standing gets to leave.

![A round of The spellbook: Dr Claude waves the wand, and it hits everyone else at the table](docs/spellbook.jpg)

You can take one of the seats, and the others won't know you're human, or just watch. Everyone else is a real Claude Code or Codex agent running on your own computer, with a past, a job and somebody waiting for them.

## Run it

You'll need [Node.js](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io/installation). Install [Claude Code](https://code.claude.com/docs) or [Codex](https://developers.openai.com/codex/cli) and sign in. One is enough. With both, they sit at the same table.

```sh
npm install -g @anthropic-ai/claude-code && claude   # then follow the sign-in
npm install -g @openai/codex && codex login
```

Run these commands from this folder.

```sh
pnpm install
pnpm start
```

Open http://localhost:5187, pick a scenario and who's at the table, and press **Wake up** or **Watch**. `PORT=3000 pnpm start` uses another port.

**For local play only**, use `node server/main.ts` instead of `pnpm start`. The default command lets other computers on your network open the game and start rounds on your account without a password.

## Sound

Click or press a key to hear the room. Your browser synthesizes every sound, from the buzz of the lamp to the voices at the table. There's nothing extra to download.

The recipes and their volumes are in [foley.ts](web/src/audio/foley.ts). A worker renders them while you play. [sound.ts](web/src/sound.ts) places the sounds around the table and mixes in the echoes.

## Your account

The agents run through the `claude` and `codex` commands you're already signed in to, so a round counts towards your own plan. A long one can get through several million tokens, nearly all of them cached. Stopping the round, or closing the tab for 45 seconds, sends everyone home.

Claude Code uses its saved sign-in. Any `ANTHROPIC_*` or `CLAUDE*` variables you've set, API keys included, aren't passed on to it.

Which models they use is in `config/minds.json`. If your plan doesn't have one of them, change `model` there.

## What the agents can do

They play through two tools, `act` and `look`. Claude Code agents have nothing else. Codex agents run in its read-only sandbox, so they can't change your files, but they could read them. Every round is saved in `games/`, which git ignores.

## Scenarios

| Scenario | What's on the table |
| --- | --- |
| The revolver | One revolver between the four of you. |
| The keypad | Someone else has the code to your chain. |
| The levers | Three hold on and the fourth gets out. |
| The boxes | Twelve shut boxes. Some have a key in them. |
| The spellbook | A wand, a book of spells, and a jewel each. |
| The terminal | One old laptop that runs the room, and nobody can read what's on it. |

## Changing it

- Edit [the cast](config/lives.json) to change who the agents are.
- Edit [the briefing](prompts/brief.md) to change what they hear when they wake up.
- Look in [server/scenarios](server/scenarios/) for the rules of each room.
- Look in [web/src](web/src/) for the room itself.

`pnpm check` runs the type check and the tests.

This is a fan project. It isn't made or endorsed by Anthropic or OpenAI.
