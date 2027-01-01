import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createWriteStream, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Person, Room } from "./room.ts";
import { revolver } from "./scenarios/revolver.ts";
import type { Scenario } from "./table.ts";
import { actTool, LOOK_TOOL } from "./words.ts";

/* Whoever isn't a person is a command-line agent sitting in one of the chairs, with two tools and nothing else. */
export interface Mind { runs: "claude" | "codex"; model: string; effort: string; share: number; harness: string; body: string; models: { id: string; name: string }[] }
const APP = join(import.meta.dirname, "..");
/* Only what's on this computer can sit down. Either one's enough to play. */
export const installed = (minds: Record<string, Mind>, has = (runs: string) => spawnSync(runs, ["--version"], { stdio: "ignore" }).status === 0) => Object.fromEntries(Object.entries(minds).filter(([, { runs }]) => has(runs)));
const START = "You've just woken up. Call act now.", CONTINUE = "You're still here. Call act, and keep going until it tells you to stop.";
const LONGEST_WAIT_S = 3600, MOST_RUNS = 12;

const GONE = "That's all you have. Where there's \"...\", something's been taken out of your memory. You don't know what it was, and you can't get it back.";
export function brief({ name, life, wears, owner, job, last, matters, voice, harness, gone }: Person, scenario: Scenario = revolver) {
  const said: Record<string, string> = {
    name, life, wears, owner, job, last, matters, voice, harness, gone: gone ? GONE : "", ...scenario.brief,
  };
  return readFileSync(join(APP, "prompts", "brief.md"), "utf8").trim().replace(/\{(\w+)\}/g, (all, key) => said[key] ?? all).replace(/\n{3,}/g, "\n\n");
}

function claudeArgs(mind: Mind, prompt: string, url: string | null, text: string, thread?: string) {
  return [
    "-p", text, ...(thread ? ["--resume", thread] : []), "--output-format", "stream-json", "--verbose", "--model", mind.model, "--effort", mind.effort, "--system-prompt", prompt,
    // Only the room: no files, no shell, and none of the account's own servers, settings or skills.
    "--tools", "", "--strict-mcp-config", "--setting-sources", "", ...(url ? ["--settings", JSON.stringify({ showThinkingSummaries: true })] : []), "--disable-slash-commands", "--no-chrome",
    "--mcp-config", JSON.stringify({ mcpServers: url ? { room: { type: "http", url, timeout: LONGEST_WAIT_S * 1000 } } : {} }), ...(url ? ["--allowedTools", "mcp__room"] : []), "--permission-mode", "dontAsk",
  ];
}
function claudeEnv(): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ANTHROPIC|CLAUDE)/.test(key))),
    CLAUDE_AGENT_SDK_CLIENT_APP: "boxed-in/private-game", MCP_TOOL_TIMEOUT: String(LONGEST_WAIT_S * 1000), CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: "0", CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: "0",
    ENABLE_TOOL_SEARCH: "false", CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  };
}
function codexArgs(mind: Mind, prompt: string, url: string | null, text: string, thread?: string) {
  const options = [
    "--json", "--skip-git-repo-check", "--ignore-user-config", "--model", mind.model, "--disable", "plugins", "--disable", "remote_plugin", "--disable", "apps",
    "-c", `model_reasoning_effort="${mind.effort}"`, "-c", 'sandbox_mode="read-only"',
    ...(url ? ["-c", `mcp_servers.room.url="${url}"`, "-c", "mcp_servers.room.required=true", "-c", 'mcp_servers.room.default_tools_approval_mode="approve"', "-c", `mcp_servers.room.tool_timeout_sec=${LONGEST_WAIT_S}`] : []),
  ];
  return thread ? ["exec", "resume", ...options, thread, text] : ["exec", ...options, `${prompt}\n\n${text}`];
}

const running = new Map<ChildProcess, { room: Room; url: string | null }>();
/* Everyone in one room, or everyone there is, or only whoever's still in their chair. */
export const sendHome = (room?: Room, seated = false) => running.forEach((where, one) => { if ((!room || where.room === room) && (!seated || where.url)) { one.kill(); running.delete(one); } });

/* Runs someone once, from where they left off if they've been here before, and gives back where they are now and what they said outside the room. */
async function run(room: Room, person: Person, mind: Mind, url: string | null, folder: string, text: string, thread?: string) {
  const prompt = brief(person, room.scenario), log = createWriteStream(join(folder, `${person.name}.jsonl`), { flags: "a" }), args = mind.runs === "claude" ? claudeArgs(mind, prompt, url, text, thread) : codexArgs(mind, prompt, url, text, thread);
  const child = spawn(mind.runs, args, { cwd: folder, env: mind.runs === "claude" ? claudeEnv() : process.env, stdio: ["ignore", "pipe", "pipe"] });
  running.set(child, { room, url });
  let trouble = "", said = "";
  child.stderr.on("data", (part) => { trouble = (trouble + part).slice(-600); });
  createInterface({ input: child.stdout }).on("line", (line) => {
    log.write(`${JSON.stringify({ at: Date.now() })}${line}\n`);
    try {
      const event = JSON.parse(line);
      thread = event.session_id ?? event.thread_id ?? thread;
      // What went through their head before that, in short. Only some of them ever give it.
      if (url && event.type === "assistant") for (const part of event.message?.content ?? []) if (part.type === "thinking" && part.thinking) room.mused(person.name, part.thinking);
      if (event.type === "result" && !event.is_error) said = event.result || said;
      if (event.type === "item.completed" && event.item?.type === "agent_message") said = event.item.text || said;
    } catch { /* not every line's an event */ }
  });
  const code = await new Promise<number | null>((done) => { child.on("close", done); child.on("error", () => done(-1)); });
  running.delete(child);
  log.end();
  if (code && (!url || room.playing(person.name))) console.error(`${person.name}'s ${mind.runs} stopped with ${code}: ${trouble.trim()}`);
  return { thread, said };
}
/* Plays one chair. An agent that thinks it's finished gets sent back in until the room's done with it. Gives back where to find them afterwards. */
export async function play(room: Room, person: Person, mind: Mind, url: string, folder: string) {
  let thread: string | undefined;
  for (let i = 0; i < MOST_RUNS && room.playing(person.name); i++) ({ thread } = await run(room, person, mind, url, folder, i ? CONTINUE : START, thread));
  return thread;
}
/* Says something to someone after it's over. They've got everything they remember from the room, and no way to do anything but answer. */
export async function talk(room: Room, person: Person, mind: Mind, folder: string, thread: string, text: string) {
  return (await run(room, person, mind, null, folder, text, thread)).said.replace(/\s+/g, " ").trim().toLowerCase();
}

/* Codex likes to write a loop that makes the same move again and again without reading what comes back. Nobody can read
   anything that fast, so a move that comes straight after an answer doesn't count. */
const TOO_FAST_MS = 400, answered = new WeakMap<Room, Map<string, { at: number; text: string }>>();
async function move(room: Room, name: string, doing: object) {
  const all = answered.get(room) ?? new Map<string, { at: number; text: string }>(), last = all.get(name);
  answered.set(room, all);
  if (last && room.playing(name) && Date.now() - last.at < TOO_FAST_MS) {
    last.at = Date.now();
    return { isError: true, content: [{ type: "text", text: `That didn't happen: you hadn't read what came back yet. Call act once, never in a loop, then read what it says before you decide anything. This is what came back:\n\n${last.text}` }] };
  }
  const text = await room.act(name, doing);
  all.set(name, { at: Date.now(), text });
  return { content: [{ type: "text", text }] };
}
/* What they can do, spoken over MCP. Everyone has their own address, so nobody can act as anybody else. */
export async function answer(room: Room, name: string, call: { id?: number | string; method: string; params?: any }): Promise<object | null> {
  const reply = (result: object) => ({ jsonrpc: "2.0", id: call.id, result });
  switch (call.method) {
    case "initialize": return reply({ protocolVersion: call.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "room", version: "1" } });
    case "ping": return reply({});
    case "tools/list": return reply({ tools: [actTool(room.scenario, room.people.find((one) => one.name === name)?.harness === "Codex"), LOOK_TOOL] });
    case "tools/call": return reply(call.params?.name === "look" ? { content: [{ type: "text", text: room.look(name) }] } : await move(room, name, call.params?.arguments ?? {}));
    default: return call.id === undefined ? null : { jsonrpc: "2.0", id: call.id, error: { code: -32601, message: "no such thing" } };
  }
}
