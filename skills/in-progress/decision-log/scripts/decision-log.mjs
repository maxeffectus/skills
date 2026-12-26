// Appends decision-log entries as JSONL. The log file is chosen by the git
// remote of the current directory, via ~/.config/decision-log/routes.json.
// Each command reads a JSON payload on stdin.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

// The version of the clean-grill skills, written into every entry so that
// answers given under different rules can be told apart. Raise it whenever a
// change to clean-grill, decision-log or clean-grill-audit changes what gets
// asked or logged. Entries without a version come from before version 2.
const version = 2;

const commands = { ask, answer, omission, open, audit, void: voidQuestion };

const command = commands[process.argv[2]];
if (!command) fail(`usage: decision-log.mjs <${Object.keys(commands).join("|")}> < payload.json`);
const project = currentProject();
const log = routeLog();
command(command === open ? undefined : readPayload());

function ask(payload) {
  requireOneOf("mode", payload.mode, ["clean", "menu"]);
  if (!payload.options?.includes(payload.favourite)) fail("favourite must be one of options");
  if (payload.mode === "clean") requireAcceptable(payload);
  if (payload.supersedes) requireEntry("answer", payload.supersedes);
  const id = randomUUID().slice(0, 8);
  append({ event: "ask", id, ...payload });
  console.log(id);
}

function answer(payload) {
  requireEntry("ask", payload.id);
  requireOneOf("match", payload.match, ["favourite", "option", "outside"]);
  append({ event: "answer", menu_revealed: false, ...payload });
  console.log(`answered ${payload.id}: ${payload.match}`);
}

function omission(payload) {
  requireEntry("answer", payload.id);
  if (requireEntry("ask", payload.id).mode !== "clean") fail(`only a clean question takes an omission; ${payload.id} is a menu question`);
  requireText("missed", payload.missed);
  requireText("risk", payload.risk);
  append({ event: "omission", ...payload });
  console.log(`omission logged for ${payload.id}`);
}

function open() {
  const projectEntries = entries();
  const closed = new Set(projectEntries.filter((entry) => ["audit", "void"].includes(entry.event)).map((entry) => entry.id));
  const asked = new Map(projectEntries.filter((entry) => entry.event === "ask").map((entry) => [entry.id, entry]));
  const latestAnswers = new Map(projectEntries.filter((entry) => entry.event === "answer").map((entry) => [entry.id, entry]));
  for (const { id, supersedes } of asked.values()) {
    if (supersedes && latestAnswers.has(id)) closed.add(supersedes);
  }
  const decisions = [...latestAnswers.values()]
    .filter((entry) => !closed.has(entry.id))
    .map((entry) => ({ ...asked.get(entry.id), ...entry, event: undefined }));
  console.log(JSON.stringify(decisions, null, 2));
}

function audit(payload) {
  requireEntry("answer", payload.id);
  requireOneOf("status", payload.status, ["kept", "changed", "dropped"]);
  append({ event: "audit", ...payload });
  console.log(`audited ${payload.id}: ${payload.status}`);
}

function voidQuestion(payload) {
  requireEntry("ask", payload.id);
  append({ event: "void", ...payload });
  console.log(`voided ${payload.id}`);
}

function requireEntry(event, id) {
  const found = entries().find((entry) => entry.event === event && entry.id === id);
  if (!found) fail(`no ${event} with id ${JSON.stringify(id)} for this project in ${log}`);
  return found;
}

function requireAcceptable({ options, favourite, acceptable }) {
  if (!Array.isArray(acceptable) || !acceptable.every((option) => options.includes(option))) {
    fail(`acceptable must list the options of a clean question that need no discussion; got ${JSON.stringify(acceptable)}`);
  }
  if (!acceptable.includes(favourite)) fail("the favourite must be acceptable");
}

function requireOneOf(field, value, allowed) {
  if (!allowed.includes(value)) {
    fail(`${field} must be one of ${allowed.join(", ")}; got ${JSON.stringify(value)}`);
  }
}

function requireText(field, value) {
  if (typeof value !== "string" || !value.trim()) fail(`${field} must say something; got ${JSON.stringify(value)}`);
}

function append(entry) {
  mkdirSync(dirname(log), { recursive: true });
  appendFileSync(log, JSON.stringify({ ...entry, version, ts: new Date().toISOString(), project }) + "\n");
}

function entries() {
  if (!existsSync(log)) return [];
  return readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((entry) => entry.project === project);
}

function currentProject() {
  return git("remote", "get-url", "origin") ?? git("rev-parse", "--show-toplevel") ?? process.cwd();
}

function routeLog() {
  const routesFile = join(homedir(), ".config", "decision-log", "routes.json");
  if (!existsSync(routesFile)) {
    fail(`No routes.json at ${routesFile}. Ask the user where the decision log lives and create it.`);
  }
  const { routes } = JSON.parse(readFileSync(routesFile, "utf8"));
  const match = routes.find((route) => project.includes(route.remote));
  if (!match) {
    fail(`No route in ${routesFile} matches ${project}. Ask the user where its decision log lives and add a route.`);
  }
  if (!match.log) {
    fail(`No decision log is chosen yet for remotes matching "${match.remote}". Ask the user where it lives and set it in ${routesFile}.`);
  }
  return match.log;
}

function git(...args) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : null;
}

function readPayload() {
  const text = readFileSync(0, "utf8").trim();
  return text ? JSON.parse(text) : {};
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
