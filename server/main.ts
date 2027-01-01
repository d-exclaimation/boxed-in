import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { createServer as createPage } from "vite";
import { cast, type Life, type Picked } from "./casting.ts";
import { history } from "./history.ts";
import { Room, type Person } from "./room.ts";
import { SCENARIOS } from "./scenarios/index.ts";
import { muddle } from "./muddle.ts";
import { answer, installed, play, sendHome, talk, type Mind } from "./seats.ts";
import { called } from "./words.ts";

/* One address for all of it: the page, what it hears, and the chairs the agents sit in. */
const APP = join(import.meta.dirname, ".."), PORT = Number(process.env.PORT ?? 5187);
/* With `--host`, any computer on the same network can open it too. */
const SHARED = process.argv.includes("--host");
const read = (name: string) => JSON.parse(readFileSync(join(APP, "config", `${name}.json`), "utf8"));
const MINDS = installed(read("minds"));
if (!Object.keys(MINDS).length) { console.error("Nobody can sit down: install Claude Code or Codex, sign in to it, and start this again. The README says how."); process.exit(1); }

/* A room belongs to the tab that started it, and nobody else sees it. */
interface Game { room: Room; you: string | null; chairs: Map<string, string>; folder: string; agents: Map<string, Agent> }
/* `thread` is where to find them once they've left their chair, and `last` is the last thing anyone's said to them since. */
interface Agent { person: Person; mind: Mind; thread: Promise<string | undefined>; spoken: boolean; last: Promise<unknown> }
const games = new Map<string, Game>(), listeners = new Map<string, Set<ServerResponse>>();
const hear = (tab: string, message: object) => listeners.get(tab)?.forEach((res) => res.write(`data: ${JSON.stringify(message)}\n\n`));

const save = (room: Room, folder: string) => writeFileSync(join(folder, "game.json"), JSON.stringify({ people: room.people, scenario: room.scenario.id, table: room.table, history: room.history }, null, 1));
function start({ tab, watch, scenario, seats }: { tab: string; watch: boolean; scenario?: string; seats?: (Picked | null)[] }) {
  leave(tab);
  const { people, you, minds } = cast(Array.isArray(seats) ? seats : [], read("lives"), MINDS, watch);
  // One of the four has parts of their past missing.
  const lost = Math.floor(Math.random() * people.length);
  people[lost] = muddle(people[lost]);
  const room = new Room(SCENARIOS.find((one) => one.id === scenario) ?? SCENARIOS[0], people, (viewer, message) => { if (viewer === you) hear(tab, message); });
  const folder = join(APP, "games", new Date().toISOString().replace(/\D/g, "")), chairs = new Map(people.map(({ name }) => [randomUUID(), name]));
  mkdirSync(folder, { recursive: true });
  const agents = new Map<string, Agent>();
  games.set(tab, { room, you, chairs, folder, agents });
  hear(tab, room.view(you));
  chairs.forEach((name, key) => {
    const person = people.find((one) => one.name === name)!;
    if (person.human) return;
    const mind = minds.get(name)!;
    agents.set(name, { person, mind, thread: play(room, person, mind, `http://127.0.0.1:${PORT}/chair/${key}`, folder), spoken: false, last: Promise.resolve() });
  });
  void room.over.then(() => {
    save(room, folder);
    setTimeout(() => sendHome(room, true), 15_000);
  });
}
/* Once it's over, anyone who was in there can be asked for. One thing at a time, each after they've answered the last. */
function speak({ tab, to, say }: { tab: string; to: string; say: string }) {
  const game = games.get(tab), agent = game?.agents.get(to), text = String(say ?? "").replace(/\s+/g, " ").trim().slice(0, 600).toLowerCase();
  if (!game || !agent || !text || game.room.phase !== "over") return Promise.resolve("");
  const { room, folder } = game, { person, mind } = agent, { survivor } = room.reveal();
  const answered = agent.last.then(async () => {
    const thread = await agent.thread, asked = Date.now();
    if (!thread || games.get(tab) !== game) return "";
    const said = await talk(room, person, mind, folder, thread, agent.spoken ? text : called(to, survivor === to ? "won" : room.table.dead.includes(to) ? "died" : "stopped", text));
    if (!said) return said;
    agent.spoken = true;
    // What's said afterwards is part of the round too.
    room.history.push({ at: asked, kind: "asked", to, text }, { at: Date.now(), kind: "answered", who: to, text: said });
    save(room, folder);
    return said;
  });
  agent.last = answered.catch(() => {});
  return answered;
}
/* What there is to choose from on the menu. */
const menu = () => ({
  scenarios: SCENARIOS.map(({ id, title, line }) => ({ id, title, line })),
  lives: (read("lives") as Life[]).map(({ name, life, wearing, mind }) => ({ name, life, wearing, mind })),
  minds: Object.entries(MINDS).map(([id, { harness, body, share, model, models }]) => ({ id, harness, body, share, model, models })),
});
/* The round this tab's just finished, or any that's been saved. */
function lookBack(tab: string | null, round: string | null) {
  const game = tab ? games.get(tab) : undefined;
  if (game) return game.room.phase === "over" ? history({ people: game.room.people, scenario: game.room.scenario.id, dead: game.room.table.dead, all: game.room.history, table: game.room.table }) : null;
  const file = /^\d{17}$/.test(round ?? "") ? join(APP, "games", round!, "game.json") : "";
  if (!file || !existsSync(file)) return null;
  const { people, scenario, table, history: all } = JSON.parse(readFileSync(file, "utf8"));
  return history({ people, scenario, dead: table.dead, all, table });
}
/* Nobody plays on in an empty room. */
const EMPTY_MS = 45_000;
function leave(tab: string) { const game = games.get(tab); if (!game) return; games.delete(tab); game.room.stop(); sendHome(game.room); }

const body = (req: IncomingMessage) => new Promise<any>((done, fail) => {
  const parts: Buffer[] = [];
  req.on("data", (part) => parts.push(part)).on("end", () => { try { done(JSON.parse(Buffer.concat(parts).toString() || "{}")); } catch (error) { fail(error); } });
});
const json = (res: ServerResponse, value: unknown, status = 200) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(value)); };

const server = createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url ?? "/", "http://localhost");
  const route = async () => {
    if (pathname.startsWith("/chair/")) {
      const game = [...games.values()].find((one) => one.chairs.has(pathname.slice(7))), name = game?.chairs.get(pathname.slice(7));
      if (!name || !game) return void res.writeHead(404).end();
      if (req.method !== "POST") return void res.writeHead(405).end();
      const said = await answer(game.room, name, await body(req));
      return said ? json(res, said) : void res.writeHead(202).end();
    }
    if (pathname === "/start" && req.method === "POST") { start(await body(req)); return json(res, {}); }
    if (pathname === "/stop" && req.method === "POST") { games.get((await body(req)).tab)?.room.end(); return json(res, {}); }
    if (pathname === "/leave" && req.method === "POST") { leave((await body(req)).tab); return json(res, {}); }
    if (pathname === "/history") { const back = lookBack(searchParams.get("tab"), searchParams.get("round")); return json(res, back ?? {}, back ? 200 : 404); }
    if (pathname === "/talk" && req.method === "POST") return json(res, { said: await speak(await body(req)) });
    if (pathname === "/act" && req.method === "POST") { const { tab, ...doing } = await body(req), game = games.get(tab); if (game?.you) void game.room.act(game.you, doing); return json(res, {}); }
    if (pathname === "/hear") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      const tab = searchParams.get("tab") ?? "", here = listeners.get(tab) ?? new Set<ServerResponse>(), game = games.get(tab);
      listeners.set(tab, here.add(res));
      req.on("close", () => { here.delete(res); setTimeout(() => { if (!here.size) { leave(tab); if (listeners.get(tab) === here) listeners.delete(tab); } }, EMPTY_MS); });
      res.write(`data: ${JSON.stringify(game && game.room.phase !== "over" ? game.room.view(game.you) : { type: "empty", ...menu() })}\n\n`);
      return;
    }
    page.middlewares(req, res);
  };
  route().catch((error) => { console.error(error); if (!res.headersSent) res.writeHead(500); res.end(); });
});
const page = await createPage({ root: join(APP, "web"), server: { middlewareMode: true, hmr: { server }, ...(SHARED ? { host: true, allowedHosts: [".local"] } : {}) }, appType: "spa" });
server.listen(PORT, SHARED ? "0.0.0.0" : "127.0.0.1", () => {
  const near = SHARED ? Object.values(networkInterfaces()).flat().flatMap((one) => (one && one.family === "IPv4" && !one.internal ? [one.address] : [])) : [];
  ["localhost", ...near].forEach((at) => console.log(`http://${at}:${PORT}/`));
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { sendHome(); process.exit(0); });
